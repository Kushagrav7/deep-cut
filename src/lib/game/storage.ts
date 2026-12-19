import type { TierId } from "./score";

const KEY = "deep-cut.v1";

export type SavedPick = {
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

export type Save = {
  version: 1;
  streak: number;
  lastDate: string;
  best: number;
  today: {
    date: string;
    picks: SavedPick[];
    score: number;
  } | null;
};

const empty: Save = { version: 1, streak: 0, lastDate: "", best: 0, today: null };

export function loadSave(): Save {
  if (typeof window === "undefined") return empty;
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return empty;
    const parsed = JSON.parse(raw) as Save;
    if (parsed.version !== 1) return empty;
    return { ...empty, ...parsed, best: parsed.best ?? 0 };
  } catch {
    return empty;
  }
}

export function writeSave(save: Save) {
  localStorage.setItem(KEY, JSON.stringify(save));
}

function yesterdayKey(today: string): string {
  const [y, m, d] = today.split("-").map(Number);
  const date = new Date(y, m - 1, d);
  date.setDate(date.getDate() - 1);
  const mm = String(date.getMonth() + 1).padStart(2, "0");
  const dd = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${mm}-${dd}`;
}

export function scoreDay(prev: Save, today: string, picks: SavedPick[], score: number): Save {
  let streak = 1;
  if (prev.lastDate === today) streak = Math.max(prev.streak, 1);
  else if (prev.lastDate === yesterdayKey(today)) streak = prev.streak + 1;
  return {
    version: 1,
    streak,
    lastDate: today,
    best: Math.max(prev.best ?? 0, score),
    today: { date: today, picks, score },
  };
}

export function commitDay(today: string, picks: SavedPick[], score: number): Save {
  const next = scoreDay(loadSave(), today, picks, score);
  writeSave(next);
  return next;
}
