// Shared types for the club-night system (used by API routes and pages).

export type CourtType = "doubles" | "singles" | "off";
export type Mode = "ladder" | "mixed" | "random";
export type SessionStatus = "scheduled" | "live" | "finished" | "cancelled";
export type AttendanceStatus = "going" | "here";

export interface CourtCfg {
  court: number;
  type: CourtType;
}

export interface DrawCourt {
  court: number;
  type: "doubles" | "singles";
  a: number[]; // member ids, top side of the court card
  b: number[]; // member ids, bottom side
}

export interface Draw {
  courts: DrawCourt[];
  out: number[]; // sitting out this round
  conflicts: [number, number][]; // exclusion pairs that could not be kept apart
}

export interface Slot {
  slot: string; // stable key, e.g. "tue"
  dow: number; // 0 = Sunday … 6 = Saturday
  label: string;
  start: string; // "19:00"
}

export interface Settings {
  clubName: string;
  schedule: Slot[];
  layout: CourtCfg[];
  rounds: number;
  mode: Mode;
  weeksAhead: number;
}

export interface Member {
  id: number;
  first: string;
  last: string;
  pos: number | null; // ladder position, 1 = best; null when archived
  active: boolean;
}

export interface Session {
  id: number;
  date: string; // YYYY-MM-DD (Europe/London)
  slot: string;
  label: string;
  start: string;
  status: SessionStatus;
  layout: CourtCfg[];
  rounds: number;
  mode: Mode;
}

export interface Round {
  id: number;
  number: number;
  draw: Draw;
}

export interface Score {
  roundId: number;
  court: number;
  a: number;
  b: number;
  by: string;
  at: number;
}

export interface Attendance {
  memberId: number;
  status: AttendanceStatus;
  at: number;
}

export interface SessionPayload {
  clubName: string;
  today: string;
  session: Session;
  members: Member[];
  attendance: Attendance[];
  rounds: Round[];
  scores: Score[];
  admin: boolean;
}

export interface HomePayload {
  clubName: string;
  today: string;
  schedule: Slot[];
  upcoming: (Session & { going: number; here: number })[];
  recent: (Session & { players: number })[];
  members: Member[];
  mine: Record<number, string>; // this phone's member: session id -> going / here
}

export const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

export const MODES: Record<Mode, string> = {
  ladder: "Level courts: similar standard on each court, strongest on court 1",
  mixed: "Mixed courts: every court mixes standards",
  random: "Pure random",
};

export const DEFAULT_SETTINGS: Settings = {
  clubName: "Oxshott Tennis Club",
  schedule: [
    { slot: "tue", dow: 2, label: "Tuesday club night", start: "19:00" },
    { slot: "wed", dow: 3, label: "Wednesday club night", start: "19:00" },
    { slot: "sat", dow: 6, label: "Saturday club session", start: "14:00" },
  ],
  layout: [1, 2, 3, 4, 5, 6, 7].map((court) => ({ court, type: "doubles" as CourtType })),
  rounds: 4,
  mode: "ladder",
  weeksAhead: 3,
};

export const courtSize = (t: CourtType) => (t === "doubles" ? 4 : t === "singles" ? 2 : 0);

export function memberName(m: Member | undefined, all?: Member[]): string {
  if (!m) return "Former member";
  if (!all) return m.last ? `${m.first} ${m.last}` : m.first;
  // First name alone when unique; otherwise add the surname initial.
  const same = all.filter((o) => o.id !== m.id && o.first.toLowerCase() === m.first.toLowerCase());
  if (!same.length || !m.last) return m.first;
  // Surname initial, or the full surname if the initials clash too (Ben Carter / Ben Cole).
  const initialClash = same.some((o) => (o.last[0] ?? "").toLowerCase() === m.last[0].toLowerCase());
  return initialClash ? `${m.first} ${m.last}` : `${m.first} ${m.last[0]}.`;
}
