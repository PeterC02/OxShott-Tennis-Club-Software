import { NextRequest, NextResponse } from "next/server";

export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

export function fail(status: number, message: string): never {
  throw new HttpError(status, message);
}

type Ctx = { params: Promise<Record<string, string>> };

export function route(fn: (req: NextRequest, ctx: Ctx) => Promise<unknown>) {
  return async (req: NextRequest, ctx: Ctx) => {
    try {
      const out = await fn(req, ctx);
      if (out instanceof NextResponse) return out;
      return NextResponse.json(out ?? { ok: true }, { headers: { "cache-control": "no-store" } });
    } catch (e) {
      const status = e instanceof HttpError ? e.status : 500;
      if (status === 500) console.error("[club]", e);
      const message = e instanceof Error ? e.message : "Server error";
      return NextResponse.json({ error: message }, { status, headers: { "cache-control": "no-store" } });
    }
  };
}

export async function body(req: NextRequest): Promise<Record<string, any>> {
  // Requiring JSON also blocks cross-site form posts (they cannot send this content type).
  if (!req.headers.get("content-type")?.includes("application/json")) fail(415, "JSON expected");
  try {
    const b = await req.json();
    if (!b || typeof b !== "object") fail(400, "Bad request");
    return b;
  } catch {
    fail(400, "Bad request");
  }
}

export function int(v: unknown, name: string, min = -1e9, max = 1e9): number {
  const n = typeof v === "string" && v.trim() !== "" ? Number(v) : v;
  if (typeof n !== "number" || !Number.isInteger(n) || n < min || n > max)
    fail(400, `${name} must be a whole number${min > -1e9 ? ` from ${min} to ${max}` : ""}`);
  return n;
}

export function text(v: unknown, name: string, max = 60, required = true): string {
  const s = typeof v === "string" ? v.trim().replace(/\s+/g, " ") : "";
  if (required && !s) fail(400, `${name} is required`);
  return s.slice(0, max);
}
