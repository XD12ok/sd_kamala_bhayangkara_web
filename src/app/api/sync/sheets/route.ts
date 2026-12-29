import crypto from "node:crypto";
import { runSheetsSync } from "@/lib/sheetsSync";

function authorized(req: Request): boolean {
  const secret = process.env.SHEETS_SYNC_SECRET || "";
  if (!secret) return false;
  const header = req.headers.get("authorization") || "";
  const m = header.match(/^Bearer\s+(.+)$/i);
  if (!m) return false;
  const given = Buffer.from(m[1].trim());
  const expected = Buffer.from(secret);
  return given.length === expected.length && crypto.timingSafeEqual(given, expected);
}

export async function POST(req: Request) {
  if (!authorized(req)) {
    return Response.json({ ok: false, error: "Unauthorized: Bearer token tidak valid." }, { status: 401 });
  }
  try {
    const res = await runSheetsSync({ source: "cron" });
    return Response.json(res, { status: res.ok ? 200 : 500 });
  } catch (e) {
    return Response.json({ ok: false, error: e instanceof Error ? e.message : String(e) }, { status: 500 });
  }
}
