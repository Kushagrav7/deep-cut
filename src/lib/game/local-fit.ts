import { durationMiss } from "./duration.ts";

export type FitVerdict = { fits: boolean; reason: string };

const TITLE_RULES: { test: RegExp; words: string[]; label: string }[] = [
  { test: /rain/i, words: ["rain", "raining", "rainy", "storm"], label: "rain" },
  { test: /whistl/i, words: ["whistle", "whistling"], label: "a whistle" },
  { test: /moon|stars/i, words: ["moon", "star", "stars", "moonlight"], label: "the moon or stars" },
  { test: /ocean|\bsea\b|water/i, words: ["ocean", "sea", "water", "river", "wave", "waves"], label: "water" },
  { test: /fire|burn/i, words: ["fire", "burn", "burning", "flame"], label: "fire" },
  { test: /\bheart\b/i, words: ["heart"], label: "heart" },
  { test: /\blove\b/i, words: ["love"], label: "love" },
  { test: /night|dark/i, words: ["night", "midnight", "dark", "tonight"], label: "night" },
  { test: /sun|daylight/i, words: ["sun", "sunshine", "daylight", "sunny"], label: "the sun" },
  { test: /\bhome\b|leaving/i, words: ["home", "hometown", "leave", "leaving", "gone"], label: "home" },
  { test: /dream|sleep/i, words: ["dream", "sleep", "asleep"], label: "dreams or sleep" },
  { test: /winter|cold weather/i, words: ["winter", "cold", "snow", "december", "ice"], label: "winter" },
  { test: /summer/i, words: ["summer", "august"], label: "summer" },
  { test: /\bwind\b/i, words: ["wind", "breeze"], label: "wind" },
  { test: /color/i, words: ["blue", "red", "black", "white", "green", "yellow", "pink", "purple", "gold", "grey", "gray"], label: "a color" },
  { test: /day of the week/i, words: ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"], label: "a day of the week" },
];

function yearMiss(prompt: string, year: number | null): string | null {
  if (!year) return null;
  const before = prompt.match(/before\s+(\d{4})/i);
  if (before && year >= Number(before[1])) return `That recording is from ${year}, which is too new.`;
  if (/2010s/i.test(prompt) && (year < 2010 || year > 2019)) return `That one is from ${year}, not the 2010s.`;
  if (/\b90s\b/i.test(prompt) && (year < 1990 || year > 1999)) return `That one is from ${year}, not the 90s.`;
  if (/2000s/i.test(prompt) && (year < 2000 || year > 2009)) return `That one is from ${year}, not the 2000s.`;
  return null;
}

/** Free check. Length, year, and title words only. Never calls a model. */
export function localFit(
  prompt: string,
  title: string,
  _artist: string,
  durationMs: number,
  year: number | null,
): FitVerdict {
  const length = durationMiss(prompt, durationMs);
  if (length) return { fits: false, reason: length };
  const era = yearMiss(prompt, year);
  if (era) return { fits: false, reason: era };
  const literal = /mention|in the title/i.test(prompt);
  const rule = literal ? TITLE_RULES.find((item) => item.test.test(prompt)) : undefined;
  if (rule) {
    const hay = title.toLowerCase();
    if (!rule.words.some((word) => hay.includes(word))) {
      return { fits: false, reason: `The title needs to mention ${rule.label}.` };
    }
  }
  if (/number in the title/i.test(prompt) && !/\d/.test(title)) {
    return { fits: false, reason: "The title needs a number." };
  }
  return { fits: true, reason: "That fits." };
}
