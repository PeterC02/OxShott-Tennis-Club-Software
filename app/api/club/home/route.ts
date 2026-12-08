import { db } from "@/lib/club/db";
import { route } from "@/lib/club/http";
import { homePayload } from "@/lib/club/service";

export const dynamic = "force-dynamic";

export const GET = route(async (req) => {
  const me = Number(req.nextUrl.searchParams.get("me")) || null;
  return homePayload(await db(), me);
});
