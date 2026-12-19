import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { Disc3, Play, RotateCcw, Search } from "lucide-react";
import { judgeFit } from "@/lib/game/fit";
import { dayLabel, promptsForDay, PROMPTS_PER_DAY, SECONDS, todayKey, todaysPrompts } from "@/lib/game/prompts";
import { searchTracks, type CatalogTrack } from "@/lib/game/search";
import { TIERS, tierForTrack, type TierId } from "@/lib/game/score";
import { commitDay, loadSave, type SavedPick, type Save } from "@/lib/game/storage";

export const Route = createFileRoute("/")({ component: Home });

type Phase = "lobby" | "play" | "results";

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
  const [logoTaps, setLogoTaps] = useState(0);
  const whisperTimer = useRef(0);
  const [spinning, setSpinning] = useState(false);
  const [skipKey, setSkipKey] = useState(0);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const locked = useRef(false);
  const paused = useRef(false);
  const daily = todaysPrompts();
  const prompts = practice ? promptsForDay(daily[0].dayIndex + 11) : daily;

  useEffect(() => {
    setSave(loadSave());
  }, []);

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
    if (q.length < 2) {
      setResults([]);
      setSearching(false);
      setSearchError("");
      return;
    }
    setSearching(true);
    const handle = window.setTimeout(() => {
      searchTracks({ data: { q } })
        .then((rows) => {
          setResults(rows);
          setSearchError(rows.length ? "" : "Nothing under that name.");
        })
        .catch(() => {
          setResults([]);
          setSearchError("Search is unavailable. Try again.");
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

  function finish(nextPicks: SavedPick[]) {
    stopPreview();
    const score = nextPicks.reduce((sum, pick) => sum + pick.points, 0);
    if (!practice) {
      const next = commitDay(dateKey, nextPicks, score);
      setSave(next);
    }
    setPicks(nextPicks);
    setPhase("results");
  }

  function lock(track: CatalogTrack | null, note = "") {
    if (locked.current || phase !== "play") return;
    locked.current = true;
    paused.current = false;
    stopPreview();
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
      setSkipKey((key) => key + 1);
      setRejectNote("You already dropped that recording today.");
      return;
    }
    paused.current = true;
    stopPreview();
    setCheckingId(track.id);
    setRejectNote("");
    try {
      const verdict = await judgeFit({
        data: {
          prompt: prompts[step].text,
          title: track.title,
          artist: track.artist,
          album: track.album,
          durationMs: track.durationMs,
          year: track.year,
        },
      });
      if (locked.current) return;
      if (!verdict.fits) {
        paused.current = false;
        setSkipKey((key) => key + 1);
        setRejectNote(`${track.title} — ${verdict.reason}`);
        setCheckingId(null);
        return;
      }
      lock(track, verdict.reason);
    } catch {
      if (!locked.current) {
        paused.current = false;
        setRejectNote("Couldn't check that track. Try it again.");
        setCheckingId(null);
      }
    }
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

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-lg flex-col px-5 py-8">
      <header className="mb-8 flex items-center justify-between">
        <button
          type="button"
          onClick={() => {
            const next = logoTaps + 1;
            setLogoTaps(next);
            if (next === 4) murmur("Almost at the run-out.");
            if (next === 7) murmur("Run-out groove: a very good ear.");
          }}
          className="font-display text-lg tracking-tight text-fg"
        >
          Deep Cut
        </button>
        <p className="text-sm text-muted">{save && save.streak > 0 ? `${save.streak}-day streak` : "Daily"}</p>
      </header>

      {whisper && <p className="-mt-4 mb-4 text-center text-sm text-accent">{whisper}</p>}

      {phase === "lobby" && (
        <Lobby
          day={dayLabel(prompts[0].dayIndex)}
          already={already}
          streak={save?.streak ?? 0}
          best={save?.best ?? 0}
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
        <section className="flex flex-1 flex-col gap-5">
          <div className="flex items-center justify-between text-sm text-muted">
            <span>
              {step + 1} of {prompts.length}
            </span>
            <span className={secondsLeft < 6 && !checkingId ? "text-rust" : "text-fg"}>
              {checkingId ? "Paused" : `${Math.ceil(secondsLeft)}s`}
            </span>
          </div>
          <div className="h-1 overflow-hidden rounded-full bg-surface-2">
            <div className="h-full bg-accent" style={{ width: `${(secondsLeft / SECONDS) * 100}%` }} />
          </div>
          <h1 className="font-display text-3xl leading-tight text-fg">{prompts[step].text}</h1>
          <Turntable
            spinning={spinning}
            cueKey={step}
            skipKey={skipKey}
            urgent={secondsLeft < 6 && !checkingId}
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
            <Search className="pointer-events-none absolute top-3.5 left-3.5 size-5 text-muted" />
            <input
              autoFocus
              value={query}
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
          {rejectNote && <p className="text-sm text-rust">{rejectNote}</p>}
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
                    className="flex min-w-0 flex-1 items-center rounded-card border border-line bg-surface px-3 py-2 text-left disabled:opacity-60"
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-fg">{track.title}</span>
                      <span className="block truncate text-sm text-muted">
                        {track.artist}
                        {track.durationMs ? ` · ${formatClock(track.durationMs)}` : ""}
                        {checkingId === track.id ? " · checking…" : ""}
                      </span>
                    </span>
                  </button>
                </div>
              </li>
            ))}
          </ul>
          <p className="mt-auto text-sm text-muted">
            Tap a row to submit. Tap the art to preview. The clock pauses while a track is checked.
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
          onLobby={() => setPhase("lobby")}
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
  return (
    <div className="relative mx-auto h-36 w-36">
      <button type="button" onClick={onDrop} disabled={!onDrop} className="block disabled:cursor-default" aria-label="Drop the needle">
        <svg viewBox="0 0 160 160" className="h-36 w-36" aria-hidden="true">
          <circle cx="80" cy="88" r="52" fill="var(--color-surface-2)" />
          <circle cx="80" cy="88" r="36" fill="none" stroke="var(--color-line)" strokeWidth="2" />
          <circle cx="80" cy="88" r="18" fill="var(--color-bg)" />
          <circle cx="80" cy="88" r="4" fill="var(--color-accent)" />
          <g className="needle">
            <line x1="118" y1="28" x2="84" y2="84" stroke="var(--color-accent)" strokeWidth="3" strokeLinecap="round" />
            <circle cx="118" cy="28" r="5" fill="var(--color-rust)" />
          </g>
        </svg>
      </button>
      <button
        type="button"
        aria-label="Spindle"
        onClick={onSpindle}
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

const SPINDLE = { x: 48, y: 46 };
const PIVOT = { x: 112, y: 16 };
const PIVOT_TO_SPINDLE = Math.hypot(PIVOT.x - SPINDLE.x, PIVOT.y - SPINDLE.y);
const ARM_LENGTH = 75;
const LEAD_IN = 32;
const INNER_GROOVE = 15;
const GROOVE_STEP = 2;
const HEADSHELL = 16;
const HEADSHELL_BEND = (23 * Math.PI) / 180;

function stylusOnGroove(radius: number) {
  const dx = SPINDLE.x - PIVOT.x;
  const dy = SPINDLE.y - PIVOT.y;
  const dist = Math.hypot(dx, dy);
  const reach = (ARM_LENGTH * ARM_LENGTH - radius * radius + dist * dist) / (2 * dist);
  const height = Math.sqrt(Math.max(0, ARM_LENGTH * ARM_LENGTH - reach * reach));
  const midX = PIVOT.x + (reach * dx) / dist;
  const midY = PIVOT.y + (reach * dy) / dist;
  const offsetX = (-dy * height) / dist;
  const offsetY = (dx * height) / dist;
  const first = { x: midX + offsetX, y: midY + offsetY };
  const second = { x: midX - offsetX, y: midY - offsetY };
  return first.x >= second.x ? first : second;
}

function headshellJoint(tip: { x: number; y: number }) {
  let bestAngle = Math.PI * 0.9;
  let bestError = Infinity;
  const consider = (headAngle: number) => {
    const joint = {
      x: tip.x - Math.cos(headAngle) * HEADSHELL,
      y: tip.y - Math.sin(headAngle) * HEADSHELL,
    };
    const tubeAngle = Math.atan2(joint.y - PIVOT.y, joint.x - PIVOT.x);
    let bend = headAngle - tubeAngle;
    while (bend > Math.PI) bend -= Math.PI * 2;
    while (bend < -Math.PI) bend += Math.PI * 2;
    const error = Math.abs(bend - HEADSHELL_BEND);
    if (error < bestError) {
      bestError = error;
      bestAngle = headAngle;
    }
  };
  for (let step = 0; step <= 120; step += 1) {
    consider(Math.PI * 0.45 + (step / 120) * Math.PI * 0.9);
  }
  const coarse = bestAngle;
  for (let step = -20; step <= 20; step += 1) {
    consider(coarse + step * 0.002);
  }
  const joint = {
    x: tip.x - Math.cos(bestAngle) * HEADSHELL,
    y: tip.y - Math.sin(bestAngle) * HEADSHELL,
  };
  const tubeAngle = Math.atan2(joint.y - PIVOT.y, joint.x - PIVOT.x);
  let bend = bestAngle - tubeAngle;
  while (bend > Math.PI) bend -= Math.PI * 2;
  while (bend < -Math.PI) bend += Math.PI * 2;
  return { x: joint.x, y: joint.y, bend };
}

function prefersReducedMotion() {
  return typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function Turntable({
  spinning,
  cueKey,
  skipKey,
  urgent,
  dust,
  onLabel,
  onArm,
  onDust,
}: {
  spinning: boolean;
  cueKey: number;
  skipKey: number;
  urgent: boolean;
  dust: boolean;
  onLabel: () => void;
  onArm: () => void;
  onDust: () => void;
}) {
  const [radius, setRadius] = useState(LEAD_IN);
  const [cueing, setCueing] = useState(false);

  useEffect(() => {
    if (prefersReducedMotion()) {
      setRadius(LEAD_IN);
      setCueing(false);
      return;
    }
    setCueing(true);
    setRadius(LEAD_IN + 3.5);
    const started = performance.now();
    let frame = 0;
    const tick = (now: number) => {
      const t = Math.min(1, (now - started) / 520);
      const eased = 1 - (1 - t) * (1 - t);
      setRadius(LEAD_IN + 3.5 * (1 - eased));
      if (t < 1) frame = requestAnimationFrame(tick);
      else setCueing(false);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [cueKey]);

  useEffect(() => {
    if (!spinning || cueing || prefersReducedMotion()) return;
    let frame = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      setRadius((current) => Math.max(INNER_GROOVE, current - dt * 0.45));
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [spinning, cueing]);

  useEffect(() => {
    if (!skipKey) return;
    setRadius((current) => Math.max(INNER_GROOVE, current - GROOVE_STEP));
  }, [skipKey]);

  const tip = stylusOnGroove(radius);
  const joint = headshellJoint(tip);
  const bendDegrees = Math.round((joint.bend * 180) / Math.PI);

  return (
    <div
      className="relative mx-auto h-24 w-40"
      data-arm-length={ARM_LENGTH}
      data-pivot-spindle={PIVOT_TO_SPINDLE.toFixed(2)}
      data-stylus-radius={radius.toFixed(2)}
      data-headshell-bend={bendDegrees}
      data-cueing={cueing ? "true" : "false"}
    >
      <svg viewBox="0 0 160 92" className="h-24 w-40" aria-hidden="true">
        <g className={spinning ? "vinyl-spin" : undefined} style={{ transformOrigin: `${SPINDLE.x}px ${SPINDLE.y}px` }}>
          <circle cx={SPINDLE.x} cy={SPINDLE.y} r="34" fill="var(--color-surface-2)" />
          <circle cx={SPINDLE.x} cy={SPINDLE.y} r="24" fill="none" stroke="var(--color-line)" />
          <circle cx={SPINDLE.x} cy={SPINDLE.y} r="14" fill="none" stroke="var(--color-line)" />
          <circle cx={SPINDLE.x} cy={SPINDLE.y} r="5" fill={urgent ? "var(--color-rust)" : "var(--color-accent)"} />
        </g>
        {dust && <circle cx="30" cy="60" r="1.4" fill="var(--color-muted)" />}
        <g className="needle-arm">
          <line
            x1={PIVOT.x}
            y1={PIVOT.y}
            x2={joint.x}
            y2={joint.y}
            stroke="var(--color-accent)"
            strokeWidth="3"
            strokeLinecap="round"
          />
          <line
            x1={joint.x}
            y1={joint.y}
            x2={tip.x}
            y2={tip.y}
            stroke="var(--color-accent)"
            strokeWidth="3.4"
            strokeLinecap="round"
          />
          <circle cx={PIVOT.x} cy={PIVOT.y} r="4" fill="var(--color-rust)" />
        </g>
      </svg>
      <button
        type="button"
        aria-label="Record label"
        onClick={onLabel}
        className="absolute top-[50%] left-[30%] size-5 -translate-x-1/2 -translate-y-1/2 rounded-full"
      />
      <button type="button" aria-label="Tonearm" onClick={onArm} className="absolute top-[10%] left-[66%] size-7" />
      {dust && (
        <button
          type="button"
          aria-label="Dust"
          onClick={onDust}
          className="absolute top-[62%] left-[16%] size-5 -translate-x-1/2 -translate-y-1/2"
        />
      )}
    </div>
  );
}

function Lobby({
  day,
  already,
  streak,
  best,
  onStart,
  onPractice,
  onReview,
  onWhisper,
}: {
  day: string;
  already: Save["today"];
  streak: number;
  best: number;
  onStart: () => void;
  onPractice: () => void;
  onReview: () => void;
  onWhisper: (text: string) => void;
}) {
  const asides: Record<TierId, string> = {
    surface: "Everyone already owns this one.",
    groove: "Familiar, but not the single.",
    deep: "You had to know where to look.",
    vault: "Out of print, or close to it.",
    grail: "If you know, you know.",
  };
  return (
    <section className="flex flex-1 flex-col">
      <NeedleMark
        onDrop={already ? undefined : onStart}
        onSpindle={() => onWhisper("Pressed at 33⅓. The label just says Deep Cut.")}
        onWeight={() => onWhisper("Counterweight. Tracking force: a light hand.")}
      />
      <p className="mt-2 text-center text-sm tracking-wide text-accent uppercase">{day}</p>
      <h1 className="mt-3 text-center font-display text-4xl leading-tight text-fg">Drop the needle.</h1>
      <p className="mt-3 text-center text-base leading-relaxed text-muted">
        Four prompts. Twenty-five seconds each. A track only counts if it actually fits. Household names stay
        on the surface. Quieter catalog cuts go deeper.
      </p>
      <ul className="mt-6 grid grid-cols-2 gap-2 text-sm">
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
      {streak > 0 && (
        <p className="mt-4 text-center text-sm text-muted">
          Soft streak: {streak} day{streak === 1 ? "" : "s"}. Best score: {best}.
        </p>
      )}
      {streak === 0 && best > 0 && (
        <p className="mt-4 text-center text-sm text-muted">Best score: {best}.</p>
      )}
      <div className="mt-auto flex flex-col gap-3 pt-8">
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
            <button type="button" onClick={onPractice} className="rounded-card border border-line px-4 py-3 text-fg">
              Practice another day
            </button>
          </>
        ) : (
          <>
            <button
              type="button"
              onClick={onStart}
              className="rounded-card bg-accent px-4 py-3 text-base font-medium text-accent-ink"
            >
              Drop the needle
            </button>
            <button type="button" onClick={onPractice} className="rounded-card border border-line px-4 py-3 text-fg">
              Practice first
            </button>
          </>
        )}
      </div>
    </section>
  );
}

function Results({
  picks,
  scoreMax,
  streak,
  best,
  practice,
  copied,
  onCopy,
  onLobby,
}: {
  picks: SavedPick[];
  scoreMax: number;
  streak: number;
  best: number;
  practice: boolean;
  copied: boolean;
  onCopy: () => void;
  onLobby: () => void;
}) {
  const score = picks.reduce((sum, pick) => sum + pick.points, 0);
  const [catalog, setCatalog] = useState(false);
  return (
    <section className="flex flex-1 flex-col gap-4">
      <p className="text-sm text-accent">{practice ? "Practice crate" : "Today’s crate"}</p>
      <button type="button" onClick={() => setCatalog((open) => !open)} className="text-left font-display text-4xl text-fg">
        {catalog ? `DC-${String(score).padStart(3, "0")}` : score}
        <span className="text-2xl text-muted"> / {catalog ? "cat." : scoreMax}</span>
      </button>
      <p className="text-sm text-muted">
        {practice
          ? "Practice doesn’t touch your streak or today’s score."
          : `${streak > 0 ? `${streak}-day streak. ` : ""}${best > 0 ? `Best ${best}. ` : ""}Every locked track passed the prompt.`}
      </p>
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
            </span>
            <span className="text-right text-sm">
              <span className="block text-fg">{pick.missed ? "Miss" : TIERS[pick.tier].label}</span>
              <span className="text-muted">{pick.points}</span>
            </span>
          </li>
        ))}
      </ul>
      <button type="button" onClick={onCopy} className="rounded-card bg-accent px-4 py-3 font-medium text-accent-ink">
        {copied ? "Copied" : "Copy result"}
      </button>
      <button type="button" onClick={onLobby} className="rounded-card border border-line px-4 py-3 text-fg">
        Back
      </button>
    </section>
  );
}
