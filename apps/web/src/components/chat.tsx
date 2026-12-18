"use client";

import { useState, type FormEvent } from "react";

type Message = { role: "user" | "assistant"; content: string };

export function Chat() {
  const [messages, setMessages] = useState<Message[]>([]);
  const [conversationId, setConversationId] = useState<string>();
  const [input, setInput] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string>();

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const text = input.trim();
    if (!text || pending) return;

    setInput("");
    setError(undefined);
    setPending(true);
    setMessages((prev) => [...prev, { role: "user", content: text }]);

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ conversationId, message: text }),
      });
      const data = (await res.json()) as { conversationId?: string; reply?: string; error?: string };
      if (data.conversationId) setConversationId(data.conversationId);
      if (!res.ok) throw new Error(data.error ?? `Errore ${res.status}`);
      setMessages((prev) => [...prev, { role: "assistant", content: data.reply ?? "" }]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Errore sconosciuto");
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="flex w-full max-w-3xl flex-1 flex-col gap-4">
      <ol className="flex flex-1 flex-col gap-3 overflow-y-auto">
        {messages.length === 0 && (
          <li className="text-neutral-500">Buongiorno. Come posso esserle utile?</li>
        )}
        {messages.map((m, i) => (
          <li
            key={i}
            className={
              m.role === "user"
                ? "self-end rounded-lg bg-cyan-500/15 px-3 py-2"
                : "self-start whitespace-pre-wrap rounded-lg bg-neutral-800 px-3 py-2"
            }
          >
            {m.content}
          </li>
        ))}
        {pending && <li className="self-start text-neutral-500">…</li>}
      </ol>
      {error && <p className="text-sm text-red-400">{error}</p>}
      <form onSubmit={onSubmit} className="flex gap-2">
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Scrivi a Jarvis…"
          className="flex-1 rounded-md border border-neutral-700 bg-neutral-900 px-3 py-2 outline-none focus:border-cyan-400"
        />
        <button
          type="submit"
          disabled={pending}
          className="rounded-md bg-cyan-500 px-4 py-2 font-medium text-black disabled:opacity-50"
        >
          Invia
        </button>
      </form>
    </div>
  );
}
