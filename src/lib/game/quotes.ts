/** Public-domain song lines. The same calendar day always gets the same one. */
const QUOTES: { line: string; song: string }[] = [
  { line: "The water is wide, I cannot get o’er.", song: "The Water Is Wide" },
  { line: "Are you going to Scarborough Fair?", song: "Scarborough Fair" },
  { line: "Oh Shenandoah, I long to see you.", song: "Oh Shenandoah" },
  { line: "Should auld acquaintance be forgot.", song: "Auld Lang Syne" },
  { line: "Amazing grace, how sweet the sound.", song: "Amazing Grace" },
  { line: "Black is the color of my true love’s hair.", song: "Black Is the Color" },
  { line: "I gave my love a cherry that had no stone.", song: "The Riddle Song" },
  { line: "Greensleeves was all my joy.", song: "Greensleeves" },
  { line: "Oh my darling Clementine.", song: "Clementine" },
  { line: "I am a poor wayfaring stranger.", song: "Wayfaring Stranger" },
  { line: "Sometimes I feel like a motherless child.", song: "Motherless Child" },
  { line: "Beautiful dreamer, wake unto me.", song: "Beautiful Dreamer" },
  { line: "Hard times, come again no more.", song: "Hard Times Come Again No More" },
  { line: "What shall we do with a drunken sailor?", song: "Drunken Sailor" },
  { line: "Follow the drinking gourd.", song: "Follow the Drinking Gourd" },
  { line: "When Johnny comes marching home again.", song: "When Johnny Comes Marching Home" },
];

export type SongQuote = { line: string; song: string };

export function quoteForDay(now = new Date()): SongQuote {
  const day = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  const index = Math.floor(day / 86_400_000) % QUOTES.length;
  return QUOTES[(index + QUOTES.length) % QUOTES.length];
}
