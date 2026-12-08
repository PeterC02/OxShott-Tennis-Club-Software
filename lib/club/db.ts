// Postgres access for the club system.
//
// Production: set DATABASE_URL (or POSTGRES_URL) to any Postgres database
// (Neon / Supabase / Vercel Postgres). Local development without one uses an
// embedded Postgres (PGlite) stored in ./.clubdata so everything still works.

import {
  Attendance,
  CourtCfg,
  DEFAULT_SETTINGS,
  Member,
  Round,
  Score,
  Session,
  Settings,
} from "./types";

type Row = Record<string, any>;
export type Query = (text: string, params?: unknown[]) => Promise<Row[]>;

const g = globalThis as unknown as { __clubDb?: Promise<Query> };

async function connect(): Promise<Query> {
  // Vercel Storage integrations (Neon, Supabase, Prisma Postgres) set different
  // variable names; use the first one that is a plain Postgres connection string.
  const url = [
    process.env.DATABASE_URL,
    process.env.POSTGRES_URL,
    process.env.DATABASE_URL_UNPOOLED,
    process.env.POSTGRES_URL_NON_POOLING,
  ].find((u) => u && /^postgres(ql)?:\/\//.test(u));
  let q: Query;
  if (url) {
    const { Pool } = await import("pg");
    const pool = new Pool({ connectionString: url, max: 3 });
    q = async (text, params) => (await pool.query(text, params as unknown[])).rows;
  } else {
    if (process.env.VERCEL)
      throw new Error(
        "The club database isn’t connected yet. In Vercel open this project → Storage → Create Database → Neon (Postgres), connect it, then redeploy.",
      );
    const { PGlite } = await import("@electric-sql/pglite");
    const dir = process.env.CLUB_PGLITE_DIR || "./.clubdata";
    const lite = dir === "memory" ? new PGlite() : new PGlite(dir);
    q = async (text, params) => (await lite.query(text, params as unknown[])).rows as Row[];
  }
  await migrate(q);
  return q;
}

export function db(): Promise<Query> {
  if (!g.__clubDb)
    g.__clubDb = connect().catch((e) => {
      g.__clubDb = undefined;
      throw e;
    });
  return g.__clubDb;
}

async function migrate(q: Query) {
  const stmts = [
    `create table if not exists club_members (
      id serial primary key,
      first_name text not null,
      last_name text not null default '',
      rank double precision not null,
      active boolean not null default true,
      avoid_id int references club_members(id) on delete set null,
      created_at timestamptz not null default now())`,
    `create table if not exists club_settings (key text primary key, value jsonb not null)`,
    `create table if not exists club_sessions (
      id serial primary key,
      date text not null,
      slot text not null,
      label text not null,
      start_time text not null,
      status text not null default 'scheduled',
      layout jsonb not null,
      rounds int not null default 4,
      mode text not null default 'ladder',
      created_at timestamptz not null default now(),
      unique (date, slot))`,
    `create table if not exists club_attendance (
      session_id int not null references club_sessions(id) on delete cascade,
      member_id int not null references club_members(id) on delete cascade,
      status text not null,
      updated_at timestamptz not null default now(),
      primary key (session_id, member_id))`,
    `create table if not exists club_rounds (
      id serial primary key,
      session_id int not null references club_sessions(id) on delete cascade,
      number int not null,
      draw jsonb not null,
      created_at timestamptz not null default now(),
      unique (session_id, number))`,
    `create table if not exists club_scores (
      round_id int not null references club_rounds(id) on delete cascade,
      court int not null,
      a int not null,
      b int not null,
      entered_by text not null default '',
      updated_at timestamptz not null default now(),
      primary key (round_id, court))`,
    `create index if not exists club_sessions_date on club_sessions(date)`,
  ];
  for (const s of stmts) await q(s);
}

/* ---------------- dates (Europe/London) ---------------- */

export function londonToday(d = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/London",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(d);
}
export function addDays(ymd: string, n: number): string {
  const [y, m, d] = ymd.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}
export const dayOfWeek = (ymd: string) => {
  const [y, m, d] = ymd.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
};

/* ---------------- settings ---------------- */

export async function getSettings(q: Query): Promise<Settings> {
  const r = await q(`select value from club_settings where key = 'club'`);
  return { ...DEFAULT_SETTINGS, ...(r[0]?.value ?? {}) };
}
export async function saveSettings(q: Query, s: Settings) {
  await q(
    `insert into club_settings (key, value) values ('club', $1::jsonb)
     on conflict (key) do update set value = excluded.value`,
    [JSON.stringify(s)],
  );
}

/* ---------------- schedule ---------------- */

export async function ensureUpcoming(q: Query, s: Settings) {
  const today = londonToday();
  const days = Math.max(1, Math.min(8, s.weeksAhead)) * 7;
  for (let i = 0; i < days; i++) {
    const date = addDays(today, i);
    const dow = dayOfWeek(date);
    for (const slot of s.schedule.filter((x) => x.dow === dow))
      await q(
        `insert into club_sessions (date, slot, label, start_time, layout, rounds, mode)
         values ($1, $2, $3, $4, $5::jsonb, $6, $7) on conflict (date, slot) do nothing`,
        [date, slot.slot, slot.label, slot.start, JSON.stringify(s.layout), s.rounds, s.mode],
      );
  }
}

/* ---------------- reads ---------------- */

const SESSION_COLS = `id, date, slot, label, start_time as start, status, layout, rounds, mode`;

export async function listMembers(q: Query): Promise<Member[]> {
  const rows = await q(
    `select id, first_name as first, last_name as last, active,
       case when active then (row_number() over (partition by active order by rank, id))::int end as pos
     from club_members order by active desc, rank, id`,
  );
  return rows as Member[];
}

export async function getSession(q: Query, id: number): Promise<Session | null> {
  const r = await q(`select ${SESSION_COLS} from club_sessions where id = $1`, [id]);
  return (r[0] as Session) ?? null;
}

export async function listSessions(q: Query, where: string, params: unknown[], order = "date, start_time") {
  return (await q(`select ${SESSION_COLS} from club_sessions where ${where} order by ${order}`, params)) as Session[];
}

export async function getAttendance(q: Query, sessionId: number): Promise<Attendance[]> {
  return (await q(
    `select member_id as "memberId", status, (extract(epoch from updated_at) * 1000)::float8 as at
     from club_attendance where session_id = $1 order by updated_at`,
    [sessionId],
  )) as Attendance[];
}

export async function getRounds(q: Query, sessionId: number): Promise<Round[]> {
  return (await q(`select id, number, draw from club_rounds where session_id = $1 order by number`, [
    sessionId,
  ])) as Round[];
}

export async function getScores(q: Query, roundIds: number[]): Promise<Score[]> {
  if (!roundIds.length) return [];
  return (await q(
    `select round_id as "roundId", court, a, b, entered_by as by,
       (extract(epoch from updated_at) * 1000)::float8 as at
     from club_scores where round_id = any($1::int[])`,
    [roundIds],
  )) as Score[];
}

export async function avoidPairs(q: Query): Promise<[number, number][]> {
  const r = await q(`select id, avoid_id from club_members where avoid_id is not null`);
  return r.map((x) => [x.id, x.avoid_id] as [number, number]);
}

export function cleanLayout(layout: unknown): CourtCfg[] {
  if (!Array.isArray(layout)) return DEFAULT_SETTINGS.layout;
  return layout
    .slice(0, 12)
    .map((c, i) => ({
      court: Number.isInteger(c?.court) && c.court > 0 && c.court < 100 ? c.court : i + 1,
      type: ["doubles", "singles", "off"].includes(c?.type) ? c.type : "doubles",
    }));
}
