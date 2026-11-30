# 免费视频测试：智谱 CogVideoX-Flash

想先验证真实视频链路、又不想充值，用智谱的 **CogVideoX-Flash**。官方定价页标为免费模型，国内直连，异步任务协议和真实视频 API 一样。

> 官方文档：<https://docs.bigmodel.cn/cn/guide/models/free/cogvideox-flash>
> 定价页：<https://docs.bigmodel.cn/cn/guide/start/pricing>

## 1. 注册并拿 Key

1. 打开 <https://open.bigmodel.cn>
2. 注册 / 登录，完成实名认证（国内手机号）
3. 进入 **API Keys**（<https://bigmodel.cn/usercenter/proj-mgmt/apikeys>）
4. 创建一个 Key，复制 `xxxxxxxx.xxxxxxxx` 格式的密钥

免费模型不扣费，但账号需要实名；免费档有并发限制（视频默认 3 路左右）。

## 2. 填到网关

编辑项目根目录的 `.env`：

```ini
ZHIPU_API_KEY=你的Key
ZHIPU_BASE_URL=https://open.bigmodel.cn/api/paas/v4
ZHIPU_VIDEO_MODEL=cogvideox-flash
```

重启网关：

```powershell
cd <项目目录>
.\start.ps1
```

## 3. 先测单镜头

不要一上来跑整集。先跑一个 5 秒、无配音、无片头的镜头：

```powershell
.\.venv\Scripts\python.exe -c "import httpx, json; print(json.dumps(httpx.post('http://127.0.0.1:8000/api/v1/shots/render', json={'prompt':'雨夜城市天台，一位黑短发女性撑伞站在边缘，霓虹倒映在积水里，中景缓慢推近，电影感，竖屏9:16','duration':5,'provider':'zhipu'}, timeout=300).json(), ensure_ascii=False, indent=2))"
```

成功后会返回 `preview_url`，浏览器打开即可看真实生成的视频。

也可以直接运行封装好的脚本（会自动打开视频）：

```powershell
.\.venv\Scripts\python.exe scripts\test_zhipu.py
```

## 4. Dify 里跑整集

把 Dify「漫剧视频生成（LLM 创作版）」的 **视频服务** 填 `zhipu`，其他不变。

跑整集前确认 Dify 的 `ssrf_proxy` 超时已经调到 30 分钟，否则 2 分钟会被切成 504 并自动重试。做法见 `dify/导入与联调.md` 的「SSRF 代理超时」。

实测（本机）：4 个镜头约 4 分半，成片 18.7 秒。免费模型在高峰期较慢，属于正常。

注意：

- CogVideoX-Flash 单条通常固定 **5 秒**
- 网关会按分镜时长裁剪/补帧，所以 3~8 秒的镜头也能用
- 免费模型画质一般，适合验证链路，不适合追求成片质感
- 支持参考图（`image_url`），本地上传的图片由网关转 Base64 后提交；实测 5 秒图生视频可正常出片
- 免费模型对参考图的遵循较弱，人物一致性仍一般，适合验证链路
- 可能带平台水印，具体以官方政策为准
- 免费档有并发/高峰限流，失败会自动重试

## 5. 费用

CogVideoX-Flash 是免费模型；CogVideoX-3 等付费模型是 1 元/次。测试时务必确认 `ZHIPU_VIDEO_MODEL=cogvideox-flash`，不要误填付费模型。

## 常见问题

| 现象 | 处理 |
| --- | --- |
| 401 / 令牌无效 | Key 是否完整、是否实名、是否填到 `.env` 后重启 |
| 429 / 限流 | 免费档并发限制，降低 `SHOT_CONCURRENCY` 或稍后重试 |
| 任务一直 PROCESSING | 免费模型高峰期较慢，等待或调大 `RENDER_TIMEOUT` |
| 视频只有 5 秒 | 模型固定 5 秒，网关会循环/裁剪到分镜时长 |
| Dify 2 分钟就 504 / 重试 | 调大 Dify ssrf_proxy 超时，见联调文档 |
| 画面没有参考图人物 | 智谱对参考图遵循较弱；三视图 + 一致性短语 + 固定 seed 可改善，追求锁定换即梦/可灵 |
| 不同镜头角色/画风漂移 | 免费文生视频没有角色锁定；用参考图 + 真实 i2v 模型，或先接受草稿质量 |
