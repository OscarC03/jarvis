/**
 * Riproduce l'audio della voce neurale con Web Audio, passando da una piccola catena di
 * effetti "da IA" (presenza, raddoppio corto, ambiente metallico leggero) e da un analizzatore
 * che fa pulsare l'HUD a tempo con la voce.
 */
export class NeuralPlayer {
  private ctx: AudioContext | null = null;
  private source: AudioBufferSourceNode | null = null;
  private raf = 0;

  /** Va chiamato dentro un gesto dell'utente: sblocca l'audio per le riproduzioni successive. */
  prime() {
    if (typeof window === "undefined" || !("AudioContext" in window)) return;
    this.ctx ??= new AudioContext();
    if (this.ctx.state === "suspended") void this.ctx.resume();
  }

  get ready() {
    return this.ctx !== null;
  }

  async play(wav: ArrayBuffer, opts: { effects: boolean; onPulse: () => void }) {
    this.prime();
    const ctx = this.ctx;
    if (!ctx) throw new Error("Web Audio non disponibile");
    // Senza un gesto dell'utente `resume()` può restare in sospeso: non aspettiamo oltre 300 ms.
    if (ctx.state === "suspended") await Promise.race([ctx.resume(), new Promise((r) => setTimeout(r, 300))]);
    if (ctx.state !== "running") throw new Error("Audio bloccato dal browser");

    this.stop();
    const buffer = await ctx.decodeAudioData(wav);
    const source = ctx.createBufferSource();
    source.buffer = buffer;

    const analyser = ctx.createAnalyser();
    analyser.fftSize = 512;
    const output = opts.effects ? this.effects(ctx, source) : source;
    output.connect(analyser);
    analyser.connect(ctx.destination);

    this.source = source;
    this.watch(analyser, opts.onPulse);

    return new Promise<void>((resolve) => {
      source.onended = () => {
        if (this.source === source) this.stop();
        resolve();
      };
      source.start();
    });
  }

  stop() {
    cancelAnimationFrame(this.raf);
    const source = this.source;
    this.source = null;
    if (source) {
      try {
        source.stop();
      } catch {
        // già fermata
      }
      source.onended?.(new Event("ended"));
    }
  }

  private effects(ctx: AudioContext, input: AudioNode): AudioNode {
    const highpass = new BiquadFilterNode(ctx, { type: "highpass", frequency: 90 });
    const presence = new BiquadFilterNode(ctx, { type: "peaking", frequency: 3200, Q: 1, gain: 3 });
    const air = new BiquadFilterNode(ctx, { type: "highshelf", frequency: 9000, gain: 2 });
    input.connect(highpass).connect(presence).connect(air);

    const mix = new GainNode(ctx, { gain: 1 });
    air.connect(mix);

    // Raddoppio molto corto: dà la patina "sintetica" senza robotizzare la voce.
    const doubler = new DelayNode(ctx, { delayTime: 0.011 });
    const doublerGain = new GainNode(ctx, { gain: 0.22 });
    air.connect(doubler).connect(doublerGain).connect(mix);

    // Ambiente piccolo e brillante, come una voce che esce dagli altoparlanti di un laboratorio.
    const reverb = new ConvolverNode(ctx, { buffer: impulse(ctx, 0.45) });
    const reverbGain = new GainNode(ctx, { gain: 0.14 });
    air.connect(reverb).connect(reverbGain).connect(mix);

    const compressor = new DynamicsCompressorNode(ctx, { threshold: -20, ratio: 3, attack: 0.005, release: 0.15 });
    mix.connect(compressor);
    return compressor;
  }

  private watch(analyser: AnalyserNode, onPulse: () => void) {
    const data = new Float32Array(analyser.fftSize);
    let loud = false;
    const tick = () => {
      analyser.getFloatTimeDomainData(data);
      let sum = 0;
      for (const v of data) sum += v * v;
      const rms = Math.sqrt(sum / data.length);
      // Isteresi: un impulso per ogni sillaba accentata, non uno per frame.
      if (!loud && rms > 0.08) {
        loud = true;
        onPulse();
      } else if (loud && rms < 0.04) {
        loud = false;
      }
      this.raf = requestAnimationFrame(tick);
    };
    this.raf = requestAnimationFrame(tick);
  }
}

function impulse(ctx: AudioContext, seconds: number) {
  const length = Math.floor(ctx.sampleRate * seconds);
  const buffer = ctx.createBuffer(2, length, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const data = buffer.getChannelData(ch);
    for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / length) ** 3;
  }
  return buffer;
}
