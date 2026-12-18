export type TierId = "surface" | "groove" | "deep" | "vault" | "grail";

export type Tier = {
  id: TierId;
  label: string;
  points: number;
  blurb: string;
};

export const TIERS: Record<TierId, Tier> = {
  surface: { id: "surface", label: "Surface", points: 10, blurb: "Everyone already knows this one." },
  groove: { id: "groove", label: "Groove", points: 30, blurb: "Familiar, but not the first pick." },
  deep: { id: "deep", label: "Deep Cut", points: 60, blurb: "Off the main shelf." },
  vault: { id: "vault", label: "Vault", points: 85, blurb: "You had to go looking." },
  grail: { id: "grail", label: "Holy Grail", points: 100, blurb: "Almost nobody reaches for this." },
};

/** Household recordings that should never score like a discovery. */
const HITS = [
  "bohemian rhapsody",
  "hotel california",
  "billie jean",
  "thriller",
  "shape of you",
  "blinding lights",
  "smells like teen spirit",
  "hey ya",
  "mr. brightside",
  "mr brightside",
  "wonderwall",
  "sweet child",
  "don't stop believin",
  "dont stop believin",
  "levitating",
  "as it was",
  "flowers",
  "anti-hero",
  "bad guy",
  "old town road",
  "despacito",
  "uptown funk",
  "someone like you",
  "rolling in the deep",
  "thinking out loud",
  "shallow",
  "watermelon sugar",
  "good 4 u",
  "drivers license",
  "heat waves",
  "sunflower",
  "sicko mode",
  "god's plan",
  "gods plan",
  "lose yourself",
  "in the end",
  "take on me",
  "africa",
  "never gonna give you up",
  "dancing queen",
  "imagine",
  "let it be",
  "yesterday",
  "hey jude",
  "stairway to heaven",
  "sweet caroline",
  "livin' on a prayer",
  "livin on a prayer",
  "i will always love you",
  "my heart will go on",
  "poker face",
  "umbrella",
  "single ladies",
  "happy",
  "shake it off",
  "blank space",
  "closer",
  "one dance",
  "god's plan",
  "humble",
  "rockstar",
  "industry baby",
  "espresso",
  "birds of a feather",
  "die with a smile",
];

function hash(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function tierForTrack(trackId: string, title: string, artist: string): Tier {
  const blob = `${artist} ${title}`.toLowerCase();
  if (HITS.some((hit) => blob.includes(hit))) return TIERS.surface;
  const bucket = hash(`${trackId}|${title}|${artist}`) % 100;
  if (bucket < 30) return TIERS.groove;
  if (bucket < 62) return TIERS.deep;
  if (bucket < 88) return TIERS.vault;
  return TIERS.grail;
}
