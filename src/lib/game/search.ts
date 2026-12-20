import { createServerFn } from "@tanstack/react-start";
import { charge } from "./guard";

export type CatalogTrack = {
  id: string;
  title: string;
  artist: string;
  album: string;
  art: string;
  preview: string | null;
  listen: string | null;
  durationMs: number;
  year: number | null;
};

export const searchTracks = createServerFn({ method: "GET" })
  .validator((data: { q: string }) => {
    const q = (data?.q ?? "").trim().slice(0, 80);
    return { q };
  })
  .handler(async ({ data }): Promise<CatalogTrack[]> => {
    if (data.q.length < 2) return [];
    if (!(await charge("search", 20, 30))) throw new Error("slow");
    const url =
      "https://itunes.apple.com/search?entity=song&limit=6&country=US&term=" +
      encodeURIComponent(data.q);
    const res = await fetch(url, { headers: { Accept: "application/json" } });
    if (!res.ok) return [];
    const json = (await res.json()) as {
      results?: Array<{
        trackId?: number;
        trackName?: string;
        artistName?: string;
        collectionName?: string;
        artworkUrl100?: string;
        previewUrl?: string;
        trackViewUrl?: string;
        trackTimeMillis?: number;
        releaseDate?: string;
      }>;
    };
    return (json.results ?? [])
      .filter((row) => row.trackId && row.trackName && row.artistName)
      .map((row) => ({
        id: String(row.trackId),
        title: row.trackName ?? "",
        artist: row.artistName ?? "",
        album: row.collectionName ?? "",
        art: (row.artworkUrl100 ?? "").replace("100x100bb", "200x200bb"),
        preview: row.previewUrl ?? null,
        listen: row.trackViewUrl ?? null,
        durationMs: row.trackTimeMillis ?? 0,
        year: row.releaseDate ? Number(row.releaseDate.slice(0, 4)) || null : null,
      }));
  });
