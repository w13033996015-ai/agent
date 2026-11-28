# Noval Studio 项目状态与交接文档

最后更新：2026-11-28

> 新对话继续开发时，先读这份文档，再执行 `git log --oneline --decorate -10` 和 `git status`。

## 一、项目定位

Noval Studio 是一个本地运行的 AI 长篇小说创作台：

- 作品 / 设定 / 角色 / 分卷大纲 / 章节编辑器
- AI 流式写作、续写、润色、全书故事顾问
- 修订批注 + AI 修改建议 + 一键替换
- 正史库 + 连续性审稿 + 记忆归档 + 全书体检
- 作品回收站、历史版本、TXT / Markdown 导出
- 数据保存在本机 SQLite，模型通过 OpenAI 兼容接口接入

技术栈：Next.js 16（App Router）+ React 19 + TypeScript + Tailwind CSS 4 + better-sqlite3。

## 二、当前版本状态

- `v1`：首个完整版本
- `v1.1`：OpenCode Go 接入
- `v1.2`：修订批注与 AI 自动替换
- 正史库 / 连续性审稿 / 全书体检属于 v2 的第一阶段，已提交 Git（无 tag）

运行：

```bash
npm run dev
```

打开 http://localhost:3000。

数据目录：`data/noval.db`（已在 `.gitignore` 中忽略）。
备份：`data/backups/`，同样不会进入 Git。

默认模型配置：DeepSeek，需在「模型设置」填写 API Key。
OpenCode Go 用户：服务商选 OpenCode Go，Base URL 为
`https://opencode.ai/inference/go/openai/v1`，模型 `deepseek-v4.1-flash`。
应用会自动发送 `x-opencode-session` 与 `NovalStudio/1.0` User-Agent。

## 三、已经实现的核心能力

### 1. 写作与修订

- 章节自动保存、离开兜底保存、历史快照
- AI：按大纲写本章 / 从结尾续写 / 润色 / 自定义
- 创作讨论（章节视角）与故事顾问（全书视角）
- 修订批注：正文选中 / 大纲批注，独立讨论记录
- AI 修改建议：生成 2–3 个可替换版本，一键应用到选中段落
- 正文替换前自动保存历史快照
- 完稿章节禁止新增批注和应用修改

### 2. 正史库

入口：作品页「正史」页签。

数据：

- 正史事实：世界规则、人物、地点、势力、物品、历史
- 人物当前状态：位置、目标、已知信息、持有物、状态、关系
- 剧情线 / 伏笔：open / advanced / resolved，计划回收方向
- 时间线：事件、故事时间、来源章节

事实 / 剧情线 / 人物状态可手动编辑，事实与剧情线可新增删除。

### 3. 连续性审稿（章节级）

入口：章节编辑器右上角「审稿」→「连续性审稿」。

- 审稿 Agent 对照正史、人物状态、时间线、全书大纲检查当前章
- 输出严重级别 / 分类 / 问题 / 依据 / 建议 / 原文片段
- 可将问题一键转为修订批注
- 不自动修改正文

### 4. 记忆归档（章节级）

入口：「审稿」→「沉淀正史」。

- 从本章提取：前情摘要、事实、人物状态、剧情线、时间线
- 先进入预览，作者勾选确认后才写入
- 写入时同步更新章节前情摘要与 `canon_at`
- AI 不会直接篡改正史

### 5. 批量归档

入口：「正史」页签 →「批量归档 N 章」。

- 自动列出所有已完稿但未归档的章节
- 逐章提取，全部结果汇总到一个预览里
- 可逐项勾选、编辑每章摘要，再统一确认写入
- 写入后自动刷新正史覆盖状态
- 提取失败会逐章提示，不阻断其他章节

### 6. 全书体检

入口：「正史」页签 →「全书体检」。

- 整本书视角检查跨章矛盾、人物知识、时间线、伏笔、卷目标
- 输出问题 / 依据 / 相关章节 / 建议
- 最近一次报告保存在 `book_audits` 表，关掉后可重新打开
- 使用 16384 输出预算；约 1–3 分钟
- 当前正史为空时会提示可能漏检

### 7. 影响分析

入口：章节编辑器 →「审稿」→「影响分析」。

- 对照本章已归档的正史依赖、当前正文与后续章节摘要
- 列出可能受影响的后续章节，标注 high / medium / low
- 显示每条影响的具体理由，可跳转对应章节
- 本章尚未归档正史时，会明确提示置信度有限
- 只分析，不自动修改任何内容

### 8. 安全

- 作品删除为软删除，进入「回收站」
- 可恢复；永久删除需二次确认
- 正文 AI 替换前自动快照
- 发生过一次误删，通过 SQLite WAL 恢复；恢复备份保留在 `data/backups/`

## 四、关键架构决策

### 正史与草稿分离

**AI 写出来的内容不是正史。** 只有作者审核并提交后的内容才进入正史库。
多 Agent 系统共享一份正史，而不是各自拥有记忆。

### 写作上下文分层

`src/lib/prompts.ts` 的 `buildBookContext` 按预算注入：

- 作品档案 / 设定 / 角色
- 正史事实
- 人物当前状态
- 未回收剧情线
- 时间线
- 章节大纲 / 前情摘要
- 上一章结尾 / 当前正文（按任务）

这避免把整本书塞进上下文，也减少“吃书”。

### Agent 角色

当前不是自治多 Agent 会话，而是确定性的专业角色：

- 策划 / 大纲生成
- 写作
- 连续性审稿
- 修订建议
- 记忆管理员
- 全书体检

所有角色共享同一份正史和用户确认门。

### 模型行为注意

OpenCode Go 的 `deepseek-v4.1-flash` 在复杂任务上会产生大量内部推理（`reasoning_content`）。
全书体检曾因 `max_tokens` 不足导致 `finish_reason: length` 且没有正文，所以：

- 体检使用 16384 输出预算
- `src/lib/ai.ts` 会在空响应时记录 finish_reason / 是否有 reasoning
- 后续可增加「审稿专用模型」配置，用非推理模型或更强模型

## 五、数据表

核心：

- `projects`（含 `deleted_at` 软删除）
- `entries` / `characters`
- `volumes` / `chapters`（含 `recap`、`canon_at`）
- `chapter_versions`
- `app_settings`

v1.2 / v2：

- `revisions` / `revision_messages`
- `canon_facts`
- `character_states`
- `plot_threads`
- `timeline_events`
- `book_audits`

迁移策略：`src/lib/db.ts` 的 `initDb` 用 `CREATE TABLE IF NOT EXISTS` + `PRAGMA table_info` 做轻量迁移。

## 六、主要文件

```
src/lib/db.ts            SQLite schema / 查询 / 迁移
src/lib/prompts.ts       所有上下文与 Agent 提示词
src/lib/ai.ts            模型调用 / SSE / JSON 解析 / Go headers
src/lib/client-ai.ts     浏览器端流式请求
src/app/api/              所有 REST 路由
src/components/editor/   章节编辑器 / AI 面板 / 修订 / 审稿
src/components/workspace/工作区 / 正史 / 大纲 / 全书体检
```

关键接口：

- `POST /api/chapters/[id]/canon/extract`
- `POST /api/chapters/[id]/canon/commit`
- `POST /api/chapters/[id]/continuity`
- `POST /api/projects/[id]/audit`（GET 读最近报告）
- `GET /api/projects/[id]/canon`
- `POST /api/projects/[id]/canon/facts|threads`
- `PATCH /api/canon/facts|threads|states/[id]`

## 七、当前数据状态

- 书架：1 部主作品《风神没有回答》，12 章，8,279 字
- 回收站：1 个误建的同名空作品
- 主作品正史库：空（尚未归档）
- 最近一次全书体检报告已保存（基于大纲，未归档正史）
- 测试临时作品均已清理

## 八、下一步路线

1. **后台任务队列 + 总导演**
   - `agent_runs` / `agent_steps` 表
   - 章节流水线：策划 → 起草 → 审稿 → 修订 → 记忆归档
   - 可暂停 / 继续 / 重试 / 查看每步输出
   - 需要 SSE 或轮询进度，不能依赖单个长 HTTP 请求

2. **模型路由**
   - 正文：deepseek-v4.1-flash
   - 审稿 / 体检：更稳的推理模型或非推理模型
   - 在设置页增加「审稿模型」或角色路由配置
   - 记录 token / 费用

3. **全书评测**
   - 固定测试项目
   - 量化：矛盾数、重复率、伏笔回收率、每章耗时/成本
   - 用于 prompt 迭代，而不是凭感觉调

## 九、验证与运行注意

- 构建：`npm run build`
- 类型：`npm run typecheck`
- OpenCode Go 接入已用真实模型验证
- 全书体检 / 章节审稿 / 提取 / 提交 / 批注转换均已实测
- 全书体检较慢（1–3 分钟），使用 16384 max tokens
- 不要把项目公开部署：API 路由无鉴权，Key 明文存在本机 SQLite

## 十、如果新开对话

对新的 AI 助手说：

> 读取 `docs/PROJECT_STATE.md`、`README.md` 和 `git log`，从路线图的第 X 项继续。
> 不要删除 `data/`，不要修改已有作品数据。先跑 `npm run typecheck`。

即可继续，不需要依赖旧对话的上下文。
