export const PROMPTS_PER_DAY = 4;
export const SECONDS = 25;

/** 28 days × 4 prompts. Same set for everyone on a given calendar day. */
const DAYS: string[][] = [
  [
    "A song that mentions the rain",
    "Song under 2:30",
    "Feels like driving alone at night",
    "A cover that might be better than the original",
  ],
  [
    "Song with a whistle or whistling",
    "A track from before 1990",
    "Perfect for a rainy Sunday morning",
    "A song that samples something unexpected",
  ],
  [
    "A song about the moon or stars",
    "Instrumental, or almost",
    "Feels like summer at 2 a.m.",
    "A track with a spoken-word section",
  ],
  [
    "A song that mentions a city by name",
    "Under 3 minutes",
    "A breakup song that isn’t sad",
    "A key change that actually hits",
  ],
  [
    "A song about water",
    "Released before 2000",
    "Feels like walking a city at night",
    "Starts quiet and then explodes",
  ],
  [
    "“Love” is in the title, but it isn’t a love song",
    "Under 2:45",
    "Perfect for working with headphones on",
    "A guest verse that steals the song",
  ],
  [
    "A song that mentions a color",
    "From before 1985",
    "Feels like the last song of the night",
    "An intro you recognize in the first 10 seconds",
  ],
  [
    "A song about night or darkness",
    "Under 3 minutes",
    "A road-trip opener",
    "Uses an instrument you don’t expect",
  ],
  [
    "A song that mentions the sun or daylight",
    "Released in the 2010s",
    "Nostalgia you can’t quite place",
    "A long instrumental outro",
  ],
  [
    "A number in the title",
    "Under 2:20",
    "A slow Sunday song",
    "A song that feels like a secret",
  ],
  [
    "A song about home, or leaving it",
    "From before 1995",
    "Dancing alone in your room",
    "A spoken intro or a skit",
  ],
  [
    "A song that mentions a season",
    "Under 2:50",
    "A late-night drive",
    "Builds for a long time before it lands",
  ],
  [
    "A song about time passing",
    "Released before 2010",
    "The first warm day of the year",
    "A bassline you could hum",
  ],
  [
    "Heart is in the title or the hook",
    "Under 3:15",
    "Headphones on a train",
    "Ends abruptly",
  ],
  [
    "Mentions a person’s name or a place name",
    "From before 2000",
    "Feels like golden hour",
    "Heavy reverb, lots of space",
  ],
  [
    "A song about dreams or sleep",
    "Under 2:40",
    "A quiet morning",
    "Kids’ voices or a children’s choir",
  ],
  [
    "Mentions the sky or clouds",
    "A 90s recording",
    "Feels like floating",
    "A guitar solo that goes somewhere",
  ],
  [
    "A song about running or getting out",
    "Under 3 minutes",
    "The end of summer",
    "Opens with just a voice or one instrument",
  ],
  [
    "Mentions fire or burning",
    "From before 1980",
    "A memory you only half remember",
    "An odd rhythm or time feel",
  ],
  [
    "A song about the ocean or the sea",
    "Under 2:35",
    "Late-night thinking",
    "A false ending",
  ],
  [
    "Mentions a day of the week",
    "From before 1990",
    "Feels like the credits rolling",
    "A sample you can almost place",
  ],
  [
    "Cold weather or winter",
    "Under 2:55",
    "A first-date song",
    "Changes genre halfway through",
  ],
  [
    "Light, or the dark",
    "From before 2005",
    "The only one still awake",
    "A long fade-out",
  ],
  [
    "A journey or being on the road",
    "Under 3:10",
    "Rain on the windows, staying in",
    "A phone call or a voicemail in the track",
  ],
  [
    "Mentions the wind",
    "A 2000s recording",
    "Feels like slow motion",
    "A choir that hits",
  ],
  [
    "Memory, or forgetting",
    "Under 2:25",
    "Staring out a window",
    "Almost no drums",
  ],
  [
    "A body of water",
    "From before 1998",
    "The moment right before something happens",
    "A long ambient intro",
  ],
  [
    "The end of something",
    "Under 3 minutes",
    "The last song on a playlist",
    "Makes you hit repeat immediately",
  ],
];

export type DailyPrompt = { dayIndex: number; index: number; text: string };

export function daysSinceEpoch(now = new Date()): number {
  const start = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  const epoch = Date.UTC(2026, 0, 1);
  return Math.floor((start - epoch) / 86_400_000);
}

function localDayNumber(now = new Date()): number {
  const diff = daysSinceEpoch(now);
  return ((diff % DAYS.length) + DAYS.length) % DAYS.length;
}

export function builtInPool(): string[] {
  return DAYS.flat();
}

export function dayNumberFromKey(day: string): number {
  const [y, m, d] = day.split("-").map(Number);
  return daysSinceEpoch(new Date(y, (m || 1) - 1, d || 1));
}

/** Groups the pile into fours and walks the calendar. A short leftover waits for more suggestions. */
export function promptsFromPool(pool: string[], dayNumber: number): string[] {
  const usable = pool.length - (pool.length % PROMPTS_PER_DAY);
  const source = usable >= PROMPTS_PER_DAY ? pool.slice(0, usable) : builtInPool();
  const days = Math.floor(source.length / PROMPTS_PER_DAY);
  const slot = ((dayNumber % days) + days) % days;
  return source.slice(slot * PROMPTS_PER_DAY, slot * PROMPTS_PER_DAY + PROMPTS_PER_DAY);
}

export function todayKey(now = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function promptsForDay(dayIndex: number): DailyPrompt[] {
  const index = ((dayIndex % DAYS.length) + DAYS.length) % DAYS.length;
  return DAYS[index].map((text, i) => ({ dayIndex: index, index: i, text }));
}

export function todaysPrompts(now = new Date()): DailyPrompt[] {
  return promptsForDay(localDayNumber(now));
}

export function dayLabel(dayIndex: number): string {
  return `Day ${(dayIndex % DAYS.length) + 1}`;
}
