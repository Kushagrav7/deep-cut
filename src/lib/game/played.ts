import { createServerFn } from "@tanstack/react-start";
import { getCookie, getRequestHeaders, setCookie } from "@tanstack/react-start/server";
import { getSql } from "@/lib/db";
import { localFit } from "./local-fit";
import { tierForTrack, type TierId } from "./score";

const PLAYER = "dc_player";
const PLAYED = "dc_played";
const YEAR = 60 * 60 * 24 * 400;
const DAY = 60 * 60 * 24 * 2;
const IP_CAP = 8;

type Incoming = {
  prompt: string;
  trackId: string;
  title: string;
  artist: string;
  art: string;
  missed: boolean;
  durationMs: number;
  year: number | null;
};

export type RememberedPick = {
  prompt: string;
  trackId: string;
  title: string;
  artist: string;
  art: string;
  tier: TierId;
  points: number;
  missed: boolean;
  note?: string;
};

type Remembered = { day: string; score: number; picks: RememberedPick[] };

let ready: Promise<void> | null = null;

function ensureGuard() {
  ready ??= getSql()
    .then(async (sql) => {
      await sql.query(
        `create table if not exists submit_guard (
          day text not null,
          key text not null,
          n integer not null,
          primary key (day, key)
        )`,
      );
      await sql.query(
        `create table if not exists daily_scores (
          day text not null,
          player text not null,
          score integer not null,
          primary key (day, player)
        )`,
      );
      await sql.query(
        `create table if not exists daily_picks (
          day text not null,
          prompt text not null,
          track_id text not null,
          title text not null,
          artist text not null,
          art text not null default '',
          picks integer not null default 1,
          primary key (day, prompt, track_id)
        )`,
      );
    })
    .then(() => undefined);
  return ready;
}

function cookieBase(maxAge: number) {
  return { path: "/", httpOnly: true, secure: true, sameSite: "lax" as const, maxAge };
}

function playerId(): string {
  const existing = getCookie(PLAYER);
  if (existing && /^[0-9a-f-]{16,80}$/i.test(existing)) return existing;
  const id = crypto.randomUUID();
  setCookie(PLAYER, id, cookieBase(YEAR));
  return id;
}

function readRemembered(): Remembered | null {
  const raw = getCookie(PLAYED);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(decodeURIComponent(raw)) as Remembered;
    if (!parsed?.day || !Array.isArray(parsed.picks)) return null;
    return parsed;
  } catch {
    return null;
  }
}

function writeRemembered(value: Remembered) {
  setCookie(PLAYED, encodeURIComponent(JSON.stringify(value)), cookieBase(DAY));
}

function clientIp(): string | null {
  const headers = getRequestHeaders();
  const raw = headers.get("x-forwarded-for") ?? "";
  const ip = raw.split(",")[0]?.trim();
  if (!ip) return null;
  return ip.slice(0, 64);
}

async function lookup(trackId: string): Promise<{ title: string; artist: string; durationMs: number; year: number | null } | null> {
  if (!/^\d{2,20}$/.test(trackId)) return null;
  try {
    const res = await fetch(`https://itunes.apple.com/lookup?id=${trackId}`, {
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) return null;
    const json = (await res.json()) as {
      results?: { trackName?: string; artistName?: string; trackTimeMillis?: number; releaseDate?: string }[];
    };
    const row = json.results?.[0];
    if (!row?.trackName) return null;
    return {
      title: row.trackName,
      artist: row.artistName ?? "",
      durationMs: row.trackTimeMillis ?? 0,
      year: row.releaseDate ? Number(row.releaseDate.slice(0, 4)) || null : null,
    };
  } catch {
    return null;
  }
}

export const loadPlayed = createServerFn({ method: "GET" })
  .validator((data: { day: string }) => ({ day: (data?.day ?? "").slice(0, 10) }))
  .handler(async ({ data }) => {
    playerId();
    const remembered = readRemembered();
    if (!remembered || remembered.day !== data.day) return { played: false as const, picks: [] as RememberedPick[], score: 0 };
    return { played: true as const, picks: remembered.picks, score: remembered.score };
  });

export const commitPlayed = createServerFn({ method: "POST" })
  .validator((data: { day: string; picks: Incoming[] }) => ({
    day: (data?.day ?? "").slice(0, 10),
    picks: (data?.picks ?? []).slice(0, 4).map((pick) => ({
      prompt: (pick.prompt ?? "").slice(0, 180),
      trackId: (pick.trackId ?? "").slice(0, 40),
      title: (pick.title ?? "").slice(0, 180),
      artist: (pick.artist ?? "").slice(0, 180),
      art: (pick.art ?? "").slice(0, 300),
      missed: Boolean(pick.missed),
      durationMs: Number(pick.durationMs) || 0,
      year: pick.year ?? null,
    })),
  }))
  .handler(async ({ data }): Promise<{ ok: boolean; already: boolean; score: number; picks: RememberedPick[]; message: string }> => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(data.day) || data.picks.length !== 4) {
      return { ok: false, already: false, score: 0, picks: [], message: "That day could not be saved." };
    }
    const player = playerId();
    const prior = readRemembered();
    if (prior?.day === data.day) {
      return { ok: true, already: true, score: prior.score, picks: prior.picks, message: "You already played today." };
    }
    await ensureGuard();
    const sql = await getSql();
    const existing = await sql.query<{ score: number }>("select score from daily_scores where day = $1 and player = $2", [
      data.day,
      player,
    ]);
    if (existing.length) {
      return { ok: true, already: true, score: Number(existing[0].score) || 0, picks: prior?.picks ?? [], message: "You already played today." };
    }
    const ip = clientIp();
    if (ip) {
      const rows = await sql.query<{ n: number }>("select n from submit_guard where day = $1 and key = $2", [data.day, `ip:${ip}`]);
      if ((Number(rows[0]?.n) || 0) >= IP_CAP) {
        return { ok: false, already: false, score: 0, picks: [], message: "Too many games from this network today." };
      }
    }

    const scored: RememberedPick[] = [];
    for (const pick of data.picks) {
      if (pick.missed || !pick.trackId) {
        scored.push({
          prompt: pick.prompt,
          trackId: "",
          title: "No drop",
          artist: "Time ran out",
          art: "",
          tier: "surface",
          points: 0,
          missed: true,
        });
        continue;
      }
      const live = await lookup(pick.trackId);
      const title = live?.title ?? pick.title;
      const artist = live?.artist ?? pick.artist;
      const verdict = localFit(pick.prompt, title, artist, live?.durationMs ?? pick.durationMs, live?.year ?? pick.year);
      if (!verdict.fits) {
        return { ok: false, already: false, score: 0, picks: [], message: `${title} — ${verdict.reason}` };
      }
      const tier = tierForTrack(pick.trackId, title, artist);
      scored.push({
        prompt: pick.prompt,
        trackId: pick.trackId,
        title,
        artist,
        art: pick.art,
        tier: tier.id,
        points: tier.points,
        missed: false,
        note: verdict.reason,
      });
    }

    const score = scored.reduce((sum, pick) => sum + pick.points, 0);
    await sql.query(
      `insert into daily_scores (day, player, score) values ($1, $2, $3)
       on conflict (day, player) do update set score = greatest(daily_scores.score, excluded.score)`,
      [data.day, player, score],
    );
    for (const pick of scored) {
      if (pick.missed || !pick.trackId) continue;
      await sql.query(
        `insert into daily_picks (day, prompt, track_id, title, artist, art, picks)
         values ($1, $2, $3, $4, $5, $6, 1)
         on conflict (day, prompt, track_id)
         do update set picks = daily_picks.picks + 1, title = excluded.title, artist = excluded.artist`,
        [data.day, pick.prompt, pick.trackId, pick.title, pick.artist, pick.art],
      );
    }
    if (ip) {
      await sql.query(
        `insert into submit_guard (day, key, n) values ($1, $2, 1)
         on conflict (day, key) do update set n = submit_guard.n + 1`,
        [data.day, `ip:${ip}`],
      );
    }
    const remembered = { day: data.day, score, picks: scored };
    writeRemembered(remembered);
    return { ok: true, already: false, score, picks: scored, message: "Saved." };
  });
