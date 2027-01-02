// Operasi domain modul PJOK terhadap MongoDB (validasi + batas ukuran file base64).
// Dipanggil hanya dari server actions di src/app/pjokActions.ts setelah guard role guru_pjok.
import { ObjectId, type Db, type Document, type Filter } from "mongodb";
import type { FileDoc, PjokAbsensi } from "./data";

export const PJOK_KELAS = ["1", "2", "3", "4", "5", "6"];
export const PJOK_LINGKUP = ["Dalam Kelas", "Luar Kelas"];
export const PJOK_NILAI_COLS = ["praktik", "ulangan", "tugas", "pts", "pas"] as const;
function pjokAkhir(r: Record<string, number | null>): number {
  const vals = PJOK_NILAI_COLS.map((k) => r[k]).filter((v): v is number => v !== null);
  return vals.length ? Math.round(vals.reduce((a, b) => a + b, 0) / vals.length) : 0;
}
function idFilter(id: string): Filter<Document> {
  try { return { _id: { $in: [id, new ObjectId(id)] } } as Filter<Document>; }
  catch { return { _id: id } as unknown as Filter<Document>; }
}

export type OpResult = { ok?: boolean; error?: string; message?: string; id?: string };
function err(msg: string): OpResult { return { error: msg }; }
function str(v: unknown): string { return String(v ?? "").trim(); }

const MAX_FILE = 2 * 1024 * 1024; // 2 MB per berkas (base64 disimpan di MongoDB)
const ALLOWED_MIME = /^(application\/(pdf|msword|vnd\.openxmlformats-officedocument\.|vnd\.ms-excel|vnd\.ms-powerpoint|zip|octet-stream)|image\/(png|jpeg|jpg|webp|gif)|text\/plain)$/i;

export async function readUpload(form: FormData | undefined, key: string): Promise<FileDoc | undefined | "error"> {
  const f = form?.get(key);
  if (!(f instanceof File) || !f.size) return undefined;
  if (f.size > MAX_FILE) return "error";
  if (f.type && !ALLOWED_MIME.test(f.type)) return "error";
  const buf = Buffer.from(await f.arrayBuffer());
  return { name: str(f.name).slice(0, 160) || "berkas", mime: f.type || "application/octet-stream", data: buf.toString("base64") };
}

async function studentById(db: Db, id: string): Promise<Record<string, unknown> | null> {
  if (!id) return null;
  const d = await db.collection("students").findOne(idFilter(id) as Filter<Document>);
  return (d || null) as Record<string, unknown> | null;
}

const validKelas = (k: string) => k === "Semua" || /^[1-6](\s?[A-Za-z0-9-]{0,8})?$/.test(k);
const validTanggal = (t: string) => /^\d{4}-\d{2}-\d{2}$/.test(t);
const validBulan = (b: string) => /^\d{4}-\d{2}$/.test(b);

export async function savePjokAbsensiRowsDb(db: Db, rows: PjokAbsensi[]): Promise<OpResult> {
  if (!rows.length) return err("Tidak ada data absensi.");
  for (const r of rows) {
    if (!r.siswaId || !validTanggal(r.tanggal) || !["H", "I", "S", "A"].includes(r.status)) return err("Data absensi tidak valid.");
    const s = await studentById(db, r.siswaId);
    if (!s || s.aktif === false) continue; // lewati siswa nonaktif
    await db.collection("pjok_absensi").updateOne(
      { siswaId: r.siswaId, tanggal: r.tanggal },
      { $set: { siswaId: r.siswaId, nama: String(s.nama || ""), kelas: String(s.kelas || ""), tanggal: r.tanggal, status: r.status, updatedAt: new Date() } },
      { upsert: true },
    );
  }
  return { ok: true, message: "Absensi PJOK tersimpan." };
}

const scoreVal = (v: unknown): number | null => {
  const s = str(v);
  if (!s) return null;
  const n = Number(s);
  if (!Number.isFinite(n) || n < 0 || n > 100) return null;
  return Math.round(n);
};

export async function savePjokNilaiDb(db: Db, input: Record<string, unknown>): Promise<OpResult> {
  const siswaId = str(input.siswaId), bulan = str(input.bulan);
  if (!siswaId || !validBulan(bulan)) return err("Siswa dan periode wajib diisi.");
  const s = await studentById(db, siswaId);
  if (!s || s.aktif === false) return err("Siswa aktif tidak ditemukan.");
  const scores = {} as Record<(typeof PJOK_NILAI_COLS)[number], number | null>;
  for (const k of PJOK_NILAI_COLS) {
    const v = scoreVal(input[k]);
    if (str(input[k]) && v === null) return err("Nilai harus antara 0–100.");
    scores[k] = v;
  }
  const doc = {
    siswaId, nama: String(s.nama || ""), kelas: String(s.kelas || ""), bulan,
    ...scores, akhir: pjokAkhir(scores), catatan: str(input.catatan).slice(0, 500), updatedAt: new Date(),
  };
  await db.collection("pjok_nilai").updateOne({ siswaId, bulan }, { $set: doc, $setOnInsert: { createdAt: new Date() } }, { upsert: true });
  return { ok: true };
}

export async function savePjokKeaktifanDb(db: Db, input: Record<string, unknown>): Promise<OpResult> {
  const siswaId = str(input.siswaId), tanggal = str(input.tanggal), lingkup = str(input.lingkup);
  const aktivitas = str(input.aktivitas);
  if (!siswaId || !validTanggal(tanggal) || !aktivitas) return err("Siswa, tanggal, dan aktivitas wajib diisi.");
  if (!(PJOK_LINGKUP as readonly string[]).includes(lingkup)) return err("Pilih lingkup keaktifan.");
  const s = await studentById(db, siswaId);
  if (!s || s.aktif === false) return err("Siswa aktif tidak ditemukan.");
  // Satu pencatatan aktivitas maksimal 1 poin.
  await db.collection("pjok_keaktifan").insertOne({
    siswaId, nama: String(s.nama || ""), kelas: String(s.kelas || ""), tanggal,
    lingkup, aktivitas: aktivitas.slice(0, 300), poin: 1, createdAt: new Date(),
  });
  return { ok: true };
}

export async function deletePjokKeaktifanDb(db: Db, id: string): Promise<OpResult> {
  if (!id) return err("ID kosong.");
  await db.collection("pjok_keaktifan").deleteOne(idFilter(id) as Filter<Document>);
  return { ok: true };
}

export async function savePjokMateriDb(db: Db, input: Record<string, unknown>, file?: FileDoc): Promise<OpResult> {
  const id = str(input.id), judul = str(input.judul), kelas = str(input.kelas) || "Semua";
  const tanggal = str(input.tanggal);
  if (!judul || !validTanggal(tanggal) || !validKelas(kelas)) return err("Judul, kelas, dan tanggal wajib diisi.");
  const doc: Record<string, unknown> = { judul, kelas, tanggal, deskripsi: str(input.deskripsi).slice(0, 2000), updatedAt: new Date() };
  if (file) doc.file = file;
  if (id) {
    const r = await db.collection("pjok_materi").updateOne(idFilter(id) as Filter<Document>, { $set: doc });
    if (!r.matchedCount) return err("Materi tidak ditemukan.");
    return { ok: true, id };
  }
  const ins = await db.collection("pjok_materi").insertOne({ ...doc, createdAt: new Date() });
  return { ok: true, id: String(ins.insertedId) };
}

export async function deletePjokMateriDb(db: Db, id: string): Promise<OpResult> {
  if (!id) return err("ID kosong.");
  await db.collection("pjok_materi").deleteOne(idFilter(id) as Filter<Document>);
  return { ok: true };
}

export async function savePjokDokumenDb(db: Db, input: Record<string, unknown>, file?: FileDoc): Promise<OpResult> {
  const id = str(input.id), judul = str(input.judul), tanggal = str(input.tanggal);
  if (!judul || !validTanggal(tanggal)) return err("Judul dan tanggal wajib diisi.");
  if (!id && !file) return err("Unggah dokumen administrasi.");
  const doc: Record<string, unknown> = { judul, kategori: str(input.kategori) || "Umum", tanggal, updatedAt: new Date() };
  if (file) doc.file = file;
  if (id) {
    const r = await db.collection("pjok_dokumen").updateOne(idFilter(id) as Filter<Document>, { $set: doc });
    if (!r.matchedCount) return err("Dokumen tidak ditemukan.");
    return { ok: true, id };
  }
  const ins = await db.collection("pjok_dokumen").insertOne({ ...doc, createdAt: new Date() });
  return { ok: true, id: String(ins.insertedId) };
}

export async function deletePjokDokumenDb(db: Db, id: string): Promise<OpResult> {
  if (!id) return err("ID kosong.");
  await db.collection("pjok_dokumen").deleteOne(idFilter(id) as Filter<Document>);
  return { ok: true };
}

export async function savePjokPrestasiDb(db: Db, input: Record<string, unknown>, file?: FileDoc): Promise<OpResult> {
  const id = str(input.id), siswaId = str(input.siswaId), kegiatan = str(input.kegiatan), tanggal = str(input.tanggal);
  if (!siswaId || !kegiatan || !validTanggal(tanggal)) return err("Siswa, kegiatan, dan tanggal wajib diisi.");
  const s = await studentById(db, siswaId);
  if (!s) return err("Siswa tidak ditemukan.");
  const doc: Record<string, unknown> = {
    siswaId, nama: String(s.nama || ""), kelas: String(s.kelas || ""), kegiatan,
    tingkat: str(input.tingkat), peringkat: str(input.peringkat), tanggal, updatedAt: new Date(),
  };
  if (file) doc.file = file;
  if (id) {
    const r = await db.collection("pjok_prestasi").updateOne(idFilter(id) as Filter<Document>, { $set: doc });
    if (!r.matchedCount) return err("Data prestasi tidak ditemukan.");
    return { ok: true, id };
  }
  const ins = await db.collection("pjok_prestasi").insertOne({ ...doc, createdAt: new Date() });
  return { ok: true, id: String(ins.insertedId) };
}

export async function deletePjokPrestasiDb(db: Db, id: string): Promise<OpResult> {
  if (!id) return err("ID kosong.");
  await db.collection("pjok_prestasi").deleteOne(idFilter(id) as Filter<Document>);
  return { ok: true };
}
