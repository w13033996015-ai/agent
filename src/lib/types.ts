export type Project = {
  id: string;
  title: string;
  author: string;
  genre: string;
  style: string;
  synopsis: string;
  created_at: string;
  updated_at: string;
  deleted_at?: string | null;
};

export type ProjectStats = Project & {
  chapterCount: number;
  wordCount: number;
  doneCount: number;
};

export type Entry = {
  id: string;
  project_id: string;
  category: string;
  name: string;
  content: string;
  tags: string;
  created_at: string;
  updated_at: string;
};

export type Character = {
  id: string;
  project_id: string;
  name: string;
  role: string;
  gender: string;
  age: string;
  personality: string;
  appearance: string;
  background: string;
  relationships: string;
  arc: string;
  created_at: string;
  updated_at: string;
};

export type Volume = {
  id: string;
  project_id: string;
  title: string;
  summary: string;
  sort_order: number;
  created_at: string;
};

export type ChapterStatus = "outline" | "drafting" | "done";

export type Chapter = {
  id: string;
  project_id: string;
  volume_id: string | null;
  title: string;
  summary: string;
  content: string;
  recap: string;
  recap_stale?: number;
  status: ChapterStatus;
  sort_order: number;
  word_count: number;
  canon_at?: string | null;
  created_at: string;
  updated_at: string;
};

export type ChapterMeta = Omit<Chapter, "content">;

export type ChapterVersion = {
  id: string;
  chapter_id: string;
  content: string;
  word_count: number;
  note: string;
  created_at: string;
};

export type AIConfig = {
  provider: string;
  baseURL: string;
  apiKey: string;
  model: string;
  reviewModel: string;
  reviewThinking: boolean;
  temperature: number;
  maxTokens: number;
};

export type RevisionTarget = "content" | "outline";
export type RevisionStatus = "open" | "resolved";

export type Revision = {
  id: string;
  project_id: string;
  chapter_id: string;
  target: RevisionTarget;
  quote: string;
  note: string;
  category: string;
  status: RevisionStatus;
  start_offset: number | null;
  end_offset: number | null;
  created_at: string;
  updated_at: string;
  resolved_at: string | null;
  message_count?: number;
};

export type RevisionMessage = {
  id: string;
  revision_id: string;
  role: "user" | "assistant";
  content: string;
  created_at: string;
};

export const REVISION_CATEGORIES = [
  "情节",
  "节奏",
  "人物",
  "语言",
  "设定冲突",
  "伏笔",
  "其他",
] as const;

export const CANON_FACT_CATEGORIES = [
  "世界规则",
  "人物",
  "地点",
  "势力",
  "物品",
  "历史",
  "其他",
] as const;

export type CanonFact = {
  id: string;
  project_id: string;
  chapter_id: string | null;
  category: string;
  statement: string;
  quote: string;
  created_at: string;
  updated_at: string;
  chapter_title?: string;
};

export type CharacterState = {
  id: string;
  project_id: string;
  character_id: string;
  chapter_id: string | null;
  location: string;
  goal: string;
  knowledge: string;
  inventory: string;
  condition: string;
  relationships: string;
  updated_at: string;
  character_name?: string;
  chapter_title?: string;
};

export type ThreadStatus = "open" | "advanced" | "resolved";

export type PlotThread = {
  id: string;
  project_id: string;
  name: string;
  status: ThreadStatus;
  introduced_chapter_id: string | null;
  planned_payoff: string;
  notes: string;
  last_touched_chapter_id: string | null;
  created_at: string;
  updated_at: string;
  introduced_title?: string;
  last_touched_title?: string;
};

export type TimelineEvent = {
  id: string;
  project_id: string;
  chapter_id: string | null;
  title: string;
  description: string;
  story_time: string;
  sort_order: number;
  created_at: string;
  chapter_title?: string;
};

export type CanonBundle = {
  facts: CanonFact[];
  characterStates: CharacterState[];
  threads: PlotThread[];
  timeline: TimelineEvent[];
};

export type CanonProposal = {
  summary: string;
  facts: Array<{
    category: string;
    statement: string;
    quote: string;
  }>;
  characterStates: Array<{
    characterId: string;
    characterName: string;
    location: string;
    goal: string;
    knowledge: string;
    inventory: string;
    condition: string;
    relationships: string;
  }>;
  threads: Array<{
    name: string;
    status: ThreadStatus;
    plannedPayoff: string;
    notes: string;
  }>;
  timeline: Array<{
    title: string;
    description: string;
    storyTime: string;
  }>;
};

export type ContinuityIssue = {
  severity: "blocking" | "warning" | "info";
  category: string;
  issue: string;
  evidence: string;
  suggestion: string;
  quote: string;
};

export type ContinuityResult = {
  summary: string;
  issues: ContinuityIssue[];
};

export type BookAuditIssue = {
  severity: "blocking" | "warning" | "info";
  category: string;
  issue: string;
  evidence: string;
  suggestion: string;
  chapters: string[];
};

export type BookAuditResult = {
  summary: string;
  issues: BookAuditIssue[];
};

export type ImpactDependency = {
  type: "fact" | "state" | "thread" | "timeline";
  label: string;
  detail: string;
};

export type ImpactedChapter = {
  chapter_id: string;
  title: string;
  severity: "high" | "medium" | "low";
  reason: string;
};

export type ImpactResult = {
  summary: string;
  dependencies: ImpactDependency[];
  affected: ImpactedChapter[];
};

export type AgentRunStatus =
  | "queued"
  | "running"
  | "paused"
  | "completed"
  | "failed"
  | "cancelled";

export type AgentStepStatus =
  | "pending"
  | "running"
  | "completed"
  | "failed"
  | "skipped";

export type AgentStepKey =
  | "restore"
  | "plan"
  | "write"
  | "review"
  | "collect"
  | "annotate";

export type AgentRunMode = "full" | "review" | "eval";

export type AgentRunOptions = {
  overwrite?: boolean;
  annotate?: boolean;
  evalVariantId?: string;
  model?: string;
  reviewModel?: string;
  reviewThinking?: boolean;
  writingThinking?: boolean;
};

export type AgentRun = {
  id: string;
  project_id: string;
  chapter_id: string | null;
  mode: AgentRunMode;
  status: AgentRunStatus;
  current_step: string;
  options: AgentRunOptions;
  error: string;
  created_at: string;
  started_at: string | null;
  finished_at: string | null;
  updated_at: string;
  chapter_title?: string;
};

export type AgentStep = {
  id: string;
  run_id: string;
  step_key: AgentStepKey;
  title: string;
  role: string;
  sort_order: number;
  status: AgentStepStatus;
  output: string;
  data: Record<string, unknown>;
  error: string;
  model: string;
  prompt_tokens: number;
  completion_tokens: number;
  cost: number;
  duration_ms: number;
  started_at: string | null;
  finished_at: string | null;
  created_at: string;
  updated_at: string;
};

export type AgentRunDetail = AgentRun & {
  steps: AgentStep[];
};

export type EvalMetrics = {
  wordCount: number;
  issues: number;
  blocking: number;
  warning: number;
  info: number;
  repeatedSentenceRatio: number;
  repeated4GramRatio: number;
  distinct4GramRatio: number;
  promptTokens: number;
  completionTokens: number;
  cost: number;
  durationMs: number;
  model: string;
  reviewModel: string;
  openThreads?: number;
  threadHits?: number;
  threadCoverage?: number;
};

export type EvalRatings = {
  overall?: number;
  continuity?: number;
  prose?: number;
  foreshadow?: number;
};

export type EvalVariant = {
  id: string;
  experiment_id: string;
  label: string;
  model: string;
  review_model: string;
  review_thinking: boolean;
  agent_run_id: string | null;
  generated_content: string;
  metrics: EvalMetrics | null;
  ratings: EvalRatings;
  notes: string;
  created_at: string;
  updated_at: string;
};

export type EvalVariantDetail = EvalVariant & {
  run_status: AgentRunStatus | null;
  run_current_step: string;
  run_error: string;
  steps_done: number;
  steps_total: number;
  review: ContinuityResult | null;
};

export type EvalExperiment = {
  id: string;
  project_id: string;
  batch_id: string | null;
  chapter_id: string | null;
  name: string;
  prompt_version: string;
  notes: string;
  baseline_content: string;
  baseline_status: ChapterStatus;
  baseline_canon_at: string | null;
  created_at: string;
  updated_at: string;
  chapter_title?: string;
};

export type EvalExperimentDetail = EvalExperiment & {
  baseline_words: number;
  variants: EvalVariantDetail[];
};

export type EvalVariantConfig = {
  label: string;
  model: string;
  reviewModel: string;
  reviewThinking: boolean;
};

export type EvalBatch = {
  id: string;
  project_id: string;
  name: string;
  prompt_version: string;
  notes: string;
  chapter_ids: string[];
  variant_configs: EvalVariantConfig[];
  created_at: string;
  updated_at: string;
};

export type EvalBatchDetail = EvalBatch & {
  experiments: EvalExperimentDetail[];
  aggregate: EvalVariantAggregate[];
};

export type EvalVariantAggregate = {
  label: string;
  model: string;
  review_model: string;
  review_thinking: boolean;
  chapters: number;
  completed: number;
  wordCount: number;
  issues: number;
  blocking: number;
  warning: number;
  info: number;
  avgRepeatedSentence: number;
  avgRepeated4Gram: number;
  avgThreadCoverage: number;
  promptTokens: number;
  completionTokens: number;
  cost: number;
  avgDurationMs: number;
  avgRating: number | null;
  ratingsCount: number;
};

export type PromptVersionSummary = {
  prompt_version: string;
  experiments: number;
  variants: number;
  completed: number;
  avgIssuesPer1000: number;
  avgRepeatedSentence: number;
  avgRepeated4Gram: number;
  avgThreadCoverage: number;
  totalCost: number;
  avgDurationMs: number;
  avgRating: number | null;
  ratingsCount: number;
};

export type ChangeAction = "create" | "update";

export type EntryChange = {
  action: ChangeAction;
  id?: string;
  category: string;
  name: string;
  content: string;
  tags: string;
  reason: string;
};

export type CharacterChange = {
  action: ChangeAction;
  id?: string;
  name: string;
  role: string;
  gender: string;
  age: string;
  personality: string;
  appearance: string;
  background: string;
  relationships: string;
  arc: string;
  reason: string;
};

export type VolumeChange = {
  action: ChangeAction;
  id?: string;
  title: string;
  summary: string;
  reason: string;
};

export type ChapterChange = {
  action: ChangeAction;
  id?: string;
  volume_id?: string | null;
  volumeTitle?: string;
  title: string;
  summary: string;
  reason: string;
};

export type FactChange = {
  action: "create";
  category: string;
  statement: string;
  quote: string;
  reason: string;
};

export type ThreadChange = {
  action: "create";
  name: string;
  status: ThreadStatus;
  plannedPayoff: string;
  notes: string;
  reason: string;
};

export type ProjectChangeProposal = {
  summary: string;
  entries: EntryChange[];
  characters: CharacterChange[];
  volumes: VolumeChange[];
  chapters: ChapterChange[];
  facts: FactChange[];
  threads: ThreadChange[];
};

export type UsageBreakdownRow = {
  model: string;
  kind: string;
  calls: number;
  promptTokens: number;
  completionTokens: number;
  cost: number;
  durationMs: number;
};

export type UsageSummary = {
  calls: number;
  promptTokens: number;
  completionTokens: number;
  cost: number;
  byModel: Array<{
    model: string;
    calls: number;
    tokens: number;
    cost: number;
  }>;
  byKind: Array<{
    kind: string;
    calls: number;
    tokens: number;
    cost: number;
  }>;
};

export type WorkspaceData = {
  project: Project;
  entries: Entry[];
  characters: Character[];
  volumes: Volume[];
  chapters: ChapterMeta[];
};

export const ENTRY_CATEGORIES = [
  "世界观",
  "地点",
  "势力",
  "物品",
  "规则",
  "历史",
  "其他",
] as const;

export const CHAPTER_STATUS_LABEL: Record<ChapterStatus, string> = {
  outline: "大纲",
  drafting: "草稿",
  done: "完稿",
};

export const PROVIDER_PRESETS = [
  {
    id: "deepseek",
    name: "DeepSeek",
    baseURL: "https://api.deepseek.com",
    models: ["deepseek-chat", "deepseek-reasoner"],
    hint: "推荐使用 deepseek-chat 进行小说创作，性价比高、文笔稳定。",
  },
  {
    id: "opencode-go",
    name: "OpenCode Go",
    baseURL: "https://opencode.ai/inference/go/openai/v1",
    models: [
      "deepseek-v4.1-flash",
      "deepseek-v4-pro",
      "glm-5.3",
      "kimi-k3.1-pro",
    ],
    hint: "OpenCode Go 订阅专用网关，需使用 Console 中 Go 订阅对应的 API Key；DeepSeek V4.1 Flash 需在隐私设置中将区域设为 Global。",
  },
  {
    id: "openai",
    name: "OpenAI",
    baseURL: "https://api.openai.com/v1",
    models: ["gpt-4.1", "gpt-4o"],
    hint: "使用 OpenAI 官方接口。",
  },
  {
    id: "moonshot",
    name: "Moonshot / Kimi",
    baseURL: "https://api.moonshot.cn/v1",
    models: ["kimi-k2-0905-preview", "moonshot-v1-128k"],
    hint: "月之暗面 Kimi 的 OpenAI 兼容接口。",
  },
  {
    id: "dashscope",
    name: "通义千问",
    baseURL: "https://dashscope.aliyuncs.com/compatible-mode/v1",
    models: ["qwen-plus", "qwen-max"],
    hint: "阿里云百炼的 OpenAI 兼容模式。",
  },
  {
    id: "zhipu",
    name: "智谱 GLM",
    baseURL: "https://open.bigmodel.cn/api/paas/v4",
    models: ["glm-4.5", "glm-4-plus"],
    hint: "智谱 AI 的开放平台接口。",
  },
  {
    id: "openrouter",
    name: "OpenRouter",
    baseURL: "https://openrouter.ai/api/v1",
    models: ["deepseek/deepseek-chat", "anthropic/claude-sonnet-4"],
    hint: "通过 OpenRouter 访问多家模型。",
  },
  {
    id: "custom",
    name: "自定义",
    baseURL: "",
    models: [],
    hint: "填写任意兼容 OpenAI /chat/completions 协议的服务地址。",
  },
] as const;

export const DEFAULT_AI_CONFIG: AIConfig = {
  provider: "deepseek",
  baseURL: "https://api.deepseek.com",
  apiKey: "",
  model: "deepseek-chat",
  reviewModel: "",
  reviewThinking: false,
  temperature: 0.85,
  maxTokens: 8192,
};
