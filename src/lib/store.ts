import { ObjectId } from "mongodb";
const demoMode = process.env.NODE_ENV !== "production";
import { getDb } from "./mongodb";
import { demoStudents, demoAttendance, demoCoachAttendance, demoCoaches, demoSpp, demoSettings, demoMateri, demoPenilaian } from "./demo";
import { scopePjokStudents } from "./permissions";
import { EKSKUL, HARI, mAdd, todayLocal, docToStudent, docToAttendance, docToCoachAttendance, docToSpp, docToJadwal, docToMateri, docToPenilaian, docToInformasi, docToPjokAbsensi, docToPjokNilai, docToPjokKeaktifan, docToPjokMateri, docToPjokDokumen, docToPjokPrestasi, type Student, type Attendance, type CoachAttendance, type Session, type Spp, type Jadwal, type SiteSettings, type Materi, type Penilaian, type Informasi, type PjokAbsensi, type PjokNilai, type PjokKeaktifan, type PjokMateri, type PjokDokumen, type PjokPrestasi } from "./data";

export type CoachInfo = {
  username: string;
  nama: string;
  hp: string;
  ekskul: string[];
  jumlahSiswa: number;
};

export async function getStudents(): Promise<{ rows: Student[]; fromDb: boolean }> {
  const db = await getDb();
  if (!db) return { rows: demoMode ? demoStudents : [], fromDb: false };
  const rows = (await db.collection("students").find().sort({ nama: 1 }).toArray()).map((d) => docToStudent(d as Record<string, unknown>));
  return { rows, fromDb: true };
}

export async function getAttendanceForMonths(months: string[]): Promise<{ rows: Attendance[]; fromDb: boolean }> {
  const db = await getDb();
  if (!db) return { rows: demoMode ? months.flatMap((m) => demoAttendance(m)) : [], fromDb: false };
  // months are YYYY-MM; filter by tanggal prefix range via regex
  const or = months.map((m) => ({ tanggal: { $regex: `^${m}` } }));
  const rows = (await db.collection("attendance").find(or.length ? { $or: or } : {}).toArray()).map((d) => docToAttendance(d as Record<string, unknown>));
  return { rows, fromDb: true };
}

export async function getCoachAttendanceForMonths(months: string[], coachName: string): Promise<{ rows: CoachAttendance[]; fromDb: boolean }> {
  const db = await getDb();
  if (!db) return { rows: demoMode ? months.flatMap((m) => demoCoachAttendance(m, coachName || "Pak Budi")) : [], fromDb: false };
  const or = months.map((m) => ({ tanggal: { $regex: `^${m}` } }));
  const filter = { ...(coachName ? { coachName } : {}), ...(or.length ? { $or: or } : {}) };
  const rows = (await db.collection("coach_attendance").find(filter).toArray()).map((d) => docToCoachAttendance(d as Record<string, unknown>));
  return { rows, fromDb: true };
}

export async function getJadwal(students: Student[]): Promise<{ rows: Jadwal[]; fromDb: boolean }> {
  const db = await getDb();
  if (db) {
    const docs = await db.collection("jadwal").find().toArray();
    if (docs.length) return { rows: docs.map((d) => docToJadwal(d as Record<string, unknown>)), fromDb: true };
  }
  // legacy student jadwal strings until the jadwal collection is filled
  const seen = new Map<string, Jadwal>();
  for (const s of students) {
    if (!s.ekskul || !s.jadwal) continue;
    const hari = HARI.find((h) => s.jadwal.toLowerCase().includes(h.toLowerCase())) || "";
    const jam = hari ? s.jadwal.replace(new RegExp(`^\\s*${hari}\\s*,?\\s*`, "i"), "").trim() : s.jadwal.trim();
    const key = `${s.ekskul}|${s.pelatih}|${hari}|${jam}`;
    if (!seen.has(key)) seen.set(key, { _id: key, ekskul: s.ekskul, pelatih: s.pelatih, hari, jam, keterangan: "" });
  }
  return { rows: [...seen.values()], fromDb: !!db };
}

export async function getCoaches(students: Student[], jadwal: Jadwal[] = [], ekskulPelatih: Record<string, string> = {}): Promise<{ rows: CoachInfo[]; fromDb: boolean }> {
  const db = await getDb();
  const users = db
    ? await db.collection("users").find({ role: "pelatih" }).toArray()
    : (demoMode ? demoCoaches : []).map((c) => ({ username: c.username, name: c.nama, coachName: c.nama, hp: c.hp }));
  const byName = new Map<string, CoachInfo>();
  for (const u of users) {
    const nama = String(u.coachName || u.name || "");
    if (!nama) continue;
    byName.set(nama, { username: String(u.username || ""), nama, hp: String(u.hp || ""), ekskul: [], jumlahSiswa: 0 });
  }
  for (const j of jadwal) {
    if (!j.pelatih) continue;
    const info = byName.get(j.pelatih) || { username: "", nama: j.pelatih, hp: "", ekskul: [], jumlahSiswa: 0 };
    if (j.ekskul && !info.ekskul.includes(j.ekskul)) info.ekskul.push(j.ekskul);
    byName.set(j.pelatih, info);
  }
  for (const [ek, pel] of Object.entries(ekskulPelatih)) {
    if (!pel) continue;
    const info = byName.get(pel) || { username: "", nama: pel, hp: "", ekskul: [], jumlahSiswa: 0 };
    if (ek && !info.ekskul.includes(ek)) info.ekskul.push(ek);
    byName.set(pel, info);
  }
  for (const s of students) {
    if (!s.pelatih) continue;
    const info = byName.get(s.pelatih) || { username: "", nama: s.pelatih, hp: "", ekskul: [], jumlahSiswa: 0 };
    info.jumlahSiswa += 1;
    if (s.ekskul && !info.ekskul.includes(s.ekskul)) info.ekskul.push(s.ekskul);
    byName.set(s.pelatih, info);
  }
  return { rows: [...byName.values()].sort((a, b) => a.nama.localeCompare(b.nama)), fromDb: !!db };
}

export async function getInformasi(): Promise<{ rows: Informasi[]; fromDb: boolean }> {
  const db = await getDb();
  if (!db) return { rows: [], fromDb: false };
  const rows = (await db.collection("informasi").find().sort({ tanggal: -1, createdAt: -1 }).toArray()).map((d) => docToInformasi(d as Record<string, unknown>));
  return { rows, fromDb: true };
}

export async function getSpp(months?: string[]): Promise<{ rows: Spp[]; fromDb: boolean }> {
  const db = await getDb();
  if (!db) {
    const ms = months?.length ? months : [mAdd(todayLocal().slice(0, 7), -1), todayLocal().slice(0, 7)];
    return { rows: demoMode ? ms.flatMap((m) => demoSpp(m)) : [], fromDb: false };
  }
  const filter = months?.length ? { bulan: { $in: months } } : {};
  const rows = (await db.collection("spp").find(filter).toArray()).map((d) => docToSpp(d as Record<string, unknown>));
  return { rows: rows.sort((a, b) => b.bulan.localeCompare(a.bulan) || a.nama.localeCompare(b.nama)), fromDb: true };
}

export async function getSettings(): Promise<SiteSettings> {
  const fallback: SiteSettings = {
    ...demoSettings,
    spreadsheetId: process.env.GOOGLE_SPREADSHEET_ID || "",
    sheetSyncEnabled: true,
    sheetSyncMonths: 3,
  };
  const db = await getDb();
  if (!db) return fallback;
  const d = await db.collection("settings").findOne({ _id: "site" } as Record<string, unknown>);
  if (!d) return fallback;
  return {
    namaSekolah: String(d.namaSekolah || demoSettings.namaSekolah),
    alamat: String(d.alamat || demoSettings.alamat),
    tahunAjaran: String(d.tahunAjaran || demoSettings.tahunAjaran),
    kepalaSekolah: String(d.kepalaSekolah || demoSettings.kepalaSekolah),
    kontak: String(d.kontak || demoSettings.kontak),
    keterangan: String(d.keterangan || demoSettings.keterangan),
    ekskul: Array.isArray(d.ekskul) ? [...new Set((d.ekskul as unknown[]).map(String).filter(Boolean))] : [...EKSKUL],
    ekskulPelatih: d.ekskulPelatih && typeof d.ekskulPelatih === "object"
      ? Object.fromEntries(Object.entries(d.ekskulPelatih as Record<string, unknown>).map(([k, v]) => [k, String(v || "")]).filter(([, v]) => v))
      : {},
    spreadsheetId: String(d.spreadsheetId || process.env.GOOGLE_SPREADSHEET_ID || ""),
    sheetSyncEnabled: d.sheetSyncEnabled !== false,
    sheetSyncMonths: Number(d.sheetSyncMonths) >= 1 && Number(d.sheetSyncMonths) <= 12 ? Number(d.sheetSyncMonths) : 3,
  };
}

export type SheetSyncTabStat = { dariSheet: number; keSheet: number; dihapus: number; gagal: number; konflik: number };
export type SheetSyncSummary = {
  lastSyncAt: string | null;
  durationMs: number;
  source: string;
  totalChanges: number;
  tabs: Record<string, SheetSyncTabStat>;
  errors: { tab: string; baris: number; pesan: string }[];
};

export async function getSheetSyncSummary(spreadsheetId: string): Promise<SheetSyncSummary | null> {
  const db = await getDb();
  if (!db || !spreadsheetId) return null;
  const d = await db.collection("sync_state").findOne({ _id: spreadsheetId } as Record<string, unknown>);
  if (!d || !d.lastSyncAt) return null;
  const tabs: Record<string, SheetSyncTabStat> = {};
  for (const [k, v] of Object.entries((d.tabsStat || {}) as Record<string, Record<string, unknown>>)) {
    tabs[k] = {
      dariSheet: Number(v.dariSheet || 0), keSheet: Number(v.keSheet || 0), dihapus: Number(v.dihapus || 0),
      gagal: Number(v.gagal || 0), konflik: Number(v.konflik || 0),
    };
  }
  return {
    lastSyncAt: d.lastSyncAt instanceof Date ? d.lastSyncAt.toISOString() : String(d.lastSyncAt),
    durationMs: Number(d.durationMs || 0),
    source: String(d.source || ""),
    totalChanges: Number(d.totalChanges || 0),
    tabs,
    errors: Array.isArray(d.errors) ? d.errors.map((e) => ({ tab: String(e?.tab || ""), baris: Number(e?.baris || 0), pesan: String(e?.pesan || "") })) : [],
  };
}

export async function getMateri(): Promise<{ rows: Materi[]; fromDb: boolean }> {
  const db = await getDb();
  if (!db) return { rows: demoMode ? demoMateri : [], fromDb: false };
  const rows = (await db.collection("materi").find().sort({ tanggal: -1 }).toArray()).map((d) => docToMateri(d as Record<string, unknown>));
  return { rows, fromDb: true };
}

export async function getPenilaian(): Promise<{ rows: Penilaian[]; fromDb: boolean }> {
  const db = await getDb();
  if (!db) return { rows: demoMode ? demoPenilaian : [], fromDb: false };
  const rows = (await db.collection("penilaian").find().sort({ tanggal: -1 }).toArray()).map((d) => docToPenilaian(d as Record<string, unknown>));
  return { rows, fromDb: true };
}

export function scopeStudents(all: Student[], session: Session): Student[] {
  if (session.role === "admin") return all;
  if (session.role === "guru_pjok") return scopePjokStudents(all);
  if (session.role === "pelatih") return all.filter((s) => s.pelatih === session.coachName);
  const ids = new Set(session.studentIds || []);
  return all.filter((s) => ids.has(s._id));
}

export type PjokData = {
  absensi: PjokAbsensi[];
  nilai: PjokNilai[];
  keaktifan: PjokKeaktifan[];
  materi: PjokMateri[];
  dokumen: PjokDokumen[];
  prestasi: PjokPrestasi[];
};

export async function getPjokData(months: string[]): Promise<PjokData> {
  const empty: PjokData = { absensi: [], nilai: [], keaktifan: [], materi: [], dokumen: [], prestasi: [] };
  const db = await getDb();
  if (!db) return empty;
  const dateOr = months.length ? { tanggal: { $regex: `^(${months.join("|")})` } } : {};
  const monthOr = months.length ? { bulan: { $in: months } } : {};
  const [absensi, nilai, keaktifan, materi, dokumen, prestasi] = await Promise.all([
    db.collection("pjok_absensi").find(dateOr).toArray(),
    db.collection("pjok_nilai").find(monthOr).toArray(),
    db.collection("pjok_keaktifan").find(dateOr).toArray(),
    db.collection("pjok_materi").find().sort({ tanggal: -1 }).toArray(),
    db.collection("pjok_dokumen").find().sort({ tanggal: -1 }).toArray(),
    db.collection("pjok_prestasi").find().sort({ tanggal: -1 }).toArray(),
  ]);
  return {
    absensi: absensi.map((d) => docToPjokAbsensi(d as Record<string, unknown>)),
    nilai: nilai.map((d) => docToPjokNilai(d as Record<string, unknown>)),
    keaktifan: keaktifan.map((d) => docToPjokKeaktifan(d as Record<string, unknown>)),
    materi: materi.map((d) => docToPjokMateri(d as Record<string, unknown>)),
    dokumen: dokumen.map((d) => docToPjokDokumen(d as Record<string, unknown>)),
    prestasi: prestasi.map((d) => docToPjokPrestasi(d as Record<string, unknown>)),
  };
}

export type PjokTeacher = { username: string; nama: string; hp: string; aktif: boolean };
export async function getPjokTeachers(): Promise<PjokTeacher[]> {
  const db = await getDb();
  if (!db) return [];
  const users = await db.collection("users").find({ role: "guru_pjok" }).sort({ name: 1 }).toArray();
  return users.map((u) => ({
    username: String(u.username || ""),
    nama: String(u.name || ""),
    hp: String(u.hp || ""),
    aktif: u.aktif !== false,
  }));
}

export function scopeAttendance(rows: Attendance[], allowedStudentIds: Set<string>): Attendance[] {
  return rows.filter((a) => allowedStudentIds.has(a.siswaId));
}

export function canManageStudents(session: Session) { return session.role === "admin"; }
export function canMarkStudentAttendance(session: Session) { return session.role === "admin" || session.role === "pelatih"; }
export function canMarkOwnCoachAttendance(session: Session) { return session.role === "pelatih"; }

export function oid(id: string) {
  try { return new ObjectId(id); } catch { return null; }
}
