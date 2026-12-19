export const STEPS = 16;

export const ROWS = ["kick", "snare", "hat", "clap", "bass"] as const;

export type Row = (typeof ROWS)[number];

export type Grid = Record<Row, boolean[]>;

const ROW_LABEL: Record<Row, string> = {
  kick: "Kick",
  snare: "Snare",
  hat: "Hat",
  clap: "Clap",
  bass: "Bass",
};

export function rowLabel(row: Row): string {
  return ROW_LABEL[row];
}

function fromBits(bits: string): boolean[] {
  return bits.split("").map((bit) => bit === "1");
}

export function blankGrid(): Grid {
  return {
    kick: Array(STEPS).fill(false),
    snare: Array(STEPS).fill(false),
    hat: Array(STEPS).fill(false),
    clap: Array(STEPS).fill(false),
    bass: Array(STEPS).fill(false),
  };
}

export function toggleStep(grid: Grid, row: Row, step: number): Grid {
  const next = grid[row].slice();
  next[step] = !next[step];
  return { ...grid, [row]: next };
}

export const PRESETS: { name: string; grid: Grid }[] = [
  {
    name: "Night drive",
    grid: {
      kick: fromBits("1000100010001001"),
      snare: fromBits("0000100000001000"),
      hat: fromBits("1010101110101010"),
      clap: fromBits("0000000000000000"),
      bass: fromBits("1000001010000010"),
    },
  },
  {
    name: "Crate",
    grid: {
      kick: fromBits("1000000010100000"),
      snare: fromBits("0000100000001000"),
      hat: fromBits("1111111111111111"),
      clap: fromBits("0000100000001000"),
      bass: fromBits("1000100010001000"),
    },
  },
  {
    name: "Sunday",
    grid: {
      kick: fromBits("1000000010000000"),
      snare: fromBits("0000000000001000"),
      hat: fromBits("1000100010001000"),
      clap: fromBits("0000000000000000"),
      bass: fromBits("1000000000100000"),
    },
  },
];

export const KEYBOARD: { code: string; label: string; semi: number }[] = [
  { code: "KeyA", label: "A", semi: 0 },
  { code: "KeyW", label: "W", semi: 1 },
  { code: "KeyS", label: "S", semi: 2 },
  { code: "KeyE", label: "E", semi: 3 },
  { code: "KeyD", label: "D", semi: 4 },
  { code: "KeyF", label: "F", semi: 5 },
  { code: "KeyT", label: "T", semi: 6 },
  { code: "KeyG", label: "G", semi: 7 },
  { code: "KeyY", label: "Y", semi: 8 },
  { code: "KeyH", label: "H", semi: 9 },
  { code: "KeyU", label: "U", semi: 10 },
  { code: "KeyJ", label: "J", semi: 11 },
  { code: "KeyK", label: "K", semi: 12 },
  { code: "KeyO", label: "O", semi: 13 },
  { code: "KeyL", label: "L", semi: 14 },
  { code: "KeyP", label: "P", semi: 15 },
  { code: "Semicolon", label: ";", semi: 16 },
  { code: "Quote", label: "'", semi: 17 },
];

export function isBlackKey(semi: number): boolean {
  return [1, 3, 6, 8, 10].includes(((semi % 12) + 12) % 12);
}

export function freqFor(semi: number, octave: number): number {
  return 261.63 * 2 ** ((semi + (octave - 4) * 12) / 12);
}

const BASS_NOTES = [65.41, 98.0, 87.31, 73.42];

export function bassNote(step: number): number {
  return BASS_NOTES[Math.floor(step / 4) % BASS_NOTES.length];
}
