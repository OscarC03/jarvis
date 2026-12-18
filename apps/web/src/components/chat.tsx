"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { Hud, type HudState } from "@/components/hud";
import { NEURAL_VOICES, useSpeechSynthesis } from "@/hooks/use-speech-synthesis";
import { useVoiceInput } from "@/hooks/use-voice-input";

type Message = { role: "user" | "assistant"; content: string };

const SPEAK_KEY = "jarvis.speak";
const WAKE_KEY = "jarvis.wake";

export function Chat() {
  const [messages, setMessages] = useState<Message[]>([]);
  const [conversationId, setConversationId] = useState<string>();
  const [input, setInput] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string>();
  const [speakReplies, setSpeakReplies] = useState(true);
  const [showSettings, setShowSettings] = useState(false);
  const listRef = useRef<HTMLOListElement>(null);

  const tts = useSpeechSynthesis();
  const { speak, cancel: cancelSpeech, prime: primeAudio } = tts;
  const pendingRef = useRef(false);

  const send = useCallback(
    async (raw: string, viaVoice: boolean) => {
      const text = raw.trim();
      if (!text || pendingRef.current) return;

      cancelSpeech();
      setError(undefined);
      pendingRef.current = true;
      setPending(true);
      setMessages((prev) => [...prev, { role: "user", content: text }]);

      try {
        const res = await fetch("/api/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ conversationId, message: text, voice: viaVoice }),
          // Allineato a maxDuration della route: oltre, meglio un errore chiaro che un "failed to fetch".
          signal: AbortSignal.timeout(115_000),
        });
        const data = (await res.json()) as { conversationId?: string; reply?: string; error?: string };
        if (data.conversationId) setConversationId(data.conversationId);
        if (!res.ok) throw new Error(data.error ?? `Errore ${res.status}`);
        const reply = data.reply ?? "";
        setMessages((prev) => [...prev, { role: "assistant", content: reply }]);
        if (speakReplies) void speak(reply);
      } catch (err) {
        setError(
          err instanceof DOMException && err.name === "TimeoutError"
            ? "Jarvis ci sta mettendo troppo a rispondere. Riprova tra poco."
            : err instanceof Error
              ? err.message
              : "Errore sconosciuto",
        );
      } finally {
        pendingRef.current = false;
        setPending(false);
      }
    },
    [cancelSpeech, conversationId, speak, speakReplies],
  );

  const voice = useVoiceInput({
    onCommand: (text) => void send(text, true),
    paused: pending || tts.preparing || tts.speaking,
  });
  const { setWakeEnabled } = voice;

  // Preferenze salvate nel browser.
  useEffect(() => {
    // Lettura di localStorage, disponibile solo dopo il mount.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setSpeakReplies(localStorage.getItem(SPEAK_KEY) !== "0");
    if (localStorage.getItem(WAKE_KEY) === "1") setWakeEnabled(true);
  }, [setWakeEnabled]);

  useEffect(() => {
    listRef.current?.lastElementChild?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages, pending]);

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const text = input;
    setInput("");
    primeAudio();
    void send(text, false);
  }

  function toggleSpeak(enabled: boolean) {
    localStorage.setItem(SPEAK_KEY, enabled ? "1" : "0");
    setSpeakReplies(enabled);
    if (!enabled) cancelSpeech();
  }

  function toggleWake(enabled: boolean) {
    primeAudio();
    localStorage.setItem(WAKE_KEY, enabled ? "1" : "0");
    setWakeEnabled(enabled);
  }

  const hudState: HudState = tts.speaking
    ? "speaking"
    : pending || tts.preparing
      ? "thinking"
      : voice.armed
        ? "armed"
        : voice.listening === "push"
          ? "listening"
          : voice.listening === "wake"
            ? "standby"
            : "idle";

  function onHudClick() {
    primeAudio();
    if (tts.speaking || tts.preparing) return cancelSpeech();
    if (voice.supported && !pending) voice.togglePushToTalk();
  }

  const hudTitle = tts.speaking || tts.preparing
    ? "Interrompi"
    : voice.supported
      ? "Parla con Jarvis"
      : "Il riconoscimento vocale non è supportato da questo browser";

  return (
    <div className="flex w-full max-w-3xl flex-1 flex-col gap-4">
      <section className="flex flex-col items-center gap-2 pt-2">
        <Hud state={hudState} wordTick={tts.wordTick} onClick={onHudClick} title={hudTitle} />
        <p className="min-h-6 text-center text-sm text-cyan-200/80 italic">{voice.interim}</p>
        <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-xs text-neutral-400">
          {voice.supported ? (
            <label className="flex cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                checked={voice.wakeEnabled}
                onChange={(e) => toggleWake(e.target.checked)}
                className="accent-cyan-400"
              />
              Sempre in ascolto (“Jarvis”)
            </label>
          ) : (
            <span>Per parlare con Jarvis usi Chrome, Edge o Safari.</span>
          )}
          <label className="flex cursor-pointer items-center gap-2">
            <input
              type="checkbox"
              checked={speakReplies}
              onChange={(e) => toggleSpeak(e.target.checked)}
              className="accent-cyan-400"
            />
            Risposte a voce
          </label>
          <button type="button" onClick={() => setShowSettings((v) => !v)} className="underline hover:text-neutral-200">
            Voce
          </button>
        </div>
        {showSettings && (
          <div className="flex flex-wrap items-center justify-center gap-2 text-xs text-neutral-400">
            <select
              value={tts.engine === "jarvis" ? `jarvis:${tts.neuralVoice}` : `browser:${tts.voice?.voiceURI ?? ""}`}
              onChange={(e) => {
                const [kind, ...rest] = e.target.value.split(":");
                const id = rest.join(":");
                if (kind === "jarvis") {
                  tts.setEngine("jarvis");
                  tts.setNeuralVoice(id);
                } else {
                  tts.setEngine("browser");
                  if (id) tts.setVoiceURI(id);
                }
              }}
              className="max-w-80 rounded border border-neutral-700 bg-neutral-900 px-2 py-1 text-neutral-200"
            >
              <optgroup label="Voce di Jarvis (Gemini)">
                {NEURAL_VOICES.map((v) => (
                  <option key={v.id} value={`jarvis:${v.id}`}>
                    {v.label}
                  </option>
                ))}
              </optgroup>
              {tts.voices.length > 0 && (
                <optgroup label="Voci del browser">
                  {tts.voices.map((v) => (
                    <option key={v.voiceURI} value={`browser:${v.voiceURI}`}>
                      {v.name} ({v.lang})
                    </option>
                  ))}
                </optgroup>
              )}
            </select>
            {tts.engine === "jarvis" && (
              <label className="flex cursor-pointer items-center gap-1">
                <input
                  type="checkbox"
                  checked={tts.effects}
                  onChange={(e) => tts.setEffects(e.target.checked)}
                  className="accent-cyan-400"
                />
                Effetto IA
              </label>
            )}
            <button
              type="button"
              onClick={() => {
                primeAudio();
                void speak("Buongiorno, signore. Tutti i sistemi sono operativi e il caffè, temo, è ancora a suo carico.");
              }}
              className="rounded border border-neutral-700 px-2 py-1 hover:border-cyan-400"
            >
              Prova
            </button>
          </div>
        )}
        {tts.engine === "jarvis" && tts.fallbackReason && (
          <p className="text-xs text-amber-400/80">Uso la voce del browser: {tts.fallbackReason}.</p>
        )}
        {voice.error && <p className="text-xs text-red-400">{voice.error}</p>}
      </section>

      <ol ref={listRef} className="flex flex-1 flex-col gap-3 overflow-y-auto">
        {messages.length === 0 && (
          <li className="text-center text-neutral-500">
            Buongiorno. Come posso esserle utile?
            {voice.supported && " Tocchi il reattore per parlarmi."}
          </li>
        )}
        {messages.map((m, i) => (
          <li
            key={i}
            className={
              m.role === "user"
                ? "self-end rounded-lg bg-cyan-500/15 px-3 py-2"
                : "self-start whitespace-pre-wrap rounded-lg border border-cyan-500/20 bg-neutral-900 px-3 py-2"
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
        {voice.supported && (
          <button
            type="button"
            onClick={() => {
              cancelSpeech();
              primeAudio();
              voice.togglePushToTalk();
            }}
            disabled={pending}
            aria-pressed={voice.listening === "push"}
            title="Parla (push-to-talk)"
            className={`rounded-md border px-3 py-2 disabled:opacity-50 ${
              voice.listening === "push"
                ? "border-cyan-300 bg-cyan-400/20 text-cyan-200"
                : "border-neutral-700 text-neutral-300 hover:border-cyan-400"
            }`}
          >
            <MicIcon />
          </button>
        )}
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

function MicIcon() {
  return (
    <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
      <rect x="9" y="3" width="6" height="11" rx="3" />
      <path d="M5 11a7 7 0 0 0 14 0M12 18v3" strokeLinecap="round" />
    </svg>
  );
}
