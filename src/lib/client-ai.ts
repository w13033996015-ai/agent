export type AIMessage = {
  role: "user" | "assistant";
  content: string;
};

export type AIStreamBody = {
  task:
    | "write"
    | "continue"
    | "polish"
    | "summary"
    | "chat"
    | "book_chat"
    | "revision_chat"
    | "custom";
  projectId: string;
  chapterId?: string;
  revisionId?: string;
  content?: string;
  instruction?: string;
  history?: AIMessage[];
};

export async function streamAI(
  body: AIStreamBody,
  options: {
    signal?: AbortSignal;
    onChunk?: (chunk: string, full: string) => void;
  } = {}
): Promise<string> {
  const res = await fetch("/api/ai", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: options.signal,
  });

  if (!res.ok) {
    let message = "生成失败，请稍后重试。";
    try {
      const data = await res.json();
      if (data?.error) message = data.error;
    } catch {
      // ignore
    }
    throw new Error(message);
  }

  if (!res.body) throw new Error("模型没有返回内容。");

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let full = "";

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    const chunk = decoder.decode(value, { stream: true });
    if (!chunk) continue;
    full += chunk;
    options.onChunk?.(chunk, full);
  }

  return full;
}

export async function completeAI(
  body: AIStreamBody,
  signal?: AbortSignal
): Promise<string> {
  return streamAI(body, { signal });
}
