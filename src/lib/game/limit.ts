export type Bucket = { start: number; used: number };

/** Fixed window. A new window starts once `windowMs` has passed. */
export function take(bucket: Bucket | null, now: number, windowMs: number, max: number) {
  const fresh = !bucket || now - bucket.start >= windowMs;
  const start = fresh ? now : bucket.start;
  const used = fresh ? 0 : bucket.used;
  if (used >= max) return { ok: false as const, bucket: { start, used }, left: 0 };
  const next = used + 1;
  return { ok: true as const, bucket: { start, used: next }, left: max - next };
}
