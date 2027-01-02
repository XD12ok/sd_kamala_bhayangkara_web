"use server";

import { revalidatePath } from "next/cache";
import { getDb } from "@/lib/mongodb";
import { getSession } from "@/lib/auth";
import { hashPassword } from "@/lib/password";
import { mAdd } from "@/lib/data";
import {
  ekskulMetaDb, saveEkskulListDb,
  saveStudentDb, deleteStudentDb, saveJadwalDb, deleteJadwalDb,
  saveMateriDb, deleteMateriDb, savePenilaianDb, deletePenilaianDb, saveInformasiDb, deleteInformasiDb,
  saveAttendanceRowsDb, saveSppDb, catatBayarSppDb, deleteSppDb,
} from "@/lib/domainOps";

import { extractSpreadsheetId } from "@/lib/sheetsApi";
import { setupSpreadsheetTabs, pushInitialToSheets, runSheetsSync } from "@/lib/sheetsSync";

export type ActionState = { error?: string; ok?: boolean; message?: string };

function err(msg: string): ActionState { return { error: msg }; }

export async function addEkskul(_prev?: ActionState, form?: FormData): Promise<ActionState> {
  const session = await getSession();
  if (!session || session.role !== "admin") return err("Akses ditolak.");
  const db = await getDb();
  if (!db) return err("Database belum dikonfigurasi (MONGODB_URI).");

  const nama = String(form?.get("nama") || "").trim().replace(/\s+/g, " ");
  const pelatih = String(form?.get("pelatih") || "").trim().replace(/\s+/g, " ");
  if (nama.length < 2 || nama.length > 40) return err("Nama ekskul harus 2–40 karakter.");
  if (pelatih.length < 2 || pelatih.length > 60) return err("Nama pelatih wajib diisi (2–60 karakter).");

  const { list, map } = await ekskulMetaDb(db);
  if (list.some((e) => e.toLowerCase() === nama.toLowerCase())) return err("Kategori ekskul sudah ada.");

  await saveEkskulListDb(db, [...list, nama], { ...map, [nama]: pelatih });
  revalidatePath("/");
  return { ok: true, message: `Ekskul ${nama} ditambahkan.` };
}

export async function renameEkskul(_prev?: ActionState, form?: FormData): Promise<ActionState> {
  const session = await getSession();
  if (!session || session.role !== "admin") return err("Akses ditolak.");
  const db = await getDb();
  if (!db) return err("Database belum dikonfigurasi (MONGODB_URI).");

  const oldNama = String(form?.get("oldNama") || "").trim();
  const nama = String(form?.get("nama") || "").trim().replace(/\s+/g, " ");
  const pelatih = String(form?.get("pelatih") || "").trim().replace(/\s+/g, " ");
  if (nama.length < 2 || nama.length > 40) return err("Nama ekskul harus 2–40 karakter.");
  if (pelatih.length > 60) return err("Nama pelatih maksimal 60 karakter.");

  const { list, map } = await ekskulMetaDb(db);
  if (!list.includes(oldNama)) return err("Kategori ekskul tidak ditemukan.");
  if (list.some((e) => e !== oldNama && e.toLowerCase() === nama.toLowerCase())) return err("Nama ekskul sudah dipakai kategori lain.");

  const nextMap = { ...map };
  delete nextMap[oldNama];
  if (pelatih) nextMap[nama] = pelatih;

  await saveEkskulListDb(db, list.map((e) => (e === oldNama ? nama : e)), nextMap);
  if (nama !== oldNama) {
    await Promise.all([
      db.collection("students").updateMany({ ekskul: oldNama }, { $set: { ekskul: nama } }),
      db.collection("jadwal").updateMany({ ekskul: oldNama }, { $set: { ekskul: nama } }),
      db.collection("attendance").updateMany({ ekskul: oldNama }, { $set: { ekskul: nama } }),
      db.collection("spp").updateMany({ ekskul: oldNama }, { $set: { ekskul: nama } }),
      db.collection("materi").updateMany({ ekskul: oldNama }, { $set: { ekskul: nama } }),
      db.collection("penilaian").updateMany({ ekskul: oldNama }, { $set: { ekskul: nama } }),
    ]);
  }
  revalidatePath("/");
  return { ok: true };
}

export async function deleteEkskul(_prev?: ActionState, form?: FormData): Promise<ActionState> {
  const session = await getSession();
  if (!session || session.role !== "admin") return err("Akses ditolak.");
  const db = await getDb();
  if (!db) return err("Database belum dikonfigurasi (MONGODB_URI).");

  const oldNama = String(form?.get("oldNama") || "").trim();
  const { list, map } = await ekskulMetaDb(db);
  if (!list.includes(oldNama)) return err("Kategori ekskul tidak ditemukan.");

  const siswaCount = await db.collection("students").countDocuments({ ekskul: oldNama });
  if (siswaCount > 0) return err(`Tidak bisa dihapus: masih ada ${siswaCount} siswa di ekskul ini. Pindahkan siswa ke ekskul lain dulu.`);

  const nextMap = { ...map };
  delete nextMap[oldNama];
  await saveEkskulListDb(db, list.filter((e) => e !== oldNama), nextMap);
  await Promise.all([
    db.collection("jadwal").deleteMany({ ekskul: oldNama }),
    db.collection("materi").deleteMany({ ekskul: oldNama }),
    db.collection("penilaian").deleteMany({ ekskul: oldNama }),
  ]);
  revalidatePath("/");
  return { ok: true };
}

export async function saveInformasi(_prev?: ActionState, form?: FormData): Promise<ActionState> {
  const session = await getSession();
  if (!session || session.role !== "admin") return err("Akses ditolak.");
  const db = await getDb();
  if (!db) return err("Database belum dikonfigurasi (MONGODB_URI).");

  const r = await saveInformasiDb(db, {
    id: form?.get("id"), judul: form?.get("judul"), tanggal: form?.get("tanggal"),
    kategori: form?.get("kategori"), isi: form?.get("isi"), link: form?.get("link"),
  });
  if (!r.ok) return err(r.error || "Gagal menyimpan informasi.");
  revalidatePath("/");
  return { ok: true };
}

export async function deleteInformasi(_prev?: ActionState, form?: FormData): Promise<ActionState> {
  const session = await getSession();
  if (!session || session.role !== "admin") return err("Akses ditolak.");
  const db = await getDb();
  if (!db) return err("Database belum dikonfigurasi (MONGODB_URI).");
  const r = await deleteInformasiDb(db, String(form?.get("id") || ""));
  if (!r.ok) return err(r.error || "Gagal menghapus informasi.");
  revalidatePath("/");
  return { ok: true };
}

export async function saveStudent(_prev?: ActionState, form?: FormData): Promise<ActionState> {
  const session = await getSession();
  if (!session || session.role !== "admin") return err("Akses ditolak.");
  const db = await getDb();
  if (!db) return err("Database belum dikonfigurasi (MONGODB_URI).");

  const r = await saveStudentDb(db, {
    id: form?.get("id"), nama: form?.get("nama"), kelas: form?.get("kelas"), jk: form?.get("jk") ?? "L",
    ekskul: form?.get("ekskul"), pelatih: form?.get("pelatih"), hp: form?.get("hp"), keterangan: form?.get("keterangan"),
    aktif: form?.get("aktif") !== "false",
  });
  if (!r.ok) return err(r.error || "Gagal menyimpan siswa.");
  revalidatePath("/");
  return { ok: true };
}

export async function saveJadwal(_prev?: ActionState, form?: FormData): Promise<ActionState> {
  const session = await getSession();
  if (!session || session.role !== "admin") return err("Akses ditolak.");
  const db = await getDb();
  if (!db) return err("Database belum dikonfigurasi (MONGODB_URI).");

  const r = await saveJadwalDb(db, {
    id: form?.get("id"), ekskul: form?.get("ekskul"), pelatih: form?.get("pelatih"),
    hari: form?.get("hari"), jam: form?.get("jam"), keterangan: form?.get("keterangan"),
  });
  if (!r.ok) return err(r.error || "Gagal menyimpan jadwal.");
  revalidatePath("/");
  return { ok: true };
}

export async function deleteJadwal(_prev?: ActionState, form?: FormData): Promise<ActionState> {
  const session = await getSession();
  if (!session || session.role !== "admin") return err("Akses ditolak.");
  const db = await getDb();
  if (!db) return err("Database belum dikonfigurasi (MONGODB_URI).");
  const r = await deleteJadwalDb(db, String(form?.get("id") || ""));
  if (!r.ok) return err(r.error || "Gagal menghapus jadwal.");
  revalidatePath("/");
  return { ok: true };
}

export async function saveCoach(_prev?: ActionState, form?: FormData): Promise<ActionState> {
  const session = await getSession();
  if (!session || session.role !== "admin") return err("Akses ditolak.");
  const db = await getDb();
  if (!db) return err("Database belum dikonfigurasi (MONGODB_URI).");

  const username = String(form?.get("username") || "").trim().toLowerCase();
  const nama = String(form?.get("nama") || "").trim();
  const password = String(form?.get("password") || "");
  const hp = String(form?.get("hp") || "").trim();
  if (!nama || !username) return err("Nama dan username wajib diisi.");
  if (!/^[a-z0-9._-]+$/.test(username)) return err("Username hanya huruf kecil, angka, titik, atau garis.");

  const allCoaches = await db.collection("users").find({ role: "pelatih" }).toArray();
  if (allCoaches.some((u) => String(u.username) !== username && String(u.coachName || u.name || "") === nama)) {
    return err("Nama pelatih sudah dipakai akun pelatih lain.");
  }

  const selected = (form?.getAll("ekskul") || []).map((v) => String(v));
  const { list, map } = await ekskulMetaDb(db);
  const validSelected = new Set(list.filter((e) => selected.includes(e)));

  const existing = await db.collection("users").findOne({ username, role: "pelatih" });
  const oldName = String(existing?.coachName || existing?.name || "");
  if (!existing) {
    if (await db.collection("users").findOne({ username })) return err("Username sudah dipakai.");
    if (password.length < 6) return err("Password minimal 6 karakter.");
    await db.collection("users").insertOne({ username, passwordHash: hashPassword(password), role: "pelatih", name: nama, coachName: nama, hp, createdAt: new Date() });
  } else {
    const doc: Record<string, unknown> = { name: nama, coachName: nama, hp };
    if (password) {
      if (password.length < 6) return err("Password minimal 6 karakter.");
      doc.passwordHash = hashPassword(password);
    }
    await db.collection("users").updateOne({ _id: existing._id }, { $set: doc });
    if (oldName && oldName !== nama) {
      await Promise.all([
        db.collection("students").updateMany({ pelatih: oldName }, { $set: { pelatih: nama } }),
        db.collection("jadwal").updateMany({ pelatih: oldName }, { $set: { pelatih: nama } }),
        db.collection("coach_attendance").updateMany({ coachName: oldName }, { $set: { coachName: nama } }),
        db.collection("materi").updateMany({ pelatih: oldName }, { $set: { pelatih: nama } }),
        db.collection("penilaian").updateMany({ pelatih: oldName }, { $set: { pelatih: nama } }),
      ]);
    }
  }

  const nextMap: Record<string, string> = {};
  for (const [k, v] of Object.entries(map)) nextMap[k] = (oldName && v === oldName) ? nama : v;
  for (const e of list) {
    if (validSelected.has(e)) nextMap[e] = nama;
    else if (nextMap[e] === nama) delete nextMap[e];
  }
  await saveEkskulListDb(db, list, nextMap);
  revalidatePath("/");
  return { ok: true };
}

export async function deleteCoach(_prev?: ActionState, form?: FormData): Promise<ActionState> {
  const session = await getSession();
  if (!session || session.role !== "admin") return err("Akses ditolak.");
  const db = await getDb();
  if (!db) return err("Database belum dikonfigurasi (MONGODB_URI).");
  const username = String(form?.get("username") || "").trim().toLowerCase();
  if (!username) return err("Username kosong.");
  const u = await db.collection("users").findOne({ username, role: "pelatih" });
  await db.collection("users").deleteOne({ username, role: "pelatih" });
  if (u) {
    const names = new Set([String(u.coachName || ""), String(u.name || "")].filter(Boolean));
    const { list, map } = await ekskulMetaDb(db);
    const nextMap = { ...map };
    let changed = false;
    for (const k of Object.keys(nextMap)) {
      if (names.has(nextMap[k])) { delete nextMap[k]; changed = true; }
    }
    if (changed) await saveEkskulListDb(db, list, nextMap);
  }
  revalidatePath("/");
  return { ok: true };
}

export async function savePjokTeacher(_prev?: ActionState, form?: FormData): Promise<ActionState> {
  const session = await getSession();
  if (!session || session.role !== "admin") return err("Akses ditolak.");
  const db = await getDb();
  if (!db) return err("Database belum dikonfigurasi (MONGODB_URI).");

  const username = String(form?.get("username") || "").trim().toLowerCase();
  const nama = String(form?.get("nama") || "").trim();
  const password = String(form?.get("password") || "");
  const hp = String(form?.get("hp") || "").trim();
  const aktif = form?.get("aktif") !== "false";
  if (!nama || !username) return err("Nama dan username wajib diisi.");
  if (!/^[a-z0-9._-]+$/.test(username)) return err("Username hanya huruf kecil, angka, titik, atau garis.");

  const existing = await db.collection("users").findOne({ username, role: "guru_pjok" });
  if (!existing) {
    if (await db.collection("users").findOne({ username })) return err("Username sudah dipakai.");
    if (password.length < 6) return err("Password minimal 6 karakter.");
    await db.collection("users").insertOne({ username, passwordHash: hashPassword(password), role: "guru_pjok", name: nama, hp, aktif, createdAt: new Date() });
  } else {
    const doc: Record<string, unknown> = { name: nama, hp, aktif };
    if (password) {
      if (password.length < 6) return err("Password minimal 6 karakter.");
      doc.passwordHash = hashPassword(password);
    }
    await db.collection("users").updateOne({ _id: existing._id }, { $set: doc });
  }
  revalidatePath("/");
  return { ok: true };
}

export async function setPjokTeacherAktif(_prev?: ActionState, form?: FormData): Promise<ActionState> {
  const session = await getSession();
  if (!session || session.role !== "admin") return err("Akses ditolak.");
  const db = await getDb();
  if (!db) return err("Database belum dikonfigurasi (MONGODB_URI).");
  const username = String(form?.get("username") || "").trim().toLowerCase();
  const aktif = String(form?.get("aktif") || "") === "true";
  if (!username) return err("Username kosong.");
  const r = await db.collection("users").updateOne({ username, role: "guru_pjok" }, { $set: { aktif } });
  if (!r.matchedCount) return err("Akun Guru PJOK tidak ditemukan.");
  revalidatePath("/");
  return { ok: true };
}

export async function deletePjokTeacher(_prev?: ActionState, form?: FormData): Promise<ActionState> {
  const session = await getSession();
  if (!session || session.role !== "admin") return err("Akses ditolak.");
  const db = await getDb();
  if (!db) return err("Database belum dikonfigurasi (MONGODB_URI).");
  const username = String(form?.get("username") || "").trim().toLowerCase();
  if (!username) return err("Username kosong.");
  await db.collection("users").deleteOne({ username, role: "guru_pjok" });
  revalidatePath("/");
  return { ok: true };
}

export async function deleteStudent(_prev?: ActionState, form?: FormData): Promise<ActionState> {
  const session = await getSession();
  if (!session || session.role !== "admin") return err("Akses ditolak.");
  const db = await getDb();
  if (!db) return err("Database belum dikonfigurasi (MONGODB_URI).");
  const r = await deleteStudentDb(db, String(form?.get("id") || ""));
  if (!r.ok) return err(r.error || "Gagal menghapus siswa.");
  revalidatePath("/");
  return { ok: true };
}

export async function saveAttendance(_prev?: ActionState, form?: FormData): Promise<ActionState> {
  const session = await getSession();
  if (!session || (session.role !== "admin" && session.role !== "pelatih")) return err("Akses ditolak.");
  const db = await getDb();
  if (!db) return err("Database belum dikonfigurasi (MONGODB_URI).");

  let rows: { siswaId: string; status: string }[] = [];
  try { rows = JSON.parse(String(form?.get("rows") || "[]")); } catch { return err("Data kehadiran tidak valid."); }

  const r = await saveAttendanceRowsDb(db, {
    tanggal: String(form?.get("tanggal") || "").trim(),
    ekskul: String(form?.get("ekskul") || "").trim(),
    rows,
  }, { role: session.role, coachName: session.coachName || session.name });
  if (!r.ok) return err(r.error || "Gagal menyimpan absensi.");
  revalidatePath("/");
  return { ok: true };
}

export async function saveCoachAttendance(_prev?: ActionState, form?: FormData): Promise<ActionState> {
  const session = await getSession();
  if (!session || session.role !== "pelatih") return err("Akses ditolak.");
  const db = await getDb();
  if (!db) return err("Database belum dikonfigurasi (MONGODB_URI).");
  const tanggal = String(form?.get("tanggal") || "").trim();
  const status = String(form?.get("status") || "H");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(tanggal)) return err("Tanggal tidak valid.");
  if (!["H", "I", "S", "A"].includes(status)) return err("Status tidak valid.");
  const coachName = session.coachName || session.name;
  await db.collection("coach_attendance").updateOne(
    { coachName, tanggal },
    { $set: { coachName, tanggal, status, updatedAt: new Date() }, $setOnInsert: { createdAt: new Date() } },
    { upsert: true }
  );
  revalidatePath("/");
  return { ok: true };
}

export async function saveSpp(_prev?: ActionState, form?: FormData): Promise<ActionState> {
  const session = await getSession();
  if (!session || session.role !== "admin") return err("Akses ditolak.");
  const db = await getDb();
  if (!db) return err("Database belum dikonfigurasi (MONGODB_URI).");

  const r = await saveSppDb(db, {
    id: form?.get("id"), siswaId: form?.get("siswaId"), bulan: form?.get("bulan"),
    nominal: form?.get("nominal") ?? 0, tempo: form?.get("tempo"), keterangan: form?.get("keterangan"),
  });
  if (!r.ok) return err(r.error || "Gagal menyimpan tagihan.");
  revalidatePath("/");
  return { ok: true };
}

export async function catatBayarSpp(_prev?: ActionState, form?: FormData): Promise<ActionState> {
  const session = await getSession();
  if (!session || session.role !== "admin") return err("Akses ditolak.");
  const db = await getDb();
  if (!db) return err("Database belum dikonfigurasi (MONGODB_URI).");

  const r = await catatBayarSppDb(db, {
    id: String(form?.get("id") || ""),
    jumlah: Number(form?.get("jumlah") || 0),
    metode: String(form?.get("metode") || "Tunai"),
    ref: String(form?.get("ref") || ""),
  });
  if (!r.ok) return err(r.error || "Gagal mencatat pembayaran.");
  revalidatePath("/");
  return { ok: true, message: r.message || "Pembayaran tercatat." };
}

export async function buatTagihanBulanan(_prev?: ActionState, form?: FormData): Promise<ActionState> {
  const session = await getSession();
  if (!session || session.role !== "admin") return err("Akses ditolak.");
  const db = await getDb();
  if (!db) return err("Database belum dikonfigurasi (MONGODB_URI).");

  const bulan = String(form?.get("bulan") || "").trim();
  const nominal = Number(form?.get("nominal") || 0);
  const tempo = String(form?.get("tempo") || "").trim() || (bulan ? mAdd(bulan, 1) + "-12" : "");
  if (!/^\d{4}-\d{2}$/.test(bulan) || !Number.isFinite(nominal) || nominal <= 0 || !/^\d{4}-\d{2}-\d{2}$/.test(tempo)) {
    return err("Lengkapi periode, nominal, dan jatuh tempo.");
  }

  const [students, existing] = await Promise.all([
    db.collection("students").find({ $or: [{ aktif: { $ne: false } }, { aktif: { $exists: false } }] }).toArray(),
    db.collection("spp").find({ bulan }, { projection: { siswaId: 1 } }).toArray(),
  ]);
  const have = new Set(existing.map((e) => String(e.siswaId)));
  const docs = students.filter((s) => !have.has(String(s._id))).map((s) => ({
    siswaId: String(s._id), nama: String(s.nama || ""), kelas: String(s.kelas || ""), ekskul: String(s.ekskul || ""),
    bulan, nominal, dibayar: 0, tempo, tanggalBayar: "", status: "Belum Lunas", keterangan: "", pembayaran: [], createdAt: new Date(),
  }));
  if (docs.length) await db.collection("spp").insertMany(docs);
  revalidatePath("/");
  return { ok: true, message: `${docs.length} tagihan dibuat.` };
}

export async function saveSheetSyncSettings(_prev?: ActionState, form?: FormData): Promise<ActionState> {
  const session = await getSession();
  if (!session || session.role !== "admin") return err("Akses ditolak.");
  const db = await getDb();
  if (!db) return err("Database belum dikonfigurasi (MONGODB_URI).");

  const spreadsheetId = extractSpreadsheetId(String(form?.get("spreadsheetId") || ""));
  if (!spreadsheetId) return err("URL atau ID Google Spreadsheet tidak valid.");
  const months = Math.round(Number(form?.get("sheetSyncMonths") || 3));
  if (!Number.isFinite(months) || months < 1 || months > 12) return err("Rentang bulan harus antara 1 sampai 12.");

  const sheetSyncEnabled = form?.get("sheetSyncEnabled") === "on" || form?.get("sheetSyncEnabled") === "true";
  await db.collection("settings").updateOne(
    { _id: "site" } as Record<string, unknown>,
    { $set: { spreadsheetId, sheetSyncEnabled, sheetSyncMonths: months, updatedAt: new Date() } },
    { upsert: true },
  );
  revalidatePath("/");
  return { ok: true, message: "Pengaturan sinkronisasi disimpan." };
}

export async function setupSpreadsheetNow(): Promise<ActionState> {
  const session = await getSession();
  if (!session || session.role !== "admin") return err("Akses ditolak.");
  const settings = await dbSettingsSpreadsheetId();
  if (!settings) return err("Isi URL/ID Google Spreadsheet lalu klik Simpan dulu.");
  try {
    const r = await setupSpreadsheetTabs(settings);
    return { ok: true, message: r.message };
  } catch (e) {
    return err(e instanceof Error ? e.message : String(e));
  }
}

async function dbSettingsSpreadsheetId(): Promise<string> {
  const db = await getDb();
  if (!db) return process.env.GOOGLE_SPREADSHEET_ID || "";
  const s = await db.collection("settings").findOne({ _id: "site" } as Record<string, unknown>);
  return String(s?.spreadsheetId || process.env.GOOGLE_SPREADSHEET_ID || "");
}

export async function pushInitialSheetNow(): Promise<ActionState> {
  const session = await getSession();
  if (!session || session.role !== "admin") return err("Akses ditolak.");
  const r = await pushInitialToSheets(await dbSettingsSpreadsheetId());
  if (!r.ok) return err(r.message);
  revalidatePath("/");
  return { ok: true, message: r.message };
}

export async function syncSheetsNow(): Promise<ActionState> {
  const session = await getSession();
  if (!session || session.role !== "admin") return err("Akses ditolak.");
  const r = await runSheetsSync({ source: "manual" });
  if (!r.ok) return err(r.message);
  revalidatePath("/");
  return { ok: true, message: r.message };
}

export async function deleteSpp(_prev?: ActionState, form?: FormData): Promise<ActionState> {
  const session = await getSession();
  if (!session || session.role !== "admin") return err("Akses ditolak.");
  const db = await getDb();
  if (!db) return err("Database belum dikonfigurasi (MONGODB_URI).");
  const r = await deleteSppDb(db, String(form?.get("id") || ""));
  if (!r.ok) return err(r.error || "Gagal menghapus tagihan.");
  revalidatePath("/");
  return { ok: true };
}

export async function saveSettings(_prev?: ActionState, form?: FormData): Promise<ActionState> {
  const session = await getSession();
  if (!session || session.role !== "admin") return err("Akses ditolak.");
  const db = await getDb();
  if (!db) return err("Database belum dikonfigurasi (MONGODB_URI).");
  const doc = {
    namaSekolah: String(form?.get("namaSekolah") || "").trim(),
    alamat: String(form?.get("alamat") || "").trim(),
    tahunAjaran: String(form?.get("tahunAjaran") || "").trim(),
    kepalaSekolah: String(form?.get("kepalaSekolah") || "").trim(),
    kontak: String(form?.get("kontak") || "").trim(),
    keterangan: String(form?.get("keterangan") || "").trim(),
  };
  if (!doc.namaSekolah) return err("Nama sekolah wajib diisi.");
  await db.collection("settings").updateOne({ _id: "site" } as Record<string, unknown>, { $set: { ...doc, updatedAt: new Date() } }, { upsert: true });
  revalidatePath("/");
  return { ok: true };
}

export async function saveMateri(_prev?: ActionState, form?: FormData): Promise<ActionState> {
  const session = await getSession();
  if (!session || (session.role !== "admin" && session.role !== "pelatih")) return err("Akses ditolak.");
  const db = await getDb();
  if (!db) return err("Database belum dikonfigurasi (MONGODB_URI).");

  const r = await saveMateriDb(db, {
    id: form?.get("id"), ekskul: form?.get("ekskul"), tanggal: form?.get("tanggal"),
    judul: form?.get("judul"), deskripsi: form?.get("deskripsi"),
  }, { role: session.role, coachName: session.coachName || session.name });
  if (!r.ok) return err(r.error || "Gagal menyimpan materi.");
  revalidatePath("/");
  return { ok: true };
}

export async function deleteMateri(_prev?: ActionState, form?: FormData): Promise<ActionState> {
  const session = await getSession();
  if (!session || (session.role !== "admin" && session.role !== "pelatih")) return err("Akses ditolak.");
  const db = await getDb();
  if (!db) return err("Database belum dikonfigurasi (MONGODB_URI).");
  const r = await deleteMateriDb(db, String(form?.get("id") || ""), { role: session.role, coachName: session.coachName || session.name });
  if (!r.ok) return err(r.error || "Gagal menghapus materi.");
  revalidatePath("/");
  return { ok: true };
}

export async function savePenilaian(_prev?: ActionState, form?: FormData): Promise<ActionState> {
  const session = await getSession();
  if (!session || session.role !== "pelatih") return err("Hanya pelatih bimbingan yang dapat mengisi penilaian.");
  const db = await getDb();
  if (!db) return err("Database belum dikonfigurasi (MONGODB_URI).");

  const r = await savePenilaianDb(db, {
    id: form?.get("id"), siswaId: form?.get("siswaId"), materiId: form?.get("materiId"),
    tanggal: form?.get("tanggal"), nilai: form?.get("nilai"), catatan: form?.get("catatan"),
  }, { role: "pelatih", coachName: session.coachName || session.name });
  if (!r.ok) return err(r.error || "Gagal menyimpan nilai.");
  revalidatePath("/");
  return { ok: true, message: "Nilai tersimpan." };
}

export async function deletePenilaian(_prev?: ActionState, form?: FormData): Promise<ActionState> {
  const session = await getSession();
  if (!session || session.role !== "pelatih") return err("Akses ditolak.");
  const db = await getDb();
  if (!db) return err("Database belum dikonfigurasi (MONGODB_URI).");
  const r = await deletePenilaianDb(db, String(form?.get("id") || ""), { role: "pelatih", coachName: session.coachName || session.name });
  if (!r.ok) return err(r.error || "Gagal menghapus penilaian.");
  revalidatePath("/");
  return { ok: true };
}
