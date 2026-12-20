export type RankedChoice = {
  prompt: string;
  trackId: string;
  title: string;
  artist: string;
  art: string;
  picks: number;
};

export function comparePick(rows: RankedChoice[], prompt: string, trackId: string) {
  const same = rows
    .filter((row) => row.prompt === prompt)
    .sort((a, b) => b.picks - a.picks || a.title.localeCompare(b.title));
  return {
    mine: same.find((row) => row.trackId === trackId) ?? null,
    others: same.filter((row) => row.trackId !== trackId),
  };
}

export function topPerPrompt(rows: RankedChoice[]): RankedChoice[] {
  const best = new Map<string, RankedChoice>();
  for (const row of rows) {
    const prev = best.get(row.prompt);
    if (!prev || row.picks > prev.picks) best.set(row.prompt, row);
  }
  return [...best.values()];
}
