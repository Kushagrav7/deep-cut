import { createServerFn } from "@tanstack/react-start";
import { durationMiss } from "./duration";

export type FitVerdict = { fits: boolean; reason: string };

const cache = new Map<string, FitVerdict>();
const pending = new Map<string, Promise<FitVerdict>>();

export const judgeFit = createServerFn({ method: "POST" })
  .validator(
    (data: {
      prompt: string;
      title: string;
      artist: string;
      album: string;
      durationMs: number;
      year: number | null;
    }) => ({
      prompt: (data.prompt ?? "").slice(0, 180),
      title: (data.title ?? "").slice(0, 180),
      artist: (data.artist ?? "").slice(0, 180),
      album: (data.album ?? "").slice(0, 180),
      durationMs: Number(data.durationMs) || 0,
      year: data.year ?? null,
    }),
  )
  .handler(async ({ data }): Promise<FitVerdict> => {
    const quick = durationMiss(data.prompt, data.durationMs);
    if (quick) return { fits: false, reason: quick };

    const key = `${data.prompt}|${data.artist}|${data.title}`.toLowerCase();
    const hit = cache.get(key);
    if (hit) return hit;
    const inflight = pending.get(key);
    if (inflight) return inflight;

    const job = askModel(data, key);
    pending.set(key, job);
    try {
      return await job;
    } finally {
      pending.delete(key);
    }
  });

async function askModel(
  data: { prompt: string; title: string; artist: string; album: string; durationMs: number; year: number | null },
  key: string,
): Promise<FitVerdict> {
  const apiKey = process.env.XAI_API_KEY;
  if (!apiKey) {
      return { fits: false, reason: "Fit check is unavailable right now. Try again in a moment." };
    }

    const seconds = data.durationMs ? Math.round(data.durationMs / 1000) : null;
    const res = await fetch("https://api.x.ai/v1/chat/completions", {
      method: "POST",
      signal: AbortSignal.timeout(8000),
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: "grok-4.5",
        temperature: 0,
        max_tokens: 60,
        messages: [
          {
            role: "system",
            content:
              "You judge one song against one music-game prompt. Be strict on facts: lyrics must actually mention the thing, length and year must match the numbers, instrumentals must be instrumental, covers must be covers. For pure vibe prompts, accept only if a typical listener would agree. Reply with JSON only: {\"fits\":true|false,\"reason\":\"one short sentence\"}.",
          },
          {
            role: "user",
            content: `Prompt: ${data.prompt}\nTrack: ${data.title}\nArtist: ${data.artist}\nAlbum: ${data.album}\nDuration seconds: ${seconds ?? "unknown"}\nRelease year: ${data.year ?? "unknown"}`,
          },
        ],
      }),
    });

    if (!res.ok) {
      return { fits: false, reason: "Couldn't check that track. Pick it again or try another." };
    }

    const body = (await res.json()) as { choices?: { message?: { content?: string } }[] };
    const text = body.choices?.[0]?.message?.content ?? "";
    const match = text.match(/\{[\s\S]*\}/);
    let verdict: FitVerdict = {
      fits: false,
      reason: "That doesn't clearly fit the prompt.",
    };
    if (match) {
      try {
        const parsed = JSON.parse(match[0]) as { fits?: boolean; reason?: string };
        verdict = {
          fits: parsed.fits === true,
          reason: (parsed.reason || (parsed.fits ? "That fits." : "That doesn't fit the prompt.")).slice(0, 180),
        };
      } catch {
        verdict = { fits: false, reason: "Couldn't read the check. Try another track." };
      }
    }
    if (verdict.fits || match) {
      if (cache.size > 400) {
        const oldest = cache.keys().next().value;
        if (oldest) cache.delete(oldest);
      }
      cache.set(key, verdict);
    }
    return verdict;
}
