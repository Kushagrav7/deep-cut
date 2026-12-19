import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { playBass, playDrum, playVoice, now, type Kit, type Voice } from "@/lib/studio/engine";
import {
  KEYBOARD,
  PRESETS,
  ROWS,
  STEPS,
  bassNote,
  blankGrid,
  freqFor,
  isBlackKey,
  rowLabel,
  toggleStep,
  type Grid,
  type Row,
} from "@/lib/studio/patterns";

export const Route = createFileRoute("/studio")({
  component: Studio,
});

const VOICES: { id: Voice; label: string }[] = [
  { id: "keys", label: "Keys" },
  { id: "guitar", label: "Guitar" },
  { id: "bass", label: "Bass" },
  { id: "bell", label: "Bell" },
];

const KITS: { id: Kit; label: string }[] = [
  { id: "machine", label: "Machine" },
  { id: "room", label: "Room" },
  { id: "brush", label: "Brush" },
];

function Studio() {
  const [grid, setGrid] = useState<Grid>(PRESETS[0].grid);
  const [bpm, setBpm] = useState(96);
  const [playing, setPlaying] = useState(false);
  const [step, setStep] = useState(0);
  const [voice, setVoice] = useState<Voice>("keys");
  const [kit, setKit] = useState<Kit>("machine");
  const [octave, setOctave] = useState(4);
  const [pressed, setPressed] = useState<Set<number>>(new Set());
  const gridRef = useRef(grid);
  const bpmRef = useRef(bpm);
  const kitRef = useRef(kit);
  const voiceRef = useRef(voice);
  const octaveRef = useRef(octave);
  const stepRef = useRef(0);
  const nextRef = useRef(0);
  const timerRef = useRef(0);
  const heldRef = useRef(new Set<string>());
  gridRef.current = grid;
  bpmRef.current = bpm;
  kitRef.current = kit;
  voiceRef.current = voice;
  octaveRef.current = octave;

  useEffect(() => {
    const down = (event: KeyboardEvent) => {
      const target = event.target;
      if (target instanceof HTMLElement && (target.tagName === "INPUT" || target.tagName === "TEXTAREA")) return;
      if (event.code === "KeyZ") {
        setOctave((current) => Math.max(2, current - 1));
        return;
      }
      if (event.code === "KeyX") {
        setOctave((current) => Math.min(6, current + 1));
        return;
      }
      const key = KEYBOARD.find((item) => item.code === event.code);
      if (!key || event.repeat || heldRef.current.has(event.code)) return;
      event.preventDefault();
      heldRef.current.add(event.code);
      setPressed((current) => new Set(current).add(key.semi));
      playVoice(voiceRef.current, freqFor(key.semi, octaveRef.current));
    };
    const up = (event: KeyboardEvent) => {
      heldRef.current.delete(event.code);
      const key = KEYBOARD.find((item) => item.code === event.code);
      if (!key) return;
      setPressed((current) => {
        const next = new Set(current);
        next.delete(key.semi);
        return next;
      });
    };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.clearTimeout(timerRef.current);
    };
  }, []);

  function stop() {
    window.clearTimeout(timerRef.current);
    setPlaying(false);
  }

  function tick() {
    const lookAhead = 0.12;
    const current = now();
    while (nextRef.current < current + lookAhead) {
      const index = stepRef.current;
      const pattern = gridRef.current;
      for (const row of ROWS) {
        if (!pattern[row][index]) continue;
        if (row === "bass") playBass(bassNote(index), nextRef.current);
        else playDrum(kitRef.current, row, nextRef.current);
      }
      setStep(index);
      stepRef.current = (index + 1) % STEPS;
      nextRef.current += 60 / bpmRef.current / 4;
    }
    timerRef.current = window.setTimeout(tick, 25);
  }

  function play() {
    if (playing) {
      stop();
      return;
    }
    stepRef.current = 0;
    nextRef.current = now();
    setPlaying(true);
    tick();
  }

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-lg flex-col gap-6 px-5 pt-8 pb-[max(2rem,env(safe-area-inset-bottom))]">
      <header className="flex items-center justify-between">
        <Link to="/" className="text-sm text-muted">
          Deep Cut
        </Link>
        <p className="text-sm text-accent">The back room</p>
      </header>
      <div>
        <h1 className="font-display text-4xl text-fg">Make a song.</h1>
        <p className="mt-2 text-sm leading-relaxed text-muted">
          Pick a kit for the drums and a voice for the keys. A is C. The row above plays the black keys. Z and X move
          the octave.
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={play}
          className="rounded-card bg-accent px-4 py-3 text-base font-medium text-accent-ink"
        >
          {playing ? "Stop" : "Play"}
        </button>
        <label className="flex items-center gap-2 text-sm text-muted">
          {bpm}
          <input
            type="range"
            min={72}
            max={140}
            value={bpm}
            aria-label="Tempo"
            onChange={(event) => setBpm(Number(event.target.value))}
          />
        </label>
      </div>
      <div className="flex flex-wrap gap-2">
        {KITS.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setKit(item.id)}
            aria-pressed={kit === item.id}
            className={`rounded-card border px-3 py-2 text-sm ${kit === item.id ? "border-accent bg-accent text-accent-ink" : "border-line text-fg"}`}
          >
            {item.label}
          </button>
        ))}
      </div>
      <div className="flex flex-wrap gap-2">
        {PRESETS.map((preset) => (
          <button
            key={preset.name}
            type="button"
            onClick={() => setGrid(preset.grid)}
            className="rounded-card border border-line px-3 py-2 text-sm text-fg"
          >
            {preset.name}
          </button>
        ))}
        <button
          type="button"
          onClick={() => setGrid(blankGrid())}
          className="rounded-card border border-line px-3 py-2 text-sm text-muted"
        >
          Clear
        </button>
      </div>
      <div className="flex flex-col gap-2">
        {ROWS.map((row) => (
          <div key={row} className="grid grid-cols-[3.2rem_1fr] items-center gap-2">
            <button type="button" onClick={() => (row === "bass" ? playBass(bassNote(0)) : playDrum(kit, row))} className="text-left text-sm text-muted">
              {rowLabel(row)}
            </button>
            <div className="grid grid-cols-[repeat(16,minmax(0,1fr))] gap-1">
              {grid[row].map((on, index) => (
                <button
                  key={index}
                  type="button"
                  aria-label={`${rowLabel(row)} step ${index + 1}`}
                  aria-pressed={on}
                  onClick={() => setGrid((current) => toggleStep(current, row, index))}
                  className={`h-7 rounded-md border ${
                    on ? "border-accent bg-accent" : "border-line bg-surface"
                  } ${playing && step === index ? "ring-1 ring-fg" : ""}`}
                />
              ))}
            </div>
          </div>
        ))}
      </div>
      <section className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm text-muted">Voice</h2>
          <p className="text-sm text-muted">Octave {octave}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {VOICES.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setVoice(item.id);
                playVoice(item.id, freqFor(0, octave));
              }}
              aria-pressed={voice === item.id}
              className={`rounded-card border px-3 py-2 text-sm ${voice === item.id ? "border-accent bg-accent text-accent-ink" : "border-line text-fg"}`}
            >
              {item.label}
            </button>
          ))}
          <button type="button" onClick={() => setOctave((current) => Math.max(2, current - 1))} className="rounded-card border border-line px-3 py-2 text-sm text-muted">
            Z
          </button>
          <button type="button" onClick={() => setOctave((current) => Math.min(6, current + 1))} className="rounded-card border border-line px-3 py-2 text-sm text-muted">
            X
          </button>
        </div>
        <Keyboard
          pressed={pressed}
          onPlay={(semi) => playVoice(voice, freqFor(semi, octave))}
        />
      </section>
    </main>
  );
}

function Keyboard({ pressed, onPlay }: { pressed: Set<number>; onPlay: (semi: number) => void }) {
  const whites = KEYBOARD.filter((key) => !isBlackKey(key.semi));
  const blacks = KEYBOARD.filter((key) => isBlackKey(key.semi));
  return (
    <div className="relative h-44 w-full select-none">
      <div className="flex h-full">
        {whites.map((key, index) => (
          <button
            key={key.code}
            type="button"
            onClick={() => onPlay(key.semi)}
            className={`relative flex h-full flex-1 flex-col items-center justify-end border-y border-r border-[#2a241e] pb-2 ${index === 0 ? "rounded-bl-lg border-l" : ""} ${index === whites.length - 1 ? "rounded-br-lg" : ""} ${pressed.has(key.semi) ? "bg-accent" : "bg-[#f4efe6]"}`}
          >
            <span className="text-sm font-medium text-[#1a1208]">{noteName(key.semi)}</span>
            <span className="text-[10px] text-[#6b5c4e]">{key.label}</span>
          </button>
        ))}
      </div>
      {blacks.map((key) => {
        const crack = whites.filter((white) => white.semi < key.semi).length;
        return (
          <button
            key={key.code}
            type="button"
            onClick={() => onPlay(key.semi)}
            style={{ left: `calc(${crack} * 100% / ${whites.length} - 15px)`, width: 30 }}
            className={`absolute top-0 z-10 flex h-[58%] items-end justify-center rounded-b-md border border-black pb-1.5 text-[10px] ${pressed.has(key.semi) ? "bg-accent text-accent-ink" : "bg-[#1a1208] text-[#f3eadf]"}`}
          >
            {key.label}
          </button>
        );
      })}
    </div>
  );
}

function noteName(semi: number): string {
  return ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"][((semi % 12) + 12) % 12];
}
