import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { Disc3, Play, RotateCcw, Search } from "lucide-react";
import gsap from "gsap";
import { localFit } from "@/lib/game/local-fit";
import { allowLocalDay, allowSession } from "@/lib/game/web-limit";
import { commitPlayed, loadPlayed } from "@/lib/game/played";
import { durationMiss } from "@/lib/game/duration";
import { promptsForDay, PROMPTS_PER_DAY, SECONDS, todayKey, todaysPrompts, type DailyPrompt } from "@/lib/game/prompts";
import { loadDayPrompts, suggestPrompt } from "@/lib/game/suggest";
import { searchTracks, type CatalogTrack } from "@/lib/game/search";
import { dayAnswers, type Choice } from "@/lib/game/choices";
import { comparePick } from "@/lib/game/rank";
import { roomBoards } from "@/lib/game/room-board";
import type { RoomBoard } from "@/lib/game/room";
import { throwbackFacts, throwbackForDay } from "@/lib/game/throwback";
import { TIERS, tierForTrack, type TierId } from "@/lib/game/score";
import { todayBoard } from "@/lib/game/scores";
import { commitDay, loadSave, pressingNote, type SavedPick, type Save } from "@/lib/game/storage";

export const Route = createFileRoute("/")({ component: Home });

const SECRETS: Record<string, string> = {
  "deep cut": "You are already here.",
  "holy grail": "It does not show up if you look straight at it.",
  "33": "Thirty-three and a third. Do not rush it.",
  runout: "The quiet after the song.",
  "run-out": "The quiet after the song.",
  "dead wax": "The label is blank on purpose.",
};

type Phase = "lobby" | "play" | "results";

function followPointer(event: ReactPointerEvent<HTMLElement>, tilt = false) {
  if (event.pointerType === "touch") return;
  const box = event.currentTarget.getBoundingClientRect();
  if (tilt) {
    const px = (event.clientX - box.left) / box.width - 0.5;
    const py = (event.clientY - box.top) / box.height - 0.5;
    event.currentTarget.style.setProperty("--rx", `${(-py * 14).toFixed(2)}deg`);
    event.currentTarget.style.setProperty("--ry", `${(px * 16).toFixed(2)}deg`);
    return;
  }
  event.currentTarget.style.setProperty("--sx", `${event.clientX - box.left}px`);
  event.currentTarget.style.setProperty("--sy", `${event.clientY - box.top}px`);
}

function ListeningRoom() {
  const dustRef = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = dustRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const root = document.documentElement;
    const glyphs = [
      { glyph: "♪", color: "#f3eadf" },
      { glyph: "♫", color: "#e8a04a" },
      { glyph: "♩", color: "#c45c26" },
    ];
    const sprites = glyphs.map(({ glyph, color }) => {
      const size = 160;
      const sheet = document.createElement("canvas");
      sheet.width = size;
      sheet.height = size;
      const draw = sheet.getContext("2d");
      if (!draw) return sheet;
      draw.fillStyle = color;
      draw.font = "140px Georgia, serif";
      draw.textAlign = "center";
      draw.textBaseline = "middle";
      draw.fillText(glyph, size / 2, size / 2 + 8);
      const pixels = draw.getImageData(0, 0, size, size).data;
      let minX = size;
      let minY = size;
      let maxX = 0;
      let maxY = 0;
      for (let y = 0; y < size; y += 1) {
        for (let x = 0; x < size; x += 1) {
          if (pixels[(y * size + x) * 4 + 3] < 20) continue;
          if (x < minX) minX = x;
          if (y < minY) minY = y;
          if (x > maxX) maxX = x;
          if (y > maxY) maxY = y;
        }
      }
      const pad = 8;
      minX = Math.max(0, minX - pad);
      minY = Math.max(0, minY - pad);
      maxX = Math.min(size - 1, maxX + pad);
      maxY = Math.min(size - 1, maxY + pad);
      const width = maxX - minX + 1;
      const height = maxY - minY + 1;
      const cropped = document.createElement("canvas");
      cropped.width = width;
      cropped.height = height;
      cropped.getContext("2d")?.drawImage(sheet, minX, minY, width, height, 0, 0, width, height);
      return cropped;
    });
    const notes: {
      sprite: HTMLCanvasElement;
      x: number;
      y: number;
      vx: number;
      vy: number;
      rot: number;
      spin: number;
      scale: number;
      alpha: number;
    }[] = [];
    const spawn = (x: number, y: number) => {
      for (let i = 0; i < 8; i += 1) {
        const angle = (Math.PI * 2 * i) / 8 + Math.random() * 0.5;
        const speed = 1.1 + Math.random() * 1.6;
        notes.push({
          sprite: sprites[i % sprites.length],
          x,
          y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 0.6,
          rot: Math.random() * Math.PI,
          spin: (Math.random() - 0.5) * 0.03,
          scale: 0.28 + Math.random() * 0.2,
          alpha: 0.75,
        });
      }
      while (notes.length > 32) notes.shift();
    };
    const burst = (event: Event) => {
      const detail = (event as CustomEvent<{ x: number; y: number }>).detail;
      if (!detail) return;
      spawn(detail.x, detail.y);
    };
    let pointerX = -9999;
    let pointerY = -9999;
    let frame = 0;
    const resize = () => {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
    };
    const move = (event: PointerEvent) => {
      if (event.pointerType === "touch") return;
      pointerX = event.clientX;
      pointerY = event.clientY;
      root.style.setProperty("--mx", `${pointerX}px`);
      root.style.setProperty("--my", `${pointerY}px`);
      root.style.setProperty("--gx", `${(pointerX / window.innerWidth - 0.5) * -20}px`);
      root.style.setProperty("--gy", `${(pointerY / window.innerHeight - 0.5) * -14}px`);
    };
    const paint = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      for (const note of notes) {
        const dx = note.x - pointerX;
        const dy = note.y - pointerY;
        const distance = Math.hypot(dx, dy) || 1;
        if (distance < 110) {
          note.x += (dx / distance) * 1.8;
          note.y += (dy / distance) * 1.8;
        }
        note.x += note.vx;
        note.y += note.vy;
        note.rot += note.spin;
        if (note.x < -80) note.x = canvas.width + 60;
        if (note.x > canvas.width + 80) note.x = -60;
        if (note.y < -80) note.y = canvas.height + 60;
        if (note.y > canvas.height + 80) note.y = -60;
        const width = note.sprite.width * note.scale;
        const height = note.sprite.height * note.scale;
        ctx.save();
        ctx.translate(note.x, note.y);
        ctx.rotate(note.rot);
        ctx.globalAlpha = note.alpha;
        ctx.drawImage(note.sprite, -width / 2, -height / 2, width, height);
        ctx.restore();
      }
      frame = window.requestAnimationFrame(paint);
    };
    resize();
    window.addEventListener("resize", resize);
    window.addEventListener("pointermove", move, { passive: true });
    window.addEventListener("deep-cut-burst", burst);
    frame = window.requestAnimationFrame(paint);
    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener("resize", resize);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("deep-cut-burst", burst);
    };
  }, []);
  return (
    <div className="pointer-events-none fixed inset-0 -z-10" aria-hidden="true">
      <div className="room-lamp absolute inset-0" />
      <div className="room-grooves absolute inset-[-15%]" />
      <canvas ref={dustRef} className="absolute inset-0 h-full w-full" />
    </div>
  );
}

function formatClock(ms: number): string {
  const total = Math.round(ms / 1000);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

function Home() {
  const dateKey = todayKey();
  const [practice, setPractice] = useState(false);
  const [phase, setPhase] = useState<Phase>("lobby");
  const [step, setStep] = useState(0);
  const [picks, setPicks] = useState<SavedPick[]>([]);
  const [save, setSave] = useState<Save | null>(null);
  const [secondsLeft, setSecondsLeft] = useState(SECONDS);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<CatalogTrack[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState("");
  const [checkingId, setCheckingId] = useState<string | null>(null);
  const [rejectNote, setRejectNote] = useState("");
  const [copied, setCopied] = useState(false);
  const [whisper, setWhisper] = useState("");
  const [dustOn, setDustOn] = useState(true);
  const whisperTimer = useRef(0);
  const [spinning, setSpinning] = useState(false);
  const [dropKey, setDropKey] = useState(0);
  const [skipKey, setSkipKey] = useState(0);
  const [armPose, setArmPose] = useState<"cue" | "skip">("cue");
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const locked = useRef(false);
  const paused = useRef(false);
  const phaseRef = useRef(phase);
  phaseRef.current = phase;
  const daily = todaysPrompts();
  const [pack, setPack] = useState<{ today: string[]; tomorrow: string[] } | null>(null);
  const prompts: DailyPrompt[] =
    !practice && pack?.today.length === PROMPTS_PER_DAY
      ? pack.today.map((text, index) => ({ dayIndex: daily[0].dayIndex, index, text }))
      : practice
        ? promptsForDay(daily[0].dayIndex + 11)
        : daily;

  useEffect(() => {
    setSave(loadSave());
    let gone = false;
    loadPlayed({ data: { day: dateKey } })
      .then((session) => {
        if (gone || !session.played) return;
        setSave((prev) => {
          const base = prev ?? loadSave();
          if (base.today?.date === dateKey) return base;
          return {
            ...base,
            today: { date: dateKey, picks: session.picks as SavedPick[], score: session.score },
          };
        });
      })
      .catch(() => undefined);
    return () => {
      gone = true;
    };
  }, [dateKey]);

  useEffect(() => {
    let gone = false;
    loadDayPrompts({ data: { day: dateKey } })
      .then((next) => {
        if (!gone && phaseRef.current !== "play") setPack(next);
      })
      .catch(() => undefined);
    return () => {
      gone = true;
    };
  }, [dateKey]);

  useEffect(() => {
    if (phase !== "play") return;
    locked.current = false;
    paused.current = false;
    setSecondsLeft(SECONDS);
    setRejectNote("");
    let left = SECONDS;
    let last = performance.now();
    let frame = 0;
    const tick = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      if (!paused.current && !locked.current) {
        left = Math.max(0, left - dt);
        setSecondsLeft(left);
        if (left <= 0) {
          miss();
          return;
        }
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
    // Restart only when the prompt changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, step]);

  useEffect(() => {
    if (phase !== "play") return;
    const q = query.trim();
    const secret = SECRETS[q.toLowerCase()];
    if (secret) murmur(secret);
    if (q.length < 2) {
      setResults([]);
      setSearching(false);
      setSearchError("");
      return;
    }
    setSearching(true);
    const handle = window.setTimeout(() => {
      if (!allowSession("search", 60_000, 20) || !allowLocalDay("search", dateKey, 120)) {
        setResults([]);
        setSearching(false);
        setSearchError("Easy. Give the search a second.");
        return;
      }
      searchTracks({ data: { q } })
        .then((rows) => {
          setResults(rows);
          setSearchError(rows.length ? "" : "Nothing under that name.");
        })
        .catch((error: unknown) => {
          setResults([]);
          const message = error instanceof Error ? error.message : "";
          setSearchError(message.includes("slow") ? "Easy. Give the search a second." : "Search is unavailable. Try again.");
        })
        .finally(() => setSearching(false));
    }, 220);
    return () => window.clearTimeout(handle);
  }, [query, phase, step]);

  function murmur(text: string) {
    setWhisper(text);
    window.clearTimeout(whisperTimer.current);
    whisperTimer.current = window.setTimeout(() => setWhisper(""), 2800);
  }

  function stopPreview() {
    audioRef.current?.pause();
    audioRef.current = null;
    setSpinning(false);
  }

  function playPreview(url: string | null) {
    stopPreview();
    if (!url) return;
    const audio = new Audio(url);
    audio.onended = () => setSpinning(false);
    audioRef.current = audio;
    setSpinning(true);
    void audio.play().catch(() => setSpinning(false));
  }

  async function finish(nextPicks: SavedPick[]) {
    stopPreview();
    const score = nextPicks.reduce((sum, pick) => sum + pick.points, 0);
    if (!practice) {
      const result = await commitPlayed({
        data: {
          day: dateKey,
          picks: nextPicks.map((pick) => ({
            prompt: pick.prompt,
            trackId: pick.trackId,
            title: pick.title,
            artist: pick.artist,
            art: pick.art,
            missed: pick.missed,
            durationMs: 0,
            year: null,
          })),
        },
      }).catch(() => null);
      const saved = result?.picks?.length ? (result.picks as SavedPick[]) : nextPicks;
      const savedScore = result?.score ?? score;
      if (result?.ok !== false) {
        setSave(commitDay(dateKey, saved, savedScore));
        setPicks(saved);
      } else {
        setPicks(nextPicks);
        if (result?.message) murmur(result.message);
      }
    } else {
      setPicks(nextPicks);
    }
    setPhase("results");
  }

  function lock(track: CatalogTrack | null, note = "") {
    if (locked.current || phase !== "play") return;
    locked.current = true;
    paused.current = false;
    stopPreview();
    if (track) setArmPose("cue");
    const prompt = prompts[step].text;
    const pick: SavedPick = track
      ? (() => {
          const tier = tierForTrack(track.id, track.title, track.artist);
          return {
            prompt,
            trackId: track.id,
            title: track.title,
            artist: track.artist,
            art: track.art,
            tier: tier.id,
            points: tier.points,
            missed: false,
            note,
          };
        })()
      : {
          prompt,
          trackId: "",
          title: "No drop",
          artist: "Time ran out",
          art: "",
          tier: "surface",
          points: 0,
          missed: true,
        };
    const next = [...picks, pick];
    setPicks(next);
    setQuery("");
    setResults([]);
    setCheckingId(null);
    if (step + 1 >= prompts.length) finish(next);
    else setStep(step + 1);
  }

  function miss() {
    lock(null);
  }

  async function choose(track: CatalogTrack) {
    if (locked.current || checkingId) return;
    if (picks.some((pick) => pick.trackId === track.id)) {
      setArmPose("skip");
      setSkipKey((key) => key + 1);
      setRejectNote("You already dropped that recording today.");
      return;
    }
    paused.current = true;
    setCheckingId(track.id);
    setRejectNote("");
    setArmPose("cue");
    setDropKey((key) => key + 1);
    const prompt = prompts[step].text;
    const local = durationMiss(prompt, track.durationMs);
    if (local) {
      paused.current = false;
      setArmPose("skip");
      setSkipKey((key) => key + 1);
      setRejectNote(`${track.title} — ${local}`);
      setCheckingId(null);
      return;
    }
    const verdict = localFit(prompt, track.title, track.artist, track.durationMs, track.year);
    if (!verdict.fits) {
      paused.current = false;
      setArmPose("skip");
      setSkipKey((key) => key + 1);
      setRejectNote(`${track.title} — ${verdict.reason}`);
      setCheckingId(null);
      return;
    }
    lock(track, verdict.reason);
  }

  function leavePractice() {
    stopPreview();
    locked.current = true;
    paused.current = true;
    setPractice(false);
    setPicks([]);
    setStep(0);
    setQuery("");
    setResults([]);
    setRejectNote("");
    setCheckingId(null);
    setPhase("lobby");
  }

  function start(nextPractice: boolean) {
    setPractice(nextPractice);
    setPicks([]);
    setStep(0);
    setQuery("");
    setResults([]);
    setRejectNote("");
    setCopied(false);
    setPhase("play");
  }

  const already = save?.today?.date === dateKey ? save.today : null;
  const scoreMax = PROMPTS_PER_DAY * TIERS.grail.points;
  const nextLead = pack?.tomorrow[0] ?? promptsForDay(daily[0].dayIndex + 1)[0].text;
  const late = new Date().getHours() >= 23 || new Date().getHours() < 5;
  const streakLabel = save && save.streak > 0 ? `${save.streak}-day streak` : "Daily";

  return (
    <main className="relative z-10 mx-auto flex min-h-dvh w-full max-w-lg flex-col px-5 pt-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:pt-8 sm:pb-[max(2rem,env(safe-area-inset-bottom))]">
      <ListeningRoom />
      <header className="mb-3 flex items-center justify-between sm:mb-8">
        <button
          type="button"
          onClick={leavePractice}
          className="font-display text-lg tracking-tight text-fg"
        >
          Deep Cut
        </button>
        <button
          type="button"
          onClick={() =>
            murmur(
              save && save.streak > 0
                ? (pressingNote(save.streak) ?? "Come back tomorrow. The groove is still warm.")
                : "The first drop is the one that counts.",
            )
          }
          className="text-sm text-muted"
        >
          {streakLabel}
        </button>
      </header>

      {whisper && <p className="-mt-4 mb-4 text-center text-sm text-accent">{whisper}</p>}

      {phase === "lobby" && (
        <Lobby
          day={new Date().toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" })}
          already={already}
          streak={save?.streak ?? 0}
          best={save?.best ?? 0}
          grails={save?.grails ?? []}
          nextLead={nextLead}
          late={late}
          onStart={() => start(false)}
          onPractice={() => start(true)}
          onReview={() => {
            if (!already) return;
            setPractice(false);
            setPicks(already.picks);
            setCopied(false);
            setPhase("results");
          }}
          onWhisper={murmur}
        />
      )}

      {phase === "play" && (
      <section className="flex flex-1 flex-col gap-3 sm:gap-5">
          {practice && (
            <button
              type="button"
              onClick={leavePractice}
              className="self-start rounded-card border border-line px-3 py-2 text-sm text-fg"
            >
              Leave practice
            </button>
          )}
          <div className="flex items-center justify-between text-sm text-muted">
            <span>
              Prompt {step + 1} of {prompts.length}
            </span>
            <span className={secondsLeft < 6 && !checkingId ? "text-rust" : "text-fg"}>
              {checkingId ? "Paused" : `${Math.ceil(secondsLeft)}s`}
            </span>
          </div>
          <div
            className="h-1 overflow-hidden rounded-full bg-surface-2"
            role="progressbar"
            aria-label="Time left"
            aria-valuemin={0}
            aria-valuemax={SECONDS}
            aria-valuenow={Math.ceil(secondsLeft)}
          >
            <div className="h-full bg-accent" style={{ width: `${(secondsLeft / SECONDS) * 100}%` }} />
          </div>
          <h1 className="font-display text-2xl leading-tight text-fg sm:text-3xl">{prompts[step].text}</h1>
          <Turntable
            spinning={spinning}
            dropKey={dropKey}
            skipKey={skipKey}
            urgent={secondsLeft < 6 && !checkingId}
            pose={armPose}
            dust={dustOn}
            onLabel={() =>
              murmur(
                ["Dead wax: DC / A VERY GOOD EAR", "Dead wax: PLAY IT QUIET", "Dead wax: THE GRAIL IS STILL IN PRINT"][
                  Math.floor(Math.random() * 3)
                ],
              )
            }
            onArm={() => murmur("Cueing lever. The song has not started.")}
            onDust={() => {
              setDustOn(false);
              murmur("One speck of dust. Gone.");
            }}
          />
          <ol className="flex gap-2">
            {prompts.map((prompt, index) => (
              <li
                key={prompt.text}
                className="grid size-12 place-items-center overflow-hidden rounded-xl border border-line bg-surface-2"
              >
                {picks[index]?.art ? (
                  <img src={picks[index].art} alt="" className="sleeve-in size-12 object-cover" />
                ) : (
                  <button
                    type="button"
                    onClick={() => murmur(index === 3 ? "Last sleeve. Make it count." : "Still in the crate.")}
                    className="text-xs text-muted"
                  >
                    {index + 1}
                  </button>
                )}
              </li>
            ))}
          </ol>
          <label className="relative block">
            <span className="sr-only">Search for a song or artist</span>
            <Search className="pointer-events-none absolute top-3.5 left-3.5 size-5 text-muted" />
            <input
              autoFocus
              value={query}
              placeholder="Song or artist"
              autoComplete="off"
              spellCheck={false}
              enterKeyHint="search"
              aria-describedby={rejectNote ? "fit-note" : undefined}
              onChange={(event) => setQuery(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter" && results[0] && !checkingId) {
                  event.preventDefault();
                  void choose(results[0]);
                }
              }}
              className="w-full rounded-card border border-line bg-surface py-3 pr-4 pl-11 text-base text-fg outline-none placeholder:text-muted"
            />
          </label>
          {rejectNote && (
            <p id="fit-note" role="alert" className="text-sm text-rust">
              {rejectNote}
            </p>
          )}
          <ul className="flex flex-col gap-2">
            {searching && <li className="text-sm text-muted">Searching the catalog…</li>}
            {!searching && searchError && <li className="text-sm text-muted">{searchError}</li>}
            {results.map((track) => (
              <li key={track.id}>
                <div className="flex items-stretch gap-2">
                  <button
                    type="button"
                    aria-label={`Preview ${track.title}`}
                    onClick={() => playPreview(track.preview)}
                    className="relative grid size-14 shrink-0 place-items-center overflow-hidden rounded-xl bg-surface-2"
                  >
                    {track.art ? (
                      <img src={track.art} alt="" className="size-14 object-cover" />
                    ) : (
                      <Disc3 className="size-5 text-muted" />
                    )}
                    <span className="absolute right-1 bottom-1 grid size-5 place-items-center rounded-full bg-bg text-accent">
                      <Play className="size-3" />
                    </span>
                  </button>
                  <button
                    type="button"
                    disabled={checkingId !== null}
                    onClick={() => void choose(track)}
                    onPointerMove={followPointer}
                    className="track-glow flex min-w-0 flex-1 items-center rounded-card border border-line bg-surface px-3 py-2 text-left disabled:opacity-60"
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-fg">{track.title}</span>
                      <span className="block truncate text-sm text-muted">
                        {track.artist}
                        {track.durationMs ? ` · ${formatClock(track.durationMs)}` : ""}
                        {checkingId === track.id ? " · dropping…" : ""}
                      </span>
                    </span>
                  </button>
                </div>
              </li>
            ))}
          </ul>
          <p className="mt-auto text-sm text-muted">
            Tap a row to submit. Tap the sleeve to hear a short preview. Length and year are checked on the spot.
          </p>
        </section>
      )}

      {phase === "results" && (
        <Results
          picks={picks}
          scoreMax={scoreMax}
          streak={practice ? 0 : (save?.streak ?? 0)}
          best={save?.best ?? 0}
          practice={practice}
          nextLead={nextLead}
          day={dateKey}
          prompts={prompts.map((prompt) => prompt.text)}
          copied={copied}
          onCopy={() => {
            const score = picks.reduce((sum, pick) => sum + pick.points, 0);
            const lines = [
              `Deep Cut${practice ? " (practice)" : ""} — ${score}/${scoreMax}`,
              ...picks.map(
                (pick) =>
                  `${pick.missed ? "Miss" : TIERS[pick.tier].label} · ${pick.title} — ${pick.artist}`,
              ),
            ];
            void navigator.clipboard.writeText(lines.join("\n")).then(() => setCopied(true));
          }}
          onLobby={() => {
            setPractice(false);
            setPhase("lobby");
          }}
          onWhisper={murmur}
        />
      )}
    </main>
  );
}

function NeedleMark({
  onDrop,
  onSpindle,
  onWeight,
}: {
  onDrop?: () => void;
  onSpindle: () => void;
  onWeight: () => void;
}) {
  const [spinKey, setSpinKey] = useState(0);
  const [color, setColor] = useState(0);
  const colors = ["var(--color-accent)", "var(--color-fg)", "var(--color-rust)", "#7eb8c9"];
  function spin(event: { clientX: number; clientY: number }) {
    setSpinKey((key) => key + 1);
    setColor((current) => (current + 1) % colors.length);
    window.dispatchEvent(new CustomEvent("deep-cut-burst", { detail: { x: event.clientX, y: event.clientY } }));
  }
  return (
    <div
      className="record-tilt relative mx-auto h-28 w-28 sm:h-36 sm:w-36"
      onPointerMove={(event) => followPointer(event, true)}
      onPointerLeave={(event) => {
        event.currentTarget.style.setProperty("--rx", "0deg");
        event.currentTarget.style.setProperty("--ry", "0deg");
      }}
    >
      <button
        type="button"
        onClick={(event) => {
          spin(event);
          onDrop?.();
        }}
        className="block"
        aria-label={onDrop ? "Drop the needle" : "Spin the record"}
      >
        <svg viewBox="0 0 160 160" className="h-28 w-28 sm:h-36 sm:w-36" aria-hidden="true">
          <circle cx="80" cy="88" r="52" fill="var(--color-surface-2)" />
          <g key={spinKey} className={spinKey ? "record-spin" : undefined}>
            <circle cx="80" cy="88" r="36" fill="none" stroke={colors[color]} strokeWidth="2" />
            <circle cx="80" cy="88" r="28" fill="none" stroke="var(--color-line)" strokeWidth="1.5" />
            <circle cx="80" cy="88" r="18" fill="var(--color-bg)" />
          </g>
          <circle cx="80" cy="88" r="4" fill={colors[color]} />
          <g className="needle">
            <line x1="118" y1="28" x2="84" y2="84" stroke={colors[color]} strokeWidth="3" strokeLinecap="round" />
            <circle cx="118" cy="28" r="5" fill="var(--color-rust)" />
          </g>
        </svg>
      </button>
      <button
        type="button"
        aria-label="Spindle"
        onClick={(event) => {
          event.stopPropagation();
          spin(event);
          onSpindle();
        }}
        className="absolute top-[55%] left-1/2 size-6 -translate-x-1/2 -translate-y-1/2 rounded-full"
      />
      <button
        type="button"
        aria-label="Counterweight"
        onClick={onWeight}
        className="absolute top-[12%] left-[68%] size-6"
      />
    </div>
  );
}

function Turntable({
  spinning,
  dropKey,
  skipKey,
  urgent,
  pose,
  dust,
  onLabel,
  onArm,
  onDust,
}: {
  spinning: boolean;
  dropKey: number;
  skipKey: number;
  urgent: boolean;
  pose: "cue" | "skip";
  dust: boolean;
  onLabel: () => void;
  onArm: () => void;
  onDust: () => void;
}) {
  return (
    <div className="relative mx-auto h-16 w-28 sm:h-24 sm:w-40">
      <svg viewBox="0 0 160 96" className="h-16 w-28 sm:h-24 sm:w-40" aria-hidden="true">
        <circle cx="46" cy="48" r="40" fill="var(--color-surface)" />
        <g className={spinning ? "vinyl-spin" : undefined} style={{ transformOrigin: "46px 48px" }}>
          <circle cx="46" cy="48" r="33" fill="var(--color-surface-2)" />
          <circle cx="46" cy="48" r="28" fill="none" stroke="var(--color-line)" />
          <circle cx="46" cy="48" r="22" fill="none" stroke="var(--color-line)" />
          <circle cx="46" cy="48" r="16" fill="none" stroke="var(--color-line)" />
          <circle cx="46" cy="48" r="8" fill="var(--color-bg)" />
          <circle cx="46" cy="48" r="2.5" fill={urgent ? "var(--color-rust)" : "var(--color-accent)"} />
        </g>
        {dust && <circle cx="24" cy="62" r="1.4" fill="var(--color-muted)" />}
        <g key={pose === "skip" ? `skip-${skipKey}` : `cue-${dropKey}`} className={pose === "skip" ? "arm-skip" : "needle-arm"}>
          <line x1="118" y1="14" x2="62" y2="60" stroke="var(--color-accent)" strokeWidth="3" strokeLinecap="round" />
          <line x1="62" y1="60" x2="56" y2="73" stroke="var(--color-accent)" strokeWidth="3" strokeLinecap="round" />
          <circle cx="118" cy="14" r="4" fill="var(--color-rust)" />
          <circle cx="56" cy="73" r="2" fill="var(--color-fg)" />
        </g>
      </svg>
      <button
        type="button"
        aria-label="Record label"
        onClick={onLabel}
        className="absolute top-1/2 left-[29%] size-6 -translate-x-1/2 -translate-y-1/2 rounded-full"
      />
      <button type="button" aria-label="Tonearm" onClick={onArm} className="absolute top-[6%] left-[68%] size-8" />
      {dust && (
        <button
          type="button"
          aria-label="Dust"
          onClick={onDust}
          className="absolute top-[62%] left-[15%] size-6 -translate-x-1/2 -translate-y-1/2"
        />
      )}
    </div>
  );
}

function Throwback() {
  const song = throwbackForDay();
  const facts = throwbackFacts(song);
  const [preview, setPreview] = useState<string | null>(null);
  const [listen, setListen] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const [playing, setPlaying] = useState(false);
  const audio = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    let gone = false;
    searchTracks({ data: { q: song.query } })
      .then((rows) => {
        if (gone) return;
        const row = rows.find((item) => item.preview || item.listen) ?? rows[0];
        setPreview(row?.preview ?? null);
        setListen(row?.listen ?? null);
      })
      .catch(() => {
        if (!gone) {
          setPreview(null);
          setListen(null);
        }
      })
      .finally(() => {
        if (!gone) setReady(true);
      });
    return () => {
      gone = true;
      audio.current?.pause();
    };
  }, [song.query]);

  function toggle() {
    if (!preview) return;
    if (playing) {
      audio.current?.pause();
      setPlaying(false);
      return;
    }
    const clip = new Audio(preview);
    audio.current = clip;
    clip.onended = () => setPlaying(false);
    setPlaying(true);
    void clip.play().catch(() => setPlaying(false));
  }

  return (
    <figure className="mt-4 rounded-card border border-line bg-surface px-4 py-3 text-left">
      <figcaption className="text-xs tracking-wide text-accent uppercase">Throwback · {song.year}</figcaption>
      <p className="mt-1 font-display text-2xl leading-tight text-fg">{song.title}</p>
      <p className="text-sm text-muted">{song.artist}</p>
      <ul className="mt-2 flex flex-col gap-1 text-sm leading-snug text-muted">
        {facts.map((fact) => (
          <li key={fact}>{fact}</li>
        ))}
      </ul>
      <div className="mt-3 flex flex-wrap gap-4">
        <button
          type="button"
          onClick={toggle}
          disabled={!preview}
          className="text-sm text-accent disabled:text-muted"
        >
          {!ready ? "Finding the song…" : preview ? (playing ? "Stop preview" : "Play 30-second preview") : "No preview for this one"}
        </button>
        <a
          href={listen || `https://www.youtube.com/results?search_query=${encodeURIComponent(`${song.title} ${song.artist}`)}`}
          target="_blank"
          rel="noreferrer"
          className="text-sm text-accent"
        >
          Play the full song
        </a>
      </div>
    </figure>
  );
}

function FieldNote({ pick, rows }: { pick: SavedPick; rows: Choice[] }) {
  if (pick.missed || !pick.trackId) return null;
  const { mine, others } = comparePick(rows, pick.prompt, pick.trackId);
  const you = mine?.picks ?? 1;
  return (
    <span className="mt-1 block text-sm text-muted">
      {you === 1 ? "Only you dropped this so far." : `You and ${you - 1} other${you === 2 ? "" : "s"} dropped this.`}
      {others.slice(0, 3).map((row) => (
        <span key={row.trackId} className="mt-1 block">
          {row.title} · {row.artist} · {row.picks}
        </span>
      ))}
    </span>
  );
}

function SuggestPrompt() {
  const [text, setText] = useState("");
  const [note, setNote] = useState("");
  const [sending, setSending] = useState(false);

  async function submit(event: { preventDefault: () => void }) {
    event.preventDefault();
    if (sending) return;
    setSending(true);
    try {
      const result = await suggestPrompt({ data: { text } });
      setNote(result.message);
      if (result.ok) setText("");
    } catch {
      setNote("Couldn't save that. Try again.");
    } finally {
      setSending(false);
    }
  }

  return (
    <form onSubmit={submit} className="mt-2 flex flex-col gap-2">
      <label htmlFor="suggest-prompt" className="text-sm text-muted">
        Suggest a future prompt
      </label>
      <input
        id="suggest-prompt"
        value={text}
        maxLength={140}
        onChange={(event) => setText(event.target.value)}
        placeholder="A song that mentions a train"
        className="rounded-card border border-line bg-surface px-3 py-3 text-fg"
      />
      <button type="submit" disabled={sending || text.trim().length < 8} className="rounded-card border border-line px-4 py-3 text-fg disabled:text-muted">
        {sending ? "Saving" : "Add it to the pile"}
      </button>
      {note && <p className="text-sm text-muted">{note}</p>}
    </form>
  );
}

function Lobby({
  day,
  already,
  streak,
  best,
  grails,
  nextLead,
  late,
  onStart,
  onPractice,
  onReview,
  onWhisper,
}: {
  day: string;
  already: Save["today"];
  streak: number;
  best: number;
  grails: Save["grails"];
  nextLead: string;
  late: boolean;
  onStart: () => void;
  onPractice: () => void;
  onReview: () => void;
  onWhisper: (text: string) => void;
}) {
  const root = useRef<HTMLElement>(null);
  const asides: Record<TierId, string> = {
    surface: "Everyone already owns this one.",
    groove: "Familiar, but not the single.",
    deep: "You had to know where to look.",
    vault: "Out of print, or close to it.",
    grail: "If you know, you know.",
  };
  useEffect(() => {
    const node = root.current;
    if (!node || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const motion = gsap.context(() => {
      gsap.from("[data-enter]", {
        y: 14,
        opacity: 0,
        duration: 0.5,
        stagger: 0.06,
        ease: "power2.out",
      });
    }, node);
    return () => motion.revert();
  }, []);
  return (
    <section ref={root} className="flex flex-1 flex-col">
      <div data-enter>
        <NeedleMark
          onDrop={already ? undefined : onStart}
          onSpindle={() => undefined}
          onWeight={() => onWhisper("Counterweight. Tracking force: a light hand.")}
        />
      </div>
      <p data-enter className="mt-1 text-center text-sm text-muted">
        {day}
      </p>
      <h1 data-enter className="mt-1 text-center font-display text-3xl leading-tight text-fg sm:text-4xl">
        Drop the needle.
      </h1>
      <p data-enter className="mt-1 text-center text-sm leading-snug text-muted">
        Four prompts. Twenty-five seconds each.
      </p>
      <div data-enter className="mt-4 flex flex-col gap-2">
        {already ? (
          <>
            <p className="text-center text-sm text-muted">You already played today — {already.score} points.</p>
            <button
              type="button"
              onClick={onReview}
              className="rounded-card bg-accent px-4 py-3 text-base font-medium text-accent-ink"
            >
              See today’s cuts
            </button>
          </>
        ) : (
          <button
            type="button"
            onClick={onStart}
            className="rounded-card bg-accent px-4 py-3 text-base font-medium text-accent-ink"
          >
            Drop the needle
          </button>
        )}
        <div className="grid grid-cols-2 gap-2">
          <button type="button" onClick={onPractice} className="rounded-card border border-line px-3 py-3 text-sm text-fg">
            {already ? "Practice another day" : "Practice first"}
          </button>
          <Link to="/studio" className="rounded-card border border-line px-3 py-3 text-center text-sm text-fg">
            Make a song
          </Link>
        </div>
      </div>
      <p className="mt-6 text-center text-sm leading-relaxed text-muted">
        A track only counts if it fits. Household names stay on the surface. Quieter cuts go deeper. Previews are short
        Apple Music clips.
      </p>
      <ul className="mt-4 grid grid-cols-2 gap-2 text-sm">
        {(Object.keys(TIERS) as TierId[]).map((id) => (
          <li key={id}>
            <button
              type="button"
              onClick={() => onWhisper(asides[id])}
              className="w-full rounded-card border border-line bg-surface px-3 py-2 text-left"
            >
              <span className="block text-fg">{TIERS[id].label}</span>
              <span className="text-muted">{TIERS[id].points} pts</span>
            </button>
          </li>
        ))}
      </ul>
      {late && <p className="mt-3 text-center text-sm text-accent">Late pressing. The building is quiet.</p>}
      {grails.length > 0 && (
        <div className="mt-4">
          <button type="button" onClick={() => onWhisper("The shelf keeps what almost nobody else found.")} className="text-sm text-muted">
            The shelf
          </button>
          <ul className="mt-2 flex gap-2">
            {grails.map((grail) => (
              <li key={grail.trackId}>
                <button
                  type="button"
                  onClick={() => onWhisper(`${grail.title} — ${grail.artist}`)}
                  className="block size-12 overflow-hidden rounded-xl border border-line"
                >
                  {grail.art ? (
                    <img src={grail.art} alt="" className="size-12 object-cover" />
                  ) : (
                    <span className="grid size-12 place-items-center bg-surface-2 text-xs text-accent">HG</span>
                  )}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
      {streak > 0 && (
        <p className="mt-4 text-center text-sm text-muted">
          Soft streak: {streak} day{streak === 1 ? "" : "s"}. Best score: {best}.
          {pressingNote(streak) ? ` ${pressingNote(streak)}` : ""}
        </p>
      )}
      {streak === 0 && best > 0 && <p className="mt-4 text-center text-sm text-muted">Best score: {best}.</p>}
      {already && <p className="mt-3 text-center text-sm text-muted">Tomorrow starts with “{nextLead}”.</p>}
    </section>
  );
}

function RoomAnswers({ prompts, picks }: { prompts: string[]; picks: SavedPick[] }) {
  const [boards, setBoards] = useState<RoomBoard[] | null>(null);
  const [open, setOpen] = useState(false);
  const key = prompts.join("|");
  useEffect(() => {
    let gone = false;
    roomBoards({ data: { prompts } })
      .then((next) => {
        if (!gone) setBoards(next);
      })
      .catch(() => {
        if (!gone) setBoards([]);
      });
    return () => {
      gone = true;
    };
  }, [key]);
  if (!boards?.length) return null;
  return (
    <section className="flex flex-col gap-4">
      <h2 className="text-sm text-muted">Songs that fit</h2>
      {boards.map((board, index) => {
        const yours = picks[index];
        const mine = `${yours?.title ?? ""} ${yours?.artist ?? ""}`.toLowerCase();
        return (
          <article key={board.prompt} className="flex flex-col gap-2 rounded-card border border-line bg-surface p-3">
            <p className="text-sm text-muted">{board.prompt}</p>
            <p className="text-sm text-fg">{board.total.toLocaleString()} different songs in the catalog</p>
            <p className="text-xs tracking-wide text-accent uppercase">Most obvious fits</p>
            <ul className="flex flex-col gap-1">
              {board.common.map((cut) => (
                <li key={`${cut.title}${cut.artist}`} className="flex items-baseline justify-between gap-3 text-sm">
                  <span className="min-w-0 truncate text-fg">
                    {cut.title} <span className="text-muted">· {cut.artist}</span>
                    {`${cut.title} ${cut.artist}`.toLowerCase() === mine ? " · you" : ""}
                  </span>
                  <span className="shrink-0 text-muted">{cut.picks}</span>
                </li>
              ))}
            </ul>
            {open && (
              <>
                <p className="text-xs tracking-wide text-accent uppercase">Almost nobody else</p>
                <ul className="flex flex-col gap-1">
                  {board.unique.map((cut) => (
                    <li key={`${cut.title}${cut.artist}`} className="flex items-baseline justify-between gap-3 text-sm">
                      <span className="min-w-0 truncate text-fg">
                        {cut.title} <span className="text-muted">· {cut.artist}</span>
                      </span>
                      <span className="shrink-0 text-muted">{cut.picks === 1 ? "1 drop" : cut.picks}</span>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </article>
        );
      })}
      <button type="button" onClick={() => setOpen((value) => !value)} className="text-sm text-accent">
        {open ? "Hide the rare ones" : "Show the most unique choices"}
      </button>
    </section>
  );
}

function ScoreBoard({ day, you }: { day: string; you: number }) {
  const [rows, setRows] = useState<{ place: number; score: number; you: boolean }[] | null>(null);
  useEffect(() => {
    let gone = false;
    const player = "";
    todayBoard({ data: { day, player } })
      .then((next) => {
        if (!gone) setRows(next);
      })
      .catch(() => {
        if (!gone) setRows([]);
      });
    return () => {
      gone = true;
    };
  }, [day, you]);
  if (!rows?.length) return null;
  return (
    <section className="flex flex-col gap-2">
      <h2 className="text-sm text-muted">Players today</h2>
      <ol className="flex flex-col gap-1">
        {rows.map((row) => (
          <li key={row.place} className="flex justify-between text-sm">
            <span className="text-fg">{row.you ? "You" : `Player ${row.place}`}</span>
            <span className="text-muted">{row.score}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}

function Results({
  picks,
  scoreMax,
  streak,
  best,
  practice,
  nextLead,
  day,
  prompts,
  copied,
  onCopy,
  onLobby,
  onWhisper,
}: {
  picks: SavedPick[];
  scoreMax: number;
  streak: number;
  best: number;
  practice: boolean;
  nextLead: string;
  day: string;
  prompts: string[];
  copied: boolean;
  onCopy: () => void;
  onLobby: () => void;
  onWhisper: (text: string) => void;
}) {
  const score = picks.reduce((sum, pick) => sum + pick.points, 0);
  const [catalog, setCatalog] = useState(false);
  const empty = picks.every((pick) => pick.missed);
  const note = pressingNote(streak);
  const [field, setField] = useState<Choice[] | null>(null);
  useEffect(() => {
    if (practice) return;
    let gone = false;
    dayAnswers({ data: { day } })
      .then((next) => {
        if (!gone) setField(next);
      })
      .catch(() => {
        if (!gone) setField([]);
      });
    return () => {
      gone = true;
    };
  }, [day, practice]);
  return (
    <section className="flex flex-1 flex-col gap-4">
      <p className="text-sm text-accent">{practice ? "Practice crate" : "Today’s crate"}</p>
      <button
        type="button"
        onClick={() => {
          setCatalog((open) => !open);
          if (score === 400) onWhisper("The whole shelf. That does not happen.");
          else if (empty) onWhisper("An empty crate. Tomorrow is a fresh record.");
        }}
        className="text-left font-display text-4xl text-fg"
      >
        {catalog ? `DC-${String(score).padStart(3, "0")}` : score}
        <span className="text-2xl text-muted"> / {catalog ? "cat." : scoreMax}</span>
      </button>
      <p className="text-sm text-muted">
        {practice
          ? "Practice doesn’t touch your streak or today’s score."
          : `${streak > 0 ? `${streak}-day streak. ` : ""}${best > 0 ? `Best ${best}. ` : ""}${note ? `${note} ` : ""}Every locked track passed the prompt.`}
      </p>
      {!practice && <Throwback />}
      {!practice && <p className="text-sm text-muted">Tomorrow starts with “{nextLead}”.</p>}
      <ul className="flex flex-col gap-3">
        {picks.map((pick, index) => (
          <li
            key={pick.prompt}
            className={`reveal flex gap-3 rounded-card border border-line bg-surface p-3 ${pick.tier === "grail" && !pick.missed ? "grail" : ""}`}
            style={{ animationDelay: `${index * 90}ms` }}
          >
            {pick.art ? (
              <img src={pick.art} alt="" className="size-14 rounded-xl object-cover" />
            ) : (
              <span className="grid size-14 place-items-center rounded-xl bg-surface-2 text-muted">
                <RotateCcw className="size-5" />
              </span>
            )}
            <span className="min-w-0 flex-1">
              <span className="block text-sm text-muted">{pick.prompt}</span>
              <span className="block truncate text-fg">{pick.title}</span>
              <span className="block truncate text-sm text-muted">{pick.artist}</span>
              {pick.note && <span className="block text-sm text-muted">{pick.note}</span>}
              {!practice && field && <FieldNote pick={pick} rows={field} />}
            </span>
            <span className="text-right text-sm">
              <span className="block text-fg">{pick.missed ? "Miss" : TIERS[pick.tier].label}</span>
              <span className="text-muted">{pick.points}</span>
            </span>
          </li>
        ))}
      </ul>
      {!practice && <ScoreBoard day={day} you={score} />}
      <RoomAnswers prompts={prompts} picks={picks} />
      <button type="button" onClick={onCopy} className="rounded-card bg-accent px-4 py-3 font-medium text-accent-ink">
        {copied ? "Copied" : "Copy result"}
      </button>
      <button type="button" onClick={onLobby} className="rounded-card border border-line px-4 py-3 text-fg">
        {practice ? "Leave practice" : "Back"}
      </button>
      <SuggestPrompt />
    </section>
  );
}
