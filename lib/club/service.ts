// Business rules shared by the public and admin API routes.

import { makeDraw } from "./draw";
import {
  Query,
  addDays,
  avoidPairs,
  cleanLayout,
  ensureUpcoming,
  getAttendance,
  getRounds,
  getScores,
  getSession,
  getSettings,
  listMembers,
  listSessions,
  londonToday,
  saveSettings,
} from "./db";
import { fail, int, text } from "./http";
import { standings } from "./stats";
import { DEFAULT_SETTINGS, Draw, HomePayload, Mode, Session, SessionPayload, Settings, Slot } from "./types";

const MODES: Mode[] = ["ladder", "mixed", "random"];

/* ---------------- reads ---------------- */

export async function homePayload(q: Query, me: number | null = null): Promise<HomePayload> {
  const s = await getSettings(q);
  await ensureUpcoming(q, s);
  const today = londonToday();
  const counts = `(select count(*)::int from club_attendance a where a.session_id = club_sessions.id and a.status = 'going') as going,
    (select count(*)::int from club_attendance a where a.session_id = club_sessions.id and a.status = 'here') as here`;
  const upcoming = await q(
    `select id, date, slot, label, start_time as start, status, layout, rounds, mode, ${counts}
     from club_sessions where date >= $1 and date <= $2 order by date, start_time`,
    [today, addDays(today, s.weeksAhead * 7)],
  );
  const recent = await q(
    `select id, date, slot, label, start_time as start, status, layout, rounds, mode,
       (select count(*)::int from club_attendance a where a.session_id = club_sessions.id and a.status = 'here') as players
     from club_sessions where date < $1 and status in ('live','finished') order by date desc, start_time desc limit 12`,
    [today],
  );
  const members = (await listMembers(q)).filter((m) => m.active);
  const mine: Record<number, string> = {};
  if (me)
    for (const a of await q(
      `select session_id, status from club_attendance where member_id = $1 and session_id = any($2::int[])`,
      [me, upcoming.map((u) => u.id)],
    ))
      mine[a.session_id] = a.status;
  return {
    mine,
    clubName: s.clubName,
    today,
    schedule: s.schedule,
    upcoming: upcoming as HomePayload["upcoming"],
    recent: recent as HomePayload["recent"],
    members,
  };
}

export async function sessionPayload(q: Query, id: number, admin: boolean): Promise<SessionPayload> {
  const session = await getSession(q, id);
  if (!session) fail(404, "Session not found");
  const [s, members, attendance, rounds] = await Promise.all([
    getSettings(q),
    listMembers(q),
    getAttendance(q, id),
    getRounds(q, id),
  ]);
  const scores = await getScores(q, rounds.map((r) => r.id));
  // Exclusions are private: only the organiser sees which pairs the draw could not keep apart.
  if (!admin) rounds.forEach((r) => (r.draw = { ...r.draw, conflicts: [] }));
  return { clubName: s.clubName, today: londonToday(), session, members, attendance, rounds, scores, admin };
}

export async function seasonPayload(q: Query, days: number) {
  const today = londonToday();
  const from = days > 0 ? addDays(today, -days) : "0000-00-00";
  const sessions = await listSessions(q, `date >= $1 and status in ('live','finished')`, [from]);
  const ids = sessions.map((s) => s.id);
  const rounds = ids.length
    ? ((await q(`select id, number, draw, session_id from club_rounds where session_id = any($1::int[])`, [ids])) as any[])
    : [];
  const scores = await getScores(q, rounds.map((r) => r.id));
  const attended = ids.length
    ? await q(
        `select member_id, count(*)::int as n from club_attendance where status = 'here' and session_id = any($1::int[]) group by member_id`,
        [ids],
      )
    : [];
  const rows = standings(rounds, scores).map((r) => ({
    ...r,
    sessions: attended.find((a) => a.member_id === r.id)?.n ?? 0,
  }));
  const s = await getSettings(q);
  return { clubName: s.clubName, from, sessions: sessions.length, rows, members: await listMembers(q) };
}

/* ---------------- attendance & scores (public and admin) ---------------- */

async function liveSession(q: Query, sessionId: number): Promise<Session> {
  const s = await getSession(q, sessionId);
  if (!s) fail(404, "Session not found");
  return s;
}

export async function setAttendance(q: Query, b: Record<string, any>, admin: boolean) {
  const sessionId = int(b.sessionId, "sessionId");
  const memberId = int(b.memberId, "memberId");
  const status = b.status === "here" || b.status === "going" ? b.status : null;
  const s = await liveSession(q, sessionId);
  const m = await q(`select active from club_members where id = $1`, [memberId]);
  if (!m[0]?.active) fail(404, "That member is not on the ladder");
  if (!admin) {
    if (s.status === "finished" || s.status === "cancelled") fail(409, "This session is closed");
    const today = londonToday();
    if (s.date < today) fail(409, "This session is in the past");
    if (status === "here" && s.date !== today && s.status !== "live")
      fail(409, "Check-in opens on the day of the session. Mark yourself as coming instead.");
  }
  if (!status) await q(`delete from club_attendance where session_id = $1 and member_id = $2`, [sessionId, memberId]);
  else
    await q(
      `insert into club_attendance (session_id, member_id, status) values ($1, $2, $3)
       on conflict (session_id, member_id) do update set status = excluded.status, updated_at = now()`,
      [sessionId, memberId, status],
    );
  return { ok: true };
}

export async function setScore(q: Query, b: Record<string, any>, admin: boolean) {
  const roundId = int(b.roundId, "roundId");
  const court = int(b.court, "court");
  const r = await q(`select r.session_id, r.draw, s.status from club_rounds r join club_sessions s on s.id = r.session_id where r.id = $1`, [roundId]);
  if (!r[0]) fail(404, "Round not found");
  if (!admin && r[0].status !== "live") fail(409, "Scores for this session are closed. Ask the organiser to correct it.");
  const draw = r[0].draw as Draw;
  if (!draw.courts.some((c) => c.court === court)) fail(400, `Court ${court} is not in this round`);
  if (b.clear) {
    await q(`delete from club_scores where round_id = $1 and court = $2`, [roundId, court]);
    return { ok: true };
  }
  const a = int(b.a, "Top side's games", 0, 99);
  const bb = int(b.b, "Bottom side's games", 0, 99);
  const by = text(b.by, "by", 40, false);
  await q(
    `insert into club_scores (round_id, court, a, b, entered_by) values ($1, $2, $3, $4, $5)
     on conflict (round_id, court) do update set a = excluded.a, b = excluded.b, entered_by = excluded.entered_by, updated_at = now()`,
    [roundId, court, a, bb, admin ? by || "Organiser" : by],
  );
  return { ok: true };
}

export async function setExclusion(q: Query, b: Record<string, any>) {
  const id = int(b.memberId, "memberId");
  const avoid = b.avoidId === null || b.avoidId === "" || b.avoidId === undefined ? null : int(b.avoidId, "avoidId");
  if (avoid === id) fail(400, "You can't exclude yourself");
  const m = await q(`select id from club_members where id = any($1::int[]) and active`, [[id, avoid ?? id]]);
  if (m.length < (avoid === null ? 1 : 2)) fail(404, "Member not found");
  await q(`update club_members set avoid_id = $2 where id = $1`, [id, avoid]);
  return { ok: true };
}

/* ---------------- admin: members ---------------- */

async function applyOrder(q: Query, ids: number[]) {
  await q(
    `update club_members m set rank = x.ord from unnest($1::int[]) with ordinality as x(id, ord) where m.id = x.id`,
    [ids],
  );
}

export async function adminMembers(q: Query, action: string, b: Record<string, any>) {
  const active = async () =>
    (await q(`select id from club_members where active order by rank, id`)).map((r) => r.id as number);
  const top = async () => (await q(`select coalesce(max(rank), 0)::float8 as m from club_members`))[0].m as number;

  if (action === "members.add") {
    const lines = String(b.text ?? "")
      .split(/\n|,|;/)
      .map((l) => l.trim().replace(/^\d+[.)]?\s+/, "").replace(/\s+/g, " "))
      .filter(Boolean)
      .slice(0, 300);
    if (!lines.length) fail(400, "Paste at least one name");
    let r = await top();
    for (const l of lines) {
      const [first, ...rest] = l.split(" ");
      r += 1;
      await q(`insert into club_members (first_name, last_name, rank) values ($1, $2, $3)`, [
        first.slice(0, 40),
        rest.join(" ").slice(0, 60),
        r,
      ]);
    }
    return { added: lines.length };
  }
  const id = int(b.id, "id");
  if (action === "members.update") {
    await q(`update club_members set first_name = $2, last_name = $3 where id = $1`, [
      id,
      text(b.first, "First name", 40),
      text(b.last, "Surname", 60, false),
    ]);
  } else if (action === "members.active") {
    if (b.active) await q(`update club_members set active = true, rank = $2 where id = $1`, [id, (await top()) + 1]);
    else {
      await q(`update club_members set active = false, avoid_id = null where id = $1`, [id]);
      await q(`update club_members set avoid_id = null where avoid_id = $1`, [id]);
    }
  } else if (action === "members.move") {
    const ids = (await active()).filter((x) => x !== id);
    const to = int(b.to, "Position", 1, ids.length + 1);
    ids.splice(to - 1, 0, id);
    await applyOrder(q, ids);
  } else if (action === "members.avoid") {
    await setExclusion(q, { memberId: id, avoidId: b.avoidId });
  } else fail(400, "Unknown action");
  return { ok: true };
}

/* ---------------- admin: settings & sessions ---------------- */

export async function adminSettings(q: Query, b: Record<string, any>) {
  const s = b.settings ?? {};
  const schedule: Slot[] = (Array.isArray(s.schedule) ? s.schedule : []).slice(0, 14).map((x: any, i: number) => ({
    slot: String(x?.slot || `slot${i}`).replace(/[^a-z0-9-]/gi, "").slice(0, 20) || `slot${i}`,
    dow: int(x?.dow, "Day", 0, 6),
    label: text(x?.label, "Session name", 60),
    start: /^\d{2}:\d{2}$/.test(x?.start) ? x.start : fail(400, "Start time must be HH:MM"),
  }));
  if (new Set(schedule.map((x) => x.slot)).size !== schedule.length) fail(400, "Duplicate session slots");
  const next: Settings = {
    clubName: text(s.clubName, "Club name", 60),
    schedule,
    layout: cleanLayout(s.layout),
    rounds: int(s.rounds, "Rounds", 1, 8),
    mode: MODES.includes(s.mode) ? s.mode : DEFAULT_SETTINGS.mode,
    weeksAhead: int(s.weeksAhead, "Weeks ahead", 1, 8),
  };
  await saveSettings(q, next);
  // Future sessions not yet started follow the new schedule and court layout.
  const today = londonToday();
  await q(
    `delete from club_sessions s where s.date >= $1 and s.status = 'scheduled'
       and not (s.slot = any($2::text[])) and s.slot not like 'extra-%'
       and not exists (select 1 from club_rounds r where r.session_id = s.id)`,
    [today, schedule.map((x) => x.slot)],
  );
  for (const x of schedule)
    await q(
      `update club_sessions s set label = $2, start_time = $3, layout = $4::jsonb, rounds = $5, mode = $6
       where s.slot = $1 and s.date >= $7 and s.status = 'scheduled'
         and not exists (select 1 from club_rounds r where r.session_id = s.id)`,
      [x.slot, x.label, x.start, JSON.stringify(next.layout), next.rounds, next.mode, today],
    );
  await q(
    `delete from club_sessions s where s.date >= $1 and s.status = 'scheduled' and s.slot = any($2::text[])
       and extract(dow from s.date::date)::int <> (select (e->>'dow')::int from jsonb_array_elements($3::jsonb) e where e->>'slot' = s.slot)
       and not exists (select 1 from club_rounds r where r.session_id = s.id)`,
    [today, schedule.map((x) => x.slot), JSON.stringify(schedule)],
  );
  await ensureUpcoming(q, next);
  return { ok: true };
}

export async function adminSession(q: Query, action: string, b: Record<string, any>) {
  if (action === "session.create") {
    const date = /^\d{4}-\d{2}-\d{2}$/.test(b.date) ? b.date : fail(400, "Pick a date");
    const start = /^\d{2}:\d{2}$/.test(b.start) ? b.start : fail(400, "Start time must be HH:MM");
    const s = await getSettings(q);
    const r = await q(
      `insert into club_sessions (date, slot, label, start_time, layout, rounds, mode)
       values ($1, $2, $3, $4, $5::jsonb, $6, $7) returning id`,
      [date, `extra-${start.replace(":", "")}-${Date.now() % 100000}`, text(b.label, "Session name", 60), start, JSON.stringify(s.layout), s.rounds, s.mode],
    );
    return { id: r[0].id };
  }
  const id = int(b.id, "id");
  const s = await liveSession(q, id);
  if (action === "session.update") {
    const layout = b.layout !== undefined ? cleanLayout(b.layout) : s.layout;
    const rounds = b.rounds !== undefined ? int(b.rounds, "Rounds", 1, 8) : s.rounds;
    const mode = MODES.includes(b.mode) ? b.mode : s.mode;
    const status = ["scheduled", "live", "finished", "cancelled"].includes(b.status) ? b.status : s.status;
    const label = b.label !== undefined ? text(b.label, "Session name", 60) : s.label;
    const start = b.start !== undefined && /^\d{2}:\d{2}$/.test(b.start) ? b.start : s.start;
    await q(
      `update club_sessions set layout = $2::jsonb, rounds = $3, mode = $4, status = $5, label = $6, start_time = $7 where id = $1`,
      [id, JSON.stringify(layout), rounds, mode, status, label, start],
    );
    return { ok: true };
  }
  if (action === "session.delete") {
    const r = await q(`select 1 from club_rounds where session_id = $1 limit 1`, [id]);
    if (r.length) fail(409, "This session has rounds; finish or cancel it instead");
    await q(`delete from club_sessions where id = $1`, [id]);
    return { ok: true };
  }
  fail(400, "Unknown action");
}

/* ---------------- admin: the draw ---------------- */

async function drawFor(q: Query, s: Session, history: Draw[]): Promise<Draw> {
  const members = await listMembers(q);
  const pos = new Map(members.filter((m) => m.active).map((m) => [m.id, m.pos ?? 9999]));
  const here = (await getAttendance(q, s.id))
    .filter((a) => a.status === "here" && pos.has(a.memberId))
    .map((a) => ({ id: a.memberId }))
    .sort((a, b) => pos.get(a.id)! - pos.get(b.id)!);
  const draw = makeDraw({ players: here, layout: s.layout, mode: s.mode, history, avoid: await avoidPairs(q) });
  if (!draw.courts.length)
    fail(409, `${here.length} checked in: not enough to fill any court in this session's layout`);
  return draw;
}

export async function adminRound(q: Query, action: string, b: Record<string, any>) {
  if (action === "round.draw") {
    const s = await liveSession(q, int(b.sessionId, "sessionId"));
    if (s.status === "finished" || s.status === "cancelled") fail(409, "Reopen the session first");
    const rounds = await getRounds(q, s.id);
    const draw = await drawFor(q, s, rounds.map((r) => r.draw));
    await q(`insert into club_rounds (session_id, number, draw) values ($1, $2, $3::jsonb)`, [
      s.id,
      rounds.length + 1,
      JSON.stringify(draw),
    ]);
    await q(`update club_sessions set status = 'live' where id = $1`, [s.id]);
    return { ok: true, conflicts: draw.conflicts.length };
  }
  const roundId = int(b.roundId, "roundId");
  const r = (await q(`select id, session_id, number, draw from club_rounds where id = $1`, [roundId]))[0];
  if (!r) fail(404, "Round not found");
  const rounds = await getRounds(q, r.session_id);
  const latest = rounds[rounds.length - 1]?.id === roundId;
  const scored = (await q(`select 1 from club_scores where round_id = $1 limit 1`, [roundId])).length > 0;

  if (action === "round.redraw") {
    if (!latest) fail(409, "Only the latest round can be redrawn");
    if (scored) fail(409, "Scores are in for this round; clear them before redrawing");
    const s = (await getSession(q, r.session_id))!;
    const draw = await drawFor(q, s, rounds.slice(0, -1).map((x) => x.draw));
    await q(`update club_rounds set draw = $2::jsonb where id = $1`, [roundId, JSON.stringify(draw)]);
    return { ok: true, conflicts: draw.conflicts.length };
  }
  if (action === "round.delete") {
    if (!latest) fail(409, "Only the latest round can be deleted");
    await q(`delete from club_rounds where id = $1`, [roundId]);
    return { ok: true };
  }
  if (action === "round.swap") {
    const x = int(b.x, "x");
    const y = int(b.y, "y");
    const draw = r.draw as Draw;
    const find = (id: number): [number[], number] | null => {
      for (const c of draw.courts)
        for (const side of [c.a, c.b]) {
          const i = side.indexOf(id);
          if (i >= 0) return [side, i];
        }
      const i = draw.out.indexOf(id);
      return i >= 0 ? [draw.out, i] : null;
    };
    const px = find(x);
    const py = find(y);
    if (!px) fail(400, "First player is not in this round");
    if (py) {
      px[0][px[1]] = y;
      py[0][py[1]] = x;
    } else {
      // A late arrival replaces x, who moves to sitting out.
      px[0][px[1]] = y;
      if (px[0] !== draw.out) draw.out.push(x);
    }
    const avoid = new Set((await avoidPairs(q)).map(([p, o]) => (p < o ? `${p}|${o}` : `${o}|${p}`)));
    draw.conflicts = [];
    for (const c of draw.courts) {
      const g = [...c.a, ...c.b];
      for (let i = 0; i < g.length; i++)
        for (let j = i + 1; j < g.length; j++) {
          const k = g[i] < g[j] ? `${g[i]}|${g[j]}` : `${g[j]}|${g[i]}`;
          if (avoid.has(k)) draw.conflicts.push([g[i], g[j]]);
        }
    }
    await q(`update club_rounds set draw = $2::jsonb where id = $1`, [roundId, JSON.stringify(draw)]);
    return { ok: true, conflicts: draw.conflicts.length };
  }
  fail(400, "Unknown action");
}

export async function adminPayload(q: Query) {
  const s = await getSettings(q);
  await ensureUpcoming(q, s);
  const today = londonToday();
  const members = await listMembers(q);
  const avoid = await q(`select id, avoid_id from club_members where avoid_id is not null`);
  const sessions = await q(
    `select id, date, slot, label, start_time as start, status, layout, rounds, mode,
       (select count(*)::int from club_attendance a where a.session_id = club_sessions.id and a.status = 'here') as here,
       (select count(*)::int from club_attendance a where a.session_id = club_sessions.id and a.status = 'going') as going,
       (select count(*)::int from club_rounds r where r.session_id = club_sessions.id) as played
     from club_sessions where date >= $1 order by date, start_time`,
    [addDays(today, -60)],
  );
  return {
    settings: s,
    today,
    members,
    avoid: Object.fromEntries(avoid.map((a) => [a.id, a.avoid_id])),
    sessions,
  };
}
