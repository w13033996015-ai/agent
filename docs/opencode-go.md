# 用 OpenCode Go 当 Dify 的大模型

OpenCode Go 的订阅不仅能给 OpenCode 用，也提供 OpenAI 兼容的推理接口。
本项目通过本地网关转发，把 Go Key 留在 `.env`，并自动补 Go 要求的 `x-opencode-session` 头。

## 1. 生成 API Key

1. 打开 <https://opencode.ai/console> → **Account** → **Personal API keys**
2. 新建一个 Key，权限至少包含 **Models: Request**
3. 复制 `oc_sk_...`（只显示一次）

## 2. 填到网关

编辑项目根目录的 `.env`：

```ini
OPENCODE_API_KEY=oc_sk_...
OPENCODE_BASE_URL=https://opencode.ai/inference/go/openai/v1
OPENCODE_MODEL=deepseek-v4.1-flash
OPENCODE_SESSION=ses_manju_local
```

重启网关：

```powershell
cd <项目目录>
.\start.ps1
```

测试转发：

```powershell
Invoke-RestMethod "http://localhost:8000/api/v1/llm/opencode/v1/models" `
  -Headers @{ Authorization = "Bearer local" }
```

返回模型列表即成功。

## 3. Dify 里添加模型

先安装官方插件：Dify → Marketplace → 搜索 **OpenAI-API-compatible** → 安装。

> 不要用 Dify 内置的「OpenAI」供应商做这件事。它只认 OpenAI 官方模型名，填 `deepseek-v4.1-flash` 会报 `Base model ... not found`，节点也会显示「不兼容」。

然后在：设置 → 模型供应商 → **OpenAI-API-compatible** → 添加模型：

| 字段 | 值 |
| --- | --- |
| 模型名称 | `deepseek-v4.1-flash` |
| API Key | `local`（如果网关设置了 GATEWAY_TOKEN，就填那个 token） |
| Endpoint URL | `http://host.docker.internal:8000/api/v1/llm/opencode/v1` |
| Mode | Chat |
| Context size | `1000000` |
| Max tokens | `16384` |
| API type | Chat Completions API (`/chat/completions`) |
| Function calling | 不支持（本项目不需要） |
| Vision | 不支持（不需要） |
| 其他 | 默认即可 |

保存后，在工作流的 LLM 节点里选择这个模型。节点应显示 `DeepSeek V4.1 Flash`，不再出现「不兼容」。

实测：完整工作流从故事创意 → DeepSeek 写 6 镜分镜 → 网关渲染 32 秒成片，约 54 秒完成。

## 4. 注意事项

- Go 的额度和你现在用 OpenCode 写代码共享；DeepSeek V4.1 Flash 在 Go 套餐里每月约 $100 用量。
- 官方定位是 coding agent 流量，漫剧脚本属于非典型用途；小规模自用可以，不要做对外服务或大规模批量。
- 国内访问 DeepSeek V4.1 Flash 需要在 Console → Settings → Privacy → Regions 允许 **Global**。
- 如果 API 返回 `x-opencode-session` 相关错误，检查网关 `.env` 的 `OPENCODE_SESSION` 是否以 `ses_` 开头。
- Key 不要提交到 Git，也不要发到聊天里；`.env` 已在 `.gitignore` 中。
