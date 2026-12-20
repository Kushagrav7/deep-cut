import { getCookie, getRequestHeaders } from "@tanstack/react-start/server";
import { getSql } from "@/lib/db";

let ready: Promise<void> | null = null;

function ensure() {
  ready ??= getSql()
    .then((sql) =>
      sql.query(
        `create table if not exists submit_guard (
          day text not null,
          key text not null,
          n integer not null,
          primary key (day, key)
        )`,
      ),
    )
    .then(() => undefined);
  return ready;
}

function dayKey(): string {
  return new Date().toISOString().slice(0, 10);
}

function who() {
  const player = getCookie("dc_player") || "anon";
  const ip = (getRequestHeaders().get("x-forwarded-for") ?? "").split(",")[0]?.trim().slice(0, 64) || "noip";
  return { player: player.slice(0, 80), ip };
}

async function bump(day: string, key: string, max: number): Promise<boolean> {
  const sql = await getSql();
  const rows = await sql.query<{ n: number }>("select n from submit_guard where day = $1 and key = $2", [day, key]);
  if ((Number(rows[0]?.n) || 0) >= max) return false;
  await sql.query(
    `insert into submit_guard (day, key, n) values ($1, $2, 1)
     on conflict (day, key) do update set n = submit_guard.n + 1`,
    [day, key],
  );
  return true;
}

/** Per-minute caps for one browser cookie and one network. Both have to pass. */
export async function charge(scope: string, perPlayer: number, perIp: number): Promise<boolean> {
  await ensure();
  const { player, ip } = who();
  const day = dayKey();
  const minute = Math.floor(Date.now() / 60000);
  const ipOk = await bump(day, `${scope}:i:${ip}:${minute}`, perIp);
  if (!ipOk) return false;
  return bump(day, `${scope}:p:${player}:${minute}`, perPlayer);
}

/** One calendar day, per browser cookie. */
export async function chargeDaily(scope: string, max: number): Promise<boolean> {
  await ensure();
  const { player } = who();
  return bump(dayKey(), `${scope}:d:${player}`, max);
}
