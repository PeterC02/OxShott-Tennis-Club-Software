"use client";

import Link from "next/link";
import { ClubTop, fmtDate, post, toast, useMe, usePoll, useRoster } from "@/components/club/ui";
import { DAYS, HomePayload } from "@/lib/club/types";

export default function ClubHome() {
  const [me] = useMe();
  const { data, error, reload } = usePoll<HomePayload>(`/api/club/home${me ? `?me=${me}` : ""}`, 15000);
  const r = useRoster(data?.members);
  if (!data)
    return (
      <>
        <ClubTop title="Club nights" sub={error ?? "Loading…"} />
        <main className="c-main">{error && <button className="btn" onClick={reload}>Try again</button>}</main>
      </>
    );
  const days = data.schedule.map((s) => `${DAYS[s.dow]}s ${s.start}`).join(" · ");
  const today = data.upcoming.filter((s) => s.date === data.today && s.status !== "cancelled");
  const later = data.upcoming.filter((s) => s.date !== data.today || s.status === "cancelled");
  const next = later.find((s) => s.status !== "cancelled");
  const rsvp = (sessionId: number, going: boolean) =>
    post("/api/club/action", { action: "attend", sessionId, memberId: me, status: going ? "going" : null })
      .then(() => (toast(going ? "See you there." : "Marked as not coming."), reload()))
      .catch((e) => toast(e.message));

  return (
    <>
      <ClubTop clubName={data.clubName} members={data.members} title="Club nights" sub={days || "No regular sessions set yet"} />
      <main className="c-main stack">
        {today.length ? (
          today.map((s) => (
            <section key={s.id} className="mymatch" style={{ padding: 20 }}>
              <p style={{ margin: 0, color: "#c7d6ea" }}>Today · {s.start}</p>
              <h2 style={{ fontSize: 34, margin: "4px 0 10px" }}>{s.label}</h2>
              <p style={{ color: "#c7d6ea" }}>
                {s.status === "live" ? "Live now" : s.status === "finished" ? "Finished" : "Check-in is open"} · {s.here} checked in
                {s.status === "scheduled" ? ` · ${s.going} said they’re coming` : ""}
              </p>
              <div className="row">
                <Link className="btn ball big" href={`/club/s/${s.id}#${s.status === "live" ? "courts" : s.status === "finished" ? "board" : "checkin"}`}>
                  {s.status === "live" ? "Courts & scores" : s.status === "finished" ? "Results" : "Check in"}
                </Link>
                {s.status === "live" && (
                  <Link className="btn big" href={`/club/s/${s.id}#board`}>
                    Leaderboard
                  </Link>
                )}
              </div>
            </section>
          ))
        ) : next ? (
          <section className="panel">
            <p className="note" style={{ margin: 0 }}>Next session</p>
            <h2 style={{ fontSize: 30 }}>
              {fmtDate(next.date, true)} · {next.start}
            </h2>
            <p>
              {next.label} · {next.going} coming so far
            </p>
            <Link className="btn pri" href={`/club/s/${next.id}`}>
              Open session
            </Link>
          </section>
        ) : null}

        <section className="section">
          <h2>Schedule</h2>
          {!me && <p className="note">Tap “Who are you?” at the top to tell the organiser which sessions you’re coming to.</p>}
          <ul className="sched">
            {later.map((s) => {
              const mine = data.mine[s.id];
              return (
                <li key={s.id} className={s.status === "cancelled" ? "off" : ""}>
                  <Link href={`/club/s/${s.id}`}>
                    <b>
                      {fmtDate(s.date)} · {s.start}
                    </b>
                    <span className="note">
                      {s.label} · {s.going + s.here} coming
                    </span>
                  </Link>
                  {s.status === "cancelled" ? (
                    <span className="pill off">Cancelled</span>
                  ) : (
                    me &&
                    s.status === "scheduled" && (
                      <button className={`btn sm ${mine ? "ball" : ""}`} onClick={() => rsvp(s.id, !mine)} aria-pressed={!!mine}>
                        {mine ? "✓ Coming" : "I’m coming"}
                      </button>
                    )
                  )}
                </li>
              );
            })}
          </ul>
        </section>

        {data.recent.length > 0 && (
          <section className="section">
            <h2>Recent results</h2>
            <div className="row">
              {data.recent.map((s) => (
                <Link key={s.id} className="btn" href={`/club/s/${s.id}#board`}>
                  {fmtDate(s.date)} · {s.label}
                </Link>
              ))}
            </div>
          </section>
        )}

        <p className="note section">
          <Link href="/club/season">Season table</Link> · <Link href="/club/me">My exclusion</Link> · <Link href="/club/admin">Organiser</Link>
        </p>
      </main>
    </>
  );
}
