// Turns a spoken or typed phrase into a score: "court 3, six four",
// "court three 6-4", "six love" (on your own court), "3 6 4".
// The first number after the court is the TOP side's games on the court card.

const N: Record<string, number> = {
  zero: 0, love: 0, nil: 0, nought: 0, none: 0,
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7,
  eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13,
};
// Words speech recognition commonly mishears for a court number.
const COURT_EXTRA: Record<string, number> = { won: 1, to: 2, too: 2, for: 4, fore: 4, ate: 8 };
// Mishearings that are safe once the first score number has been heard.
const SCORE_EXTRA: Record<string, number> = { for: 4, fore: 4, ate: 8 };

export interface ParsedScore {
  court: number | null;
  a: number;
  b: number;
}

export function parseScore(text: string): ParsedScore | null {
  const t = String(text)
    .toLowerCase()
    .replace(/(\d)\s*[-–—:/]\s*(\d)/g, "$1 $2")
    .replace(/[^a-z0-9 ]/g, " ");
  const tok = t.split(/\s+/).filter(Boolean);
  const val = (w: string, extra: Record<string, number>) =>
    /^\d+$/.test(w) ? Number(w) : w in N ? N[w] : w in extra ? extra[w] : null;
  let court: number | null = null;
  const nums: number[] = [];
  for (let i = 0; i < tok.length; i++) {
    const w = tok[i];
    if (/^(court|courts|caught|cort|cord|quart)$/.test(w) && court === null && i + 1 < tok.length) {
      const v = val(tok[i + 1], COURT_EXTRA);
      if (v !== null) {
        court = v;
        i++;
        continue;
      }
    }
    if (w === "to" || w === "too" || w === "games" || w === "and") continue;
    const v = val(w, nums.length ? SCORE_EXTRA : {});
    if (v !== null) nums.push(v);
  }
  if (court === null && nums.length === 3) court = nums.shift()!;
  if (nums.length < 2 || nums[0] > 99 || nums[1] > 99) return null;
  return { court, a: nums[0], b: nums[1] };
}
