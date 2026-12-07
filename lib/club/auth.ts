// The single admin account. Its password lives in the ADMIN_PASSWORD
// environment variable (never in the source). A successful login sets a signed,
// httpOnly cookie valid for 30 days. Everyone else needs no login.

import { createHash, createHmac, timingSafeEqual } from "crypto";
import type { NextRequest, NextResponse } from "next/server";

export const ADMIN_COOKIE = "club_admin";
const DAYS = 30;

function password(): string {
  // Local development only: a known password so the app runs out of the box.
  return process.env.ADMIN_PASSWORD || (process.env.VERCEL ? "" : "clubadmin");
}

const sign = (exp: number) =>
  createHmac("sha256", `club-admin:${process.env.ADMIN_SECRET ?? ""}:${password()}`)
    .update(String(exp))
    .digest("hex");

const same = (a: string, b: string) => {
  const x = createHash("sha256").update(a).digest();
  const y = createHash("sha256").update(b).digest();
  return timingSafeEqual(x, y);
};

export function checkPassword(attempt: string): boolean {
  const p = password();
  return !!p && same(attempt, p);
}

export function isAdmin(req: NextRequest): boolean {
  if (!password()) return false;
  const v = req.cookies.get(ADMIN_COOKIE)?.value ?? "";
  const [exp, sig] = v.split(".");
  if (!exp || !sig || Number(exp) < Date.now()) return false;
  return same(sig, sign(Number(exp)));
}

export function setAdminCookie(res: NextResponse) {
  const exp = Date.now() + DAYS * 864e5;
  res.cookies.set(ADMIN_COOKIE, `${exp}.${sign(exp)}`, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: DAYS * 86400,
  });
}

export function clearAdminCookie(res: NextResponse) {
  res.cookies.set(ADMIN_COOKIE, "", { httpOnly: true, path: "/", maxAge: 0 });
}
