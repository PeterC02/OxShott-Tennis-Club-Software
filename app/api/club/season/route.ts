import { db } from "@/lib/club/db";
import { route } from "@/lib/club/http";
import { seasonPayload } from "@/lib/club/service";

export const dynamic = "force-dynamic";

export const GET = route(async (req) => {
  const d = Number(req.nextUrl.searchParams.get("days") ?? 90);
  return seasonPayload(await db(), [30, 90, 365, 0].includes(d) ? d : 90);
});
