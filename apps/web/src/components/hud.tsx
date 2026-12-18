"use client";

export type HudState = "idle" | "standby" | "listening" | "armed" | "thinking" | "speaking";

const LABELS: Record<HudState, string> = {
  idle: "Sistemi pronti",
  standby: "In ascolto di “Jarvis”",
  listening: "La ascolto, signore",
  armed: "Sì, signore?",
  thinking: "Elaborazione",
  speaking: "Risposta in corso",
};

type Props = {
  state: HudState;
  /** Cambia a ogni parola pronunciata, per far pulsare il nucleo a tempo. */
  wordTick: number;
  onClick?: () => void;
  title?: string;
};

/** Reattore animato in stile HUD: anelli rotanti, colore e ritmo cambiano con lo stato. */
export function Hud({ state, wordTick, onClick, title }: Props) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={title}
      aria-label={title ?? LABELS[state]}
      className="hud group flex flex-col items-center gap-3 outline-none"
      data-state={state}
    >
      <svg viewBox="0 0 200 200" className="hud-svg size-44 sm:size-52" aria-hidden>
        <defs>
          <radialGradient id="hud-core" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#ffffff" stopOpacity="0.95" />
            <stop offset="45%" stopColor="var(--hud-color)" stopOpacity="0.8" />
            <stop offset="100%" stopColor="var(--hud-color)" stopOpacity="0" />
          </radialGradient>
        </defs>

        <g className="hud-ring hud-ring-outer">
          <circle cx="100" cy="100" r="94" fill="none" stroke="var(--hud-color)" strokeOpacity="0.35" strokeWidth="1" />
          <circle
            cx="100"
            cy="100"
            r="88"
            fill="none"
            stroke="var(--hud-color)"
            strokeWidth="3"
            strokeDasharray="2 6"
            strokeOpacity="0.7"
          />
        </g>

        <g className="hud-ring hud-ring-mid">
          <circle
            cx="100"
            cy="100"
            r="72"
            fill="none"
            stroke="var(--hud-color)"
            strokeWidth="6"
            strokeDasharray="60 20 25 20 90 30"
            strokeOpacity="0.85"
          />
        </g>

        <g className="hud-ring hud-ring-inner">
          <circle
            cx="100"
            cy="100"
            r="56"
            fill="none"
            stroke="var(--hud-color)"
            strokeWidth="1.5"
            strokeDasharray="12 4"
            strokeOpacity="0.6"
          />
          {Array.from({ length: 10 }, (_, i) => (
            <rect
              key={i}
              x="97"
              y="38"
              width="6"
              height="10"
              rx="1"
              fill="var(--hud-color)"
              fillOpacity="0.75"
              transform={`rotate(${i * 36} 100 100)`}
            />
          ))}
        </g>

        <g className="hud-core">
          <circle key={wordTick} className="hud-word" cx="100" cy="100" r="36" fill="url(#hud-core)" />
          <circle cx="100" cy="100" r="20" fill="none" stroke="#fff" strokeOpacity="0.8" strokeWidth="1.5" />
        </g>
      </svg>
      <span className="font-mono text-xs uppercase tracking-[0.3em] text-[var(--hud-color)]">{LABELS[state]}</span>
    </button>
  );
}
