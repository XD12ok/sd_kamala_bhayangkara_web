import assert from "node:assert/strict";
import {
  TAB_SPECS, TAB_ORDER, colNames, parseTanggal, parseBulan, parseUang, parseStatusAbsensi, parseBoolTrue, lastMonths, mergeColumns,
} from "../src/lib/sheetsSchema.ts";

// 1. Struktur 6 tab & kolom wajib
assert.deepEqual(TAB_ORDER, ["Siswa", "Jadwal", "Materi", "Absensi", "Penilaian", "SPP"]);
assert.equal(TAB_SPECS.Siswa.collection, "students");
assert.equal(TAB_SPECS.Absensi.collection, "attendance");
assert.equal(TAB_SPECS.Penilaian.collection, "penilaian");
for (const t of TAB_ORDER) {
  const cols = colNames(t);
  assert.ok(cols.includes("_id"), `${t} punya _id`);
  assert.ok(cols.includes("hapus"), `${t} punya hapus`);
  assert.ok(cols.includes("Status Sync"), `${t} punya Status Sync`);
  assert.equal(new Set(cols).size, cols.length, `${t} tidak ada nama kolom duplikat`);
}

// 2. Parser tanggal: ISO, DD/MM/YYYY, DD-MM-YYYY, serial Sheets
assert.equal(parseTanggal("2026-12-05"), "2026-12-05");
assert.equal(parseTanggal("05/12/2026"), "2026-12-05");
assert.equal(parseTanggal("05-12-2026"), "2026-12-05");
assert.equal(parseTanggal("5/1/2026"), "2026-01-05");
assert.equal(parseTanggal(46361), "2026-12-05"); // serial Excel/Sheets: 1899-12-30 + 46361 hari
assert.equal(parseTanggal("2026-02-30"), ""); // tanggal tidak valid
assert.equal(parseTanggal("31/12/2025"), "2025-12-31");
assert.equal(parseTanggal(""), "");
assert.equal(parseTanggal("bukan tanggal"), "");

// 3. Parser bulan
assert.equal(parseBulan("2026-12"), "2026-12");
assert.equal(parseBulan("2026-3"), "2026-03");
assert.equal(parseBulan("12/2026"), "2026-12");
assert.equal(parseBulan("2026-12-05"), "2026-12");
assert.equal(parseBulan("2026-13"), "");

// 4. Parser uang & status absensi & boolean
assert.equal(parseUang("Rp 50.000"), 50000);
assert.equal(parseUang("50.000"), 50000);
assert.equal(parseUang(75000), 75000);
assert.equal(parseUang("abc"), NaN);
assert.equal(parseStatusAbsensi("Hadir"), "H");
assert.equal(parseStatusAbsensi("izin"), "I");
assert.equal(parseStatusAbsensi("S"), "S");
assert.equal(parseStatusAbsensi("Alpha"), "A");
assert.equal(parseStatusAbsensi("Tidak Hadir"), "A");
assert.equal(parseStatusAbsensi("X"), "");
assert.equal(parseBoolTrue("TRUE"), true);
assert.equal(parseBoolTrue("true"), true);
assert.equal(parseBoolTrue(""), false);
assert.equal(parseBoolTrue("FALSE"), false);

// 5. lastMonths
assert.deepEqual(lastMonths("2026-12-28", 3), ["2026-10", "2026-11", "2026-12"]);
assert.deepEqual(lastMonths("2026-01-15", 3), ["2025-11", "2025-12", "2026-01"]);

// 6. 3-way merge per kolom
const baseSiswa = { nama: "Budi", kelas: "4A", jk: "L", ekskul: "Sepak Bola", pelatih: "Pak Budi", hp: "0812", keterangan: "" };

// a. Hanya Sheet berubah -> ke Mongo, tidak ke Sheet
{
  const r = mergeColumns("Siswa", baseSiswa, { ...baseSiswa, nama: "Budi Santoso" }, baseSiswa);
  assert.deepEqual(r.toMongo, { nama: "Budi Santoso" });
  assert.equal(r.toSheet.nama, undefined);
  assert.equal(r.conflicts.length, 0);
}

// b. Hanya Mongo berubah -> ke Sheet, tidak ke Mongo
{
  const r = mergeColumns("Siswa", baseSiswa, baseSiswa, { ...baseSiswa, kelas: "5A" });
  assert.equal(r.toMongo.kelas, undefined);
  assert.equal(r.toSheet.kelas, "5A");
  assert.equal(r.conflicts.length, 0);
}

// c. Beda kolom berubah di dua sisi -> digabung
{
  const r = mergeColumns("Siswa", baseSiswa, { ...baseSiswa, hp: "0899" }, { ...baseSiswa, kelas: "6A" });
  assert.deepEqual(r.toMongo, { hp: "0899" });
  assert.equal(r.toSheet.kelas, "6A");
  assert.equal(r.toSheet.hp, undefined);
  assert.equal(r.conflicts.length, 0);
}

// d. Kolom sama berubah di dua sisi -> Mongo menang & konflik dicatat
{
  const r = mergeColumns("Siswa", baseSiswa, { ...baseSiswa, nama: "Dari Sheet" }, { ...baseSiswa, nama: "Dari Web" });
  assert.equal(r.toMongo.nama, undefined);
  assert.equal(r.toSheet.nama, "Dari Web");
  assert.deepEqual(r.conflicts, ["nama"]);
}

// e. Kolom read-only & newOnly selalu mengikuti Mongo
{
  const sheetAbs = { namaSiswa: "Salah Nama", tanggal: "2026-12-20", status: "S", siswaId: "s1", kelas: "9Z" };
  const mongoAbs = { namaSiswa: "Ahmad Fauzan", tanggal: "2026-12-10", status: "H", siswaId: "s1", kelas: "4A" };
  const r = mergeColumns("Absensi", mongoAbs, sheetAbs, mongoAbs);
  assert.deepEqual(r.toMongo, { status: "S" }); // hanya status yang editable pada baris lama
  assert.equal(r.toSheet.namaSiswa, "Ahmad Fauzan");
  assert.equal(r.toSheet.tanggal, "2026-12-10");
  assert.equal(r.toSheet.kelas, "4A");
  assert.equal(r.toSheet.siswaId, undefined); // sama -> tidak perlu ditulis
}

// f. bayarBaru (input) tidak pernah masuk toMongo/toSheet lewat mergeColumns (baseline tidak diputar ulang)
{
  const mongoSpp = { namaSiswa: "Ahmad", bulan: "2026-12", nominal: "50000", tempo: "2027-01-12", keterangan: "", siswaId: "s1", kelas: "4A", dibayar: "50000", sisa: "0", status: "Lunas", tanggalBayar: "2026-12-05" };
  const sheetSpp = { ...mongoSpp, bayarBaru: "50000", metodeBayar: "Tunai" };
  const r = mergeColumns("SPP", mongoSpp, sheetSpp, mongoSpp);
  assert.equal(r.toMongo.bayarBaru, undefined);
  assert.equal(r.toSheet.bayarBaru, undefined);
}

console.log("Semua tes murni sinkron Spreadsheet LULUS.");
