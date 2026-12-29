import assert from "node:assert/strict";
import { coachCabor, docToMateri, docToPenilaian } from "../src/lib/data.ts";

const jadwal = [
  { pelatih: "Pak Budi", ekskul: "Sepak Bola" },
  { pelatih: "Bu Sari", ekskul: "Renang" },
];
const students = [
  { pelatih: "Pak Budi", ekskul: "Sepak Bola" },
  { pelatih: "Pak Budi", ekskul: "Futsal" },
  { pelatih: "Bu Sari", ekskul: "Karate" },
];
const ekskulPelatih = { Renang: "Pak Budi", OSN: "Bu Sari", Tari: "" };

// cabor diampu = gabungan jadwal + siswa bimbingan + PIC, unik & terurut
assert.deepEqual(coachCabor("Pak Budi", jadwal, students, ekskulPelatih), ["Futsal", "Renang", "Sepak Bola"]);
assert.deepEqual(coachCabor("Bu Sari", jadwal, students, ekskulPelatih), ["Karate", "OSN", "Renang"]);
assert.deepEqual(coachCabor("", jadwal, students, ekskulPelatih), []);
assert.deepEqual(coachCabor("Pelatih Baru", jadwal, students, ekskulPelatih), []);

// konversi materi & penilaian dari dokumen MongoDB
const m = docToMateri({ _id: 7, ekskul: "Sepak Bola", tanggal: "2026-12-10", judul: "Passing", deskripsi: "Dasar", pelatih: "Pak Budi" });
assert.deepEqual(m, { _id: "7", ekskul: "Sepak Bola", tanggal: "2026-12-10", judul: "Passing", deskripsi: "Dasar", pelatih: "Pak Budi" });

const n = docToPenilaian({ _id: 3, siswaId: 11, nama: "Budi", kelas: "4A", ekskul: "Sepak Bola", materiId: 7, judul: "Passing", tanggal: "2026-12-10", nilai: 87.6, catatan: "Bagus", pelatih: "Pak Budi" });
assert.equal(n._id, "3");
assert.equal(n.siswaId, "11");
assert.equal(n.materiId, "7");
assert.equal(n.nilai, 88);
assert.equal(docToPenilaian({ nilai: -10 }).nilai, 0);
assert.equal(docToPenilaian({ nilai: 120 }).nilai, 100);
assert.equal(docToPenilaian({}).nilai, 0);

console.log("check-materi-nilai: all assertions passed");
