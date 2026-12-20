/** Billboard Hot 100 year-end No. 1s, 1980–2010. Same calendar day, same song. */
export type Throwback = {
  year: number;
  title: string;
  artist: string;
  query: string;
  peakWeeks: number | null;
  weeksOn: number;
  debut: string;
  peakDate: string;
  note?: string;
};

const HITS: Throwback[] = [
  { year: 1980, title: "Call Me", artist: "Blondie", query: "Call Me Blondie", peakWeeks: 6, weeksOn: 25, debut: "February 16, 1980", peakDate: "April 19, 1980" },
  { year: 1981, title: "Bette Davis Eyes", artist: "Kim Carnes", query: "Bette Davis Eyes Kim Carnes", peakWeeks: 9, weeksOn: 26, debut: "March 28, 1981", peakDate: "May 16, 1981" },
  { year: 1982, title: "Physical", artist: "Olivia Newton-John", query: "Physical Olivia Newton-John", peakWeeks: 10, weeksOn: 26, debut: "October 3, 1981", peakDate: "November 21, 1981" },
  { year: 1983, title: "Every Breath You Take", artist: "The Police", query: "Every Breath You Take The Police", peakWeeks: 8, weeksOn: 22, debut: "June 4, 1983", peakDate: "July 9, 1983" },
  { year: 1984, title: "When Doves Cry", artist: "Prince", query: "When Doves Cry Prince", peakWeeks: 5, weeksOn: 23, debut: "June 2, 1984", peakDate: "July 7, 1984" },
  { year: 1985, title: "Careless Whisper", artist: "Wham!", query: "Careless Whisper Wham", peakWeeks: 3, weeksOn: 22, debut: "December 22, 1984", peakDate: "February 16, 1985" },
  { year: 1986, title: "That's What Friends Are For", artist: "Dionne Warwick and friends", query: "That's What Friends Are For Dionne Warwick", peakWeeks: 4, weeksOn: 23, debut: "November 9, 1985", peakDate: "January 18, 1986" },
  { year: 1987, title: "Walk Like an Egyptian", artist: "The Bangles", query: "Walk Like an Egyptian Bangles", peakWeeks: 4, weeksOn: 23, debut: "September 27, 1986", peakDate: "December 20, 1986" },
  { year: 1988, title: "Faith", artist: "George Michael", query: "Faith George Michael", peakWeeks: 4, weeksOn: 21, debut: "October 24, 1987", peakDate: "December 12, 1987" },
  { year: 1989, title: "Look Away", artist: "Chicago", query: "Look Away Chicago", peakWeeks: 2, weeksOn: 24, debut: "September 24, 1988", peakDate: "December 10, 1988" },
  { year: 1990, title: "Hold On", artist: "Wilson Phillips", query: "Hold On Wilson Phillips", peakWeeks: 1, weeksOn: 25, debut: "March 17, 1990", peakDate: "June 9, 1990" },
  { year: 1991, title: "(Everything I Do) I Do It for You", artist: "Bryan Adams", query: "Everything I Do Bryan Adams", peakWeeks: 7, weeksOn: 22, debut: "June 29, 1991", peakDate: "July 27, 1991" },
  { year: 1992, title: "End of the Road", artist: "Boyz II Men", query: "End of the Road Boyz II Men", peakWeeks: 13, weeksOn: 32, debut: "July 18, 1992", peakDate: "August 15, 1992" },
  { year: 1993, title: "I Will Always Love You", artist: "Whitney Houston", query: "I Will Always Love You Whitney Houston", peakWeeks: 14, weeksOn: 29, debut: "November 14, 1992", peakDate: "November 28, 1992" },
  { year: 1994, title: "The Sign", artist: "Ace of Base", query: "The Sign Ace of Base", peakWeeks: 6, weeksOn: 41, debut: "January 1, 1994", peakDate: "March 12, 1994" },
  { year: 1995, title: "Gangsta's Paradise", artist: "Coolio feat. L.V.", query: "Gangsta's Paradise Coolio", peakWeeks: 3, weeksOn: 38, debut: "August 19, 1995", peakDate: "September 9, 1995" },
  { year: 1996, title: "Macarena (Bayside Boys Mix)", artist: "Los Del Río", query: "Macarena Los Del Rio", peakWeeks: 14, weeksOn: 60, debut: "September 2, 1995", peakDate: "August 3, 1996" },
  { year: 1997, title: "Candle in the Wind 1997", artist: "Elton John", query: "Candle in the Wind 1997 Elton John", peakWeeks: 14, weeksOn: 42, debut: "October 11, 1997", peakDate: "October 11, 1997", note: "A double single with Something About the Way You Look Tonight." },
  { year: 1998, title: "Too Close", artist: "Next", query: "Too Close Next", peakWeeks: 5, weeksOn: 53, debut: "February 14, 1998", peakDate: "April 25, 1998" },
  { year: 1999, title: "Believe", artist: "Cher", query: "Believe Cher", peakWeeks: 4, weeksOn: 31, debut: "December 19, 1998", peakDate: "March 13, 1999" },
  { year: 2000, title: "Breathe", artist: "Faith Hill", query: "Breathe Faith Hill", peakWeeks: null, weeksOn: 53, debut: "November 6, 1999", peakDate: "April 22, 2000" },
  { year: 2001, title: "Hanging by a Moment", artist: "Lifehouse", query: "Hanging by a Moment Lifehouse", peakWeeks: null, weeksOn: 54, debut: "February 10, 2001", peakDate: "June 16, 2001" },
  { year: 2002, title: "How You Remind Me", artist: "Nickelback", query: "How You Remind Me Nickelback", peakWeeks: 4, weeksOn: 49, debut: "September 8, 2001", peakDate: "December 22, 2001" },
  { year: 2003, title: "In Da Club", artist: "50 Cent", query: "In Da Club 50 Cent", peakWeeks: 9, weeksOn: 30, debut: "January 11, 2003", peakDate: "March 8, 2003" },
  { year: 2004, title: "Yeah!", artist: "Usher feat. Lil Jon and Ludacris", query: "Yeah Usher Lil Jon", peakWeeks: 12, weeksOn: 45, debut: "January 10, 2004", peakDate: "February 28, 2004" },
  { year: 2005, title: "We Belong Together", artist: "Mariah Carey", query: "We Belong Together Mariah Carey", peakWeeks: 14, weeksOn: 43, debut: "April 16, 2005", peakDate: "June 4, 2005" },
  { year: 2006, title: "Bad Day", artist: "Daniel Powter", query: "Bad Day Daniel Powter", peakWeeks: 5, weeksOn: 32, debut: "February 25, 2006", peakDate: "April 8, 2006" },
  { year: 2007, title: "Irreplaceable", artist: "Beyoncé", query: "Irreplaceable Beyonce", peakWeeks: 10, weeksOn: 30, debut: "November 4, 2006", peakDate: "December 16, 2006" },
  { year: 2008, title: "Low", artist: "Flo Rida feat. T-Pain", query: "Low Flo Rida", peakWeeks: 10, weeksOn: 40, debut: "November 10, 2007", peakDate: "January 5, 2008" },
  { year: 2009, title: "Boom Boom Pow", artist: "The Black Eyed Peas", query: "Boom Boom Pow Black Eyed Peas", peakWeeks: 12, weeksOn: 33, debut: "March 28, 2009", peakDate: "April 18, 2009" },
  { year: 2010, title: "Tik Tok", artist: "Kesha", query: "Tik Tok Kesha", peakWeeks: 9, weeksOn: 38, debut: "October 24, 2009", peakDate: "January 2, 2010" },
];

export function throwbackForDay(now = new Date()): Throwback {
  const day = Math.floor(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) / 86_400_000);
  return HITS[(day % HITS.length + HITS.length) % HITS.length];
}

export function throwbackFacts(hit: Throwback): string[] {
  const peak = hit.peakWeeks
    ? `Reached No. 1 for ${hit.peakWeeks} week${hit.peakWeeks === 1 ? "" : "s"}, on ${hit.peakDate}.`
    : `Peaked at No. 2 on ${hit.peakDate}, and still finished the year at No. 1.`;
  const lines = [`Billboard's year-end No. 1 for ${hit.year}.`, peak, `Debuted ${hit.debut}. ${hit.weeksOn} weeks on the Hot 100.`];
  if (hit.note) lines.push(hit.note);
  return lines;
}
