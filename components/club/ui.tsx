"use client";

import Link from "next/link";
import { ReactNode, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Mic } from "lucide-react";
import type { DrawCourt, Member, Score } from "@/lib/club/types";
import { memberName } from "@/lib/club/types";

/* ---------------- fetching ---------------- */

async function asJSON(r: Response) {
  const j = await r.json().catch(() => ({ error: "No connection. Check your signal and try again." }));
  if (!r.ok) throw new Error(j.error || "Something went wrong");
  return j;
}
export const getJSON = <T,>(url: string): Promise<T> => fetch(url, { cache: "no-store" }).then(asJSON);
export const post = <T = any,>(url: string, body: unknown, method = "POST"): Promise<T> =>
  fetch(url, { method, headers: { "content-type": "application/json" }, body: JSON.stringify(body) }).then(asJSON);

/** Live data: polls while the page is visible and refreshes at once on return. */
export function usePoll<T>(url: string | null, ms = 4000) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [stale, setStale] = useState(false);
  const busy = useRef(false);
  const load = useCallback(async () => {
    if (!url || busy.current) return;
    busy.current = true;
    try {
      setData(await getJSON<T>(url));
      setError(null);
      setStale(false);
    } catch (e) {
      setError((e as Error).message);
      setStale(true);
    } finally {
      busy.current = false;
    }
  }, [url]);
  useEffect(() => {
    load();
    const t = setInterval(() => document.visibilityState === "visible" && load(), ms);
    const v = () => document.visibilityState === "visible" && load();
    document.addEventListener("visibilitychange", v);
    window.addEventListener("online", v);
    return () => {
      clearInterval(t);
      document.removeEventListener("visibilitychange", v);
      window.removeEventListener("online", v);
    };
  }, [load, ms]);
  return { data, error, stale, reload: load };
}

/* ---------------- toast ---------------- */

export function toast(msg: string) {
  window.dispatchEvent(new CustomEvent("club-toast", { detail: msg }));
}
export function Toaster() {
  const [m, setM] = useState<string | null>(null);
  useEffect(() => {
    let t: ReturnType<typeof setTimeout>;
    const h = (e: Event) => {
      setM((e as CustomEvent).detail);
      clearTimeout(t);
      t = setTimeout(() => setM(null), 3800);
    };
    window.addEventListener("club-toast", h);
    return () => window.removeEventListener("club-toast", h);
  }, []);
  return (
    <div role="status" aria-live="polite">
      {m && <div className="c-toast">{m}</div>}
    </div>
  );
}

/* ---------------- "who am I" on this phone (no login) ---------------- */

export function useMe() {
  const [me, setMeState] = useState<number | null>(null);
  useEffect(() => {
    const read = () => {
      try {
        const v = localStorage.getItem("club.me");
        setMeState(v ? Number(v) : null);
      } catch {}
    };
    read();
    window.addEventListener("club-me", read);
    window.addEventListener("storage", read);
    return () => {
      window.removeEventListener("club-me", read);
      window.removeEventListener("storage", read);
    };
  }, []);
  const setMe = useCallback((id: number | null) => {
    try {
      if (id === null) localStorage.removeItem("club.me");
      else localStorage.setItem("club.me", String(id));
    } catch {}
    setMeState(id);
    window.dispatchEvent(new Event("club-me"));
  }, []);
  return [me, setMe] as const;
}

/* ---------------- members ---------------- */

export function useRoster(members: Member[] | undefined) {
  return useMemo(() => {
    const list = members ?? [];
    const byId = new Map(list.map((m) => [m.id, m]));
    const name = (id: number) => memberName(byId.get(id), list.filter((m) => m.active));
    const pos = (id: number) => byId.get(id)?.pos ?? null;
    return { list, byId, name, pos };
  }, [members]);
}
export type Roster = ReturnType<typeof useRoster>;

/** "#3 Alice": the ladder position always sits beside the name. */
export function Who({ id, r }: { id: number; r: Roster }) {
  const p = r.pos(id);
  return (
    <>
      <span className="rk">{p ? `#${p}` : "–"}</span>
      {r.name(id)}
    </>
  );
}

export function NamePicker({
  members,
  r,
  onPick,
  on,
  placeholder = "Type your first name",
  autoFocus,
  showAll = true,
}: {
  members: Member[];
  r: Roster;
  onPick: (m: Member) => void;
  on?: Set<number>;
  placeholder?: string;
  autoFocus?: boolean;
  showAll?: boolean;
}) {
  const [q, setQ] = useState("");
  const shown = useMemo(() => {
    const t = q.trim().toLowerCase();
    const list = members
      .filter((m) => m.active)
      .filter((m) => !t || m.first.toLowerCase().startsWith(t) || `${m.first} ${m.last}`.toLowerCase().includes(t));
    return list.sort((a, b) => a.first.localeCompare(b.first) || a.last.localeCompare(b.last));
  }, [q, members]);
  return (
    <div className="stack">
      <input
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder={placeholder}
        aria-label={placeholder}
        autoFocus={autoFocus}
        autoComplete="off"
        enterKeyHint="search"
      />
      {(showAll || q) && (
        <div className="who">
          {shown.map((m) => (
            <button key={m.id} className={`btn ${on?.has(m.id) ? "on" : ""}`} onClick={() => onPick(m)} aria-pressed={on?.has(m.id)}>
              <Who id={m.id} r={r} />
              {m.last && r.name(m.id) === m.first && <span className="note">{m.last}</span>}
              {on?.has(m.id) && <span style={{ marginLeft: "auto" }}>✓</span>}
            </button>
          ))}
          {!shown.length && <p className="note">No one on the ladder matches “{q}”. Ask the organiser to add you.</p>}
        </div>
      )}
    </div>
  );
}

/* ---------------- sheet ---------------- */

export function Sheet({ onClose, children, label }: { onClose: () => void; children: ReactNode; label: string }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onClose]);
  return (
    <div className="c-sheet" role="dialog" aria-modal="true" aria-label={label} onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="box">{children}</div>
    </div>
  );
}

/* ---------------- header ---------------- */

export function ClubTop({
  clubName,
  title,
  sub,
  tabs,
  members,
}: {
  clubName?: string;
  title: ReactNode;
  sub?: ReactNode;
  tabs?: ReactNode;
  members?: Member[];
}) {
  const [me, setMe] = useMe();
  const r = useRoster(members);
  const [picking, setPicking] = useState(false);
  return (
    <header className="c-top">
      <div className="c-wrap">
        <div className="bar">
          <Link href="/club" className="brand">
            <i aria-hidden /> {clubName || "Club night"}
          </Link>
          {members && (
            <button className="btn sm me" onClick={() => setPicking(true)}>
              {me && r.byId.get(me) ? <>I’m {r.name(me)}</> : "Who are you?"}
            </button>
          )}
        </div>
        <div className="c-hero">
          <h1>{title}</h1>
          {sub && <p>{sub}</p>}
        </div>
        {tabs && <nav className="c-tabs">{tabs}</nav>}
      </div>
      {picking && members && (
        <Sheet onClose={() => setPicking(false)} label="Who are you?">
          <h2>Who are you?</h2>
          <p className="note">Remembered on this phone only, so your court is highlighted and scores you enter carry your name. No login needed.</p>
          <NamePicker
            members={members}
            r={r}
            autoFocus
            on={me ? new Set([me]) : undefined}
            onPick={(m) => {
              setMe(m.id);
              setPicking(false);
              toast(`Hello ${m.first}.`);
            }}
          />
          <div className="row" style={{ marginTop: 14 }}>
            {me && (
              <button className="btn" onClick={() => (setMe(null), setPicking(false))}>
                Forget me on this phone
              </button>
            )}
            <button className="btn" onClick={() => setPicking(false)}>
              Close
            </button>
          </div>
        </Sheet>
      )}
    </header>
  );
}

/* ---------------- dates ---------------- */

export function fmtDate(ymd: string, long = false) {
  const [y, m, d] = ymd.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("en-GB", {
    weekday: long ? "long" : "short",
    day: "numeric",
    month: long ? "long" : "short",
  });
}

/* ---------------- court card ---------------- */

export function CourtCard({
  c,
  r,
  score,
  editable,
  mine,
  onSave,
  pickable,
  sel,
  onPick,
}: {
  c: DrawCourt;
  r: Roster;
  score?: Score;
  editable: boolean;
  mine?: boolean;
  onSave: (v: [number, number] | null) => Promise<unknown>;
  pickable?: boolean;
  sel?: number | null;
  onPick?: (id: number) => void;
}) {
  const [draft, setDraft] = useState<{ a: string; b: string } | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const va = draft ? draft.a : score ? String(score.a) : "";
  const vb = draft ? draft.b : score ? String(score.b) : "";
  const commit = async () => {
    if (!draft) return;
    const { a, b } = draft;
    if (a === "" && b === "") {
      if (score) await onSave(null).catch(() => {});
      setDraft(null);
      return;
    }
    if (a === "" || b === "") return; // wait for the other side
    if (score && +a === score.a && +b === score.b) return setDraft(null);
    try {
      await onSave([+a, +b]);
      setDraft(null);
    } catch {}
  };
  const set = (k: "a" | "b", v: string) => setDraft({ a: va, b: vb, [k]: v.replace(/\D/g, "").slice(0, 2) });
  const chip = (id: number) =>
    pickable ? (
      <button key={id} className={`chip ${sel === id ? "sel" : ""}`} onClick={() => onPick?.(id)} aria-pressed={sel === id}>
        <Who id={id} r={r} />
      </button>
    ) : (
      <span key={id} className="chip">
        <Who id={id} r={r} />
      </span>
    );
  const side = (ids: number[]) => ids.map((i) => r.name(i)).join(" & ");
  return (
    <article className={`court ${c.type} ${score ? "scored" : ""} ${mine ? "mine" : ""}`}>
      <span className="tag">
        Court {c.court} · {c.type === "singles" ? "Singles" : "Doubles"}
      </span>
      <div className="lines">
        <div className="side">{c.a.map(chip)}</div>
        <div
          className="net"
          ref={box}
          onBlur={(e) => {
            if (!box.current?.contains(e.relatedTarget as Node)) commit();
          }}
        >
          {editable ? (
            <>
              <input
                inputMode="numeric"
                pattern="[0-9]*"
                aria-label={`Court ${c.court}: games for ${side(c.a)}`}
                value={va}
                onChange={(e) => set("a", e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && (e.currentTarget.nextElementSibling?.nextElementSibling as HTMLInputElement)?.focus()}
              />
              <span className="fig" style={{ fontSize: 26, minWidth: 0, opacity: 0.7 }}>
                –
              </span>
              <input
                inputMode="numeric"
                pattern="[0-9]*"
                aria-label={`Court ${c.court}: games for ${side(c.b)}`}
                value={vb}
                onChange={(e) => set("b", e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
              />
            </>
          ) : (
            <>
              <span className="fig">{score ? score.a : "·"}</span>
              <span className="fig" style={{ fontSize: 26, minWidth: 0, opacity: 0.7 }}>
                –
              </span>
              <span className="fig">{score ? score.b : "·"}</span>
            </>
          )}
        </div>
        <div className="side b">{c.b.map(chip)}</div>
      </div>
      {score?.by && <span className="by">by {score.by}</span>}
    </article>
  );
}

/* ---------------- spoken / typed score entry ---------------- */

type SR = {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  continuous: boolean;
  start: () => void;
  stop: () => void;
  onresult: ((e: any) => void) | null;
  onerror: ((e: any) => void) | null;
  onend: (() => void) | null;
};

export function QuickEntry({ onText, hint }: { onText: (alternatives: string[]) => boolean; hint: string }) {
  const [val, setVal] = useState("");
  const [listening, setListening] = useState(false);
  const [canSpeak, setCanSpeak] = useState(false);
  const rec = useRef<SR | null>(null);
  useEffect(() => {
    const w = window as any;
    setCanSpeak(!!(w.SpeechRecognition || w.webkitSpeechRecognition));
  }, []);
  const listen = () => {
    if (listening) return rec.current?.stop();
    const w = window as any;
    const C = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!C) return;
    const r: SR = new C();
    r.lang = "en-GB";
    r.interimResults = true;
    r.maxAlternatives = 4;
    r.continuous = false;
    r.onresult = (e: any) => {
      const res = e.results[e.results.length - 1];
      setVal(res[0].transcript);
      if (res.isFinal) {
        const alts: string[] = [];
        for (let i = 0; i < res.length; i++) alts.push(res[i].transcript);
        if (onText(alts)) setVal("");
      }
    };
    r.onerror = (e: any) =>
      toast(e?.error === "not-allowed" ? "Microphone blocked. Allow it in your browser, or type the score." : "Didn’t catch that. Try again or type it.");
    r.onend = () => setListening(false);
    rec.current = r;
    try {
      r.start();
      setListening(true);
    } catch {
      setListening(false);
    }
  };
  return (
    <form
      className="quick"
      onSubmit={(e) => {
        e.preventDefault();
        if (val.trim() && onText([val.trim()])) setVal("");
      }}
    >
      <input value={val} onChange={(e) => setVal(e.target.value)} placeholder={hint} aria-label="Score by voice or text" enterKeyHint="done" />
      {canSpeak && (
        <button type="button" className={`btn mic ${listening ? "on" : ""}`} onClick={listen} aria-label={listening ? "Stop listening" : "Say the score"}>
          <Mic size={18} aria-hidden /> {listening ? "Listening" : "Speak"}
        </button>
      )}
      <button className="btn ball">Enter</button>
    </form>
  );
}
