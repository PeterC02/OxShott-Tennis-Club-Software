// Standings from rounds and scores. Used for the session leaderboard and the season table.

import { Round, Score } from "./types";

export interface Standing {
  id: number;
  P: number;
  W: number;
  D: number;
  L: number;
  F: number; // games won
  A: number; // games lost
  sessions?: number;
}

export function standings(rounds: Round[], scores: Score[], include: number[] = []): Standing[] {
  const sc = new Map(scores.map((s) => [`${s.roundId}:${s.court}`, s]));
  const t = new Map<number, Standing>();
  const row = (id: number) => {
    let r = t.get(id);
    if (!r) t.set(id, (r = { id, P: 0, W: 0, D: 0, L: 0, F: 0, A: 0 }));
    return r;
  };
  include.forEach(row);
  for (const r of rounds)
    for (const c of r.draw.courts) {
      [...c.a, ...c.b].forEach(row);
      const s = sc.get(`${r.id}:${c.court}`);
      if (!s) continue;
      const rec = (ids: number[], f: number, a: number) =>
        ids.forEach((i) => {
          const x = row(i);
          x.P++;
          x.F += f;
          x.A += a;
          if (f > a) x.W++;
          else if (f < a) x.L++;
          else x.D++;
        });
      rec(c.a, s.a, s.b);
      rec(c.b, s.b, s.a);
    }
  return sortStandings(Array.from(t.values()));
}

export function sortStandings(rows: Standing[]): Standing[] {
  return rows.sort((a, b) => b.W - a.W || b.F - b.A - (a.F - a.A) || b.F - a.F || a.L - b.L);
}

export const winPct = (s: Standing) => (s.P ? Math.round((100 * (s.W + s.D / 2)) / s.P) : 0);
