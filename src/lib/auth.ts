import { cookies } from "next/headers";
import { createHmac, timingSafeEqual } from "node:crypto";
import { getDb } from "./mongodb";
import { verifyPassword } from "./password";
import type { Session, UserDoc } from "./data";

export const COOKIE = "session";
const demoMode = process.env.NODE_ENV !== "production";

function secret() {
  return process.env.SESSION_SECRET || process.env.MONGODB_URI || "sd-bhayangkara-dev-secret";
}
function sign(payload: string) {
  return createHmac("sha256", secret()).update(payload).digest("base64url");
}
function encode(s: Session) {
  const payload = Buffer.from(JSON.stringify(s)).toString("base64url");
  return `${payload}.${sign(payload)}`;
}
function decode(v: string): Session | null {
  try {
    const dot = v.lastIndexOf(".");
    if (dot <= 0) return null; // unsigned legacy cookies ditolak
    const payload = v.slice(0, dot);
    const given = Buffer.from(v.slice(dot + 1));
    const expected = Buffer.from(sign(payload));
    if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;
    const o = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    if (!o || typeof o.username !== "string" || typeof o.role !== "string" || typeof o.name !== "string") return null;
    if (!["admin", "pelatih", "murid", "guru_pjok"].includes(o.role)) return null;
    return {
      username: o.username,
      role: o.role,
      name: o.name,
      coachName: typeof o.coachName === "string" ? o.coachName : undefined,
      studentIds: Array.isArray(o.studentIds) ? o.studentIds.map(String) : undefined,
    } as Session;
  } catch {
    return null;
  }
}

export function makeSessionValue(s: Session) {
  return encode(s);
}

export async function verifyLogin(username: string, password: string): Promise<Session | null> {
  try {
    const db = await getDb();
    if (db) {
      const u = await db.collection<UserDoc>("users").findOne({ username });
      if (u && u.aktif !== false && verifyPassword(password, u.passwordHash)) {
        return { username: u.username, role: u.role, name: u.name, coachName: u.coachName, studentIds: u.studentIds };
      }
      return null;
    }
  } catch {
    // DB unavailable: fall back to demo accounts below
  }
  // fallback demo (hanya untuk development saat DB tidak tersedia)
  if (!demoMode) return null;
  const demo: Record<string, { password: string; session: Session }> = {
    admin: { password: "admin123", session: { username: "admin", role: "admin", name: "Admin" } },
    pelatih: { password: "pelatih123", session: { username: "pelatih", role: "pelatih", name: "Pak Budi", coachName: "Pak Budi" } },
    murid: { password: "murid123", session: { username: "murid", role: "murid", name: "Ahmad Fauzan", studentIds: ["d1"] } },
    gurupjok: { password: "gurupjok123", session: { username: "gurupjok", role: "guru_pjok", name: "Guru PJOK" } },
  };
  const d = demo[username];
  if (d && d.password === password) return d.session;
  return null;
}

export async function getSession(): Promise<Session | null> {
  const value = (await cookies()).get(COOKIE)?.value;
  const session = value ? decode(value) : null;
  if (!session) return null;
  // Akun yang dinonaktifkan admin langsung kehilangan akses meski cookie masih aktif.
  try {
    const db = await getDb();
    if (!db) return demoMode ? session : null;
    const u = await db.collection<UserDoc>("users").findOne({ username: session.username });
    if (u && (u.aktif === false || u.role !== session.role)) return null;
    if (!u && !demoMode) return null;
  } catch {
    if (!demoMode) return null; // production: fail-closed bila DB gagal dicek
  }
  return session;
}
