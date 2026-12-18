import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { jarvisEnv } from "@/lib/env";

const MAX_CHARS = 1500;

type Body = { text?: string; voice?: string };

/**
 * Voce neurale di Jarvis: inoltra il testo al server OpenJarvis (`/v1/audio/speech`,
 * servito da Gemini TTS) e restituisce un WAV. Se la quota gratuita è esaurita risponde 429
 * e il client ripiega sulla sintesi vocale del browser.
 */
export async function POST(request: NextRequest) {
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  if (!claims?.claims) {
    return NextResponse.json({ error: "Non autenticato" }, { status: 401 });
  }

  const body = (await request.json().catch(() => ({}))) as Body;
  const text = body.text?.trim().slice(0, MAX_CHARS);
  if (!text) return NextResponse.json({ error: "Testo vuoto" }, { status: 400 });

  const res = await fetch(`${jarvisEnv.apiUrl()}/v1/audio/speech`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${jarvisEnv.apiKey()}` },
    body: JSON.stringify({ input: text, voice: body.voice }),
    signal: AbortSignal.any([request.signal, AbortSignal.timeout(30_000)]),
  }).catch((err: unknown) => (err instanceof Error ? err : new Error(String(err))));

  if (res instanceof Error) {
    return NextResponse.json({ error: res.message }, { status: 504 });
  }
  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    return NextResponse.json({ error: detail.slice(0, 500) }, { status: res.status });
  }

  return new NextResponse(res.body, {
    headers: {
      "Content-Type": "audio/wav",
      "Cache-Control": "no-store",
      "X-Voice-Id": res.headers.get("X-Voice-Id") ?? "",
    },
  });
}
