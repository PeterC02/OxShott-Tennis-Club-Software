// Open access: anyone with the link can check in, mark themselves as coming,
// enter scores for a live session and set their own private exclusion.
import { isAdmin } from "@/lib/club/auth";
import { db } from "@/lib/club/db";
import { body, fail, route } from "@/lib/club/http";
import { setAttendance, setExclusion, setScore } from "@/lib/club/service";

export const dynamic = "force-dynamic";

export const POST = route(async (req) => {
  const b = await body(req);
  const q = await db();
  const admin = isAdmin(req);
  switch (b.action) {
    case "attend":
      return setAttendance(q, b, admin);
    case "score":
      return setScore(q, b, admin);
    case "exclusion":
      return setExclusion(q, b);
    case "exclusion.status": {
      // Says only whether one is set, never who: exclusions stay private.
      const r = await q(`select avoid_id is not null as set from club_members where id = $1`, [Number(b.memberId) || 0]);
      return { set: !!r[0]?.set };
    }
    default:
      fail(400, "Unknown action");
  }
});
