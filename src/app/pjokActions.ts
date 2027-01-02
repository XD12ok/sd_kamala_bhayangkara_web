"use server";

import { revalidatePath } from "next/cache";
import { getDb } from "@/lib/mongodb";
import { getSession } from "@/lib/auth";
import { type PjokAbsensi } from "@/lib/data";
import {
  readUpload, savePjokAbsensiRowsDb, savePjokNilaiDb, savePjokKeaktifanDb, deletePjokKeaktifanDb,
  savePjokMateriDb, deletePjokMateriDb, savePjokDokumenDb, deletePjokDokumenDb,
  savePjokPrestasiDb, deletePjokPrestasiDb,
} from "@/lib/pjokOps";

export type PjokActionState = { error?: string; ok?: boolean; message?: string };
function err(msg: string): PjokActionState { return { error: msg }; }

async function guard(): Promise<ReturnType<typeof getDb> | null> {
  const session = await getSession();
  if (!session || session.role !== "guru_pjok") return null;
  return getDb();
}

async function upload(form: FormData | undefined, key: string) {
  const f = await readUpload(form, key);
  return f === "error" ? "error" : f;
}

export async function savePjokAbsensi(_prev?: PjokActionState, form?: FormData): Promise<PjokActionState> {
  const db = await guard();
  if (!db) return err("Akses ditolak.");
  let rows: PjokAbsensi[] = [];
  try { rows = JSON.parse(String(form?.get("rows") || "[]")); } catch { return err("Data absensi tidak valid."); }
  const r = await savePjokAbsensiRowsDb(db, Array.isArray(rows) ? rows : []);
  if (!r.ok) return err(r.error || "Gagal menyimpan absensi.");
  revalidatePath("/");
  return { ok: true, message: r.message };
}

export async function savePjokNilai(_prev?: PjokActionState, form?: FormData): Promise<PjokActionState> {
  const db = await guard();
  if (!db) return err("Akses ditolak.");
  const r = await savePjokNilaiDb(db, {
    siswaId: form?.get("siswaId"), bulan: form?.get("bulan"),
    praktik: form?.get("praktik"), ulangan: form?.get("ulangan"), tugas: form?.get("tugas"),
    pts: form?.get("pts"), pas: form?.get("pas"), catatan: form?.get("catatan"),
  });
  if (!r.ok) return err(r.error || "Gagal menyimpan nilai.");
  revalidatePath("/");
  return { ok: true, message: "Nilai tersimpan." };
}

export async function savePjokKeaktifan(_prev?: PjokActionState, form?: FormData): Promise<PjokActionState> {
  const db = await guard();
  if (!db) return err("Akses ditolak.");
  const r = await savePjokKeaktifanDb(db, {
    siswaId: form?.get("siswaId"), tanggal: form?.get("tanggal"),
    lingkup: form?.get("lingkup"), aktivitas: form?.get("aktivitas"),
  });
  if (!r.ok) return err(r.error || "Gagal mencatat keaktifan.");
  revalidatePath("/");
  return { ok: true, message: "Keaktifan tercatat (1 poin)." };
}

export async function deletePjokKeaktifan(_prev?: PjokActionState, form?: FormData): Promise<PjokActionState> {
  const db = await guard();
  if (!db) return err("Akses ditolak.");
  const r = await deletePjokKeaktifanDb(db, String(form?.get("id") || ""));
  if (!r.ok) return err(r.error || "Gagal menghapus.");
  revalidatePath("/");
  return { ok: true };
}

export async function savePjokMateri(_prev?: PjokActionState, form?: FormData): Promise<PjokActionState> {
  const db = await guard();
  if (!db) return err("Akses ditolak.");
  const file = await upload(form, "file");
  if (file === "error") return err("File tidak didukung atau melebihi 2 MB.");
  const r = await savePjokMateriDb(db, {
    id: form?.get("id"), judul: form?.get("judul"), kelas: form?.get("kelas"),
    tanggal: form?.get("tanggal"), deskripsi: form?.get("deskripsi"),
  }, file);
  if (!r.ok) return err(r.error || "Gagal menyimpan materi.");
  revalidatePath("/");
  return { ok: true };
}

export async function deletePjokMateri(_prev?: PjokActionState, form?: FormData): Promise<PjokActionState> {
  const db = await guard();
  if (!db) return err("Akses ditolak.");
  const r = await deletePjokMateriDb(db, String(form?.get("id") || ""));
  if (!r.ok) return err(r.error || "Gagal menghapus materi.");
  revalidatePath("/");
  return { ok: true };
}

export async function savePjokDokumen(_prev?: PjokActionState, form?: FormData): Promise<PjokActionState> {
  const db = await guard();
  if (!db) return err("Akses ditolak.");
  const file = await upload(form, "file");
  if (file === "error") return err("File tidak didukung atau melebihi 2 MB.");
  const r = await savePjokDokumenDb(db, {
    id: form?.get("id"), judul: form?.get("judul"), kategori: form?.get("kategori"), tanggal: form?.get("tanggal"),
  }, file);
  if (!r.ok) return err(r.error || "Gagal menyimpan dokumen.");
  revalidatePath("/");
  return { ok: true };
}

export async function deletePjokDokumen(_prev?: PjokActionState, form?: FormData): Promise<PjokActionState> {
  const db = await guard();
  if (!db) return err("Akses ditolak.");
  const r = await deletePjokDokumenDb(db, String(form?.get("id") || ""));
  if (!r.ok) return err(r.error || "Gagal menghapus dokumen.");
  revalidatePath("/");
  return { ok: true };
}

export async function savePjokPrestasi(_prev?: PjokActionState, form?: FormData): Promise<PjokActionState> {
  const db = await guard();
  if (!db) return err("Akses ditolak.");
  const file = await upload(form, "file");
  if (file === "error") return err("File tidak didukung atau melebihi 2 MB.");
  const r = await savePjokPrestasiDb(db, {
    id: form?.get("id"), siswaId: form?.get("siswaId"), kegiatan: form?.get("kegiatan"),
    tingkat: form?.get("tingkat"), peringkat: form?.get("peringkat"), tanggal: form?.get("tanggal"),
  }, file);
  if (!r.ok) return err(r.error || "Gagal menyimpan prestasi.");
  revalidatePath("/");
  return { ok: true };
}

export async function deletePjokPrestasi(_prev?: PjokActionState, form?: FormData): Promise<PjokActionState> {
  const db = await guard();
  if (!db) return err("Akses ditolak.");
  const r = await deletePjokPrestasiDb(db, String(form?.get("id") || ""));
  if (!r.ok) return err(r.error || "Gagal menghapus prestasi.");
  revalidatePath("/");
  return { ok: true };
}
