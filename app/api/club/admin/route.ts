import { isAdmin } from "@/lib/club/auth";
import { db } from "@/lib/club/db";
import { body, fail, route } from "@/lib/club/http";
import {
  adminMembers,
  adminPayload,
  adminRound,
  adminSession,
  adminSettings,
  setAttendance,
  setScore,
} from "@/lib/club/service";

export const dynamic = "force-dynamic";

export const GET = route(async (req) => {
  if (!isAdmin(req)) fail(401, "Organiser login required");
  return adminPayload(await db());
});

export const POST = route(async (req) => {
  if (!isAdmin(req)) fail(401, "Organiser login required");
  const b = await body(req);
  const q = await db();
  const a = String(b.action ?? "");
  if (a.startsWith("members.")) return adminMembers(q, a, b);
  if (a === "settings.save") return adminSettings(q, b);
  if (a.startsWith("session.")) return adminSession(q, a, b);
  if (a.startsWith("round.")) return adminRound(q, a, b);
  if (a === "attend") return setAttendance(q, b, true);
  if (a === "score") return setScore(q, b, true);
  fail(400, "Unknown action");
});
