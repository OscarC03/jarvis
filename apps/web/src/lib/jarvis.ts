import "server-only";
import { jarvisEnv } from "@/lib/env";

export type ChatMessage = { role: "system" | "user" | "assistant" | "tool"; content: string };

type CompletionResponse = {
  model?: string;
  choices?: { message?: { content?: string | null } }[];
};

/**
 * Chiama il server OpenJarvis (`jarvis serve`), che espone un endpoint compatibile OpenAI.
 * Il server gira fuori da Vercel (in locale o su una macchina con Ollama) e richiede
 * `Authorization: Bearer <OPENJARVIS_API_KEY>`.
 */
export async function chatCompletion(messages: ChatMessage[], signal?: AbortSignal) {
  const res = await fetch(`${jarvisEnv.apiUrl()}/v1/chat/completions`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${jarvisEnv.apiKey()}`,
    },
    body: JSON.stringify({ model: jarvisEnv.model(), messages, stream: false }),
    signal,
  });

  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    throw new Error(`OpenJarvis ha risposto ${res.status}: ${detail.slice(0, 500)}`);
  }

  const data = (await res.json()) as CompletionResponse;
  return {
    content: data.choices?.[0]?.message?.content ?? "",
    model: data.model ?? null,
  };
}
