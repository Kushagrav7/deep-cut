let audio: AudioContext | null = null;
const cache = new Map<string, AudioBuffer | "no">();

const SAMPLES = "/samples";

const MELODY: Record<string, { folder: string; notes: [string, number][] }> = {
  keys: { folder: "piano", notes: [["C3", 130.81], ["C4", 261.63], ["C5", 523.25]] },
  guitar: { folder: "guitar-acoustic", notes: [["C3", 130.81], ["C4", 261.63], ["C5", 523.25]] },
  bass: { folder: "bass-electric", notes: [["E1", 41.2], ["E2", 82.41], ["E3", 164.81]] },
  bell: { folder: "xylophone", notes: [["G4", 392], ["C5", 523.25], ["C6", 1046.5]] },
};

const KITS: Record<string, { kick: string; snare: string; hat: string; clap: string; peak: number }> = {
  machine: {
    kick: `${SAMPLES}/LINN/kick.mp3`,
    snare: `${SAMPLES}/LINN/snare.mp3`,
    hat: `${SAMPLES}/LINN/hihat.mp3`,
    clap: `${SAMPLES}/LINN/tom1.mp3`,
    peak: 0.9,
  },
  room: {
    kick: `${SAMPLES}/acoustic-kit/kick.mp3`,
    snare: `${SAMPLES}/acoustic-kit/snare.mp3`,
    hat: `${SAMPLES}/acoustic-kit/hihat.mp3`,
    clap: `${SAMPLES}/acoustic-kit/tom1.mp3`,
    peak: 0.85,
  },
  brush: {
    kick: `${SAMPLES}/acoustic-kit/kick.mp3`,
    snare: `${SAMPLES}/acoustic-kit/snare.mp3`,
    hat: `${SAMPLES}/acoustic-kit/hihat.mp3`,
    clap: `${SAMPLES}/acoustic-kit/tom1.mp3`,
    peak: 0.45,
  },
};

function context(): AudioContext {
  if (!audio) audio = new AudioContext();
  return audio;
}

function arm(when: number | undefined, play: (ctx: AudioContext, time: number) => void) {
  let ctx: AudioContext;
  try {
    ctx = context();
  } catch {
    return;
  }
  const fire = () => {
    try {
      const now = ctx.currentTime;
      const time = when !== undefined && when > now ? when : now + 0.02;
      play(ctx, time);
    } catch {
      /* a bad note should not mute the room */
    }
  };
  if (ctx.state === "running") fire();
  else void ctx.resume().then(fire).catch(() => undefined);
}

function fetchBuffer(url: string) {
  if (cache.has(url) || typeof fetch === "undefined") return;
  cache.set(url, "no");
  void fetch(url)
    .then((res) => (res.ok ? res.arrayBuffer() : null))
    .then((raw) => (raw ? context().decodeAudioData(raw) : null))
    .then((buffer) => {
      if (buffer) cache.set(url, buffer);
    })
    .catch(() => undefined);
}

function playBuffer(url: string, when: number | undefined, rate = 1, peak = 0.8): boolean {
  const hit = cache.get(url);
  if (!hit || hit === "no") {
    fetchBuffer(url);
    return false;
  }
  arm(when, (ctx, time) => {
    const src = ctx.createBufferSource();
    const gain = ctx.createGain();
    src.buffer = hit;
    src.playbackRate.value = Math.min(4, Math.max(0.25, rate));
    gain.gain.setValueAtTime(peak, time);
    src.connect(gain);
    gain.connect(ctx.destination);
    src.start(time);
    src.stop(time + 4);
  });
  return true;
}

function tone(freq: number, when: number | undefined, decay: number, type: OscillatorType, peak: number) {
  arm(when, (ctx, time) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, time);
    gain.gain.setValueAtTime(peak, time);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + decay);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(time);
    osc.stop(time + decay + 0.02);
  });
}

export function unlockSound() {
  try {
    const ctx = context();
    if (ctx.state !== "running") void ctx.resume();
    for (const voice of Object.values(MELODY)) {
      for (const [name] of voice.notes) fetchBuffer(`${SAMPLES}/${voice.folder}/${name}.mp3`);
    }
    for (const kit of Object.values(KITS)) {
      fetchBuffer(kit.kick);
      fetchBuffer(kit.snare);
      fetchBuffer(kit.hat);
      fetchBuffer(kit.clap);
    }
  } catch {
    /* the next tap can try again */
  }
}

export function playKey(freq: number, when?: number) {
  playSample("keys", freq, when);
}

export function playString(freq: number, when?: number) {
  playSample("guitar", freq, when);
}

export function playBass(freq: number, when?: number) {
  playSample("bass", freq, when);
}

function playSample(voice: string, freq: number, when?: number) {
  const instrument = MELODY[voice];
  const nearest = instrument.notes.reduce((best, note) =>
    Math.abs(Math.log(note[1] / freq)) < Math.abs(Math.log(best[1] / freq)) ? note : best,
  );
  const played = playBuffer(`${SAMPLES}/${instrument.folder}/${nearest[0]}.mp3`, when, freq / nearest[1], 0.85);
  if (!played) tone(freq, when, voice === "bass" ? 0.35 : 0.6, voice === "bass" ? "triangle" : "sine", 0.2);
}

export type Voice = "keys" | "guitar" | "bass" | "bell";
export type Kit = "machine" | "room" | "brush";
export type Drum = "kick" | "snare" | "hat" | "clap";

export function playVoice(voice: Voice, freq: number) {
  if (voice === "bass") playBass(freq / 2);
  else if (voice === "guitar") playString(freq);
  else if (voice === "bell") playSample("bell", freq);
  else playKey(freq);
}

export function playDrum(kit: Kit, drum: Drum, when?: number) {
  const set = KITS[kit] ?? KITS.machine;
  const url = set[drum];
  const played = playBuffer(url, when, drum === "clap" && kit === "machine" ? 1.4 : 1, set.peak);
  if (!played) {
    if (drum === "kick") tone(70, when, 0.25, "sine", 0.5);
    else tone(drum === "hat" ? 4000 : 180, when, 0.08, "square", 0.08);
  }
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

export function now(): number {
  try {
    return context().currentTime;
  } catch {
    return 0;
  }
}
