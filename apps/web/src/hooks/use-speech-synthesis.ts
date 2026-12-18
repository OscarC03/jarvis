"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { NeuralPlayer } from "@/lib/voice/neural-player";
import { pickDefaultVoice, splitSentences, toSpeakableText } from "@/lib/voice/synthesis";

const BROWSER_VOICE_KEY = "jarvis.voice";
const ENGINE_KEY = "jarvis.engine";
const NEURAL_VOICE_KEY = "jarvis.neuralVoice";
const EFFECTS_KEY = "jarvis.effects";

export type SpeechEngine = "jarvis" | "browser";

/** Voci Gemini dal timbro maschile; la prima è il default. */
export const NEURAL_VOICES = [
  { id: "Charon", label: "Charon (informativa)" },
  { id: "Iapetus", label: "Iapetus (chiara)" },
  { id: "Algieba", label: "Algieba (morbida)" },
  { id: "Sadaltager", label: "Sadaltager (colta)" },
  { id: "Rasalgethi", label: "Rasalgethi (autorevole)" },
  { id: "Schedar", label: "Schedar (pacata)" },
  { id: "Orus", label: "Orus (decisa)" },
] as const;

/** Dopo un 429 (quota gratuita esaurita) si usa la voce del browser per un po'. */
const QUOTA_COOLDOWN_MS = 60_000;

export function useSpeechSynthesis() {
  const [supported, setSupported] = useState(false);
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [voiceURI, setVoiceURIState] = useState<string | null>(null);
  const [engine, setEngineState] = useState<SpeechEngine>("jarvis");
  const [neuralVoice, setNeuralVoiceState] = useState<string>(NEURAL_VOICES[0].id);
  const [effects, setEffectsState] = useState(true);
  /** La voce neurale si sta generando (l'HUD resta su "elaborazione"). */
  const [preparing, setPreparing] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  /** Motivo per cui si sta usando la voce del browser al posto di quella di Jarvis. */
  const [fallbackReason, setFallbackReason] = useState<string>();
  /** Si incrementa a ogni sillaba/parola: l'HUD lo usa per pulsare a tempo. */
  const [wordTick, setWordTick] = useState(0);

  // Chrome a volte non emette `end` se l'utterance viene raccolta dal GC: le teniamo in vita qui.
  const queueRef = useRef<SpeechSynthesisUtterance[]>([]);
  const playerRef = useRef<NeuralPlayer | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const neuralOffUntil = useRef(0);
  const runRef = useRef(0);

  useEffect(() => {
    playerRef.current = new NeuralPlayer();
    const engineSaved = localStorage.getItem(ENGINE_KEY);
    // Inizializzazione da API del browser e localStorage, disponibili solo dopo il mount.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (engineSaved === "browser" || engineSaved === "jarvis") setEngineState(engineSaved);
    setNeuralVoiceState(localStorage.getItem(NEURAL_VOICE_KEY) ?? NEURAL_VOICES[0].id);
    setEffectsState(localStorage.getItem(EFFECTS_KEY) !== "0");
    setVoiceURIState(localStorage.getItem(BROWSER_VOICE_KEY));

    if (!("speechSynthesis" in window)) return () => playerRef.current?.stop();
    const synth = window.speechSynthesis;
    const load = () => setVoices(synth.getVoices());
    setSupported(true);
    load();
    synth.addEventListener("voiceschanged", load);
    return () => {
      synth.removeEventListener("voiceschanged", load);
      synth.cancel();
      playerRef.current?.stop();
    };
  }, []);

  const voice = voices.find((v) => v.voiceURI === voiceURI) ?? pickDefaultVoice(voices);

  const setVoiceURI = useCallback((uri: string) => {
    localStorage.setItem(BROWSER_VOICE_KEY, uri);
    setVoiceURIState(uri);
  }, []);
  const setEngine = useCallback((value: SpeechEngine) => {
    localStorage.setItem(ENGINE_KEY, value);
    setEngineState(value);
    setFallbackReason(undefined);
    neuralOffUntil.current = 0;
  }, []);
  const setNeuralVoice = useCallback((value: string) => {
    localStorage.setItem(NEURAL_VOICE_KEY, value);
    setNeuralVoiceState(value);
  }, []);
  const setEffects = useCallback((value: boolean) => {
    localStorage.setItem(EFFECTS_KEY, value ? "1" : "0");
    setEffectsState(value);
  }, []);

  /** Da chiamare in un gesto dell'utente (clic, invio): sblocca la riproduzione audio. */
  const prime = useCallback(() => playerRef.current?.prime(), []);

  const cancel = useCallback(() => {
    runRef.current++;
    abortRef.current?.abort();
    abortRef.current = null;
    playerRef.current?.stop();
    if ("speechSynthesis" in window) {
      queueRef.current = [];
      window.speechSynthesis.cancel();
    }
    setPreparing(false);
    setSpeaking(false);
  }, []);

  const speakWithBrowser = useCallback(
    (text: string, run: number) => {
      if (!("speechSynthesis" in window) || run !== runRef.current) return;
      const synth = window.speechSynthesis;
      synth.cancel();
      const chunks = splitSentences(text);
      if (chunks.length === 0) return;

      const utterances = chunks.map((chunk, i) => {
        const u = new SpeechSynthesisUtterance(chunk);
        if (voice) {
          u.voice = voice;
          u.lang = voice.lang;
        } else {
          u.lang = "it-IT";
        }
        // Tono leggermente più basso e cadenza misurata: più maggiordomo, meno navigatore.
        u.pitch = 0.9;
        u.rate = 1.02;
        u.onboundary = (e) => {
          if (e.name === "word") setWordTick((t) => t + 1);
        };
        const done = () => {
          if (i === chunks.length - 1 && queueRef.current === utterances) {
            queueRef.current = [];
            setSpeaking(false);
          }
        };
        u.onend = done;
        u.onerror = done;
        return u;
      });

      queueRef.current = utterances;
      setSpeaking(true);
      utterances.forEach((u) => synth.speak(u));
    },
    [voice],
  );

  const speakWithJarvis = useCallback(
    async (text: string, run: number, voiceId: string) => {
      const controller = new AbortController();
      abortRef.current = controller;
      setPreparing(true);
      try {
        const res = await fetch("/api/tts", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ text, voice: voiceId }),
          signal: controller.signal,
        });
        if (!res.ok) {
          if (res.status === 429) {
            neuralOffUntil.current = Date.now() + QUOTA_COOLDOWN_MS;
            throw new Error("quota gratuita di Gemini esaurita per il momento");
          }
          if (res.status === 501) neuralOffUntil.current = Number.POSITIVE_INFINITY;
          throw new Error(`voce di Jarvis non disponibile (${res.status})`);
        }
        const wav = await res.arrayBuffer();
        if (run !== runRef.current) return true;
        setPreparing(false);
        setSpeaking(true);
        setFallbackReason(undefined);
        await playerRef.current!.play(wav, { effects, onPulse: () => setWordTick((t) => t + 1) });
        if (run === runRef.current) setSpeaking(false);
        return true;
      } catch (err) {
        if (run !== runRef.current) return true;
        setFallbackReason(err instanceof Error ? err.message : String(err));
        setSpeaking(false);
        return false;
      } finally {
        if (abortRef.current === controller) abortRef.current = null;
        if (run === runRef.current) setPreparing(false);
      }
    },
    [effects],
  );

  const speak = useCallback(
    async (markdown: string) => {
      cancel();
      const run = runRef.current;
      const text = toSpeakableText(markdown);
      if (!text) return;
      if (engine === "jarvis" && Date.now() >= neuralOffUntil.current) {
        if (await speakWithJarvis(text, run, neuralVoice)) return;
      }
      speakWithBrowser(text, run);
    },
    [cancel, engine, neuralVoice, speakWithBrowser, speakWithJarvis],
  );

  return {
    supported,
    voices,
    voice,
    setVoiceURI,
    engine,
    setEngine,
    neuralVoice,
    setNeuralVoice,
    effects,
    setEffects,
    fallbackReason,
    prime,
    speak,
    cancel,
    preparing,
    speaking,
    wordTick,
  };
}
