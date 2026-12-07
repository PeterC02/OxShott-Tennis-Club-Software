"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import {
  ClubTop,
  CourtCard,
  NamePicker,
  QuickEntry,
  Roster,
  Sheet,
  Who,
  fmtDate,
  post,
  toast,
  useMe,
  usePoll,
  useRoster,
} from "@/components/club/ui";
import { parseScore } from "@/lib/club/parse";
import { standings } from "@/lib/club/stats";
import { CourtCfg, CourtType, MODES, Mode, Round, Score, SessionPayload } from "@/lib/club/types";

type Tab = "checkin" | "courts" | "pairs" | "board" | "organise";
const TABS: [Tab, string][] = [
  ["checkin", "Check in"],
  ["courts", "Courts"],
  ["pairs", "Who’s with who"],
  ["board", "Leaderboard"],
];

export default function SessionPage() {
  const { id } = useParams<{ id: string }>();
  const { data, error, stale, reload } = usePoll<SessionPayload>(`/api/club/session/${id}`, 4000);
  const [me, setMe] = useMe();
  const r = useRoster(data?.members);
  const [tab, setTab] = useState<Tab | null>(null);
  const [viewR, setViewR] = useState<number | null>(null);

  useEffect(() => {
    const read = () => {
      const h = location.hash.slice(1) as Tab;
      if (["checkin", "courts", "pairs", "board", "organise"].includes(h)) setTab(h);
    };
    read();
    window.addEventListener("hashchange", read);
    return () => window.removeEventListener("hashchange", read);
  }, []);
  const go = (t: Tab) => {
    setTab(t);
    history.replaceState(null, "", `#${t}`);
  };

  if (!data)
    return (
      <>
        <ClubTop title="Club night" sub={error ?? "Loading…"} />
        <main className="c-main">{error && <button className="btn" onClick={reload}>Try again</button>}</main>
      </>
    );

  const s = data.session;
  const rounds = data.rounds;
  const current = tab ?? (rounds.length ? "courts" : "checkin");
  const last = rounds.length - 1;
  const ri = viewR === null || viewR > last ? last : viewR;
  const scoreOf = new Map(data.scores.map((x) => [`${x.roundId}:${x.court}`, x]));
  const here = data.attendance.filter((a) => a.status === "here").map((a) => a.memberId);
  const going = data.attendance.filter((a) => a.status === "going").map((a) => a.memberId);
  const closed = s.status === "finished" || s.status === "cancelled";
  const canScore = data.admin || s.status === "live";
  const statusPill =
    s.status === "live" ? <span className="pill live">Live</span> : s.status === "finished" ? <span className="pill done">Finished</span> : s.status === "cancelled" ? <span className="pill off">Cancelled</span> : <span className="pill">Scheduled</span>;

  const saveScore = (roundId: number, court: number, v: [number, number] | null) =>
    post("/api/club/action", {
      action: "score",
      roundId,
      court,
      ...(v ? { a: v[0], b: v[1] } : { clear: true }),
      by: me ? r.name(me) : "",
    })
      .then(() => {
        toast(v ? `Court ${court}: ${v[0]}–${v[1]} saved.` : `Court ${court} score cleared.`);
        reload();
      })
      .catch((e) => {
        toast(e.message);
        throw e;
      });

  return (
    <>
      <ClubTop
        clubName={data.clubName}
        members={data.members}
        title={s.label}
        sub={
          <>
            {fmtDate(s.date, true)} · {s.start} · {statusPill} · {here.length} checked in
            {rounds.length ? ` · round ${rounds.length} of ${s.rounds}` : ""}
            {stale && " · reconnecting…"}
          </>
        }
        tabs={[...TABS, ...(data.admin ? ([["organise", "Organise"]] as [Tab, string][]) : [])].map(([k, l]) => (
          <button key={k} aria-selected={current === k} role="tab" onClick={() => go(k)}>
            {l}
          </button>
        ))}
      />
      <main className="c-main">
        {current === "checkin" && <CheckIn data={data} r={r} here={here} going={going} me={me} setMe={setMe} reload={reload} />}
        {current === "courts" && (
          <Courts data={data} r={r} ri={ri} setRi={setViewR} me={me} canScore={canScore} scoreOf={scoreOf} saveScore={saveScore} here={here} reload={reload} />
        )}
        {current === "pairs" && <Pairs rounds={rounds} ri={ri} setRi={setViewR} r={r} scoreOf={scoreOf} me={me} />}
        {current === "board" && <Board rounds={rounds} scores={data.scores} r={r} me={me} here={here} />}
        {current === "organise" && data.admin && <Organise data={data} r={r} reload={reload} onDrawn={() => (setViewR(null), go("courts"))} />}
        {closed && current !== "organise" && (
          <p className="note section">
            This session is {s.status}. {s.status === "finished" ? "Scores can only be corrected by the organiser." : ""}
          </p>
        )}
        <p className="note section">
          <Link href="/club">All sessions</Link> · <Link href="/club/season">Season table</Link> · <Link href="/club/me">My exclusion</Link>
          {!data.admin && (
            <>
              {" "}
              · <Link href="/club/admin">Organiser</Link>
            </>
          )}
        </p>
      </main>
    </>
  );
}

/* ---------------- round picker ---------------- */

function RoundTabs({ rounds, ri, setRi }: { rounds: Round[]; ri: number; setRi: (n: number) => void }) {
  if (rounds.length < 2) return null;
  return (
    <div className="row" role="group" aria-label="Rounds" style={{ marginBottom: 14 }}>
      {rounds.map((x, i) => (
        <button key={x.id} className={`btn sm ${i === ri ? "pri" : ""}`} aria-pressed={i === ri} onClick={() => setRi(i)}>
          Round {x.number}
        </button>
      ))}
    </div>
  );
}

/* ---------------- check in ---------------- */

function CheckIn({
  data,
  r,
  here,
  going,
  me,
  setMe,
  reload,
}: {
  data: SessionPayload;
  r: Roster;
  here: number[];
  going: number[];
  me: number | null;
  setMe: (id: number) => void;
  reload: () => void;
}) {
  const s = data.session;
  const onDay = s.date === data.today || s.status === "live";
  const open = s.status !== "finished" && s.status !== "cancelled" && s.date >= data.today;
  const [undo, setUndo] = useState<number | null>(null);
  const hereSet = new Set(here);
  const byPos = (ids: number[]) => [...ids].sort((a, b) => (r.pos(a) ?? 999) - (r.pos(b) ?? 999));
  const mark = (memberId: number, status: "here" | "going" | null) =>
    post("/api/club/action", { action: "attend", sessionId: s.id, memberId, status })
      .then(() => {
        toast(status === "here" ? `${r.name(memberId)} checked in.` : status === "going" ? `${r.name(memberId)} is coming.` : `${r.name(memberId)} removed.`);
        if (status === "here" && !me) setMe(memberId);
        reload();
      })
      .catch((e) => toast(e.message));

  return (
    <div className="stack">
      {open && onDay && (
        <section className="panel">
          <h2>Arrived? Tap your first name</h2>
          <NamePicker
            members={data.members}
            r={r}
            on={hereSet}
            placeholder="Type your first name"
            onPick={(m) => (hereSet.has(m.id) ? setUndo(m.id) : mark(m.id, "here"))}
          />
        </section>
      )}
      {open && !onDay && (
        <section className="panel">
          <h2>Check-in opens on {fmtDate(s.date, true)}</h2>
          {me ? (
            going.includes(me) ? (
              <button className="btn" onClick={() => mark(me, null)}>
                ✓ You’re coming · tap to cancel
              </button>
            ) : (
              <button className="btn pri big" onClick={() => mark(me, "going")}>
                I’m coming
              </button>
            )
          ) : (
            <p className="note">Tap “Who are you?” at the top to say you’re coming.</p>
          )}
        </section>
      )}
      <section>
        <h2>Here ({here.length})</h2>
        {here.length ? (
          <div className="row">
            {byPos(here).map((i) => (
              <span key={i} className="chip light">
                <Who id={i} r={r} />
              </span>
            ))}
          </div>
        ) : (
          <p className="note">No one has checked in yet.</p>
        )}
      </section>
      {going.length > 0 && (
        <section>
          <h2>Coming, not here yet ({going.length})</h2>
          <div className="row">
            {byPos(going).map((i) => (
              <span key={i} className="chip light">
                <Who id={i} r={r} />
              </span>
            ))}
          </div>
        </section>
      )}
      {undo !== null && (
        <Sheet onClose={() => setUndo(null)} label="Undo check-in">
          <h2>{r.name(undo)} is checked in</h2>
          <p>Remove this check-in? Only do this if they have left or were tapped by mistake.</p>
          <div className="row">
            <button className="btn warn" onClick={() => (mark(undo, null), setUndo(null))}>
              Remove check-in
            </button>
            <button className="btn" onClick={() => setUndo(null)}>
              Keep
            </button>
          </div>
        </Sheet>
      )}
    </div>
  );
}

/* ---------------- courts ---------------- */

function Courts({
  data,
  r,
  ri,
  setRi,
  me,
  canScore,
  scoreOf,
  saveScore,
  here,
  reload,
}: {
  data: SessionPayload;
  r: Roster;
  ri: number;
  setRi: (n: number) => void;
  me: number | null;
  canScore: boolean;
  scoreOf: Map<string, Score>;
  saveScore: (roundId: number, court: number, v: [number, number] | null) => Promise<unknown>;
  here: number[];
  reload: () => void;
}) {
  const [confirm, setConfirm] = useState<{ court: number; a: number; b: number } | null>(null);
  const [sel, setSel] = useState<number | null>(null);
  const [swapping, setSwapping] = useState(false);
  const round = data.rounds[ri];
  if (!round)
    return (
      <div className="empty">
        <h2>No draw yet</h2>
        <p>The organiser draws round 1 once everyone has checked in.</p>
      </div>
    );
  const latest = ri === data.rounds.length - 1;
  const mine = me ? round.draw.courts.find((c) => [...c.a, ...c.b].includes(me)) : undefined;
  const inDraw = new Set([...round.draw.out, ...round.draw.courts.flatMap((c) => [...c.a, ...c.b])]);
  const late = here.filter((i) => !inDraw.has(i));
  const swapOn = data.admin && swapping && latest;

  const pick = (id: number) => {
    if (sel === null) return setSel(id);
    if (sel === id) return setSel(null);
    const x = sel;
    setSel(null);
    post("/api/club/admin", { action: "round.swap", roundId: round.id, x, y: id })
      .then((res) => {
        toast(`Swapped ${r.name(x)} and ${r.name(id)}.${res.conflicts ? " Warning: an exclusion is now broken." : ""}`);
        reload();
      })
      .catch((e) => toast(e.message));
  };

  const onText = (alts: string[]) => {
    for (const t of alts) {
      const p = parseScore(t);
      if (!p) continue;
      const court = p.court ?? mine?.court ?? null;
      if (court === null) {
        toast("Say the court too, e.g. “court 3, six four”.");
        return false;
      }
      if (!round.draw.courts.some((c) => c.court === court)) {
        toast(`There’s no court ${court} in round ${round.number}.`);
        return false;
      }
      setConfirm({ court, a: p.a, b: p.b });
      return true;
    }
    toast(`Heard “${alts[0]}”. Try “court 3, six four”.`);
    return false;
  };

  const cc = confirm && round.draw.courts.find((c) => c.court === confirm.court);
  return (
    <div>
      <RoundTabs rounds={data.rounds} ri={ri} setRi={setRi} />
      {data.admin && round.draw.conflicts.length > 0 && (
        <p className="warnbox" style={{ marginBottom: 14 }}>
          Organiser only: the draw could not keep {round.draw.conflicts.map(([x, y]) => `${r.name(x)} and ${r.name(y)}`).join(", ")} apart. Swap someone to fix it.
        </p>
      )}
      {mine && (
        <div className="mymatch">
          <h3>
            You’re on court {mine.court} ({mine.type})
          </h3>
          <p style={{ margin: 0 }}>
            {(() => {
              const mySide = mine.a.includes(me!) ? mine.a : mine.b;
              const opp = mine.a.includes(me!) ? mine.b : mine.a;
              const partner = mySide.filter((x) => x !== me);
              return (
                <>
                  {partner.length ? (
                    <>
                      With <Who id={partner[0]} r={r} />{" "}
                    </>
                  ) : null}
                  against{" "}
                  {opp.map((o, i) => (
                    <span key={o}>
                      {i ? " & " : ""}
                      <Who id={o} r={r} />
                    </span>
                  ))}
                </>
              );
            })()}
          </p>
        </div>
      )}
      {canScore && (
        <QuickEntry onText={onText} hint={mine ? "Say or type: six four (or court 3, six four)" : "Say or type: court 3, six four"} />
      )}
      {data.admin && latest && (
        <div className="row" style={{ marginBottom: 14 }}>
          <button className={`btn sm ${swapping ? "ball" : ""}`} onClick={() => (setSwapping(!swapping), setSel(null))}>
            {swapping ? "Done swapping" : "Swap players"}
          </button>
          {swapping && <span className="note">Tap one name, then another to swap them. Tap a late arrival to bring them in.</span>}
        </div>
      )}
      <div className="grid">
        {round.draw.courts.map((c) => (
          <CourtCard
            key={`${round.id}-${c.court}`}
            c={c}
            r={r}
            score={scoreOf.get(`${round.id}:${c.court}`)}
            editable={canScore}
            mine={mine?.court === c.court}
            onSave={(v) => saveScore(round.id, c.court, v)}
            pickable={swapOn}
            sel={sel}
            onPick={pick}
          />
        ))}
      </div>
      {round.draw.out.length > 0 && (
        <p className="section">
          <b>Sitting out: </b>
          {round.draw.out.map((i) =>
            swapOn ? (
              <button key={i} className={`chip light ${sel === i ? "sel" : ""}`} onClick={() => pick(i)} style={{ margin: 3 }}>
                <Who id={i} r={r} />
              </button>
            ) : (
              <span key={i} className="chip light" style={{ margin: 3 }}>
                <Who id={i} r={r} />
              </span>
            ),
          )}
        </p>
      )}
      {latest && late.length > 0 && (
        <p className="section">
          <b>Arrived after the draw: </b>
          {late.map((i) =>
            swapOn ? (
              <button key={i} className={`chip light ${sel === i ? "sel" : ""}`} onClick={() => pick(i)} style={{ margin: 3 }}>
                <Who id={i} r={r} />
              </button>
            ) : (
              <span key={i} className="chip light" style={{ margin: 3 }}>
                <Who id={i} r={r} />
              </span>
            ),
          )}
          <span className="note"> · they join the next round automatically.</span>
        </p>
      )}
      {confirm && cc && (
        <Sheet onClose={() => setConfirm(null)} label="Confirm score">
          <h2>
            Court {confirm.court} · round {round.number}
          </h2>
          <table className="t" style={{ margin: "8px 0 14px" }}>
            <tbody>
              {[
                [cc.a, confirm.a],
                [cc.b, confirm.b],
              ].map(([ids, g], i) => (
                <tr key={i}>
                  <td>
                    {(ids as number[]).map((x, j) => (
                      <span key={x}>
                        {j ? " & " : ""}
                        <Who id={x} r={r} />
                      </span>
                    ))}
                  </td>
                  <td className="n fig" style={{ fontSize: 30 }}>
                    {g as number}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="row">
            <button
              className="btn pri big"
              onClick={() => {
                const c = confirm;
                setConfirm(null);
                saveScore(round.id, c.court, [c.a, c.b]).catch(() => {});
              }}
            >
              Save score
            </button>
            <button className="btn" onClick={() => setConfirm({ ...confirm, a: confirm.b, b: confirm.a })}>
              Wrong way round
            </button>
            <button className="btn" onClick={() => setConfirm(null)}>
              Cancel
            </button>
          </div>
        </Sheet>
      )}
    </div>
  );
}

/* ---------------- who's playing with who ---------------- */

function Pairs({
  rounds,
  ri,
  setRi,
  r,
  scoreOf,
  me,
}: {
  rounds: Round[];
  ri: number;
  setRi: (n: number) => void;
  r: Roster;
  scoreOf: Map<string, Score>;
  me: number | null;
}) {
  const round = rounds[ri];
  if (!round) return <div className="empty">Pairings appear once round 1 is drawn.</div>;
  const rows: { id: number; court?: number; type?: string; partner?: number; opp: number[]; res?: string }[] = [];
  for (const c of round.draw.courts)
    for (const [side, opp, top] of [
      [c.a, c.b, true],
      [c.b, c.a, false],
    ] as [number[], number[], boolean][])
      for (const id of side) {
        const s = scoreOf.get(`${round.id}:${c.court}`);
        const f = s ? (top ? s.a : s.b) : 0;
        const a = s ? (top ? s.b : s.a) : 0;
        rows.push({
          id,
          court: c.court,
          type: c.type,
          partner: side.find((x) => x !== id),
          opp,
          res: s ? `${f > a ? "Won" : f < a ? "Lost" : "Drew"} ${f}–${a}` : undefined,
        });
      }
  round.draw.out.forEach((id) => rows.push({ id, opp: [] }));
  rows.sort((a, b) => (r.pos(a.id) ?? 999) - (r.pos(b.id) ?? 999));
  return (
    <div>
      <RoundTabs rounds={rounds} ri={ri} setRi={setRi} />
      <h2>Round {round.number}: who’s playing with who</h2>
      <p className="note">In ladder order. # is each player’s position on the club ladder.</p>
      <div className="scroll">
        <table className="t">
          <thead>
            <tr>
              <th>Player</th>
              <th className="n">Court</th>
              <th>Partner</th>
              <th>Against</th>
              <th>Result</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((x) => (
              <tr key={x.id} className={x.id === me ? "me" : x.court === undefined ? "off" : ""}>
                <td>
                  <Who id={x.id} r={r} />
                </td>
                <td className="n">{x.court ?? "—"}</td>
                <td>{x.court === undefined ? "Sitting out" : x.partner ? <Who id={x.partner} r={r} /> : <span className="note">Singles</span>}</td>
                <td>
                  {x.opp.map((o, i) => (
                    <span key={o}>
                      {i ? " & " : ""}
                      <Who id={o} r={r} />
                    </span>
                  ))}
                </td>
                <td style={{ whiteSpace: "nowrap" }}>{x.res ?? ""}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/* ---------------- session leaderboard ---------------- */

function Board({ rounds, scores, r, me, here }: { rounds: Round[]; scores: Score[]; r: Roster; me: number | null; here: number[] }) {
  const [open, setOpen] = useState<number | null>(null);
  const rows = useMemo(() => standings(rounds, scores, here), [rounds, scores, here]);
  const sc = new Map(scores.map((x) => [`${x.roundId}:${x.court}`, x]));
  const history = (id: number) =>
    rounds.map((rd) => {
      const c = rd.draw.courts.find((c) => [...c.a, ...c.b].includes(id));
      if (!c) return { n: rd.number, text: rd.draw.out.includes(id) ? "Sat out" : "Not in this round" };
      const top = c.a.includes(id);
      const side = top ? c.a : c.b;
      const opp = top ? c.b : c.a;
      const s = sc.get(`${rd.id}:${c.court}`);
      const partner = side.find((x) => x !== id);
      return {
        n: rd.number,
        node: (
          <>
            Court {c.court} · {partner ? <>with <Who id={partner} r={r} /> </> : "singles "}v{" "}
            {opp.map((o, i) => (
              <span key={o}>
                {i ? " & " : ""}
                <Who id={o} r={r} />
              </span>
            ))}{" "}
            · <b>{s ? `${top ? s.a : s.b}–${top ? s.b : s.a}` : "no score yet"}</b>
          </>
        ),
      };
    });
  if (!rows.length) return <div className="empty">The leaderboard fills in as scores are entered.</div>;
  return (
    <div>
      <h2>Session leaderboard</h2>
      <p className="note">Ordered by matches won, then games difference, then games won. Tap a player to see who they played with and against.</p>
      <div className="scroll">
        <table className="t">
          <thead>
            <tr>
              <th className="n">Pos</th>
              <th>Player</th>
              <th className="n">Pl</th>
              <th className="n">W</th>
              <th className="n hide-s">D</th>
              <th className="n">L</th>
              <th className="n">Games</th>
              <th className="n">+/−</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((x, i) => (
              <FragmentRow key={x.id} open={open === x.id} cols={8} detail={history(x.id)}>
                <tr className={x.id === me ? "me" : ""} onClick={() => setOpen(open === x.id ? null : x.id)} style={{ cursor: "pointer" }}>
                  <td className="n fig" style={{ fontSize: 20 }}>
                    {i + 1}
                  </td>
                  <td>
                    <Who id={x.id} r={r} />
                  </td>
                  <td className="n">{x.P}</td>
                  <td className="n">
                    <b>{x.W}</b>
                  </td>
                  <td className="n hide-s">{x.D}</td>
                  <td className="n">{x.L}</td>
                  <td className="n">
                    {x.F}–{x.A}
                  </td>
                  <td className="n">
                    {x.F - x.A > 0 ? "+" : ""}
                    {x.F - x.A}
                  </td>
                </tr>
              </FragmentRow>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function FragmentRow({
  children,
  open,
  cols,
  detail,
}: {
  children: React.ReactNode;
  open: boolean;
  cols: number;
  detail: { n: number; text?: string; node?: React.ReactNode }[];
}) {
  return (
    <>
      {children}
      {open && (
        <tr>
          <td colSpan={cols} style={{ background: "var(--card)" }}>
            {detail.map((d) => (
              <div key={d.n} style={{ padding: "3px 0" }}>
                <b>R{d.n}</b> · {d.node ?? <span className="note">{d.text}</span>}
              </div>
            ))}
          </td>
        </tr>
      )}
    </>
  );
}

/* ---------------- organiser controls ---------------- */

function Organise({ data, r, reload, onDrawn }: { data: SessionPayload; r: Roster; reload: () => void; onDrawn: () => void }) {
  const s = data.session;
  const [layout, setLayout] = useState<CourtCfg[]>(s.layout);
  const [rounds, setRounds] = useState(s.rounds);
  const [mode, setMode] = useState<Mode>(s.mode);
  const [busy, setBusy] = useState(false);
  const here = data.attendance.filter((a) => a.status === "here").map((a) => a.memberId);
  const last = data.rounds[data.rounds.length - 1];
  const lastScored = last && data.scores.some((x) => x.roundId === last.id);
  const capacity = layout.reduce((t, c) => t + (c.type === "doubles" ? 4 : c.type === "singles" ? 2 : 0), 0);
  const dirty = JSON.stringify(layout) !== JSON.stringify(s.layout) || rounds !== s.rounds || mode !== s.mode;
  useEffect(() => {
    setLayout(s.layout);
    setRounds(s.rounds);
    setMode(s.mode);
  }, [s.id, JSON.stringify(s.layout), s.rounds, s.mode]); // eslint-disable-line react-hooks/exhaustive-deps

  const act = async (body: Record<string, unknown>, ok: string, after?: () => void) => {
    setBusy(true);
    try {
      const res = await post("/api/club/admin", body);
      toast(ok + (res?.conflicts ? " Warning: an exclusion could not be kept; see the Courts tab." : ""));
      reload();
      after?.();
    } catch (e) {
      toast((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const setType = (i: number, type: CourtType) => setLayout(layout.map((c, j) => (j === i ? { ...c, type } : c)));

  return (
    <div className="stack">
      <section className="panel">
        <h2>The draw</h2>
        <p className="note">
          {here.length} checked in · this layout seats {capacity}
          {here.length > capacity ? ` · ${here.length - capacity} sit out each round, rotated fairly` : ""}.
          {dirty && " Save the layout below before drawing."}
        </p>
        <div className="row">
          <button
            className="btn pri big"
            disabled={busy || dirty || s.status === "finished" || s.status === "cancelled"}
            onClick={() => act({ action: "round.draw", sessionId: s.id }, `Round ${data.rounds.length + 1} drawn.`, onDrawn)}
          >
            Draw round {data.rounds.length + 1}
            {data.rounds.length >= s.rounds ? " (extra)" : ""}
          </button>
          {last && !lastScored && (
            <button className="btn" disabled={busy || dirty} onClick={() => act({ action: "round.redraw", roundId: last.id }, `Round ${last.number} redrawn.`, onDrawn)}>
              Redraw round {last.number}
            </button>
          )}
          {last && (
            <button
              className="btn warn"
              disabled={busy}
              onClick={() => confirmTwice(`del-${last.id}`) && act({ action: "round.delete", roundId: last.id }, `Round ${last.number} deleted.`)}
            >
              Delete round {last.number}
            </button>
          )}
        </div>
        <p className="note" style={{ marginTop: 8 }}>
          Swap players (late arrivals, injuries) from the Courts tab. Scores can be corrected there at any time.
        </p>
      </section>

      <section className="panel">
        <h2>Courts for this session</h2>
        <div className="stack">
          {layout.map((c, i) => (
            <div key={i} className="row" style={{ justifyContent: "space-between" }}>
              <b>Court {c.court}</b>
              <div className="seg" role="group" aria-label={`Court ${c.court} format`}>
                {(["doubles", "singles", "off"] as CourtType[]).map((t) => (
                  <button key={t} aria-pressed={c.type === t} onClick={() => setType(i, t)}>
                    {t === "doubles" ? "Doubles" : t === "singles" ? "Singles" : "Not in use"}
                  </button>
                ))}
              </div>
            </div>
          ))}
          <div className="row">
            {layout.length < 7 && (
              <button className="btn sm" onClick={() => setLayout([...layout, { court: (layout[layout.length - 1]?.court ?? 0) + 1, type: "doubles" }])}>
                Add court
              </button>
            )}
            {layout.length > 1 && (
              <button className="btn sm" onClick={() => setLayout(layout.slice(0, -1))}>
                Remove court {layout[layout.length - 1].court}
              </button>
            )}
          </div>
          <div className="form">
            <div>
              <label htmlFor="o-rounds">Rounds</label>
              <select id="o-rounds" value={rounds} onChange={(e) => setRounds(+e.target.value)}>
                {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
                  <option key={n}>{n}</option>
                ))}
              </select>
            </div>
            <div style={{ gridColumn: "span 2" }}>
              <label htmlFor="o-mode">Format</label>
              <select id="o-mode" value={mode} onChange={(e) => setMode(e.target.value as Mode)}>
                {Object.entries(MODES).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="row">
            <button className="btn pri" disabled={busy || !dirty} onClick={() => act({ action: "session.update", id: s.id, layout, rounds, mode }, "Session layout saved.")}>
              Save layout
            </button>
            {dirty && (
              <button className="btn" onClick={() => (setLayout(s.layout), setRounds(s.rounds), setMode(s.mode))}>
                Undo changes
              </button>
            )}
          </div>
          <p className="note">The draw always balances each doubles pair (stronger with weaker), avoids repeat partners and opponents, and never puts two people on a court where one has excluded the other.</p>
        </div>
      </section>

      <section className="panel">
        <h2>Session status</h2>
        <div className="row">
          {s.status !== "finished" && (
            <button className="btn" disabled={busy} onClick={() => act({ action: "session.update", id: s.id, status: "finished" }, "Session finished. Scores are now locked.")}>
              Finish session
            </button>
          )}
          {(s.status === "finished" || s.status === "cancelled") && (
            <button className="btn" disabled={busy} onClick={() => act({ action: "session.update", id: s.id, status: data.rounds.length ? "live" : "scheduled" }, "Session reopened.")}>
              Reopen session
            </button>
          )}
          {s.status === "scheduled" && (
            <button className="btn warn" disabled={busy} onClick={() => confirmTwice(`cancel-${s.id}`) && act({ action: "session.update", id: s.id, status: "cancelled" }, "Session cancelled.")}>
              Cancel session
            </button>
          )}
        </div>
      </section>

      <section className="panel">
        <h2>Check someone in</h2>
        <NamePicker
          members={data.members}
          r={r}
          on={new Set(here)}
          placeholder="Search the ladder"
          showAll={false}
          onPick={(m) =>
            act({ action: "attend", sessionId: s.id, memberId: m.id, status: here.includes(m.id) ? null : "here" }, here.includes(m.id) ? `${m.first} removed.` : `${m.first} checked in.`)
          }
        />
      </section>
    </div>
  );
}

const armed = new Map<string, number>();
/** Destructive buttons need a second tap within 4 seconds. */
function confirmTwice(key: string): boolean {
  const t = armed.get(key);
  if (t && Date.now() - t < 4000) {
    armed.delete(key);
    return true;
  }
  armed.set(key, Date.now());
  toast("Tap again to confirm.");
  return false;
}
