"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { getRecognitionCtor, matchWakeWord, type Recognition } from "@/lib/voice/recognition";
import { playChime } from "@/lib/voice/synthesis";

const LANG = "it-IT";
/** Dopo "Jarvis" da solo, quanto tempo si aspetta il comando. */
const ARMED_TIMEOUT_MS = 8000;

type Options = {
  /** Chiamata con il testo del comando riconosciuto. */
  onCommand: (text: string) => void;
  /** Mentre Jarvis pensa o parla l'ascolto continuo si sospende, così non sente sé stesso. */
  paused: boolean;
};

type Session = { rec: Recognition; kind: "push" | "wake" };

/**
 * Ingresso vocale con due modalità:
 * - push-to-talk: una frase, poi il riconoscimento si chiude da solo;
 * - ascolto continuo: resta in attesa della parola "Jarvis" finché la pagina è aperta.
 */
export function useVoiceInput({ onCommand, paused }: Options) {
  const [supported, setSupported] = useState(false);
  const [listening, setListening] = useState<Session["kind"] | null>(null);
  const [wakeEnabled, setWakeEnabledState] = useState(false);
  const [armed, setArmed] = useState(false);
  const [interim, setInterim] = useState("");
  const [error, setError] = useState<string>();

  const sessionRef = useRef<Session | null>(null);
  const wakeRef = useRef(false);
  const pausedRef = useRef(paused);
  const armedRef = useRef(false);
  const armedTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const restartTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const onCommandRef = useRef(onCommand);

  useEffect(() => {
    onCommandRef.current = onCommand;
  }, [onCommand]);

  useEffect(() => {
    // Rilevamento del supporto possibile solo nel browser, dopo il mount.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setSupported(getRecognitionCtor() !== undefined);
  }, []);

  const disarm = useCallback(() => {
    armedRef.current = false;
    clearTimeout(armedTimer.current);
    setArmed(false);
  }, []);

  const stopSession = useCallback(() => {
    const session = sessionRef.current;
    sessionRef.current = null;
    session?.rec.abort();
    setListening(null);
    setInterim("");
  }, []);

  const startSessionRef = useRef<(kind: Session["kind"]) => void>(() => {});

  const scheduleWake = useCallback(() => {
    clearTimeout(restartTimer.current);
    restartTimer.current = setTimeout(() => {
      if (wakeRef.current && !pausedRef.current && !sessionRef.current) startSessionRef.current("wake");
    }, 300);
  }, []);

  const emit = useCallback(
    (text: string) => {
      const command = text.trim();
      disarm();
      setInterim("");
      if (command) onCommandRef.current(command);
    },
    [disarm],
  );

  const startSession = useCallback(
    (kind: Session["kind"]) => {
      const Ctor = getRecognitionCtor();
      if (!Ctor) return;
      stopSession();
      setError(undefined);

      const rec = new Ctor();
      rec.lang = LANG;
      rec.continuous = kind === "wake";
      rec.interimResults = true;
      rec.maxAlternatives = 1;

      rec.onresult = (event) => {
        let interimText = "";
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const result = event.results[i];
          const transcript = result[0]?.transcript ?? "";
          if (!result.isFinal) {
            interimText += transcript;
            continue;
          }
          if (kind === "push") {
            emit(transcript);
            continue;
          }
          const afterWake = matchWakeWord(transcript);
          if (armedRef.current) {
            emit(afterWake ?? transcript);
          } else if (afterWake !== null) {
            if (afterWake.length > 1) {
              emit(afterWake);
            } else {
              armedRef.current = true;
              setArmed(true);
              playChime();
              clearTimeout(armedTimer.current);
              armedTimer.current = setTimeout(disarm, ARMED_TIMEOUT_MS);
            }
          }
        }
        // In ascolto continuo si mostra il parziale solo dopo la parola di attivazione.
        if (kind === "push" || armedRef.current || matchWakeWord(interimText) !== null) {
          setInterim(interimText);
        }
      };

      rec.onerror = (event) => {
        if (event.error === "not-allowed" || event.error === "service-not-allowed") {
          wakeRef.current = false;
          setWakeEnabledState(false);
          setError("Accesso al microfono negato dal browser.");
        } else if (event.error === "network") {
          setError("Il riconoscimento vocale del browser richiede una connessione.");
        } else if (event.error !== "no-speech" && event.error !== "aborted") {
          setError(`Riconoscimento vocale: ${event.error}`);
        }
      };

      rec.onend = () => {
        if (sessionRef.current?.rec !== rec) return;
        sessionRef.current = null;
        setListening(null);
        setInterim("");
        if (pausedRef.current) disarm();
        // Chrome chiude l'ascolto continuo dopo un po' di silenzio: si riparte da capo.
        scheduleWake();
      };

      sessionRef.current = { rec, kind };
      try {
        rec.start();
        setListening(kind);
      } catch {
        sessionRef.current = null;
      }
    },
    [disarm, emit, scheduleWake, stopSession],
  );

  useEffect(() => {
    startSessionRef.current = startSession;
  }, [startSession]);

  useEffect(() => {
    pausedRef.current = paused;
    if (paused) {
      // L'abort fa scattare `onend`, che aggiorna lo stato e non riparte finché è in pausa.
      if (sessionRef.current?.kind === "wake") sessionRef.current.rec.abort();
    } else {
      scheduleWake();
    }
  }, [paused, scheduleWake]);

  useEffect(
    () => () => {
      wakeRef.current = false;
      clearTimeout(armedTimer.current);
      clearTimeout(restartTimer.current);
      sessionRef.current?.rec.abort();
    },
    [],
  );

  /** Push-to-talk: avvia l'ascolto di una frase, o lo interrompe se è già attivo. */
  const togglePushToTalk = useCallback(() => {
    if (sessionRef.current?.kind === "push") {
      sessionRef.current.rec.stop();
      return;
    }
    startSession("push");
  }, [startSession]);

  const setWakeEnabled = useCallback(
    (enabled: boolean) => {
      wakeRef.current = enabled;
      setWakeEnabledState(enabled);
      if (enabled) {
        if (!pausedRef.current && !sessionRef.current) startSession("wake");
      } else {
        disarm();
        if (sessionRef.current?.kind === "wake") stopSession();
      }
    },
    [disarm, startSession, stopSession],
  );

  return { supported, listening, wakeEnabled, setWakeEnabled, armed, interim, error, togglePushToTalk };
}
