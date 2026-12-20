import { createServerFn } from "@tanstack/react-start";
import { getSql } from "@/lib/db";
import { chargeDaily } from "./guard";

import { topPerPrompt, type RankedChoice } from "./rank";

export type Choice = RankedChoice;
export { topPerPrompt };

type Incoming = {
  prompt: string;
  trackId: string;
  title: string;
  artist: string;
  art: string;
};

let tableReady: Promise<void> | null = null;

function ensureTable() {
  tableReady ??= getSql()
    .then((sql) =>
      sql.query(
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
      ),
    )
    .then(() => undefined);
  return tableReady;
}

export const recordChoices = createServerFn({ method: "POST" })
  .validator((data: { day: string; picks: Incoming[] }) => ({
    day: (data.day ?? "").slice(0, 10),
    picks: (data.picks ?? []).slice(0, 8).map((pick) => ({
      prompt: (pick.prompt ?? "").slice(0, 180),
      trackId: (pick.trackId ?? "").slice(0, 40),
      title: (pick.title ?? "").slice(0, 180),
      artist: (pick.artist ?? "").slice(0, 180),
      art: (pick.art ?? "").slice(0, 300),
    })),
  }))
  .handler(async ({ data }) => {
    const picks = data.picks.filter((pick) => pick.trackId && pick.prompt && data.day);
    if (!picks.length) return;
    if (!(await chargeDaily("picks", 4))) return;
    const sql = await getSql();
    await ensureTable();
    await sql.query("delete from daily_picks where day < $1", [shiftDay(data.day, -40)]);
    for (const pick of picks) {
      await sql.query(
        `insert into daily_picks (day, prompt, track_id, title, artist, art, picks)
         values ($1, $2, $3, $4, $5, $6, 1)
         on conflict (day, prompt, track_id)
         do update set picks = daily_picks.picks + 1, title = excluded.title, artist = excluded.artist, art = excluded.art`,
        [data.day, pick.prompt, pick.trackId, pick.title, pick.artist, pick.art],
      );
    }
  });

export const dayAnswers = createServerFn({ method: "GET" })
  .validator((data: { day: string }) => ({ day: (data.day ?? "").slice(0, 10) }))
  .handler(async ({ data }): Promise<Choice[]> => {
    if (!data.day) return [];
    const sql = await getSql();
    await ensureTable();
    const rows = await sql.query<{
      prompt: string;
      track_id: string;
      title: string;
      artist: string;
      art: string;
      picks: number;
    }>(
      "select prompt, track_id, title, artist, art, picks from daily_picks where day = $1 order by picks desc",
      [data.day],
    );
    return rows.map((row) => ({
      prompt: row.prompt,
      trackId: row.track_id,
      title: row.title,
      artist: row.artist,
      art: row.art,
      picks: Number(row.picks) || 0,
    }));
  });

export const topChoices = createServerFn({ method: "GET" })
  .validator((data: { day: string }) => ({ day: (data.day ?? "").slice(0, 10) }))
  .handler(async ({ data }): Promise<Choice[]> => {
    if (!data.day) return [];
    const sql = await getSql();
    await ensureTable();
    const rows = await sql.query<{
      prompt: string;
      track_id: string;
      title: string;
      artist: string;
      art: string;
      picks: number;
    }>(
      "select prompt, track_id, title, artist, art, picks from daily_picks where day = $1 order by picks desc",
      [data.day],
    );
    return topPerPrompt(
      rows.map((row) => ({
        prompt: row.prompt,
        trackId: row.track_id,
        title: row.title,
        artist: row.artist,
        art: row.art,
        picks: Number(row.picks) || 0,
      })),
    );
  });

function shiftDay(day: string, delta: number): string {
  const [y, m, d] = day.split("-").map(Number);
  const date = new Date(Date.UTC(y, (m || 1) - 1, d || 1));
  date.setUTCDate(date.getUTCDate() + delta);
  const mm = String(date.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(date.getUTCDate()).padStart(2, "0");
  return `${date.getUTCFullYear()}-${mm}-${dd}`;
}
