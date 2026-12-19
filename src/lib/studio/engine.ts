let audio: AudioContext | null = null;
let noise: AudioBuffer | null = null;

function context(): AudioContext {
  if (!audio) audio = new AudioContext();
  if (audio.state === "suspended") void audio.resume();
  return audio;
}

function noiseBuffer(ctx: AudioContext): AudioBuffer {
  if (noise && noise.sampleRate === ctx.sampleRate) return noise;
  noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const data = noise.getChannelData(0);
  for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
  return noise;
}

function tone(freq: number, when: number, decay: number, type: OscillatorType, peak: number) {
  const ctx = context();
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, when);
  gain.gain.setValueAtTime(0.0001, when);
  gain.gain.exponentialRampToValueAtTime(peak, when + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.0001, when + decay);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(when);
  osc.stop(when + decay + 0.02);
}

function burst(when: number, decay: number, peak: number, highpass: number) {
  const ctx = context();
  const src = ctx.createBufferSource();
  const filter = ctx.createBiquadFilter();
  const gain = ctx.createGain();
  src.buffer = noiseBuffer(ctx);
  filter.type = "highpass";
  filter.frequency.value = highpass;
  gain.gain.setValueAtTime(0.0001, when);
  gain.gain.exponentialRampToValueAtTime(peak, when + 0.005);
  gain.gain.exponentialRampToValueAtTime(0.0001, when + decay);
  src.connect(filter);
  filter.connect(gain);
  gain.connect(ctx.destination);
  src.start(when);
  src.stop(when + decay + 0.02);
}

function at(when?: number): number {
  const ctx = context();
  return when ?? ctx.currentTime;
}

export function playKick(when?: number) {
  playDrum("machine", "kick", when);
}

export function playSnare(when?: number) {
  playDrum("machine", "snare", when);
}

export function playHat(when?: number) {
  playDrum("machine", "hat", when);
}

export function playClap(when?: number) {
  playDrum("machine", "clap", when);
}

export function playBass(freq: number, when?: number) {
  tone(freq, at(when), 0.28, "sine", 0.4);
}

export function playKey(freq: number, when?: number) {
  const t = at(when);
  tone(freq, t, 0.7, "sine", 0.22);
  tone(freq * 2, t, 0.4, "sine", 0.08);
}

export function playString(freq: number, when?: number) {
  const ctx = context();
  const t = at(when);
  const osc = ctx.createOscillator();
  const filter = ctx.createBiquadFilter();
  const gain = ctx.createGain();
  osc.type = "triangle";
  osc.frequency.value = freq;
  filter.type = "lowpass";
  filter.frequency.setValueAtTime(2200, t);
  filter.frequency.exponentialRampToValueAtTime(320, t + 0.45);
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(0.35, t + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.7);
  osc.connect(filter);
  filter.connect(gain);
  gain.connect(ctx.destination);
  osc.start(t);
  osc.stop(t + 0.72);
}

export type Voice = "keys" | "guitar" | "bass" | "bell";
export type Kit = "machine" | "room" | "brush";
export type Drum = "kick" | "snare" | "hat" | "clap";

export function playVoice(voice: Voice, freq: number) {
  if (voice === "guitar") playString(freq);
  else if (voice === "bass") playBass(freq / 2);
  else if (voice === "bell") playBell(freq);
  else playKey(freq);
}

function playBell(freq: number) {
  const t = at();
  tone(freq, t, 1.1, "sine", 0.18);
  tone(freq * 2.01, t, 0.7, "sine", 0.07);
  tone(freq * 3.98, t, 0.35, "sine", 0.03);
}

export function playDrum(kit: Kit, drum: Drum, when?: number) {
  const t = at(when);
  if (drum === "kick") {
    const ctx = context();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const start = kit === "room" ? 110 : kit === "brush" ? 90 : 156;
    const end = kit === "brush" ? 60 : 46;
    const decay = kit === "room" ? 0.48 : kit === "brush" ? 0.16 : 0.32;
    const peak = kit === "brush" ? 0.4 : 0.85;
    osc.type = "sine";
    osc.frequency.setValueAtTime(start, t);
    osc.frequency.exponentialRampToValueAtTime(end, t + 0.12);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(peak, t + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + decay);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + decay + 0.02);
    return;
  }
  if (drum === "snare") {
    const peak = kit === "brush" ? 0.18 : kit === "room" ? 0.45 : 0.4;
    const decay = kit === "room" ? 0.28 : kit === "brush" ? 0.12 : 0.16;
    burst(t, decay, peak, kit === "brush" ? 1800 : 900);
    if (kit !== "brush") tone(kit === "room" ? 150 : 180, t, 0.12, "triangle", 0.22);
    return;
  }
  if (drum === "hat") {
    const decay = kit === "room" ? 0.11 : kit === "brush" ? 0.03 : 0.045;
    const peak = kit === "brush" ? 0.1 : 0.18;
    burst(t, decay, peak, kit === "brush" ? 5000 : 7000);
    return;
  }
  const peak = kit === "brush" ? 0.14 : 0.28;
  burst(t, 0.04, peak, 1200);
  burst(t + 0.02, 0.05, peak * 0.8, 1200);
  burst(t + 0.04, kit === "room" ? 0.2 : 0.12, peak * 0.7, 1000);
}

export function now(): number {
  return context().currentTime;
}
