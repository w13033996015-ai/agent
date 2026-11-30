# 架构与扩展

## 1. 设计原则

1. **Dify 只做它擅长的事**：创意、LLM 编排、提示词、结果展示。
2. **渲染是独立服务**：FFmpeg、TTS、长任务轮询、文件存储都在网关，方便调试与扩容。
3. **Provider 可插拔**：Mock / 火山 Ark / 可灵 / 以后 ComfyUI 都实现同一个接口。
4. **先跑通，再提质**：Mock 全链路 → 真实视频 → 角色一致性 → 队列化。

## 2. 请求生命周期

### 同步（Dify 默认）

```text
POST /api/v1/episodes/render-form
  → 解析 payload_json（表单或 JSON）
  → 创建 EpisodeJob（data/jobs/<job_id>/job.json）
  → 逐镜头 TTS，得到实际时长
  → 并发调用 Provider 生成 raw 视频（信号量限流）
  → FFmpeg 统一分辨率/帧率/时长，并烧录字幕条
  → concat 视频 + concat 配音轨
  → 可选 BGM 混音 → mux 成片
  → 写 data/out/<job_id>.mp4 与封面
  → 返回 video_url / preview_url
```

### 异步

```text
POST /api/v1/episodes/jobs  → 立即返回 job_id
GET  /api/v1/episodes/jobs/<id> → 查询 progress / message / 结果
```

面板就是用异步接口 + 2 秒轮询实现的。

## 3. 数据目录

```text
data/
├─ jobs/<job_id>/
│  ├─ job.json           # 状态、请求、镜头结果
│  └─ work/
│     ├─ tts_00.mp3      # 每镜头配音
│     ├─ mock_00.png     # Mock 画面
│     ├─ raw_00.mp4      # Provider 原始输出
│     ├─ clip_00.mp4     # 统一规格后的镜头
│     ├─ subtitle_00.png # 透明字幕条
│     ├─ audio_00.wav    # 对齐时长后的音频
│     ├─ video_silent.mp4
│     └─ voice_track.wav
└─ out/<job_id>.mp4      # 成片
   out/<job_id>.jpg      # 封面
```

所有文件通过 `/files/...` 静态暴露，方便 Dify 与浏览器直接访问。

## 4. 时间线对齐

镜头时长不是固定的，而是：

```text
final_duration = max(requested_duration, tts_duration + 0.45s)
```

然后：

- 视频：`normalize_clip` 用 `-t final_duration` 截断或 `tpad` 补帧。
- 音频：每条 TTS 转 WAV 后用 `apad` 补静音到同一时长。
- 拼接：视频流 `-c copy`，音频统一 PCM 后再编码 AAC。

这样字幕、配音、画面严格同步。

## 5. Provider 接口

```python
class VideoProvider(ABC):
    name: str
    async def generate(
        self,
        shot: ShotSpec,
        ctx: RenderContext,
        output: Path,
        index: int = 0,
        total: int = 1,
    ) -> Path: ...
```

新增一个服务只需要：

1. 在 `gateway/providers/` 新建文件，实现 `generate`（创建任务 → 轮询 → 下载）。
2. 在 `providers/__init__.py` 注册。
3. `.env` 增加密钥。
4. Dify 里传对应的 `provider` 名称。

### ComfyUI 适配器思路

```text
读取 workflow_api.json → 替换 prompt / seed / 参考图 / 尺寸
POST http://127.0.0.1:8188/prompt 得到 prompt_id
轮询 /history/<prompt_id> 拿输出文件名
从 /view?filename=... 下载到 output
```

关键是把「文生视频/图生视频」的节点参数映射成统一 ShotSpec。

## 6. 角色一致性方案

按投入产出排序：

1. **一致性短语**（已支持）：`character` + prompt 里的外观词。
2. **参考图**（已支持）：同一张定妆图喂给每个镜头；角色库支持本地上传，智谱自动转 Base64，Ark/Kling 走公网 URL 图生视频。
3. **固定种子**（已支持）：Provider 参数透传 `seed`，同一角色使用稳定种子。
4. **角色库**（已支持）：`assets/characters.json` 存外观短语、参考图（可多张）、负面词、音色。
5. **统一后期**：全片统一 LUT / 颗粒，掩盖轻微色差。

推荐数据模型：

```json
{
  "name": "林晚",
  "consistency_token": "28岁东亚女性，黑色齐肩短发，右眉尾浅疤，深灰长风衣白衬衫",
  "reference_image": "https://.../linwan.png",
  "reference_images": ["https://.../linwan-front.png", "https://.../linwan-side.png", "https://.../linwan-back.png"],
  "negative": "长发、卷发、红唇、亮色服装"
}
```

Dify 侧可以加一个「角色卡」LLM 节点，先产出 `characters`，再拼进每个镜头 prompt。

## 7. 队列化与多用户

当前 JSON 文件 + 进程内信号量适合单机。需要多用户时：

```text
FastAPI → Redis 队列 → N 个 Worker（FFmpeg + Provider）
        ↕
     SQLite/Postgres（任务表）
        ↕
     对象存储 / CDN（成片）
```

改造点：

- `store.py` 换成数据库。
- `asyncio.Semaphore` 换成队列消费。
- `/files` 换成对象存储签名 URL。
- 增加回调/webhook：Dify 目前只能同步等待，长任务建议由网关主动回调你的业务系统。

Dify 侧也可以升级为「创建任务 → 循环节点轮询 /jobs/<id> → 完成」，避免 HTTP 超时。

## 8. 性能与成本

| 环节 | 耗时（参考） | 备注 |
| --- | --- | --- |
| Mock 单镜头 | < 1s | 纯本地 |
| Edge TTS 单条 | 1~3s | 依赖网络 |
| FFmpeg 720p 单镜头 | ~1s | 静态图推拉 |
| 整集 Mock 45s | 20~40s | 6~8 镜头 + 配音 |
| 真实模型单镜头 | 1~5min | 排队 + 生成 |
| 整集真实模型 | 10~40min | 建议异步 |

成本控制建议：

- 分镜先出低清预览（720p），确认后再跑 1080p。
- 失败镜头单独重生成，不要整集重跑。
- 同一角色同一场景的镜头批量提交。
- 记录每个 provider / 模型 / 镜头的耗时与费用。

## 9. 安全

- 网关默认只监听本机；暴露公网前务必设置 `GATEWAY_TOKEN`，并加反向代理与限流。
- `/files` 目前无鉴权，适合本地开发；公网部署请换成带签名的对象存储 URL。
- 用户输入会进入 LLM 和视频模型，需做敏感词与合规审核。
- 不要把 API Key 写进 Dify 工作流，统一放网关 `.env`。

## 10. 角色卡、重试与本地队列（当前实现）

### 角色卡

- 保存位置：`assets/characters.json`
- 字段：`name / aliases / consistency_token / appearance / reference_image / reference_images / voice / negative_prompt`
- 匹配规则：Dify 分镜的 `character` 字段按名字或别名匹配
- 注入内容：一致性短语拼到 prompt 开头、补参考图/负面词/音色、固定 seed
- 合并规则：本地角色卡优先，Dify/LLM 生成的角色只补全本地没有填写的字段
- 参考图上传：页面支持多选 PNG/JPG（单张 ≤5MB，最多 6 张），保存到 `data/uploads/`；上传时自动转正、压缩为最长边 1600px 的 JPEG。第 1 张为主图，智谱 Provider 会自动把 `/files/uploads/...` 转 Base64，Ark/Kling 仍要求公网 URL
- 多图策略：当前适配器一次只提交主图，其余图片保存在角色卡中作为备选/后续扩展
- 管理页面：`/characters`

### 重试

- 每个镜头独立重试，默认 3 次，指数退避
- ProviderError 带 `retryable`：429/5xx/超时可重试；业务失败不重试
- 单镜头失败不会立刻中断其他镜头；全部结束后汇总失败镜头
- 整集重试接口：`POST /api/v1/episodes/jobs/{id}/retry`

### 本地持久队列

- 实现：`gateway/queue.py`
- 异步任务入队，单 worker 顺序渲染
- 启动时扫描 `data/jobs/*`，把 `queued` 和残留的 `running` 重新排队
- 同步接口（Dify）仍直接执行，但受同一渲染信号量保护
- 适合单机本地使用；多机/多用户再换 Redis/Celery

## 11. 离线验证真实适配器

`scripts/fake_video_api.py` 模拟 Ark / 可灵的任务协议：

- 创建任务 → 轮询 → 返回视频 URL → 适配器下载
- `scripts/test_video_adapters.py` 在本地跑通两家适配器
- 不需要真实 Key，验证的是协议与代码，不是模型画质
