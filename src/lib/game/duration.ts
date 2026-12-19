/** Hard length limits written into a prompt, checked before the model is asked. */
export function durationMiss(prompt: string, durationMs: number): string | null {
  if (!durationMs) return null;
  const clock = prompt.match(/under\s+(\d+):(\d+)/i);
  const minutes = prompt.match(/under\s+(\d+)\s+minutes?/i);
  let limitMs = 0;
  if (clock) limitMs = (Number(clock[1]) * 60 + Number(clock[2])) * 1000;
  else if (minutes) limitMs = Number(minutes[1]) * 60 * 1000;
  if (!limitMs || durationMs <= limitMs) return null;
  const totalSeconds = Math.ceil(durationMs / 1000);
  const shown = `${Math.floor(totalSeconds / 60)}:${String(totalSeconds % 60).padStart(2, "0")}`;
  return `That recording is ${shown}, which is over the limit.`;
}
