# 漫剧工坊 · Dify × 本地渲染网关

> 输入一句故事创意，输出 30~60 秒竖屏漫剧样片：剧本 → 分镜 → 视频 → 配音 → 字幕 → 成片。

当前是可运行的第一阶段工程骨架：**Mock 模式零密钥就能出片**，真实视频模型（火山引擎即梦 / 可灵）已留好适配器。

---

## 为什么不是纯 Dify

Dify 适合编排 LLM，但视频生成是长任务，还要处理 FFmpeg、TTS、字幕、文件存储和失败重试。硬塞进工作流会很难维护。

所以拆成两层：

- **Dify**：负责创意、剧本、分镜、提示词和最终展示。
- **渲染网关（本项目）**：负责调用视频模型、等待任务、配音、字幕、拼接、混音、出片。

这样换视频模型只需要改网关的 `.env`，Dify 工作流不用动；以后也能把网关换成队列 + 多机渲染。

## 架构

```text
┌──────────────────────── Dify 工作流 ────────────────────────┐
│  开始 → LLM 剧本/分镜 → 代码解析 → HTTP 请求 → 代码整理 → 结束  │
└───────────────────────────────┬──────────────────────────────┘
                                │ POST /api/v1/episodes/render-form
                                ▼
┌──────────────────── Windows 渲染网关 ───────────────────────┐
│  视频 Provider：mock / 火山引擎 Ark / 可灵 Kling               │
│  配音：Edge TTS（免费，可关闭）                                 │
│  字幕：PIL 生成透明字幕条，FFmpeg 烧录                          │
│  合成：统一 9:16 / 帧率 / 时长 → 拼接 → BGM 混音 → MP4          │
│  存储：data/out/<job_id>.mp4 + 封面                            │
└──────────────────────────────────────────────────────────────┘
```

## 5 分钟跑通

### 1. 启动网关

```powershell
cd <项目目录>
.\start.ps1
```

首次会创建 `.venv` 并安装依赖（含约 40MB 的 FFmpeg 二进制，无需单独安装 FFmpeg）。

### 2. 浏览器点一条样片

打开 `http://localhost:8000`，保留默认创意，点「生成样片」。
约 20~60 秒后会在「最近作品」看到竖屏视频：程序生成的占位画面 + 中文配音 + 烧录字幕。

> Mock 画面只是占位图，用来验证全链路。接入真实模型后同一套流程直接替换画面。

### 3. 接入 Dify

1. Docker Desktop 启动 Dify。
2. Dify 里导入 `dify/漫剧视频工作流-零模型版.yml`，先跑通。
3. 再导入 `dify/漫剧视频工作流.yml`，打开 LLM 节点选择你的模型。
4. HTTP 节点读取超时设为 **300 秒**。

详细步骤、节点配置和排错见 [`dify/导入与联调.md`](dify/导入与联调.md)。

### 4. 命令行自测（可选）

保持网关运行，另开一个 PowerShell：

```powershell
.\scripts\smoke_test.ps1
```

脚本会提交 `samples/episode_demo.json`、轮询进度并自动打开成片。

---

## 目录结构

```text
.
├─ gateway/                 # FastAPI 渲染网关
│  ├─ main.py               # 路由、面板、任务接口
│  ├─ render.py             # 整集渲染编排（配音→镜头→拼接→混音）
│  ├─ media.py              # FFmpeg 封装
│  ├─ mock_art.py           # Mock 画面、片头、字幕条
│  ├─ tts.py                # Edge TTS
│  ├─ storyboard.py         # 无 LLM 时的示例分镜
│  ├─ providers/            # mock / volcengine / kling 适配器
│  └─ templates/index.html  # 本机可视化面板
├─ dify/                    # 可导入的 Dify DSL + 联调指南
├─ prompts/                 # 剧本、角色、分镜、提示词、配音规范
├─ samples/                 # 示例请求
├─ scripts/smoke_test.ps1   # 端到端自测
├─ data/                    # 运行产物（已 gitignore）
├─ docs/architecture.md     # 架构与扩展方案
├─ start.ps1                # 一键启动
└─ .env.example             # 配置模板
```

## 接口

启动后打开 `http://localhost:8000/docs` 可交互调试。

### 同步渲染整集（Dify 使用）

```http
POST /api/v1/episodes/render-form
Content-Type: application/x-www-form-urlencoded

payload_json={"title":"...","style":"国漫厚涂","provider":"mock","shots":[...]}
```

也支持标准 JSON：

```http
POST /api/v1/episodes/render
Content-Type: application/json

{
  "idea": "雨夜，主角收到一支三年前的录音笔",
  "provider": "mock",
  "quality": "preview",
  "target_seconds": 45,
  "reference_image": "https://example.com/character.png"
}
```

`shots` 为空时会自动用示例分镜。

### 异步任务

```http
POST /api/v1/episodes/jobs              # 创建，立即返回 job_id（进入本地持久队列）
GET  /api/v1/episodes/jobs/{id}         # 查询进度 / 结果
GET  /api/v1/episodes/jobs              # 最近任务
POST /api/v1/episodes/jobs/{id}/retry   # 整集重新排队
```

每个镜头内部会自动重试（默认 3 次），失败只影响该镜头，成功后继续合成。

### 角色库

```http
GET    /api/v1/characters          # 列表
PUT    /api/v1/characters          # 新增/更新（body 为角色卡）
POST   /api/v1/characters/import   # 批量导入
DELETE /api/v1/characters/{name}   # 删除
POST   /api/v1/uploads/image       # 上传本地参考图（前端 Base64）
```

也可以直接打开可视化页面：`http://localhost:8000/characters`。页面支持一次选择多张 PNG/JPG（单张 ≤5MB，最多 6 张），适合上传正/侧/背三视图；图片保存在 `data/uploads/`，上传时会自动转正、压缩为最长边 1600px 的 JPEG，再通过 `/files/uploads/...` 访问。

角色卡字段：

```json
{
  "name": "林深",
  "aliases": ["小深"],
  "consistency_token": "28岁男性，黑色短发，右眉尾浅疤，深灰长风衣",
  "appearance": "脸型、发型、服装、配饰等详细描述",
  "reference_image": "https://.../linshen.png",
  "reference_images": [
    "https://.../linshen-front.png",
    "https://.../linshen-side.png",
    "https://.../linshen-back.png"
  ],
  "voice": "zh-CN-YunxiNeural",
  "negative_prompt": "长发、女性化"
}
```

`reference_images` 支持多张；不填公网 URL 时，可以直接在页面里上传本地图片：

- **智谱 CogVideoX-Flash**：网关会把 `/files/uploads/...` 转成 Base64 再提交，本地上传可直接用
- **火山 / 可灵**：仍要求公网可访问的图片 URL，本地上传需要先传到 OSS/COS 等对象存储

> 当前三家适配器一次只提交 1 张参考图，因此页面把第 1 张作为「主图」；其余三视图会保存在角色卡里，方便随时切换主图。接入支持多参考图的模型时可以直接复用这组图片。

Dify 分镜里的 `character` 名字和角色卡一致时，网关会自动：
- 把 `consistency_token` 拼到镜头 prompt 开头
- 补上参考图和负面词
- 用角色卡音色配音
- 给同一角色固定 seed

Dify 的 LLM 生成的角色也会自动进入本次任务；本地角色卡优先，Dify 只补全本地没有填写的字段。

### 单镜头渲染

```http
POST /api/v1/shots/render
{
  "prompt": "28岁女性，黑色齐肩短发，深灰风衣，雨夜天台，中景推近",
  "subtitle": "这支录音笔，来自三年后。",
  "duration": 5,
  "provider": "mock"
}
```

适合接 Dify 的迭代节点，逐镜头控制。

### 返回示例

```json
{
  "id": "20261128_153012_a1b2c3",
  "status": "succeeded",
  "progress": 100,
  "duration": 32.0,
  "video_url": "/files/out/20261128_153012_a1b2c3.mp4",
  "preview_url": "http://localhost:8000/files/out/20261128_153012_a1b2c3.mp4",
  "cover_url": "/files/out/20261128_153012_a1b2c3.jpg",
  "shots": [
    {"index": 1, "duration": 5.0, "clip_url": "/files/jobs/.../clip_00.mp4"}
  ]
}
```

## 配置

复制 `.env.example` 为 `.env`，改完重启网关。

| 变量 | 默认 | 说明 |
| --- | --- | --- |
| `PUBLIC_BASE_URL` | `http://localhost:8000` | 浏览器打开成片的地址 |
| `DIFY_URL` | `http://localhost` | 面板上的 Dify 快捷链接 |
| `GATEWAY_TOKEN` | 空 | 设置后 API 需要 `X-API-Key` |
| `RENDER_QUALITY` | `preview` | `preview` 720p / `high` 1080p |
| `RENDER_FPS` | `24` | 输出帧率 |
| `SHOT_CONCURRENCY` | `2` | 同时生成镜头数 |
| `SHOT_MAX_ATTEMPTS` | `3` | 单镜头最多尝试次数 |
| `SHOT_RETRY_BACKOFF` | `2` | 重试退避基数（秒） |
| `MOCK_ASYNC_DELAY` | `1.5` | 模拟异步 provider 的轮询延迟 |
| `MOCK_ASYNC_FAIL_ATTEMPTS` | `0` | 模拟前 N 次失败，用于测试重试 |
| `ENABLE_TTS` | `true` | 关闭后输出静音，便于快速调试 |
| `TTS_VOICE` | `zh-CN-XiaoxiaoNeural` | Edge TTS 音色 |
| `ARK_API_KEY` | 空 | 火山引擎 Ark 密钥 |
| `ARK_VIDEO_MODEL` | Seedance Pro | 按控制台开通的模型改 |
| `KLING_ACCESS_KEY` / `KLING_SECRET_KEY` | 空 | 可灵密钥 |
| `ZHIPU_API_KEY` | 空 | 智谱免费视频模型 Key（CogVideoX-Flash） |
| `ZHIPU_VIDEO_MODEL` | `cogvideox-flash` | 免费模型，别误填付费模型 |
| `OPENCODE_API_KEY` | 空 | OpenCode Go 的 API Key，用于 Dify 大模型转发 |
| `OPENCODE_MODEL` | `deepseek-v4.1-flash` | 转发使用的模型 |

### 切到真实模型

```ini
# 即梦 / Seedance
ARK_API_KEY=xxx
ARK_VIDEO_MODEL=doubao-seedance-1-0-pro-250528

# 可灵
KLING_ACCESS_KEY=xxx
KLING_SECRET_KEY=xxx

# 智谱免费测试（CogVideoX-Flash）
ZHIPU_API_KEY=xxx
ZHIPU_VIDEO_MODEL=cogvideox-flash
```

Dify 运行时把「视频服务」改成 `zhipu`、`volcengine` 或 `kling`。
Provider 适配器按官方异步任务模式实现（创建 → 轮询 → 下载），接口参数以你开通的模型版本文档为准。

> 想零充值先看真实画面：用智谱 `cogvideox-flash`，免费但画质一般。完整步骤见 [`docs/zhipu-video.md`](docs/zhipu-video.md)。

### 用 OpenCode Go 当大模型

如果你有 OpenCode Go 订阅，可以把它当成 Dify 的 LLM：网关已经内置 OpenAI 兼容转发，会自动补 `x-opencode-session`。

1. 在 [OpenCode Console](https://opencode.ai/console) 生成 API Key（`oc_sk_...`）。
2. 填到 `.env` 的 `OPENCODE_API_KEY=`，重启网关。
3. Dify 里安装 **OpenAI-API-compatible** 插件，添加模型：Endpoint 填 `http://host.docker.internal:8000/api/v1/llm/opencode/v1`，模型名填 `deepseek-v4.1-flash`，API type 选 Chat Completions。

> 不要用内置的 OpenAI 供应商：它只认 OpenAI 官方模型名，会报 `Base model ... not found`。完整步骤见 [`docs/opencode-go.md`](docs/opencode-go.md)。

## 已实现 / 下一步

已实现：

- [x] 一句创意 → 示例分镜 → 成片（无需 LLM / API Key）
- [x] 整集同步 / 异步任务、进度、失败信息
- [x] 9:16 / 16:9 / 1:1，720p / 1080p
- [x] 中文配音（Edge TTS）+ 自动对齐镜头时长
- [x] 字幕条生成与烧录、片头、封面
- [x] Mock / Mock 异步 / 智谱免费 / 火山 Ark / 可灵适配器
- [x] 角色卡、多图参考图与本地上传、别名、分角色配音、固定 seed
- [x] 逐镜头自动重试 + 本地持久任务队列 + 整集重试
- [x] Dify DSL（创作版 + 零模型版）与本机可视化面板
- [x] 单镜头接口，供迭代/精细控制
- [x] 本地假 Ark/可灵/智谱 API，离线验证异步任务链路

下一步（建议顺序）：

- [ ] 真实 Ark / 可灵 Key 联调（先单镜头）
- [x] 智谱 CogVideoX-Flash 免费真实出片测试（含本地上传参考图）
- [ ] 分镜级手动重生成（自动重试已支持）
- [ ] 素材库扩展：场景、BGM、种子管理
- [ ] 转场（叠化/闪白）与统一调色 LUT
- [ ] 成片审核与水印、成本统计
- [ ] ComfyUI 本地工作流适配器

## 注意

- Mock 模式不调用外部视频服务，不产生费用。
- 智谱 `cogvideox-flash` 是免费模型，但画质一般、单条固定 5 秒、有并发限制，适合验证链路，不适合追求成片质感。
- Edge TTS 需要联网；失败会自动降级为静音，不影响出片。
- Docker 里的 Dify 访问本机网关依赖 `host.docker.internal`；如果连不上，检查 Windows 防火墙是否放行 Python / 8000 端口。
- Windows 提示「禁止运行脚本」时，用 `powershell -ExecutionPolicy Bypass -File .\start.ps1` 启动。
- 接入真实模型前先做单镜头测试，确认模型、参数、计费方式。
- 生成内容请自行做版权与平台合规审核。

更细的架构与扩展方案见 [`docs/architecture.md`](docs/architecture.md)。
