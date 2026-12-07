import { NextResponse } from "next/server";
import { checkPassword, clearAdminCookie, isAdmin, setAdminCookie } from "@/lib/club/auth";
import { body, fail, route } from "@/lib/club/http";

export const dynamic = "force-dynamic";

export const GET = route(async (req) => ({ admin: isAdmin(req) }));

export const POST = route(async (req) => {
  const b = await body(req);
  if (!checkPassword(String(b.password ?? ""))) {
    await new Promise((r) => setTimeout(r, 800)); // slow down guessing
    fail(401, "Wrong password");
  }
  const res = NextResponse.json({ admin: true });
  setAdminCookie(res);
  return res;
});

export const DELETE = route(async () => {
  const res = NextResponse.json({ admin: false });
  clearAdminCookie(res);
  return res;
});
