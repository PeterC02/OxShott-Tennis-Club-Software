"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ClubTop, Sheet, fmtDate, getJSON, post, toast, usePoll, useRoster } from "@/components/club/ui";
import { CourtCfg, CourtType, DAYS, MODES, Member, Mode, Session, Settings, Slot } from "@/lib/club/types";

type AdminData = {
  settings: Settings;
  today: string;
  members: Member[];
  avoid: Record<number, number>;
  sessions: (Session & { here: number; going: number; played: number })[];
};
type Tab = "ranking" | "sessions" | "exclusions" | "schedule";

export default function AdminPage() {
  const [authed, setAuthed] = useState<boolean | null>(null);
  useEffect(() => {
    getJSON<{ admin: boolean }>("/api/club/admin/login")
      .then((x) => setAuthed(x.admin))
      .catch(() => setAuthed(false));
  }, []);
  if (authed === null) return <ClubTop title="Organiser" sub="Loading…" />;
  if (!authed) return <Login onDone={() => setAuthed(true)} />;
  return <Console onLogout={() => setAuthed(false)} />;
}

function Login({ onDone }: { onDone: () => void }) {
  const [pw, setPw] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <>
      <ClubTop title="Organiser login" sub="Only the organiser sets the ladder, the schedule and the draw." />
      <main className="c-main" style={{ maxWidth: 520 }}>
        <form
          className="panel stack"
          onSubmit={(e) => {
            e.preventDefault();
            setBusy(true);
            post("/api/club/admin/login", { password: pw })
              .then(onDone)
              .catch((er) => toast(er.message))
              .finally(() => setBusy(false));
          }}
        >
          <div>
            <label htmlFor="pw">Organiser password</label>
            <input id="pw" type="password" autoComplete="current-password" value={pw} onChange={(e) => setPw(e.target.value)} autoFocus />
          </div>
          <button className="btn pri" disabled={busy || !pw}>
            Log in
          </button>
        </form>
        <p className="note section">
          <Link href="/club">Back to sessions</Link>
        </p>
      </main>
    </>
  );
}

function Console({ onLogout }: { onLogout: () => void }) {
  const { data, error, reload } = usePoll<AdminData>("/api/club/admin", 20000);
  const [tab, setTab] = useState<Tab>("ranking");
  useEffect(() => {
    if (error?.includes("login")) onLogout();
  }, [error, onLogout]);
  const act = (body: Record<string, unknown>, ok?: string) =>
    post("/api/club/admin", body)
      .then((x) => {
        if (ok) toast(ok);
        reload();
        return x;
      })
      .catch((e) => {
        toast(e.message);
        throw e;
      });
  const tabs: [Tab, string][] = [
    ["ranking", "Ladder"],
    ["sessions", "Sessions"],
    ["exclusions", "Exclusions"],
    ["schedule", "Schedule & courts"],
  ];
  return (
    <>
      <ClubTop
        clubName={data?.settings.clubName}
        title="Organiser"
        sub={
          <>
            Logged in as the organiser ·{" "}
            <button
              className="btn sm me"
              onClick={() => post("/api/club/admin/login", {}, "DELETE").then(onLogout)}
            >
              Log out
            </button>
          </>
        }
        tabs={tabs.map(([k, l]) => (
          <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)}>
            {l}
          </button>
        ))}
      />
      <main className="c-main">
        {!data ? (
          <p className="note">{error ?? "Loading…"}</p>
        ) : tab === "ranking" ? (
          <Ranking data={data} act={act} />
        ) : tab === "sessions" ? (
          <Sessions data={data} act={act} />
        ) : tab === "exclusions" ? (
          <Exclusions data={data} act={act} />
        ) : (
          <Schedule data={data} act={act} />
        )}
      </main>
    </>
  );
}

type Act = (body: Record<string, unknown>, ok?: string) => Promise<any>;

/* ---------------- ladder ---------------- */

function Ranking({ data, act }: { data: AdminData; act: Act }) {
  const active = data.members.filter((m) => m.active);
  const archived = data.members.filter((m) => !m.active);
  const [adding, setAdding] = useState(false);
  const [text, setText] = useState("");
  const [edit, setEdit] = useState<Member | null>(null);
  const move = (m: Member, to: number) => act({ action: "members.move", id: m.id, to });
  return (
    <div className="stack">
      <div className="row" style={{ justifyContent: "space-between" }}>
        <div>
          <h2>Club ladder</h2>
          <p className="note" style={{ margin: 0 }}>
            {active.length} players, best first. The draw uses this order to balance pairs and courts.
          </p>
        </div>
        <button className="btn pri" onClick={() => setAdding(true)}>
          Add players
        </button>
      </div>
      {active.length === 0 ? (
        <div className="empty">No players yet. Use “Add players” and paste the ladder, best first.</div>
      ) : (
        <div className="scroll">
          <table className="t">
            <thead>
              <tr>
                <th className="n">#</th>
                <th>Name</th>
                <th>Move</th>
                <th className="hide-s">Position</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {active.map((m, i) => (
                <tr key={m.id}>
                  <td className="n fig" style={{ fontSize: 20 }}>
                    {m.pos}
                  </td>
                  <td>
                    {m.first} {m.last}
                  </td>
                  <td style={{ whiteSpace: "nowrap" }}>
                    <button className="btn sm" aria-label={`Move ${m.first} up`} disabled={i === 0} onClick={() => move(m, i)}>
                      ↑
                    </button>{" "}
                    <button className="btn sm" aria-label={`Move ${m.first} down`} disabled={i === active.length - 1} onClick={() => move(m, i + 2)}>
                      ↓
                    </button>
                  </td>
                  <td className="hide-s">
                    <PosInput value={i + 1} max={active.length} onSet={(to) => move(m, to)} />
                  </td>
                  <td>
                    <button className="btn sm" onClick={() => setEdit(m)}>
                      Edit
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {archived.length > 0 && (
        <details className="section">
          <summary>Archived players ({archived.length})</summary>
          <div className="row" style={{ marginTop: 10 }}>
            {archived.map((m) => (
              <button key={m.id} className="btn sm" onClick={() => act({ action: "members.active", id: m.id, active: true }, `${m.first} restored at the bottom of the ladder.`)}>
                Restore {m.first} {m.last}
              </button>
            ))}
          </div>
        </details>
      )}
      {adding && (
        <Sheet onClose={() => setAdding(false)} label="Add players">
          <h2>Add players</h2>
          <p className="note">One per line, first name then surname, best first. They go below the current bottom of the ladder; move them after.</p>
          <textarea rows={12} value={text} onChange={(e) => setText(e.target.value)} placeholder={"Alex Morgan\nSam Patel"} />
          <div className="row" style={{ marginTop: 12 }}>
            <button
              className="btn pri"
              disabled={!text.trim()}
              onClick={() =>
                act({ action: "members.add", text }).then((x) => {
                  toast(`${x.added} added to the ladder.`);
                  setText("");
                  setAdding(false);
                })
              }
            >
              Add to ladder
            </button>
            <button className="btn" onClick={() => setAdding(false)}>
              Cancel
            </button>
          </div>
        </Sheet>
      )}
      {edit && <EditMember m={edit} onClose={() => setEdit(null)} act={act} />}
    </div>
  );
}

function PosInput({ value, max, onSet }: { value: number; max: number; onSet: (n: number) => void }) {
  const [v, setV] = useState(String(value));
  useEffect(() => setV(String(value)), [value]);
  const go = () => {
    const n = parseInt(v, 10);
    if (n >= 1 && n <= max && n !== value) onSet(n);
    else setV(String(value));
  };
  return (
    <input
      style={{ width: 80 }}
      inputMode="numeric"
      aria-label="Move to position"
      value={v}
      onChange={(e) => setV(e.target.value.replace(/\D/g, ""))}
      onBlur={go}
      onKeyDown={(e) => e.key === "Enter" && (e.currentTarget as HTMLInputElement).blur()}
    />
  );
}

function EditMember({ m, onClose, act }: { m: Member; onClose: () => void; act: Act }) {
  const [first, setFirst] = useState(m.first);
  const [last, setLast] = useState(m.last);
  const [sure, setSure] = useState(false);
  return (
    <Sheet onClose={onClose} label="Edit player">
      <h2>Edit player</h2>
      <div className="form">
        <div>
          <label htmlFor="e-first">First name</label>
          <input id="e-first" value={first} onChange={(e) => setFirst(e.target.value)} />
        </div>
        <div>
          <label htmlFor="e-last">Surname</label>
          <input id="e-last" value={last} onChange={(e) => setLast(e.target.value)} />
        </div>
      </div>
      <div className="row" style={{ marginTop: 14 }}>
        <button className="btn pri" disabled={!first.trim()} onClick={() => act({ action: "members.update", id: m.id, first, last }, "Saved.").then(onClose)}>
          Save
        </button>
        <button className="btn" onClick={onClose}>
          Cancel
        </button>
        <button
          className="btn warn"
          onClick={() => (sure ? act({ action: "members.active", id: m.id, active: false }, `${m.first} archived. Past results are kept.`).then(onClose) : setSure(true))}
        >
          {sure ? "Tap again to archive" : "Archive (left the club)"}
        </button>
      </div>
    </Sheet>
  );
}

/* ---------------- sessions ---------------- */

function Sessions({ data, act }: { data: AdminData; act: Act }) {
  const [date, setDate] = useState(data.today);
  const [start, setStart] = useState("19:00");
  const [label, setLabel] = useState("Extra session");
  const upcoming = data.sessions.filter((s) => s.date >= data.today);
  const past = data.sessions.filter((s) => s.date < data.today).reverse();
  const row = (s: AdminData["sessions"][number]) => (
    <tr key={s.id} className={s.status === "cancelled" ? "off" : ""}>
      <td style={{ whiteSpace: "nowrap" }}>
        {fmtDate(s.date)} <span className="note">{s.start}</span>
      </td>
      <td>{s.label}</td>
      <td>
        <span className={`pill ${s.status === "live" ? "live" : s.status === "finished" ? "done" : s.status === "cancelled" ? "off" : ""}`}>{s.status}</span>
      </td>
      <td className="n hide-s">
        {s.here} here · {s.going} coming
      </td>
      <td className="n hide-s">{s.played} rds</td>
      <td>
        <Link className="btn sm pri" href={`/club/s/${s.id}#organise`}>
          Run
        </Link>
      </td>
    </tr>
  );
  return (
    <div className="stack">
      <h2>Upcoming sessions</h2>
      <p className="note">
        Created automatically from the schedule ({data.settings.weeksAhead} weeks ahead). Open one to set its courts, check people in and run the draw.
      </p>
      <div className="scroll">
        <table className="t">
          <tbody>{upcoming.map(row)}</tbody>
        </table>
      </div>
      <section className="panel">
        <h3>Add an extra session</h3>
        <div className="form">
          <div>
            <label htmlFor="x-date">Date</label>
            <input id="x-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </div>
          <div>
            <label htmlFor="x-start">Start</label>
            <input id="x-start" type="time" value={start} onChange={(e) => setStart(e.target.value)} />
          </div>
          <div>
            <label htmlFor="x-label">Name</label>
            <input id="x-label" value={label} onChange={(e) => setLabel(e.target.value)} />
          </div>
          <div>
            <button className="btn pri" onClick={() => act({ action: "session.create", date, start, label }, "Session added.")}>
              Add session
            </button>
          </div>
        </div>
      </section>
      {past.length > 0 && (
        <>
          <h2 className="section">Past 60 days</h2>
          <div className="scroll">
            <table className="t">
              <tbody>{past.map(row)}</tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}

/* ---------------- exclusions ---------------- */

function Exclusions({ data, act }: { data: AdminData; act: Act }) {
  const active = data.members.filter((m) => m.active);
  const r = useRoster(data.members);
  const set = Object.keys(data.avoid).length;
  return (
    <div className="stack">
      <h2>Exclusions</h2>
      <p className="note">
        Each player may name one person they won’t play with or against; the draw never puts them on the same court. Members set their own on the “My
        exclusion” page, and you can pre-load or change them here. Only you can see this list. {set} set.
      </p>
      <div className="scroll">
        <table className="t">
          <thead>
            <tr>
              <th className="n">#</th>
              <th>Player</th>
              <th>Won’t play with or against</th>
            </tr>
          </thead>
          <tbody>
            {active.map((m) => (
              <tr key={m.id}>
                <td className="n">{m.pos}</td>
                <td>
                  {m.first} {m.last}
                </td>
                <td>
                  <select
                    aria-label={`${m.first}'s exclusion`}
                    value={data.avoid[m.id] ?? ""}
                    onChange={(e) =>
                      act(
                        { action: "members.avoid", id: m.id, avoidId: e.target.value ? Number(e.target.value) : null },
                        e.target.value ? `${m.first} will be kept apart from ${r.name(Number(e.target.value))}.` : `${m.first}'s exclusion cleared.`,
                      )
                    }
                  >
                    <option value="">No one</option>
                    {active
                      .filter((o) => o.id !== m.id)
                      .map((o) => (
                        <option key={o.id} value={o.id}>
                          #{o.pos} {o.first} {o.last}
                        </option>
                      ))}
                  </select>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/* ---------------- schedule & default courts ---------------- */

function Schedule({ data, act }: { data: AdminData; act: Act }) {
  const [s, setS] = useState<Settings>(data.settings);
  const saved = JSON.stringify(data.settings);
  useEffect(() => setS(JSON.parse(saved)), [saved]); // keep unsaved edits across live refreshes
  const upd = (p: Partial<Settings>) => setS({ ...s, ...p });
  const updSlot = (i: number, p: Partial<Slot>) => upd({ schedule: s.schedule.map((x, j) => (j === i ? { ...x, ...p } : x)) });
  const setType = (i: number, type: CourtType) => upd({ layout: s.layout.map((c, j) => (j === i ? { ...c, type } : c)) });
  const seats = s.layout.reduce((t, c) => t + (c.type === "doubles" ? 4 : c.type === "singles" ? 2 : 0), 0);
  return (
    <div className="stack" style={{ maxWidth: 860 }}>
      <section className="panel stack">
        <h2>Club</h2>
        <div>
          <label htmlFor="s-name">Club name</label>
          <input id="s-name" value={s.clubName} onChange={(e) => upd({ clubName: e.target.value })} />
        </div>
      </section>
      <section className="panel stack">
        <h2>Weekly sessions</h2>
        {s.schedule.map((x, i) => (
          <div key={x.slot} className="form">
            <div>
              <label htmlFor={`d-${i}`}>Day</label>
              <select id={`d-${i}`} value={x.dow} onChange={(e) => updSlot(i, { dow: +e.target.value })}>
                {DAYS.map((d, n) => (
                  <option key={d} value={n}>
                    {d}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor={`t-${i}`}>Start</label>
              <input id={`t-${i}`} type="time" value={x.start} onChange={(e) => updSlot(i, { start: e.target.value })} />
            </div>
            <div>
              <label htmlFor={`l-${i}`}>Name</label>
              <input id={`l-${i}`} value={x.label} onChange={(e) => updSlot(i, { label: e.target.value })} />
            </div>
            <div>
              <button className="btn warn" onClick={() => upd({ schedule: s.schedule.filter((_, j) => j !== i) })}>
                Remove
              </button>
            </div>
          </div>
        ))}
        <div>
          <button className="btn sm" onClick={() => upd({ schedule: [...s.schedule, { slot: `s${Date.now().toString(36)}`, dow: 4, label: "Club session", start: "19:00" }] })}>
            Add a weekly session
          </button>
        </div>
      </section>
      <section className="panel stack">
        <h2>Default courts</h2>
        <p className="note">New sessions start with this layout ({seats} players). You can change any single session on its Organise tab.</p>
        {s.layout.map((c: CourtCfg, i) => (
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
          {s.layout.length < 7 && (
            <button className="btn sm" onClick={() => upd({ layout: [...s.layout, { court: s.layout.length + 1, type: "doubles" }] })}>
              Add court
            </button>
          )}
          {s.layout.length > 1 && (
            <button className="btn sm" onClick={() => upd({ layout: s.layout.slice(0, -1) })}>
              Remove court {s.layout.length}
            </button>
          )}
        </div>
        <div className="form">
          <div>
            <label htmlFor="s-rounds">Rounds per session</label>
            <select id="s-rounds" value={s.rounds} onChange={(e) => upd({ rounds: +e.target.value })}>
              {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
                <option key={n}>{n}</option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="s-weeks">Show sessions ahead</label>
            <select id="s-weeks" value={s.weeksAhead} onChange={(e) => upd({ weeksAhead: +e.target.value })}>
              {[1, 2, 3, 4, 6, 8].map((n) => (
                <option key={n} value={n}>
                  {n} week{n > 1 ? "s" : ""}
                </option>
              ))}
            </select>
          </div>
          <div style={{ gridColumn: "1 / -1" }}>
            <label htmlFor="s-mode">Format</label>
            <select id="s-mode" value={s.mode} onChange={(e) => upd({ mode: e.target.value as Mode })}>
              {Object.entries(MODES).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </div>
        </div>
      </section>
      <div className="row">
        <button className="btn pri big" onClick={() => act({ action: "settings.save", settings: s }, "Saved. Upcoming sessions updated.")}>
          Save schedule & courts
        </button>
        <button className="btn" onClick={() => setS(data.settings)}>
          Undo changes
        </button>
      </div>
    </div>
  );
}
