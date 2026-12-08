// The draw engine: who sits out, who partners whom, and who plays where.
//
// Inputs are the players checked in (best first), the session's court layout
// (singles / doubles / off per court), the rounds already played tonight and
// each member's one exclusion. Hard rule: two people where one has excluded the
// other are never put on the same court. Soft goals, in order of weight:
// no repeat partners, few repeat opponents, balanced sides, and the format's
// court grouping (level / mixed / random). Sit-outs rotate fairly.

import { CourtCfg, Draw, DrawCourt, Mode, courtSize } from "./types";

export interface DrawInput {
  players: { id: number }[]; // checked-in players, best first
  layout: CourtCfg[];
  mode: Mode;
  history: Draw[]; // earlier rounds of this session
  avoid: [number, number][]; // [member, the one person they will not play with or against]
  tries?: number;
  rand?: () => number;
}

const pairKey = (x: number, y: number) => (x < y ? `${x}|${y}` : `${y}|${x}`);

export function planCourts(n: number, layout: CourtCfg[]): CourtCfg[] {
  // Use courts in the admin's order, skipping any that cannot be filled.
  const use: CourtCfg[] = [];
  let left = n;
  for (const c of layout) {
    const size = courtSize(c.type);
    if (size && left >= size) {
      use.push(c);
      left -= size;
    }
  }
  return use;
}

export function makeDraw(input: DrawInput): Draw {
  const rand = input.rand ?? Math.random;
  const { players, layout, mode, history } = input;
  const played = new Map<number, number>();
  const sat = new Map<number, number>();
  const P = new Map<string, number>();
  const O = new Map<string, number>();
  const inc = <K,>(m: Map<K, number>, k: K) => m.set(k, (m.get(k) ?? 0) + 1);
  for (const r of history) {
    r.out.forEach((i) => inc(sat, i));
    for (const c of r.courts) {
      [...c.a, ...c.b].forEach((i) => inc(played, i));
      if (c.a.length === 2) inc(P, pairKey(c.a[0], c.a[1]));
      if (c.b.length === 2) inc(P, pairKey(c.b[0], c.b[1]));
      c.a.forEach((x) => c.b.forEach((y) => inc(O, pairKey(x, y))));
    }
  }
  const avoid = new Set(input.avoid.filter(([x, y]) => x !== y).map(([x, y]) => pairKey(x, y)));

  const courts = planCourts(players.length, layout);
  const need = courts.reduce((s, c) => s + courtSize(c.type), 0);

  // Sit-outs: whoever has played most tonight, then sat least, then at random.
  const order = players
    .map((p) => ({ id: p.id, t: rand() }))
    .sort(
      (a, b) =>
        (played.get(b.id) ?? 0) - (played.get(a.id) ?? 0) ||
        (sat.get(a.id) ?? 0) - (sat.get(b.id) ?? 0) ||
        a.t - b.t,
    );
  const out = new Set(order.slice(0, players.length - need).map((p) => p.id));
  const pl = players.filter((p) => !out.has(p.id)).map((p, i) => ({ id: p.id, s: i }));
  type P = (typeof pl)[number];

  const pc = (x: number, y: number) => P.get(pairKey(x, y)) ?? 0;
  const oc = (x: number, y: number) => O.get(pairKey(x, y)) ?? 0;
  const clash = (g: P[]) => {
    let n = 0;
    for (let i = 0; i < g.length; i++)
      for (let j = i + 1; j < g.length; j++) if (avoid.has(pairKey(g[i].id, g[j].id))) n++;
    return n;
  };
  const balance = mode !== "random";
  const SPLITS = [
    [0, 3, 1, 2],
    [0, 2, 1, 3],
    [0, 1, 2, 3],
  ];

  function arrange(g: P[], type: "doubles" | "singles") {
    if (type === "singles") {
      const [x, y] = g;
      let cost = 3 * oc(x.id, y.id) + rand() * 0.3;
      if (mode === "ladder") cost += 0.6 * Math.abs(x.s - y.s);
      return { cost, a: [x], b: [y] };
    }
    let best: { cost: number; a: P[]; b: P[] } | null = null;
    for (const [i, j, m, l] of SPLITS) {
      const a = [g[i], g[j]];
      const b = [g[m], g[l]];
      let cost = 8 * (pc(a[0].id, a[1].id) + pc(b[0].id, b[1].id)) + rand() * 0.5;
      for (const x of a) for (const y of b) cost += 3 * oc(x.id, y.id);
      if (balance) cost += 1.2 * Math.abs(a[0].s + a[1].s - b[0].s - b[1].s);
      if (!best || cost < best.cost) best = { cost, a, b };
    }
    return best!;
  }

  const gauss = () => {
    let u = 0;
    let v = 0;
    while (!u) u = rand();
    while (!v) v = rand();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  };
  const shuffle = <T,>(a: T[]) => {
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  };

  const jitter = Math.max(1.5, need / 10);
  const avg = (need - 1) / 2;
  let best: { cost: number; res: { court: CourtCfg; a: P[]; b: P[]; g: P[] }[] } | null = null;
  const tries = input.tries ?? 900;
  for (let t = 0; t < tries; t++) {
    let arr = pl.slice();
    if (mode === "ladder")
      arr = arr
        .map((p) => ({ p, k: p.s + gauss() * jitter }))
        .sort((x, y) => x.k - y.k)
        .map((x) => x.p);
    else shuffle(arr);
    let cost = 0;
    let at = 0;
    const res: { court: CourtCfg; a: P[]; b: P[]; g: P[] }[] = [];
    for (const court of courts) {
      const size = courtSize(court.type);
      const g = arr.slice(at, at + size).sort((x, y) => x.s - y.s);
      at += size;
      const sp = arrange(g, court.type as "doubles" | "singles");
      cost += sp.cost + 1000 * clash(g);
      const mean = g.reduce((s, p) => s + p.s, 0) / g.length;
      if (mode === "ladder") cost += 0.4 * (g[g.length - 1].s - g[0].s);
      if (mode === "mixed") cost += 0.3 * Math.abs(mean - avg);
      res.push({ court, a: sp.a, b: sp.b, g });
    }
    if (!best || cost < best.cost) best = { cost, res };
  }

  const conflicts: [number, number][] = [];
  const result: DrawCourt[] = (best?.res ?? []).map(({ court, a, b, g }) => {
    for (let i = 0; i < g.length; i++)
      for (let j = i + 1; j < g.length; j++)
        if (avoid.has(pairKey(g[i].id, g[j].id))) conflicts.push([g[i].id, g[j].id]);
    return {
      court: court.court,
      type: court.type as "doubles" | "singles",
      a: a.map((p) => p.id),
      b: b.map((p) => p.id),
    };
  });
  return { courts: result, out: Array.from(out), conflicts };
}
