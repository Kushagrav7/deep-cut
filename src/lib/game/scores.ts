import { createServerFn } from "@tanstack/react-start";
import { getCookie } from "@tanstack/react-start/server";
import { getSql } from "@/lib/db";
import { charge } from "./guard";

let ready: Promise<void> | null = null;

function ensureScores() {
  ready ??= getSql()
    .then((sql) =>
      sql.query(
        `create table if not exists daily_scores (
          day text not null,
          player text not null,
          score integer not null,
          primary key (day, player)
        )`,
      ),
    )
    .then(() => undefined);
  return ready;
}

export const recordScore = createServerFn({ method: "POST" })
  .validator((data: { day: string; player: string; score: number }) => ({
    day: (data.day ?? "").slice(0, 10),
    player: (data.player ?? "").slice(0, 80),
    score: Math.max(0, Math.min(400, Math.round(Number(data.score) || 0))),
  }))
  .handler(async ({ data }) => {
    const player = getCookie("dc_player");
    if (!data.day || !player) return;
    if (!(await charge("score", 2, 4))) return;
    await ensureScores();
    const sql = await getSql();
    await sql.query(
      `insert into daily_scores (day, player, score)
       values ($1, $2, $3)
       on conflict (day, player) do nothing`,
      [data.day, player, data.score],
    );
  });

export const todayBoard = createServerFn({ method: "GET" })
  .validator((data: { day: string; player: string }) => ({
    day: (data.day ?? "").slice(0, 10),
    player: (data.player ?? "").slice(0, 80),
  }))
  .handler(async ({ data }): Promise<{ place: number; score: number; you: boolean }[]> => {
    if (!data.day) return [];
    await ensureScores();
    const sql = await getSql();
    const rows = await sql.query<{ player: string; score: number }>(
      "select player, score from daily_scores where day = $1 order by score desc, player asc limit 20",
      [data.day],
    );
    const player = getCookie("dc_player") ?? "";
    return rows.map((row, index) => ({
      place: index + 1,
      score: Number(row.score) || 0,
      you: player !== "" && row.player === player,
    }));
  });
