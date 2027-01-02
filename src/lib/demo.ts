import { EKSKUL, type Student, type Attendance, type CoachAttendance, type Spp, type Materi, type Penilaian } from "./data";

export const demoStudents: Student[] = [
  { _id: "d1", nama: "Ahmad Fauzan", kelas: "4A", jk: "L", ekskul: "Sepak Bola", pelatih: "Pak Budi", jadwal: "Sabtu, 15.00-17.00", hp: "081234567801", keterangan: "", aktif: true },
  { _id: "d2", nama: "Siti Nurhaliza", kelas: "4B", jk: "P", ekskul: "Renang", pelatih: "Bu Sari", jadwal: "Jumat, 15.00-16.30", hp: "081234567802", keterangan: "", aktif: true },
  { _id: "d3", nama: "Rizky Pratama", kelas: "5A", jk: "L", ekskul: "Karate", pelatih: "Pak Dedi", jadwal: "Rabu, 15.30-17.00", hp: "081234567803", keterangan: "", aktif: true },
  { _id: "d4", nama: "Dewi Lestari", kelas: "3B", jk: "P", ekskul: "Tari", pelatih: "Bu Rina", jadwal: "Kamis, 14.00-15.30", hp: "081234567804", keterangan: "", aktif: true },
  { _id: "d5", nama: "Bagas Saputra", kelas: "5B", jk: "L", ekskul: "OSN", pelatih: "Pak Andi", jadwal: "Selasa, 14.00-15.30", hp: "081234567805", keterangan: "", aktif: true },
  { _id: "d6", nama: "Nabila Putri", kelas: "4A", jk: "P", ekskul: "Renang", pelatih: "Bu Sari", jadwal: "Jumat, 15.00-16.30", hp: "081234567806", keterangan: "", aktif: true },
];

function iso(d: Date) { return d.toISOString().slice(0, 10); }
export function demoAttendance(month: string): Attendance[] {
  const [y, m] = month.split("-").map(Number);
  // four sample dates in the month
  const days = [3, 10, 17, 24].map((day) => iso(new Date(y, m - 1, day)));
  const statuses: Attendance["status"][] = ["H", "H", "I", "H", "H", "S"];
  const out: Attendance[] = [];
  days.forEach((tanggal, di) => {
    demoStudents.forEach((s, si) => {
      const status = si === 2 && di === 2 ? "A" : si === 5 && di === 1 ? "S" : si === 1 && di === 0 ? "I" : statuses[(si + di) % statuses.length];
      out.push({ _id: `a-${di}-${si}`, siswaId: s._id, nama: s.nama, kelas: s.kelas, ekskul: s.ekskul, tanggal, status: status as Attendance["status"] });
    });
  });
  return out;
}

export const demoCoaches = [
  { username: "pelatih", nama: "Pak Budi", ekskul: "Sepak Bola", hp: "081234567811", jadwal: "Sabtu, 15.00-17.00" },
  { username: "busari", nama: "Bu Sari", ekskul: "Renang", hp: "081234567812", jadwal: "Jumat, 15.00-16.30" },
  { username: "pakedi", nama: "Pak Dedi", ekskul: "Karate", hp: "081234567813", jadwal: "Rabu, 15.30-17.00" },
  { username: "burina", nama: "Bu Rina", ekskul: "Tari", hp: "081234567814", jadwal: "Kamis, 14.00-15.30" },
  { username: "pakandi", nama: "Pak Andi", ekskul: "OSN", hp: "081234567815", jadwal: "Selasa, 14.00-15.30" },
];

export const demoSettings = {
  namaSekolah: "SD Kemala Bhayangkara 04 AKPOL",
  alamat: "Semarang, Jawa Tengah",
  tahunAjaran: "2026/2027",
  kepalaSekolah: "Drs. H. Bambang Suryanto, M.Pd.",
  kontak: "(024) 000-0000",
  keterangan: "Program ekstrakurikuler pembinaan minat dan bakat siswa.",
  ekskul: [...EKSKUL],
  ekskulPelatih: {},
};

export function demoSpp(month: string): Spp[] {
  return demoStudents.slice(0, 4).map((s, i) => {
    const dibayar = i === 0 || i === 1 ? 50000 : i === 2 ? 20000 : 0;
    const pembayaran = dibayar > 0 ? [{ tgl: `${month}-05`, jumlah: dibayar, metode: "Tunai", ref: "" }] : [];
    return {
      _id: `spp-${month}-${i}`,
      siswaId: s._id,
      nama: s.nama,
      kelas: s.kelas,
      ekskul: s.ekskul,
      bulan: month,
      nominal: 50000,
      dibayar,
      tempo: `${month}-12`,
      tanggalBayar: dibayar > 0 ? `${month}-05` : "",
      status: dibayar >= 50000 ? "Lunas" : "Belum Lunas",
      keterangan: "",
      pembayaran,
    };
  });
}

export function demoCoachAttendance(month: string, coachName: string): CoachAttendance[] {
  const [y, m] = month.split("-").map(Number);
  const days = [3, 10, 17, 24].map((day) => iso(new Date(y, m - 1, day)));
  const pattern: Attendance["status"][] = ["H", "H", "H", "I"];
  return days.map((tanggal, i) => ({ _id: `ca-${coachName}-${i}`, coachName, tanggal, status: pattern[i % pattern.length] }));
}

export const demoMateri: Materi[] = [
  { _id: "m1", ekskul: "Sepak Bola", tanggal: "2026-12-12", judul: "Dasar passing dan kontrol bola", deskripsi: "Latihan passing jarak pendek dengan kaki bagian dalam dan kontrol bola pertama.", pelatih: "Pak Budi" },
  { _id: "m2", ekskul: "Renang", tanggal: "2026-12-11", judul: "Teknik pernapasan gaya bebas", deskripsi: "Melatih pernapasan samping saat melakukan kayuhan lengan.", pelatih: "Bu Sari" },
];

export const demoPenilaian: Penilaian[] = [
  { _id: "n1", siswaId: "d1", nama: "Ahmad Fauzan", kelas: "4A", ekskul: "Sepak Bola", materiId: "m1", judul: "Dasar passing dan kontrol bola", tanggal: "2026-12-12", nilai: 85, catatan: "Passing sudah akurat, perlu tingkatkan kontrol pertama.", pelatih: "Pak Budi" },
  { _id: "n2", siswaId: "d2", nama: "Siti Nurhaliza", kelas: "4B", ekskul: "Renang", materiId: "m2", judul: "Teknik pernapasan gaya bebas", tanggal: "2026-12-11", nilai: 80, catatan: "Pernapasan mulai teratur.", pelatih: "Bu Sari" },
];
