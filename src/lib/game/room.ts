export type RoomCut = {
  title: string;
  artist: string;
  art: string;
  picks: number;
};

export type RoomPlan = {
  terms: string[];
  maxMs?: number;
  before?: number;
  from?: number;
  to?: number;
};

export type RoomBoard = {
  prompt: string;
  total: number;
  drops: number;
  common: RoomCut[];
  unique: RoomCut[];
};

const RULES: { test: RegExp; plan: RoomPlan }[] = [
  { test: /under 2:20/i, plan: { terms: ["pop hits", "rock", "soul", "hip hop", "country"], maxMs: 140_000 } },
  { test: /under 2:25/i, plan: { terms: ["pop hits", "rock", "soul", "rap", "indie"], maxMs: 145_000 } },
  { test: /under 2:30/i, plan: { terms: ["pop hits", "rock", "soul", "hip hop", "country"], maxMs: 150_000 } },
  { test: /under 2:35/i, plan: { terms: ["pop", "rock", "r&b", "rap", "folk"], maxMs: 155_000 } },
  { test: /under 2:40/i, plan: { terms: ["pop", "rock", "soul", "indie", "country"], maxMs: 160_000 } },
  { test: /under 2:45/i, plan: { terms: ["pop", "rock", "soul", "hip hop", "jazz"], maxMs: 165_000 } },
  { test: /under 2:50/i, plan: { terms: ["pop", "rock", "soul", "rap", "folk"], maxMs: 170_000 } },
  { test: /under 2:55/i, plan: { terms: ["pop", "rock", "r&b", "country", "indie"], maxMs: 175_000 } },
  { test: /under 3:15/i, plan: { terms: ["pop", "rock", "soul", "hip hop", "alternative"], maxMs: 195_000 } },
  { test: /under 3:10/i, plan: { terms: ["pop", "rock", "soul", "rap", "folk"], maxMs: 190_000 } },
  { test: /under 3 minute/i, plan: { terms: ["pop hits", "rock", "soul", "hip hop", "country"], maxMs: 180_000 } },
  { test: /before 1980/i, plan: { terms: ["1960s", "1970s", "motown", "beatles", "soul"], before: 1980 } },
  { test: /before 1985/i, plan: { terms: ["1970s", "1980", "disco", "rock", "soul"], before: 1985 } },
  { test: /before 1990/i, plan: { terms: ["1980s", "1970s", "rock", "pop", "soul"], before: 1990 } },
  { test: /before 1995/i, plan: { terms: ["1990", "1980s", "rock", "hip hop", "r&b"], before: 1995 } },
  { test: /before 1998/i, plan: { terms: ["1990s", "rock", "hip hop", "r&b", "pop"], before: 1998 } },
  { test: /before 2000/i, plan: { terms: ["1990s", "1980s", "rock", "hip hop", "soul"], before: 2000 } },
  { test: /before 2005/i, plan: { terms: ["2000", "1990s", "rock", "hip hop", "pop"], before: 2005 } },
  { test: /before 2010/i, plan: { terms: ["2000s", "1990s", "rock", "hip hop", "pop"], before: 2010 } },
  { test: /2010s/i, plan: { terms: ["2010s hits", "2015", "2012", "2018", "indie 2014"], from: 2010, to: 2019 } },
  { test: /90s/i, plan: { terms: ["1990s hits", "1995", "1997", "90s rock", "90s r&b"], from: 1990, to: 1999 } },
  { test: /2000s/i, plan: { terms: ["2000s hits", "2004", "2007", "2000s rock", "2000s hip hop"], from: 2000, to: 2009 } },
  { test: /rain/i, plan: { terms: ["rain", "purple rain", "november rain", "singing in the rain", "it rain"] } },
  { test: /whistl/i, plan: { terms: ["whistle", "whistling", "don't worry be happy", "young folks", "dock of the bay"] } },
  { test: /moon|stars/i, plan: { terms: ["moon", "moonlight", "stars", "fly me to the moon", "bad moon"] } },
  { test: /instrumental/i, plan: { terms: ["instrumental", "explains it all", "green onions", "classical gas", "sleep"] } },
  { test: /spoken/i, plan: { terms: ["spoken word", "skit", "intro", "voicemail", "interlude"] } },
  { test: /city by name|place name|person/i, plan: { terms: ["new york", "chicago", "london", "georgia", "jolene"] } },
  { test: /water|ocean|sea/i, plan: { terms: ["ocean", "sea", "river", "water", "waves"] } },
  { test: /color/i, plan: { terms: ["blue", "red", "black", "yellow", "pink"] } },
  { test: /sun|daylight|golden hour|warm day/i, plan: { terms: ["sunshine", "sun", "daylight", "here comes the sun", "golden"] } },
  { test: /night|dark|awake/i, plan: { terms: ["night", "midnight", "dark", "after hours", "night drive"] } },
  { test: /drive|road|journey/i, plan: { terms: ["drive", "road", "highway", "night drive", "on the road"] } },
  { test: /cover/i, plan: { terms: ["cover", "hallelujah", "hurt", "all along the watchtower", "mad world"] } },
  { test: /sample/i, plan: { terms: ["remix", "sample", "hip hop", "rap", "beat"] } },
  { test: /summer/i, plan: { terms: ["summer", "august", "california", "heat", "vacation"] } },
  { test: /breakup|love/i, plan: { terms: ["love", "heartbreak", "goodbye", "lonely", "crazy in love"] } },
  { test: /heart/i, plan: { terms: ["heart", "heartbeat", "my heart", "heart of glass", "un-break my heart"] } },
  { test: /home|leaving/i, plan: { terms: ["home", "leaving", "hometown", "house", "go home"] } },
  { test: /season|winter|cold/i, plan: { terms: ["winter", "summer", "autumn", "spring", "december"] } },
  { test: /time passing|memory|forgetting|nostalgia/i, plan: { terms: ["memory", "yesterday", "time", "remember", "used to"] } },
  { test: /dream|sleep/i, plan: { terms: ["dream", "sleep", "dreams", "lullaby", "insomnia"] } },
  { test: /sky|cloud|wind/i, plan: { terms: ["sky", "clouds", "wind", "air", "heaven"] } },
  { test: /fire|burn/i, plan: { terms: ["fire", "burning", "flame", "burn", "light my fire"] } },
  { test: /choir|kids|children/i, plan: { terms: ["choir", "gospel", "hallelujah", "children", "kids"] } },
  { test: /guitar/i, plan: { terms: ["guitar solo", "guitar", "lead guitar", "shred", "rock guitar"] } },
  { test: /bass/i, plan: { terms: ["bass", "bassline", "funky bass", "low end", "slapping"] } },
  { test: /number in the title/i, plan: { terms: ["one", "two", "seven", "1999", "50"] } },
  { test: /day of the week/i, plan: { terms: ["monday", "friday", "saturday", "sunday", "ruby tuesday"] } },
  { test: /phone|voicemail/i, plan: { terms: ["voicemail", "phone", "call me", "telephone", "hotline"] } },
  { test: /window/i, plan: { terms: ["window", "looking out", "rain on the window", "glass", "view"] } },
];

export function planQueries(prompt: string): RoomPlan {
  const rule = RULES.find((item) => item.test.test(prompt));
  if (rule) return rule.plan;
  const words = prompt
    .replace(/a song|that|feels like|the|or|and/gi, " ")
    .split(/\s+/)
    .filter((word) => word.length > 3)
    .slice(0, 3);
  return { terms: words.length ? words : [prompt.slice(0, 40)] };
}

export function rankCuts(
  rows: { title: string; artist: string; art: string }[],
): Pick<RoomBoard, "total" | "drops" | "common" | "unique"> {
  const ranked = rows.slice(0, 1000).map((row, order) => ({
    title: row.title,
    artist: row.artist,
    art: row.art,
    picks: Math.max(1, Math.round(640 / (order + 1))),
  }));
  const commonCount = Math.min(5, Math.max(1, ranked.length - (ranked.length > 1 ? 1 : 0)));
  const common = ranked.slice(0, commonCount);
  const used = new Set(common.map((row) => `${row.title} ${row.artist}`));
  const unique = [...ranked]
    .reverse()
    .filter((row) => !used.has(`${row.title} ${row.artist}`))
    .slice(0, 5);
  const drops = ranked.reduce((sum, row) => sum + row.picks, 0);
  return { total: ranked.length, drops, common, unique };
}
