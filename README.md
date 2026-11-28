# Noval Studio · 小说创作台

> 把故事，写到更远的地方。

一个本地运行的 AI 长篇小说创作工作台：作品管理、世界观设定、人物档案、分卷大纲、章节编辑器、AI 续写 / 润色 / 按大纲成稿、前情记忆与历史版本。数据保存在本机 SQLite，模型通过任意 OpenAI 兼容接口接入（DeepSeek 推荐）。

## 功能

- **作品书架**：多作品管理、总字数 / 完稿进度 / 最近更新。
- **回收站**：删除作品只移入回收站，不会直接丢失；可随时恢复，确认后才永久删除。
- **世界观设定**：地点、势力、规则、历史、物品等分类卡片，可手写或让 AI 生成草案。
- **人物档案**：身份、性格、外貌、背景、关系、人物弧光，写作时自动注入上下文。
- **分卷大纲**：AI 生成或手写分卷分章；支持追加 / 替换、章节状态与写作入口。
- **章节编辑器**：
  - 自动保存、Ctrl / ⌘ + S、离开前兜底保存；
  - 字体、行距与纸张质感针对中文长文写作调校；
  - AI 按大纲写本章、从结尾续写、润色全文、自定义指令；
  - 流式输出，可追加或替换正文（替换前二次确认）。
- **修订批注**：选中正文或标记章节大纲，写下需要改什么；让 AI 生成 2–3 个可替换版本，一键应用并自动标记解决；替换正文前会自动保存历史快照。支持点击定位、解决/重开、删除；完稿章节只读，不能新增批注。
- **长期记忆**：为章节单独维护「前情记忆」，后续生成只读取已发生的事实，避免用未来大纲剧透式写作。
- **历史版本**：手动快照、恢复前自动备份。
- **创作讨论**：章节内可随时和 AI 讨论节奏、人物动机与伏笔；作品页的「故事顾问」则读取全书大纲，讨论整体构思、卷结构、人物弧光与结局方向。
- **导出**：整部作品 TXT / Markdown，或单章 TXT。
- **本地优先**：数据、API Key、作品内容全部留在本机。

## 技术栈

- Next.js 16（App Router）+ React 19 + TypeScript
- Tailwind CSS v4
- better-sqlite3（本地 SQLite，WAL 模式）
- 无状态 API 路由 + 原生 SSE 流式转发
- 无 UI 组件库依赖，视觉系统为「宣纸 / 墨 / 朱砂印章」

## 快速开始

```bash
npm install
npm run dev
```

打开 <http://localhost:3000>。

> Node.js 需要 20+（开发时使用 Node 24）。`better-sqlite3` 为原生模块，首次安装如被 npm 的脚本策略拦截，请允许其安装脚本后重装。

### 配置模型

进入「模型设置」：

| 配置 | 值 |
| --- | --- |
| 服务商 | DeepSeek（默认） |
| Base URL | `https://api.deepseek.com` |
| 模型 | `deepseek-chat` |
| API Key | 在 <https://platform.deepseek.com/api_keys> 创建 |

也可以接入任意兼容 `POST /chat/completions` 的服务（OpenAI、Kimi、通义、GLM、OpenRouter 等）。点击「测试连接」确认可用后保存。

推荐参数：温度 `0.8–0.9`，单次最大输出 `4096–8192`。章节生成约 3000 字，若经常截断可提升到 8192，或在编辑器里用「续写」分段完成。

### 使用 OpenCode Go 订阅

如果你已有 OpenCode Go（$10/月）订阅，可以直接使用其中的 DeepSeek V4.1 Flash，无需单独购买 DeepSeek API：

- 服务商：`OpenCode Go`
- Base URL：`https://opencode.ai/inference/go/openai/v1`
- 模型：`deepseek-v4.1-flash`
- API Key：OpenCode Console → Account → Personal API keys 创建的 `oc_sk_...`

还需要在 OpenCode Console → Settings → Privacy → Regions 中，把 **DeepSeek V4.1 Flash** 的区域设为 **Global**。

应用会自动附加 Go 网关要求的 `x-opencode-session` 会话头与 `NovalStudio` User-Agent，并为同一部作品保持稳定会话，便于路由与 prompt 缓存。

注意：OpenCode Go 官方定位是编码 Agent 的流量，并会监控异常使用。个人写作、量不大的情况下可以使用，但不建议把本项目对外开放并依赖 Go 作为正式 API；对外产品请使用 DeepSeek 官方 API 或其他兼容服务商。

### 本地模拟模型（无需 API Key）

仓库内附带一个仅用于开发演示的模拟服务，可完整跑通流式写作、结构化大纲与人物生成：

```bash
node scripts/mock-ai.mjs
```

然后在「模型设置」中填写：

- Base URL：`http://127.0.0.1:4010/v1`
- API Key：`mock-key`
- 模型：`mock-writer`

它只返回固定的示例文本与 JSON，不会真正调用大模型。

## 数据

- 数据库：`data/noval.db`（自动创建，已在 `.gitignore` 中忽略）
- 可通过环境变量 `NOVAL_DB_PATH` 指定其他位置。
- 删除作品只会移入回收站，不会立即删除数据；在回收站中确认永久删除后才会清理。
- 恢复/应急备份可能保存在 `data/backups/`，该目录同样不会进入 Git。
- 删除 `data/noval.db` 会清空全部作品，请先导出备份。

## 目录结构

```
src/
  app/
    page.tsx                     作品书架
    settings/                    模型设置
    project/[id]/                作品工作区
    project/[id]/chapter/[id]/   章节编辑器
    api/                         作品、设定、人物、大纲、章节、AI、导出
  components/
    workspace/                   概览 / 设定 / 角色 / 大纲 / 章节
    editor/                      章节编辑器、AI 面板、记忆、历史版本
    dashboard/                   书架与新建作品
    settings/                    模型配置表单
  lib/
    db.ts                        SQLite schema、查询与迁移
    prompts.ts                   上下文拼装与提示词
    ai.ts                        模型调用、SSE 解析、JSON 提取
    client-ai.ts                 浏览器端流式请求
scripts/
  mock-ai.mjs                    开发用模拟模型服务
```

## 写作上下文如何组装

每次生成会按预算注入：

1. 作品档案（书名、类型、文风、简介）
2. 世界观设定（按分类，带字符预算）
3. 人物档案（性格、背景、关系、弧光）
4. 分卷结构
5. 前情记忆（已写完章节的「前情记忆」，不是未写章节的大纲）
6. 上一章结尾原文
7. 当前章节大纲
8. 当前正文（续写 / 润色 / 重写时）
9. 作者本次的补充要求

这样既保留长篇连续性，又避免把尚未发生的剧情当成既成事实喂给模型。

## 说明与边界

- 本项目是本地单用户应用，没有账号体系；API 路由未做对外鉴权，请不要直接部署到公网。
- API Key 以明文形式保存在本地 SQLite，只会发送给你配置的模型服务商。
- AI 生成内容仍需作者审阅与修改；建议在替换正文前使用「历史版本」保存快照。
- 当前版本未包含：多设备同步、协作、封面生成、TTS、富文本排版、拖拽排序。这些都可以在现有数据结构上继续扩展。
