"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { pickDefaultVoice, splitSentences, toSpeakableText } from "@/lib/voice/synthesis";

const VOICE_KEY = "jarvis.voice";

export function useSpeechSynthesis() {
  const [supported, setSupported] = useState(false);
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [voiceURI, setVoiceURIState] = useState<string | null>(null);
  const [speaking, setSpeaking] = useState(false);
  /** Si incrementa a ogni parola pronunciata: l'HUD lo usa per pulsare a tempo. */
  const [wordTick, setWordTick] = useState(0);
  // Chrome a volte non emette `end` se l'utterance viene raccolta dal GC: le teniamo in vita qui.
  const queueRef = useRef<SpeechSynthesisUtterance[]>([]);

  useEffect(() => {
    if (!("speechSynthesis" in window)) return;
    const synth = window.speechSynthesis;
    const load = () => setVoices(synth.getVoices());
    // Inizializzazione da API del browser, disponibile solo dopo il mount.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setSupported(true);
    setVoiceURIState(localStorage.getItem(VOICE_KEY));
    load();
    synth.addEventListener("voiceschanged", load);
    return () => {
      synth.removeEventListener("voiceschanged", load);
      synth.cancel();
    };
  }, []);

  const voice = voices.find((v) => v.voiceURI === voiceURI) ?? pickDefaultVoice(voices);

  const setVoiceURI = useCallback((uri: string) => {
    localStorage.setItem(VOICE_KEY, uri);
    setVoiceURIState(uri);
  }, []);

  const cancel = useCallback(() => {
    if (!("speechSynthesis" in window)) return;
    queueRef.current = [];
    window.speechSynthesis.cancel();
    setSpeaking(false);
  }, []);

  const speak = useCallback(
    (markdown: string) => {
      if (!("speechSynthesis" in window)) return;
      const synth = window.speechSynthesis;
      synth.cancel();
      const chunks = splitSentences(toSpeakableText(markdown));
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

  return { supported, voices, voice, setVoiceURI, speak, cancel, speaking, wordTick };
}
