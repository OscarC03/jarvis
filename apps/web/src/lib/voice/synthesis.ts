/** Euristiche per scegliere una voce maschile "da maggiordomo" fra quelle offerte dal browser. */
const MALE = /\b(male|uomo|luca|diego|cosimo|giorgio|benigno|daniel|ryan|thomas|arthur|george|oliver|guy|alfie|ollie|reed|rocko)\b/i;
const FEMALE =
  /\b(female|donna|alice|elsa|isabella|federica|paola|serena|giulia|kate|libby|sonia|hazel|susan|martha|emma|maisie|fiona|moira|samantha|stephanie)\b/i;

export function scoreVoice(voice: SpeechSynthesisVoice): number {
  let score = 0;
  const lang = voice.lang.toLowerCase();
  // Le risposte sono in italiano: una voce inglese le leggerebbe con un accento improbabile.
  if (lang.startsWith("it")) score += 10;
  else if (lang === "en-gb") score += 4;
  else if (lang.startsWith("en")) score += 1;
  if (MALE.test(voice.name)) score += 5;
  if (FEMALE.test(voice.name)) score -= 5;
  if (/natural|neural|online|premium|enhanced/i.test(voice.name)) score += 2;
  return score;
}

export function pickDefaultVoice(voices: SpeechSynthesisVoice[]) {
  return [...voices].sort((a, b) => scoreVoice(b) - scoreVoice(a))[0];
}

/** Toglie il markdown e ciò che non ha senso leggere ad alta voce. */
export function toSpeakableText(markdown: string) {
  return markdown
    .replace(/```[\s\S]*?```/g, " Le ho riportato il codice a schermo. ")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/!\[[^\]]*]\([^)]*\)/g, "")
    .replace(/\[([^\]]+)]\([^)]*\)/g, "$1")
    .replace(/https?:\/\/\S+/g, "il link a schermo")
    .replace(/^\s{0,3}(#{1,6}|>|[-*+]|\d+\.)\s+/gm, "")
    .replace(/[*_~#|]/g, "")
    // Una riga senza punteggiatura finale (titoli, voci di elenco) diventa una pausa.
    .replace(/([^.!?:;,\s])[ \t]*\n+/g, "$1. ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Chrome interrompe le utterance lunghe dopo ~15 secondi: si legge una frase alla volta.
 */
export function splitSentences(text: string, maxLength = 220) {
  const sentences = text.match(/[^.!?…;:]+[.!?…;:]*\s*/g) ?? [text];
  const chunks: string[] = [];
  let current = "";
  for (const sentence of sentences) {
    if ((current + sentence).length > maxLength && current) {
      chunks.push(current.trim());
      current = "";
    }
    current += sentence;
  }
  if (current.trim()) chunks.push(current.trim());
  return chunks;
}

/** Breve segnale acustico (Web Audio), usato quando Jarvis si "sveglia". Non contiene parole,
 *  quindi il riconoscimento vocale non lo scambia per un comando. */
export function playChime() {
  if (typeof window === "undefined" || !("AudioContext" in window)) return;
  const ctx = new AudioContext();
  const now = ctx.currentTime;
  [880, 1320].forEach((freq, i) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.0001, now + i * 0.09);
    gain.gain.exponentialRampToValueAtTime(0.12, now + i * 0.09 + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.09 + 0.18);
    osc.connect(gain).connect(ctx.destination);
    osc.start(now + i * 0.09);
    osc.stop(now + i * 0.09 + 0.2);
  });
  setTimeout(() => void ctx.close(), 600);
}
