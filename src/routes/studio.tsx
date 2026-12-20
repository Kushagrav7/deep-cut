import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { playBass, playDrum, playVoice, now, unlockSound, type Kit, type Voice } from "@/lib/studio/engine";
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
  const [pattern, setPattern] = useState(PRESETS[0].name);
  const [combo, setCombo] = useState(0);
  const [judge, setJudge] = useState("");
  const [lit, setLit] = useState(false);
  const gridRef = useRef(grid);
  const bpmRef = useRef(bpm);
  const kitRef = useRef(kit);
  const voiceRef = useRef(voice);
  const octaveRef = useRef(octave);
  const stepRef = useRef(0);
  const nextRef = useRef(0);
  const timerRef = useRef(0);
  const heldRef = useRef(new Set<string>());
  const downbeats = useRef<number[]>([]);
  const scoredAt = useRef(-1);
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
      if (index % 4 === 0) {
        downbeats.current.push(nextRef.current);
        if (downbeats.current.length > 6) downbeats.current.shift();
      }
      setStep(index);
      stepRef.current = (index + 1) % STEPS;
      nextRef.current += 60 / bpmRef.current / 4;
    }
    const heard = now();
    const room = Math.max(0.22, (60 / bpmRef.current) * 0.45);
    setLit(downbeats.current.some((when) => heard >= when - 0.1 && heard <= when + room));
    timerRef.current = window.setTimeout(tick, 25);
  }

  function play() {
    unlockSound();
    if (playing) {
      stop();
      setCombo(0);
      setJudge("");
      setLit(false);
      return;
    }
    stepRef.current = 0;
    nextRef.current = now();
    downbeats.current = [];
    scoredAt.current = -1;
    setLit(false);
    setPlaying(true);
    setCombo(0);
    tick();
  }

  function tapBeat() {
    unlockSound();
    playDrum(kit, "clap");
    if (!playing) {
      setJudge("Press play, then tap on 1, 2, 3, or 4.");
      setCombo(0);
      return;
    }
    const heard = now();
    const room = Math.max(0.22, (60 / bpmRef.current) * 0.45);
    const match = downbeats.current.find((when) => Math.abs(heard - when) <= room);
    if (match !== undefined && Math.abs(match - scoredAt.current) > 0.05) {
      scoredAt.current = match;
      setCombo((count) => count + 1);
      setJudge("On the beat");
      return;
    }
    if (match !== undefined) {
      setJudge("Already counted");
      return;
    }
    setCombo(0);
    setJudge("A little off");
  }

  return (
    <main
      onPointerDown={() => unlockSound()}
      className="mx-auto flex min-h-screen w-full max-w-lg flex-col gap-6 px-5 pt-8 pb-[max(2rem,env(safe-area-inset-bottom))]"
    >
      <header className="flex items-center justify-between">
        <Link to="/" className="text-sm text-muted">
          Deep Cut
        </Link>
        <p className="text-sm text-accent">The back room</p>
      </header>
      <div>
        <h1 className="font-display text-4xl text-fg">Make a song.</h1>
        <p className="mt-2 text-sm leading-relaxed text-muted">
          Pick a kit for the drums and a voice for the keys. The grid is one bar of 4/4, four steps to a beat. A is C.
          The row above plays the black keys. Z and X move the octave.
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
      <div className="flex flex-wrap items-center gap-2">
        <p className="mr-1 text-sm text-muted">Pattern</p>
        {PRESETS.map((preset) => (
          <button
            key={preset.name}
            type="button"
            aria-pressed={pattern === preset.name}
            onClick={() => {
              setGrid(preset.grid);
              setPattern(preset.name);
            }}
            className={`rounded-card border px-3 py-2 text-sm ${pattern === preset.name ? "border-accent bg-accent text-accent-ink" : "border-line text-fg"}`}
          >
            {preset.name}
          </button>
        ))}
        <button
          type="button"
          aria-pressed={pattern === "Empty"}
          onClick={() => {
            setGrid(blankGrid());
            setPattern("Empty");
          }}
          className={`rounded-card border px-3 py-2 text-sm ${pattern === "Empty" ? "border-accent bg-accent text-accent-ink" : "border-line text-muted"}`}
        >
          Clear
        </button>
        {pattern === "Edited" && <p className="text-sm text-accent">Edited</p>}
      </div>
      <div className="flex flex-col gap-2">
        <div className="grid grid-cols-[3.2rem_1fr] gap-2">
          <span className="text-[10px] tracking-wide text-muted uppercase">4/4</span>
          <div className="grid grid-cols-4 gap-2 text-center text-[10px] text-muted">
            {["1", "2", "3", "4"].map((beat, beatIndex) => (
              <span key={beat} className={playing && Math.floor(step / 4) === beatIndex ? "font-medium text-accent" : ""}>
                {beat}
              </span>
            ))}
          </div>
        </div>
        {ROWS.map((row) => (
          <div key={row} className="grid grid-cols-[3.2rem_1fr] items-center gap-2">
            <button type="button" onClick={() => (row === "bass" ? playBass(bassNote(0)) : playDrum(kit, row))} className="text-left text-sm text-muted">
              {rowLabel(row)}
            </button>
            <div className="grid grid-cols-4 gap-2">
              {[0, 1, 2, 3].map((beat) => (
                <div key={beat} className="grid grid-cols-4 gap-0.5">
                  {[0, 1, 2, 3].map((sub) => {
                    const index = beat * 4 + sub;
                    const on = grid[row][index];
                    return (
                      <button
                        key={index}
                        type="button"
                        aria-label={`${rowLabel(row)} beat ${beat + 1} step ${sub + 1}`}
                        aria-pressed={on}
                        onClick={() => {
                          setGrid((current) => toggleStep(current, row, index));
                          setPattern("Edited");
                        }}
                        className={`h-7 rounded-sm border ${
                          on ? "border-accent bg-accent" : sub === 0 ? "border-line bg-surface-2" : "border-line bg-surface"
                        } ${playing && step === index ? "ring-1 ring-fg" : ""}`}
                      />
                    );
                  })}
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
      <div className="flex items-center gap-4">
        <button
          type="button"
          onClick={tapBeat}
          className={`grid size-20 place-items-center rounded-full border text-sm ${lit ? "border-accent bg-accent text-accent-ink" : "border-line text-fg"}`}
        >
          Tap
        </button>
        <div>
          <p className="font-display text-2xl text-fg">{combo > 0 ? `${combo} combo` : "Combo"}</p>
          <p className="text-sm text-muted">{judge || "Tap while the button is lit. You have most of the beat, so a late click still counts."}</p>
        </div>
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
