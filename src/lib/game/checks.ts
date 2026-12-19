const CHECKS_KEY = "deep-cut.checks";
const CHECKS_PER_DAY = 24;

export function checksLeft(today: string): number {
  if (typeof localStorage === "undefined") return CHECKS_PER_DAY;
  try {
    const raw = JSON.parse(localStorage.getItem(CHECKS_KEY) || "{}") as { date?: string; used?: number };
    if (raw.date !== today) return CHECKS_PER_DAY;
    return Math.max(0, CHECKS_PER_DAY - (raw.used || 0));
  } catch {
    return CHECKS_PER_DAY;
  }
}

export function spendCheck(today: string) {
  if (typeof localStorage === "undefined") return;
  const used = CHECKS_PER_DAY - checksLeft(today) + 1;
  localStorage.setItem(CHECKS_KEY, JSON.stringify({ date: today, used }));
}
