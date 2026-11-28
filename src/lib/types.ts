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
  status: ChapterStatus;
  sort_order: number;
  word_count: number;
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
  temperature: 0.85,
  maxTokens: 8192,
};
