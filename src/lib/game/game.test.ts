import assert from "node:assert/strict";
import { test } from "node:test";
import { durationMiss } from "./duration.ts";
import { take } from "./limit.ts";
import { localFit } from "./local-fit.ts";
import { checksLeft, spendCheck } from "./checks.ts";
import { planQueries, rankCuts } from "./room.ts";
import { comparePick, topPerPrompt } from "./rank.ts";
import { throwbackFacts, throwbackForDay } from "./throwback.ts";
import { dayLabel, dayNumberFromKey, promptsForDay, promptsFromPool, PROMPTS_PER_DAY, todayKey, todaysPrompts } from "./prompts.ts";
import { tierForTrack, TIERS } from "./score.ts";
import { commitDay, keepGrails, loadSave, pressingNote, scoreDay, type Save, type SavedPick } from "./storage.ts";

const blank: Save = { version: 1, streak: 0, lastDate: "", best: 0, grails: [], today: null };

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

test("the room ranks obvious answers above the rare ones", () => {
  const board = rankCuts([
    { title: "Purple Rain", artist: "Prince", art: "" },
    { title: "Rain", artist: "The Beatles", art: "" },
    { title: "A deep cut", artist: "Someone small", art: "" },
  ]);
  assert.equal(board.common[0].title, "Purple Rain");
  assert.equal(board.common[0].picks > board.unique[0].picks, true);
  assert.equal(board.total, 3);
  assert.equal(planQueries("A song that mentions the rain").terms[0], "rain");
  assert.equal(planQueries("Song under 2:30").maxMs, 150_000);
});

test("a pick is compared with the other songs dropped for that prompt", () => {
  const rows = [
    { prompt: "Rain", trackId: "1", title: "Purple Rain", artist: "Prince", art: "", picks: 3 },
    { prompt: "Rain", trackId: "2", title: "November Rain", artist: "Guns N' Roses", art: "", picks: 1 },
    { prompt: "Moon", trackId: "3", title: "Moonlight", artist: "Kali Uchis", art: "", picks: 2 },
  ];
  const rain = comparePick(rows, "Rain", "2");
  assert.equal(rain.mine?.title, "November Rain");
  assert.equal(rain.others[0].title, "Purple Rain");
  assert.equal(comparePick(rows, "Moon", "3").others.length, 0);
});

test("the day's top choice is the song dropped most often for that prompt", () => {
  const top = topPerPrompt([
    { prompt: "Water", trackId: "a", title: "River", artist: "A", art: "", picks: 2 },
    { prompt: "Water", trackId: "b", title: "Rain", artist: "B", art: "", picks: 5 },
    { prompt: "Night", trackId: "c", title: "Moon", artist: "C", art: "", picks: 1 },
  ]);
  assert.deepEqual(
    top.map((row) => row.title),
    ["Rain", "Moon"],
  );
});

test("the throwback stays the same all day and moves on tomorrow", () => {
  const morning = throwbackForDay(new Date(2026, 11, 18, 1));
  const night = throwbackForDay(new Date(2026, 11, 18, 23));
  assert.equal(morning.title, night.title);
  assert.equal(morning.year >= 1980 && morning.year <= 2010, true);
  assert.notEqual(throwbackForDay(new Date(2026, 11, 19)).title, morning.title);
  assert.equal(throwbackFacts(morning)[0].includes(String(morning.year)), true);
});

test("a rate window allows a burst and then waits", () => {
  const first = take(null, 1_000, 60_000, 2);
  assert.equal(first.ok, true);
  assert.equal(first.left, 1);
  const second = take(first.bucket, 1_500, 60_000, 2);
  assert.equal(second.ok, true);
  const blocked = take(second.bucket, 2_000, 60_000, 2);
  assert.equal(blocked.ok, false);
  const later = take(blocked.bucket, 62_000, 60_000, 2);
  assert.equal(later.ok, true);
  assert.equal(later.left, 1);
});

test("length and year are checked without calling out", () => {
  assert.equal(localFit("Song under 2:30", "Tiny", "Band", 160_000, 1999).fits, false);
  assert.equal(localFit("A track from before 1990", "New", "Band", 120_000, 2004).fits, false);
  assert.equal(localFit("A song that mentions the rain", "Sunny Day", "Band", 180_000, 2001).fits, false);
  assert.equal(localFit("A song that mentions the rain", "Purple Rain", "Prince", 180_000, 1984).fits, true);
  assert.equal(localFit("Feels like driving alone at night", "Drive", "Band", 200_000, 2011).fits, true);
});

test("fit checks stop after a day's allowance and reset the next day", () => {
  const memory = new Map<string, string>();
  const previous = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: {
      getItem: (key: string) => memory.get(key) ?? null,
      setItem: (key: string, value: string) => memory.set(key, String(value)),
    },
  });
  try {
    assert.equal(checksLeft("2026-12-18"), 24);
    spendCheck("2026-12-18");
    assert.equal(checksLeft("2026-12-18"), 23);
    assert.equal(checksLeft("2026-12-19"), 24);
  } finally {
    if (previous) Object.defineProperty(globalThis, "localStorage", previous);
    else delete (globalThis as { localStorage?: unknown }).localStorage;
  }
});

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

test("suggested prompts extend the calendar in sets of four", () => {
  const built = promptsForDay(0)
    .map((prompt) => prompt.text)
    .concat(promptsForDay(1).map((prompt) => prompt.text));
  const pile = [...built, "One extra", "Two extra", "Three extra"];
  assert.equal(promptsFromPool(pile, 0).length, 4);
  assert.deepEqual(promptsFromPool(pile, 2), promptsFromPool(pile, 0));
  const full = [...pile, "Four extra"];
  assert.deepEqual(promptsFromPool(full, 2), ["One extra", "Two extra", "Three extra", "Four extra"]);
  assert.equal(dayNumberFromKey("2026-01-02"), 1);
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

test("length limits ignore unknown times and accept the exact cutoff", () => {
  assert.equal(durationMiss("Song under 2:30", 0), null);
  assert.equal(durationMiss("Song under 2:30", Number.NaN), null);
  assert.equal(durationMiss("Song under 2:30", -1), null);
  assert.equal(durationMiss("UNDER  2:30", 150_000), null);
  assert.match(durationMiss("UNDER  2:30", 150_001) ?? "", /2:31/);
  assert.equal(durationMiss("under2:30", 400_000), null);
  assert.equal(durationMiss("Under 2 minutes", 120_000), null);
  assert.match(durationMiss("Under 2 minutes", 120_001) ?? "", /2:01/);
  assert.match(durationMiss("Song under 0:30", 59_950) ?? "", /1:00/);
});

test("a household title stays on the surface no matter the catalog id", () => {
  assert.equal(tierForTrack("1", "BILLIE JEAN", "Someone Else").id, "surface");
  assert.equal(tierForTrack("2", "Sweet Child O' Mine", "Guns N' Roses").id, "surface");
  assert.equal(tierForTrack("", "", "").points > 0, true);
  const points = new Set<number>();
  for (let id = 0; id < 400; id += 1) points.add(tierForTrack(String(id), "Side B", "A Small Band").points);
  assert.deepEqual([...points].sort((a, b) => a - b), [30, 60, 85, 100]);
  const first = tierForTrack("0", "Side B", "A Small Band").points;
  let differed = false;
  for (let id = 1; id < 400; id += 1) {
    if (tierForTrack(String(id), "Side B", "A Small Band").points !== first) differed = true;
  }
  assert.equal(differed, true);
});

test("the prompt calendar wraps backward and pads the date", () => {
  assert.equal(promptsForDay(-1)[0].text, promptsForDay(27)[0].text);
  assert.equal(promptsForDay(27).length, PROMPTS_PER_DAY);
  assert.equal(dayLabel(28), "Day 1");
  assert.equal(dayLabel(27), "Day 28");
  assert.equal(todaysPrompts(new Date(2026, 0, 1))[0].dayIndex, 0);
  assert.equal(todaysPrompts(new Date(2025, 11, 31))[0].dayIndex, 27);
  assert.equal(todayKey(new Date(2026, 0, 5)), "2026-01-05");
  for (let day = 0; day < 28; day += 1) {
    const texts = promptsForDay(day).map((prompt) => prompt.text);
    assert.equal(texts.length, 4);
    assert.equal(new Set(texts).size, 4);
    assert.equal(texts.every((text) => text.trim().length > 0), true);
  }
});

test("a streak crosses month, leap day, and new year, then a worse replay stays put", () => {
  const month = scoreDay({ ...blank, streak: 3, lastDate: "2026-01-31", best: 90 }, "2026-02-01", [pick(10)], 10);
  assert.equal(month.streak, 4);
  assert.equal(month.best, 90);

  const leap = scoreDay({ ...blank, streak: 2, lastDate: "2024-02-28", best: 20 }, "2024-02-29", [pick(20)], 20);
  assert.equal(leap.streak, 3);
  const march = scoreDay(leap, "2024-03-01", [pick(20)], 20);
  assert.equal(march.streak, 4);

  const year = scoreDay({ ...blank, streak: 5, lastDate: "2026-12-31", best: 40 }, "2027-01-01", [pick(40)], 40);
  assert.equal(year.streak, 6);

  const skipped = scoreDay({ ...blank, streak: 4, lastDate: "2026-02-28", best: 70 }, "2026-03-02", [pick(10)], 10);
  assert.equal(skipped.streak, 1);
  assert.equal(skipped.best, 70);

  const worse = scoreDay(year, "2027-01-01", [], 0);
  assert.equal(worse.streak, 6);
  assert.equal(worse.best, 40);
  assert.equal(worse.today?.picks.length, 0);
  assert.equal(year.streak, 6);
});

test("a holy grail stays on the shelf and milestones only land on the marked days", () => {
  const grail = { ...pick(100), tier: "grail" as const, trackId: "g1", title: "Side B" };
  const first = scoreDay(blank, "2026-06-07", [grail], 100);
  assert.equal(first.grails.length, 1);
  assert.equal(scoreDay(first, "2026-06-08", [grail], 100).grails.length, 1);
  assert.equal(keepGrails(Array.from({ length: 8 }, (_, i) => ({ ...grail, trackId: String(i) })), [grail]).length, 8);
  assert.equal(pressingNote(1), null);
  assert.match(pressingNote(7) ?? "", /week/i);
  assert.match(pressingNote(28) ?? "", /cycle/i);
});

test("a missing, corrupt, or old save does not invent a streak", () => {
  const memory = new Map<string, string>();
  const storage = {
    get length() {
      return memory.size;
    },
    clear() {
      memory.clear();
    },
    getItem(key: string) {
      return memory.get(key) ?? null;
    },
    key(index: number) {
      return [...memory.keys()][index] ?? null;
    },
    removeItem(key: string) {
      memory.delete(key);
    },
    setItem(key: string, value: string) {
      memory.set(key, String(value));
    },
  };
  const previousWindow = Object.getOwnPropertyDescriptor(globalThis, "window");
  const previousStorage = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  Object.defineProperty(globalThis, "window", { value: globalThis, configurable: true });
  Object.defineProperty(globalThis, "localStorage", { value: storage, configurable: true });
  try {
    assert.equal(loadSave().streak, 0);
    const saved = commitDay("2026-06-07", [pick(60)], 60);
    assert.equal(loadSave().best, saved.best);
    assert.equal(loadSave().today?.score, 60);

    memory.set("deep-cut.v1", "{");
    assert.equal(loadSave().streak, 0);

    memory.set("deep-cut.v1", JSON.stringify({ version: 2, streak: 9, lastDate: "2026-06-07", best: 100, today: null }));
    assert.equal(loadSave().lastDate, "");

    memory.set("deep-cut.v1", JSON.stringify({ version: 1, streak: 2, lastDate: "2026-06-07", today: null }));
    assert.equal(loadSave().best, 0);
    assert.equal(loadSave().streak, 2);
  } finally {
    if (previousWindow) Object.defineProperty(globalThis, "window", previousWindow);
    else delete (globalThis as { window?: unknown }).window;
    if (previousStorage) Object.defineProperty(globalThis, "localStorage", previousStorage);
    else delete (globalThis as { localStorage?: unknown }).localStorage;
  }
});