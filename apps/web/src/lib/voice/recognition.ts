/**
 * Tipi minimi per la Web Speech API (SpeechRecognition), che lib.dom di TypeScript non include.
 * Chrome/Edge espongono `webkitSpeechRecognition`, Safari entrambi; Firefox nessuno dei due.
 */
export interface RecognitionAlternative {
  readonly transcript: string;
  readonly confidence: number;
}

export interface RecognitionResult {
  readonly isFinal: boolean;
  readonly length: number;
  readonly [index: number]: RecognitionAlternative;
}

export interface RecognitionEvent extends Event {
  readonly resultIndex: number;
  readonly results: { readonly length: number; readonly [index: number]: RecognitionResult };
}

export interface RecognitionErrorEvent extends Event {
  readonly error: string;
}

export interface Recognition extends EventTarget {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  start(): void;
  stop(): void;
  abort(): void;
  onresult: ((event: RecognitionEvent) => void) | null;
  onerror: ((event: RecognitionErrorEvent) => void) | null;
  onend: (() => void) | null;
}

type RecognitionCtor = new () => Recognition;

export function getRecognitionCtor(): RecognitionCtor | undefined {
  if (typeof window === "undefined") return undefined;
  const w = window as unknown as {
    SpeechRecognition?: RecognitionCtor;
    webkitSpeechRecognition?: RecognitionCtor;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition;
}

/**
 * Parola di attivazione. Il riconoscimento in italiano trascrive "Jarvis" in modi creativi,
 * quindi si accettano anche le varianti più frequenti.
 */
const WAKE_WORD = /\b(?:jarvis|jarvi|jarves|jervis|giarvis|giarvi|gervis|jarviss)\b[\s,.!?:;-]*/i;

/** Se il testo contiene la parola di attivazione, restituisce ciò che segue (anche vuoto). */
export function matchWakeWord(text: string): string | null {
  const match = WAKE_WORD.exec(text);
  if (!match) return null;
  return text.slice(match.index + match[0].length).trim();
}
