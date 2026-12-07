import { isAdmin } from "@/lib/club/auth";
import { db } from "@/lib/club/db";
import { int, route } from "@/lib/club/http";
import { sessionPayload } from "@/lib/club/service";

export const dynamic = "force-dynamic";

export const GET = route(async (req, ctx) => {
  const { id } = await ctx.params;
  return sessionPayload(await db(), int(id, "Session"), isAdmin(req));
});
