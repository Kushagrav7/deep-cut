import assert from "node:assert/strict";
import { test } from "node:test";
import { durationMiss } from "./duration.ts";
import { dayLabel, promptsForDay, PROMPTS_PER_DAY, todayKey } from "./prompts.ts";
import { tierForTrack, TIERS } from "./score.ts";
import { scoreDay, type Save, type SavedPick } from "./storage.ts";

const blank: Save = { version: 1, streak: 0, lastDate: "", best: 0, today: null };

function pick(points: number): SavedPick {
  return {
    prompt: "A song about water",
    trackId: "1",
    title: "Quiet",
    artist: "Nobody",
    art: "",
    tier: "deep",
    points,
    missed: false,
  };
}

test("a song over the written limit is rejected before the model", () => {
  assert.match(durationMiss("Song under 2:30", 151_000) ?? "", /over the limit/);
  assert.equal(durationMiss("Song under 2:30", 150_000), null);
  assert.equal(durationMiss("Feels like night", 400_000), null);
  assert.match(durationMiss("Under 3 minutes", 181_000) ?? "", /3:01/);
});

test("household hits stay on the surface and a cut keeps its tier", () => {
  assert.equal(tierForTrack("9", "Bohemian Rhapsody", "Queen").id, "surface");
  const first = tierForTrack("4242", "Side B", "A Small Band");
  assert.equal(tierForTrack("4242", "Side B", "A Small Band").points, first.points);
  assert.equal(TIERS.grail.points, 100);
});

test("every day has four prompts and the calendar wraps", () => {
  assert.equal(promptsForDay(0).length, PROMPTS_PER_DAY);
  assert.deepEqual(
    promptsForDay(28).map((prompt) => prompt.text),
    promptsForDay(0).map((prompt) => prompt.text),
  );
  assert.equal(dayLabel(0), "Day 1");
  assert.match(todayKey(new Date(2026, 5, 7)), /^2026-06-07$/);
});

test("the soft streak survives one day and a replay keeps the best score", () => {
  const first = scoreDay(blank, "2026-06-07", [pick(60)], 60);
  assert.equal(first.streak, 1);
  assert.equal(first.best, 60);

  const next = scoreDay(first, "2026-06-08", [pick(40)], 40);
  assert.equal(next.streak, 2);
  assert.equal(next.best, 60);

  const replay = scoreDay(next, "2026-06-08", [pick(80)], 80);
  assert.equal(replay.streak, 2);
  assert.equal(replay.best, 80);

  const later = scoreDay(replay, "2026-06-10", [pick(10)], 10);
  assert.equal(later.streak, 1);
});
