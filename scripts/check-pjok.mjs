import assert from "node:assert/strict";
import { ROLE_VIEWS, canView, scopePjokStudents } from "../src/lib/permissions.ts";
import { PJOK_KELAS, PJOK_LINGKUP, PJOK_NILAI_COLS, kelasTingkat, pjokAkhir, docToPjokKeaktifan, docToPjokNilai } from "../src/lib/data.ts";
import { savePjokAbsensiRowsDb, savePjokKeaktifanDb } from "../src/lib/pjokOps.ts";

// Hak akses role Guru PJOK: hanya modul PJOK, tidak ada menu/role/admin/system
assert.deepEqual(ROLE_VIEWS.guru_pjok, ["home", "pjok-absensi", "pjok-penilaian", "pjok-keaktifan", "pjok-materi", "pjok-administrasi", "pjok-prestasi"]);
for (const forbidden of ["siswa", "pelatih", "spp", "pengaturan", "spreadsheet", "guru-pjok", "raport", "sertifikat", "absensi", "materi", "penilaian", "pjok-raport"]) {
  assert.equal(canView("guru_pjok", forbidden), false, `guru_pjok tidak boleh mengakses ${forbidden}`);
}
for (const allowed of ["absensi", "siswa", "pengaturan", "spreadsheet", "guru-pjok", "pjok-absensi"]) {
  assert.equal(canView("admin", allowed), true, `admin tetap boleh mengakses ${allowed}`);
}
assert.equal(canView("pelatih", "pengaturan"), false);
assert.equal(canView("murid", "absensi"), false);

// Scope siswa PJOK: aktif saja, kelas 1–6, terlepas dari ekskul
const students = [
  { _id: "1", nama: "A", kelas: "1A", aktif: true },
  { _id: "2", nama: "B", kelas: "6B", aktif: true },
  { _id: "3", nama: "C", kelas: "3A", aktif: false },
  { _id: "4", nama: "D", kelas: "7A", aktif: true },
  { _id: "5", nama: "E", kelas: "2", aktif: undefined }, // data lama dianggap aktif
];
assert.deepEqual(scopePjokStudents(students).map((s) => s._id), ["1", "2", "5"]);
assert.equal(kelasTingkat("4B"), "4");
assert.equal(kelasTingkat(""), "");

// Nilai akhir = rata-rata komponen terisi; poin keaktifan maksimal 1
assert.equal(pjokAkhir({ praktik: 80, ulangan: null, tugas: 90, pts: 70, pas: 100 }), 85);
assert.equal(pjokAkhir({ praktik: null, ulangan: null, tugas: null, pts: null, pas: null }), 0);
assert.equal(docToPjokNilai({ _id: "n", praktik: 120, ulangan: -5, tugas: "88.4" }).praktik, 100);
assert.equal(docToPjokKeaktifan({ poin: 5 }).poin, 1);

// Operasi DB menolak siswa nonaktif & memaksa poin 1
const calls = { upsert: [], insert: [] };
const db = {
  collection(name) {
    return {
      async findOne({ _id }) { return students.find((s) => String(s._id) === String(_id)) || null; },
      async updateOne(filter, { $set }) { calls.upsert.push({ name, filter, doc: $set }); return { matchedCount: 1 }; },
      async insertOne(doc) { calls.insert.push({ name, doc }); },
    };
  },
};
const r = await savePjokAbsensiRowsDb(db, [
  { siswaId: "1", tanggal: "2026-12-31", status: "H" },
  { siswaId: "3", tanggal: "2026-12-31", status: "A" },
]);
assert.equal(r.ok, true);
assert.equal(calls.upsert.length, 1);
assert.equal(calls.upsert[0].doc.nama, "A");
await savePjokKeaktifanDb(db, { siswaId: "2", tanggal: "2026-12-31", lingkup: "Luar Kelas", aktivitas: "Lomba" });
assert.equal(calls.insert[0].doc.poin, 1);
const denied = await savePjokKeaktifanDb(db, { siswaId: "3", tanggal: "2026-12-31", lingkup: "Dalam Kelas", aktivitas: "X" });
assert.equal(denied.ok, undefined);
assert.equal(calls.insert.length, 1);
assert.deepEqual(await import("../src/lib/pjokOps.ts").then((m) => [m.PJOK_KELAS, m.PJOK_LINGKUP, m.PJOK_NILAI_COLS]), [PJOK_KELAS, PJOK_LINGKUP, PJOK_NILAI_COLS]);
