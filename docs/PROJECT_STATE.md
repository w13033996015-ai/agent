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
- `v2.0`：正史库、连续性审稿、全书体检、批量归档、影响分析
- `v2.1`：后台总导演、任务队列、角色模型路由、审稿 thinking 开关与 token / 费用记录
- `v2.2`：评测实验、双模型对比、重复率指标、人工评分、用量与成本面板
- `v2.3`：多章固定评测集、聚合对比、伏笔触达指标、提示词版本汇总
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

### 8. 总导演（后台任务）

入口：作品页「导演」页签。

- 两种模式：完整导演（策划 → 写作 → 审稿 → 批注）、只审稿（审稿 → 批注）
- 任务写入 `agent_runs` / `agent_steps`，由本地 Node 进程内的单并发 worker 顺序执行
- 可暂停、继续、取消、从任一步重跑；关闭页面后任务仍在运行
- 服务重启时，运行中的任务会转为暂停，可手动继续
- 正文只在空章或勾选「覆盖现有草稿」时写入；重写前自动保存历史快照
- 审稿问题自动转成修订批注；只生成批注，不自动改正文、不自动写入正史
- 每一步保存输出、模型、耗时、prompt / completion tokens
- 同一章节同时只允许一个排队 / 执行 / 暂停中的任务

### 9. 安全

- 作品删除为软删除，进入「回收站」
- 可恢复；永久删除需二次确认
- 正文 AI 替换前自动快照
- 导演重写正文前自动快照
- 正文发生实质修改后，`canon_at` 自动失效，需要重新沉淀正史
- 发生过一次误删，通过 SQLite WAL 恢复；恢复备份保留在 `data/backups/`

### 10. 评测与成本

入口：作品页「评测」页签。

- 支持两种范围：
  - 单章实验：快速比较同一章的多个方案
  - 多章评测集：固定 1–8 章，每章按同一组方案各跑一遍
- 每个方案可单独设置写作模型、审稿模型、写作 + 审稿 thinking
- 后台依次执行：恢复基线 → 策划 → 写作 → 审稿 → 收集指标
- 指标：字数、审稿问题数（高/中/提示）、重复句比例、重复 4-gram 比例、伏笔触达、token、估算费用、耗时
- 伏笔触达：当前未回收剧情线名称在生成正文中的命中比例（启发式）
- 多章评测集提供按方案聚合：完成章节数、问题/千字、高严重度、重复率、伏笔触达、总 token、总费用、平均耗时、平均评分
- 提示词版本对比：按实验填写的版本号汇总问题/千字、重复率、伏笔触达、费用与评分
- 支持人工评分：整体 / 连续性 / 文笔 / 伏笔（1–5 分）与备注
- 可重跑单个方案、重跑整个评测集，或把某个方案正文应用到章节（应用前自动快照）
- 每个方案结束后自动恢复实验前正文；实验记录保留生成文本
- 用量面板按任务和模型汇总本书调用次数、token 与估算费用
- 评测默认关闭写作 / 审稿 thinking：实测 GLM 在策划阶段会把 8k 输出预算全部用于推理，关闭后稳定完成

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

- 总导演 / 策划：制定本章场景节拍
- 写作：按大纲、正史与导演计划写正文
- 连续性审稿
- 修订建议 / 修订批注整理
- 记忆管理员
- 全书体检

所有角色共享同一份正史和用户确认门。

### 后台任务模型

- 一个本地 Node 进程内只有一个 worker，按创建时间顺序执行 `agent_runs`
- 步骤状态持久化在 SQLite，页面只负责轮询展示，不承担执行
- 重启恢复：`running` 步骤回到 `pending`，任务回到 `paused`
- 重跑某一步时，重置该步及其后续步骤；重新执行「整理修订批注」会先删除该任务上次生成的批注
- 没有引入外部队列或 Redis，保持本地单机、零额外依赖

### 评测流水线

- 评测本质上是带固定基线的导演流水线：`restore → plan → write → review → collect`
- `eval_experiments` 保存基线正文、状态与 `canon_at`
- `eval_variants` 保存方案配置、生成正文、指标、人工评分
- `eval_batches` 保存多章评测集的章节列表与方案配置，`eval_experiments.batch_id` 关联单章实验
- 每个方案开始前恢复基线，结束后再次恢复，章节不会留下测试稿
- 评测生成文本只保存在实验记录中；需要采用时手动应用
- 聚合层 `eval-aggregate.ts` 按方案标签和提示词版本汇总，不直接改数据库
- 评测 run 不出现在「导演」页，避免与作者自己的任务混在一起

### 模型路由

- 写作模型：正文生成、导演策划、修订建议
- 审稿模型：连续性审稿、全书体检、正史提取、影响分析、导演审稿
- 审稿模型在设置页可选；留空时沿用写作模型
- OpenCode Go 审稿默认关闭 thinking；设置页可开启深度思考
- 每次 AI 调用把 token、耗时与网关返回的估算费用写入 `ai_usage`；导演步骤另外单独保存
- 导演页顶部显示本书累计调用次数、token 与估算费用

### 模型行为注意

OpenCode Go 的 `deepseek-v4.1-flash` 在复杂任务上会产生大量内部推理（`reasoning_content`）。
实测发现：连续性审稿在 8192 和 16384 输出预算下都可能被推理内容全部占满，`finish_reason: length` 且正文为空。处理方式：

- 审稿类调用默认发送 `thinking: { type: "disabled" }`（仅 OpenCode Go）
- 关闭 thinking 后，同一章审稿约 3–6 秒返回，输出预算只用于 JSON 正文
- 设置页可勾选「允许审稿模型深度思考」恢复推理，用于需要更深分析的章节
- 全书体检 / 审稿 / 提取 / 影响分析使用 16384 输出预算
- `src/lib/ai.ts` 会在空响应时记录 finish_reason / 是否有 reasoning
- 已增加可选的「审稿模型」配置；审稿类任务可改用非推理或更稳的模型

## 五、数据表

核心：

- `projects`（含 `deleted_at` 软删除）
- `entries` / `characters`
- `volumes` / `chapters`（含 `recap`、`canon_at`）
- `chapter_versions`
- `app_settings`

v1.2 / v2：

- `revisions` / `revision_messages`（`revisions.agent_run_id` 标记导演生成的批注）
- `canon_facts`
- `character_states`
- `plot_threads`
- `timeline_events`
- `book_audits`
- `agent_runs` / `agent_steps`（后台导演任务与步骤，含 token / cost）
- `ai_usage`（每次模型调用的 token、耗时与估算费用）
- `eval_experiments` / `eval_variants`（评测基线、方案配置、生成文本、指标、人工评分）
- `eval_batches`（多章评测集、章节列表、方案配置）
迁移策略：`src/lib/db.ts` 的 `initDb` 用 `CREATE TABLE IF NOT EXISTS` + `PRAGMA table_info` 做轻量迁移。

## 六、主要文件

```
src/lib/db.ts            SQLite schema / 查询 / 迁移
src/lib/prompts.ts       所有上下文与 Agent 提示词
src/lib/ai.ts            模型调用 / 流式 / JSON 解析 / token usage / Go headers
src/lib/agent-runner.ts  后台 worker、导演流水线、步骤执行
src/lib/agent-pipeline.ts 导演步骤定义、分类映射、正文清洗
src/lib/continuity.ts    连续性审稿结果标准化
src/lib/eval-metrics.ts  评测指标（重复句 / 4-gram / 伏笔触达 / 问题统计）
src/lib/eval-aggregate.ts 多章评测与提示词版本汇总
src/lib/client-ai.ts     浏览器端流式请求
src/app/api/              所有 REST 路由
src/components/editor/   章节编辑器 / AI 面板 / 修订 / 审稿
src/components/workspace/工作区 / 正史 / 导演 / 评测 / 大纲 / 全书体检
```

关键接口：

- `GET|POST /api/projects/[id]/runs`（导演任务列表 / 启动）
- `GET|PATCH|DELETE /api/runs/[id]`（详情 / 暂停·继续·取消·重跑 / 删除记录）
- `GET|POST /api/projects/[id]/eval`（评测列表与用量 / 创建单章实验）
- `GET|DELETE /api/eval/experiments/[id]`（实验详情 / 删除）
- `POST /api/projects/[id]/eval/batches`（创建多章评测集）
- `GET|DELETE /api/eval/batches/[id]`（评测集详情 / 删除）
- `POST /api/eval/batches/[id]/rerun`（重跑整个评测集）
- `PATCH /api/eval/variants/[id]`（人工评分与备注）
- `POST /api/eval/variants/[id]/rerun|apply`（重跑 / 应用到章节）
- `POST /api/chapters/[id]/canon/extract`
- `POST /api/chapters/[id]/canon/commit`
- `POST /api/chapters/[id]/continuity`
- `POST /api/chapters/[id]/impact`
- `POST /api/projects/[id]/audit`（GET 读最近报告）
- `GET /api/projects/[id]/canon`
- `POST /api/projects/[id]/canon/facts|threads`
- `PATCH /api/canon/facts|threads|states/[id]`

## 七、当前数据状态

- 书架：1 部主作品《风神没有回答》，12 章，8,279 字
- 回收站：1 个误建的同名空作品
- 主作品正史库：空（尚未归档）
- 最近一次全书体检报告已保存（基于大纲，未归档正史）
- 评测实验：0 个
- 评测集：0 个
- 测试临时作品均已清理

## 八、下一步路线

1. **评测体系继续增强**
   - 提示词正文级 diff 与并排阅读
   - 更多自动指标：人物知识越界、伏笔回收确认、跨章重复段落
   - 评分与指标趋势图、跨作品对比
   - 固定评测集模板（开篇 / 对话 / 动作 / 转折 / 收尾）

2. **导演流水线增强（按需）**
   - 卷级批量导演
   - 导演完成后生成「待确认的正史归档预览」
   - 审稿问题自动生成「建议替换」草稿，但仍由作者确认
   - 任务通知与失败重试策略

## 九、验证与运行注意

- 构建：`npm run build`
- 类型：`npm run typecheck`
- OpenCode Go 接入已用真实模型验证
- 全书体检 / 章节审稿 / 提取 / 提交 / 批注转换均已实测
- 导演「只审稿」与「完整导演」均已用真实模型实测：后台执行、暂停 / 继续、步骤输出、token / 费用记录、审稿转批注均正常
- 审稿关闭 thinking 后实测约 3–6 秒完成；未关闭时曾出现 16384 推理 token 占满、正文为空
- 全书体检较慢（1–3 分钟），使用 16384 max tokens；开启 thinking 时更慢
- 导演单章完整流程约 40–90 秒，取决于模型与章节长度
- 评测已用真实模型实测：Flash 与 GLM 双方案完成、指标与费用记录、人工评分、重跑、应用到章节、删除实验、结束后恢复基线均正常
- 多章评测集已实测：2 章 × 1 方案完成，聚合指标、伏笔触达、提示词版本汇总、重跑 / 取消 / 删除与逐章基线恢复均正常
- 评测实测中，GLM 在策划阶段开启 thinking 会耗尽 8192 输出预算；评测默认关闭写作/审稿 thinking 后稳定完成
- 修复作品页「X 分钟前更新」服务端 / 客户端相对时间不一致导致的 hydration mismatch 与整页刷新循环
- 正文修改后 `canon_at` 自动清空已实测
- 不要把项目公开部署：API 路由无鉴权，Key 明文存在本机 SQLite

## 十、如果新开对话

对新的 AI 助手说：

> 读取 `docs/PROJECT_STATE.md`、`README.md` 和 `git log`，从路线图的第 X 项继续。
> 不要删除 `data/`，不要修改已有作品数据。先跑 `npm run typecheck`。

即可继续，不需要依赖旧对话的上下文。
