import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { chatCompletion, type ChatMessage } from "@/lib/jarvis";
import { systemMessages } from "@/lib/persona";

const HISTORY_LIMIT = 30;

// Il modello può impiegare qualche decina di secondi: margine oltre il default della funzione.
export const maxDuration = 120;

type Body = { conversationId?: string; message?: string; voice?: boolean };

export async function POST(request: NextRequest) {
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  if (!claims?.claims) {
    return NextResponse.json({ error: "Non autenticato" }, { status: 401 });
  }

  const body = (await request.json().catch(() => ({}))) as Body;
  const text = body.message?.trim();
  if (!text) {
    return NextResponse.json({ error: "Messaggio vuoto" }, { status: 400 });
  }

  // Conversazione: riusa quella indicata o ne crea una nuova (RLS garantisce l'ownership).
  let conversationId = body.conversationId;
  if (!conversationId) {
    const { data, error } = await supabase
      .from("conversations")
      .insert({ title: text.slice(0, 80) })
      .select("id")
      .single();
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    conversationId = data.id;
  }

  const { error: insertError } = await supabase
    .from("messages")
    .insert({ conversation_id: conversationId, role: "user", content: text });
  if (insertError) return NextResponse.json({ error: insertError.message }, { status: 500 });

  const { data: history, error: historyError } = await supabase
    .from("messages")
    .select("role, content")
    .eq("conversation_id", conversationId)
    .order("created_at", { ascending: false })
    .limit(HISTORY_LIMIT);
  if (historyError) return NextResponse.json({ error: historyError.message }, { status: 500 });

  let reply: Awaited<ReturnType<typeof chatCompletion>>;
  try {
    reply = await chatCompletion(
      [...systemMessages({ voice: body.voice === true }), ...(history.reverse() satisfies ChatMessage[])],
      request.signal,
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : "Errore sconosciuto";
    return NextResponse.json({ error: message, conversationId }, { status: 502 });
  }

  await supabase.from("messages").insert({
    conversation_id: conversationId,
    role: "assistant",
    content: reply.content,
    model: reply.model,
  });
  await supabase.from("conversations").update({}).eq("id", conversationId);

  return NextResponse.json({ conversationId, reply: reply.content });
}
