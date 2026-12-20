import { createServerFn } from "@tanstack/react-start";
import { localFit, type FitVerdict } from "./local-fit";

export type { FitVerdict };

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
    return localFit(data.prompt, data.title, data.artist, data.durationMs, data.year);
  });
