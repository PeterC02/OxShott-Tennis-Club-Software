"use client";

import Link from "next/link";
import { useState } from "react";
import { ClubTop, Who, useMe, usePoll, useRoster } from "@/components/club/ui";
import { Standing, winPct } from "@/lib/club/stats";
import { Member } from "@/lib/club/types";

type Season = { clubName: string; from: string; sessions: number; rows: Standing[]; members: Member[] };
const PERIODS: [number, string][] = [
  [30, "Last 30 days"],
  [90, "Last 3 months"],
  [365, "Last 12 months"],
  [0, "All time"],
];

export default function SeasonPage() {
  const [days, setDays] = useState(90);
  const [me] = useMe();
  const { data } = usePoll<Season>(`/api/club/season?days=${days}`, 30000);
  const r = useRoster(data?.members);
  return (
    <>
      <ClubTop clubName={data?.clubName} members={data?.members.filter((m) => m.active)} title="Season table" sub={data ? `${data.sessions} sessions played` : "Loading…"} />
      <main className="c-main">
        <div className="row" role="group" aria-label="Period" style={{ marginBottom: 14 }}>
          {PERIODS.map(([d, l]) => (
            <button key={d} className={`btn sm ${days === d ? "pri" : ""}`} aria-pressed={days === d} onClick={() => setDays(d)}>
              {l}
            </button>
          ))}
        </div>
        <p className="note"># is the club ladder position set by the organiser. Table ordered by matches won, then games difference.</p>
        {data && !data.rows.length ? (
          <div className="empty">No scored matches in this period yet.</div>
        ) : (
          <div className="scroll">
            <table className="t">
              <thead>
                <tr>
                  <th className="n">Pos</th>
                  <th>Player</th>
                  <th className="n hide-s">Sessions</th>
                  <th className="n">Pl</th>
                  <th className="n">W</th>
                  <th className="n hide-s">D</th>
                  <th className="n">L</th>
                  <th className="n">Win %</th>
                  <th className="n">+/−</th>
                </tr>
              </thead>
              <tbody>
                {data?.rows.map((x, i) => (
                  <tr key={x.id} className={x.id === me ? "me" : ""}>
                    <td className="n fig" style={{ fontSize: 20 }}>
                      {i + 1}
                    </td>
                    <td>
                      <Who id={x.id} r={r} />
                    </td>
                    <td className="n hide-s">{x.sessions}</td>
                    <td className="n">{x.P}</td>
                    <td className="n">
                      <b>{x.W}</b>
                    </td>
                    <td className="n hide-s">{x.D}</td>
                    <td className="n">{x.L}</td>
                    <td className="n">{winPct(x)}%</td>
                    <td className="n">
                      {x.F - x.A > 0 ? "+" : ""}
                      {x.F - x.A}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className="note section">
          <Link href="/club">Back to sessions</Link>
        </p>
      </main>
    </>
  );
}
