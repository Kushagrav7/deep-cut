import { take, type Bucket } from "./limit";

const SESSION_KEY = "deep-cut.rate.session";
const DAY_KEY = "deep-cut.rate.day";

function read(store: Storage, key: string): Record<string, Bucket> {
  try {
    const raw = store.getItem(key);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, Bucket>;
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

function write(store: Storage, key: string, value: Record<string, Bucket>) {
  try {
    store.setItem(key, JSON.stringify(value));
  } catch {
    // QuotaExceededError, or storage blocked. The server limit still applies.
  }
}

/** Short burst limit for this tab. sessionStorage dies when the tab closes. */
export function allowSession(name: string, windowMs: number, max: number): boolean {
  if (typeof sessionStorage === "undefined") return true;
  const all = read(sessionStorage, SESSION_KEY);
  const next = take(all[name] ?? null, Date.now(), windowMs, max);
  all[name] = next.bucket;
  write(sessionStorage, SESSION_KEY, all);
  return next.ok;
}

/** Daily limit kept in localStorage. Clearing site data resets it; the server does not. */
export function allowLocalDay(name: string, day: string, max: number): boolean {
  if (typeof localStorage === "undefined") return true;
  const all = read(localStorage, DAY_KEY);
  const current = all[name];
  const sameDay = current?.start === Number(day.replaceAll("-", ""));
  const bucket = sameDay ? current : null;
  const next = take(bucket, sameDay ? current.start : Number(day.replaceAll("-", "")), Number.MAX_SAFE_INTEGER, max);
  if (!sameDay) next.bucket.start = Number(day.replaceAll("-", ""));
  all[name] = next.bucket;
  write(localStorage, DAY_KEY, all);
  return next.ok;
}
