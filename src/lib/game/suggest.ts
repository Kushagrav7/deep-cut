import { createServerFn } from "@tanstack/react-start";
import { getCookie, getRequestHeaders } from "@tanstack/react-start/server";
import { getSql } from "@/lib/db";
import { builtInPool, dayNumberFromKey, promptsFromPool } from "./prompts";

let ready: Promise<void> | null = null;

function ensurePromptTables() {
  ready ??= getSql()
    .then(async (sql) => {
      await sql.query(
        `create table if not exists prompt_suggestions (
          text text primary key,
          created_at text not null
        )`,
      );
      await sql.query("create unique index if not exists prompt_suggestions_lower on prompt_suggestions (lower(text))");
      await sql.query(
        `create table if not exists prompt_days (
          day text primary key,
          prompts text not null
        )`,
      );
      await sql.query(
        `create table if not exists submit_guard (
          day text not null,
          key text not null,
          n integer not null,
          primary key (day, key)
        )`,
      );
    })
    .then(() => undefined);
  return ready;
}

function cleanPrompt(text: string): string {
  return text
    .replace(/\s+/g, " ")
    .trim()
    .replace(/[.!?]+$/g, "")
    .trim()
    .slice(0, 140);
}

export const suggestPrompt = createServerFn({ method: "POST" })
  .validator((data: { text: string }) => ({ text: cleanPrompt(data?.text ?? "") }))
  .handler(async ({ data }): Promise<{ ok: boolean; message: string; count: number }> => {
    const text = data.text;
    const words = text.split(" ").filter(Boolean);
    if (text.length < 8 || words.length < 2) {
      return { ok: false, message: "Give it a little more. A prompt needs a few words.", count: 0 };
    }
    const known = new Set(builtInPool().map((prompt) => prompt.toLowerCase()));
    const thanks = { ok: true, message: "Thanks. It’ll show up on a future day.", count: 0 };
    if (known.has(text.toLowerCase())) return thanks;
    await ensurePromptTables();
    const sql = await getSql();
    const player = getCookie("dc_player") || "guest";
    const day = new Date().toISOString().slice(0, 10);
    const used = await sql.query<{ n: number }>("select n from submit_guard where day = $1 and key = $2", [
      day,
      `suggest:${player}`,
    ]);
    if ((Number(used[0]?.n) || 0) >= 8) return thanks;
    const ip = (getRequestHeaders().get("x-forwarded-for") ?? "").split(",")[0]?.trim().slice(0, 64);
    if (ip) {
      const net = await sql.query<{ n: number }>("select n from submit_guard where day = $1 and key = $2", [day, `suggest-ip:${ip}`]);
      if ((Number(net[0]?.n) || 0) >= 30) return thanks;
    }
    const dupes = await sql.query<{ text: string }>("select text from prompt_suggestions where lower(text) = lower($1)", [
      text,
    ]);
    if (dupes.length) return thanks;
    try {
      await sql.query("insert into prompt_suggestions (text, created_at) values ($1, $2)", [text, new Date().toISOString()]);
      await sql.query(
        `insert into submit_guard (day, key, n) values ($1, $2, 1)
         on conflict (day, key) do update set n = submit_guard.n + 1`,
        [day, `suggest:${player}`],
      );
      if (ip) {
        await sql.query(
          `insert into submit_guard (day, key, n) values ($1, $2, 1)
           on conflict (day, key) do update set n = submit_guard.n + 1`,
          [day, `suggest-ip:${ip}`],
        );
      }
    } catch {
      return thanks;
    }
    return thanks;
  });

export const loadDayPrompts = createServerFn({ method: "GET" })
  .validator((data: { day: string }) => ({ day: (data?.day ?? "").slice(0, 10) }))
  .handler(async ({ data }): Promise<{ today: string[]; tomorrow: string[] }> => {
    const fallback = {
      today: promptsFromPool(builtInPool(), dayNumberFromKey(data.day || "2026-01-01")),
      tomorrow: promptsFromPool(builtInPool(), dayNumberFromKey(data.day || "2026-01-01") + 1),
    };
    if (!/^\d{4}-\d{2}-\d{2}$/.test(data.day)) return fallback;
    await ensurePromptTables();
    const sql = await getSql();
    const saved = await sql.query<{ prompts: string }>("select prompts from prompt_days where day = $1", [data.day]);
    const suggestions = await sql.query<{ text: string }>("select text from prompt_suggestions order by created_at asc, text asc");
    const known = new Set(builtInPool().map((prompt) => prompt.toLowerCase()));
    const pool = [...builtInPool(), ...suggestions.map((row) => row.text).filter((text) => !known.has(text.toLowerCase()))];
    const number = dayNumberFromKey(data.day);
    const today = saved[0] ? (JSON.parse(saved[0].prompts) as string[]) : promptsFromPool(pool, number);
    if (!saved[0]) {
      await sql.query(
        "insert into prompt_days (day, prompts) values ($1, $2) on conflict (day) do nothing",
        [data.day, JSON.stringify(today)],
      );
    }
    return { today, tomorrow: promptsFromPool(pool, number + 1) };
  });
