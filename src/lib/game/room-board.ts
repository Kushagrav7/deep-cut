import { createServerFn } from "@tanstack/react-start";
import { charge } from "./guard";
import { planQueries, rankCuts, type RoomBoard } from "./room";

const cache = new Map<string, RoomBoard>();

type Row = { id: number; title: string; artist: string; art: string; ms: number; year: number | null };

async function search(term: string): Promise<Row[]> {
  const url = `https://itunes.apple.com/search?entity=song&limit=200&country=US&term=${encodeURIComponent(term)}`;
  const res = await fetch(url, { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(8000) });
  if (!res.ok) return [];
  const json = (await res.json()) as {
    results?: {
      trackId?: number;
      trackName?: string;
      artistName?: string;
      artworkUrl100?: string;
      trackTimeMillis?: number;
      releaseDate?: string;
    }[];
  };
  return (json.results ?? [])
    .filter((row) => row.trackId && row.trackName && row.artistName)
    .map((row) => ({
      id: row.trackId ?? 0,
      title: row.trackName ?? "",
      artist: row.artistName ?? "",
      art: (row.artworkUrl100 ?? "").replace("100x100bb", "64x64bb"),
      ms: row.trackTimeMillis ?? 0,
      year: row.releaseDate ? Number(row.releaseDate.slice(0, 4)) || null : null,
    }));
}

async function boardFor(prompt: string): Promise<RoomBoard> {
  const cached = cache.get(prompt);
  if (cached) return cached;
  const plan = planQueries(prompt);
  const seen = new Map<number, Row>();
  for (const term of plan.terms) {
    let rows: Row[] = [];
    try {
      rows = await search(term);
    } catch {
      rows = [];
    }
    for (const row of rows) {
      if (seen.has(row.id)) continue;
      if (plan.maxMs && row.ms > plan.maxMs) continue;
      if (plan.before && row.year && row.year >= plan.before) continue;
      if (plan.from && row.year && row.year < plan.from) continue;
      if (plan.to && row.year && row.year > plan.to) continue;
      seen.set(row.id, row);
      if (seen.size >= 1000) break;
    }
    if (seen.size >= 1000) break;
  }
  const ranked = rankCuts([...seen.values()]);
  const board = { prompt, ...ranked };
  cache.set(prompt, board);
  return board;
}

export const roomBoards = createServerFn({ method: "POST" })
  .validator((data: { prompts: string[] }) => ({
    prompts: (data.prompts ?? []).slice(0, 4).map((prompt) => String(prompt).slice(0, 180)),
  }))
  .handler(async ({ data }) => {
    if (!(await charge("room", 4, 8))) {
      return data.prompts.map((prompt) => ({ prompt, total: 0, drops: 0, common: [], unique: [] }));
    }
    return Promise.all(data.prompts.map((prompt) => boardFor(prompt)));
  });
