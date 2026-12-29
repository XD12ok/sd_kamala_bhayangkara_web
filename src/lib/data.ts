export const EKSKUL = [
  "Sepak Bola",
  "Renang",
  "Karate",
  "Tari",
  "OSN",
] as const;

export const HARI = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"] as const;

export type Role = "admin" | "pelatih" | "murid";

export type Session = {
  username: string;
  role: Role;
  name: string;
  coachName?: string; // for pelatih: matches students.pelatih
  studentIds?: string[]; // for murid: linked student record ids (can be multiple, different ekskul)
};

export type UserDoc = {
  username: string;
  passwordHash: string;
  role: Role;
  name: string;
  coachName?: string;
  studentIds?: string[];
};

export type Student = {
  _id: string;
  nama: string;
  kelas: string;
  jk: "L" | "P";
  ekskul: string;
  pelatih: string;
  jadwal: string;
  hp: string;
  keterangan: string;
};

export function docToStudent(d: Record<string, unknown>): Student {
  return {
    _id: String(d._id),
    nama: String(d.nama || ""),
    kelas: String(d.kelas || ""),
    jk: d.jk === "P" ? "P" : "L",
    ekskul: String(d.ekskul || ""),
    pelatih: String(d.pelatih || ""),
    jadwal: String(d.jadwal || ""),
    hp: String(d.hp || ""),
    keterangan: String(d.keterangan || ""),
  };
}

export type Attendance = {
  _id: string;
  siswaId: string;
  nama: string;
  kelas: string;
  ekskul: string;
  tanggal: string; // YYYY-MM-DD
  status: "H" | "I" | "S" | "A";
};

export function docToAttendance(d: Record<string, unknown>): Attendance {
  const s = String(d.status || "H");
  return {
    _id: String(d._id),
    siswaId: String(d.siswaId || ""),
    nama: String(d.nama || ""),
    kelas: String(d.kelas || ""),
    ekskul: String(d.ekskul || ""),
    tanggal: String(d.tanggal || ""),
    status: (["H", "I", "S", "A"].includes(s) ? s : "H") as Attendance["status"],
  };
}

export type CoachAttendance = {
  _id: string;
  coachName: string;
  tanggal: string; // YYYY-MM-DD
  status: "H" | "I" | "S" | "A";
};

export function docToCoachAttendance(d: Record<string, unknown>): CoachAttendance {
  const s = String(d.status || "H");
  return {
    _id: String(d._id),
    coachName: String(d.coachName || ""),
    tanggal: String(d.tanggal || ""),
    status: (["H", "I", "S", "A"].includes(s) ? s : "H") as CoachAttendance["status"],
  };
}

export type SppStatus = "Lunas" | "Belum Lunas";
export type SppTagihanStatus = "Lunas" | "Terlambat" | "Sebagian" | "Belum bayar";
export type SppPayment = { tgl: string; jumlah: number; metode: string; ref: string };

export type Spp = {
  _id: string;
  siswaId: string;
  nama: string;
  kelas: string;
  ekskul: string;
  bulan: string; // YYYY-MM
  nominal: number;
  dibayar: number;
  tempo: string; // YYYY-MM-DD
  tanggalBayar: string; // YYYY-MM-DD
  status: SppStatus;
  keterangan: string;
  pembayaran: SppPayment[];
};

export const BLN = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"] as const;
export const BLS = BLN.map((x) => x.slice(0, 3));

export function mAdd(m: string, n: number): string {
  const d = new Date(Number(m.slice(0, 4)), Number(m.slice(5, 7)) - 1 + n, 1);
  return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0");
}

export function fmtLocalDate(d: Date): string {
  return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
}

export function todayLocal(): string {
  return fmtLocalDate(new Date());
}

export function monthEndLocal(m: string): string {
  return fmtLocalDate(new Date(Number(m.slice(0, 4)), Number(m.slice(5, 7)), 0));
}

export function daysAgoLocal(n: number): string {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return fmtLocalDate(d);
}

export const rp = (n: number) => "Rp " + Number(n || 0).toLocaleString("id-ID");
export const pl = (p: string) => (BLN[Number(p.slice(5, 7)) - 1] || "") + " " + p.slice(0, 4);
export const fdt = (i: string) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(i)) return "-";
  const d = new Date(i + "T00:00:00");
  return d.getDate() + " " + BLS[d.getMonth()] + " " + d.getFullYear();
};

export function sppStat(t: Pick<Spp, "nominal" | "dibayar" | "tempo">, today: string): { sisa: number; st: SppTagihanStatus } {
  const sisa = Math.max(0, t.nominal - t.dibayar);
  const st: SppTagihanStatus = sisa === 0 ? "Lunas" : t.tempo < today ? "Terlambat" : t.dibayar > 0 ? "Sebagian" : "Belum bayar";
  return { sisa, st };
}

export function docToSpp(d: Record<string, unknown>): Spp {
  const nominal = Number(d.nominal || 0);
  const dibayar = Math.max(0, d.dibayar != null ? Number(d.dibayar) : d.status === "Lunas" ? nominal : 0);
  const bulan = String(d.bulan || "");
  const pembayaran: SppPayment[] = Array.isArray(d.pembayaran)
    ? d.pembayaran.map((p) => {
        const r = (p || {}) as Record<string, unknown>;
        return { tgl: String(r.tgl || ""), jumlah: Number(r.jumlah || 0), metode: String(r.metode || ""), ref: String(r.ref || "") };
      })
    : [];
  return {
    _id: String(d._id),
    siswaId: String(d.siswaId || ""),
    nama: String(d.nama || ""),
    kelas: String(d.kelas || ""),
    ekskul: String(d.ekskul || ""),
    bulan,
    nominal,
    dibayar,
    tempo: String(d.tempo || (bulan ? mAdd(bulan, 1) + "-12" : "")),
    tanggalBayar: String(d.tanggalBayar || ""),
    status: dibayar >= nominal ? "Lunas" : "Belum Lunas",
    keterangan: String(d.keterangan || ""),
    pembayaran,
  };
}

export type Jadwal = {
  _id: string;
  ekskul: string;
  pelatih: string;
  hari: string;
  jam: string;
  keterangan: string;
};

export function docToJadwal(d: Record<string, unknown>): Jadwal {
  return {
    _id: String(d._id),
    ekskul: String(d.ekskul || ""),
    pelatih: String(d.pelatih || ""),
    hari: String(d.hari || ""),
    jam: String(d.jam || ""),
    keterangan: String(d.keterangan || ""),
  };
}

export type SiteSettings = {
  namaSekolah: string;
  alamat: string;
  tahunAjaran: string;
  kepalaSekolah: string;
  kontak: string;
  keterangan: string;
  ekskul: string[];
  ekskulPelatih: Record<string, string>;
  spreadsheetId?: string;
  sheetSyncEnabled?: boolean;
  sheetSyncMonths?: number;
};

export type Materi = {
  _id: string;
  ekskul: string;
  tanggal: string; // YYYY-MM-DD
  judul: string;
  deskripsi: string;
  pelatih: string; // nama penginput materi
};

export function docToMateri(d: Record<string, unknown>): Materi {
  return {
    _id: String(d._id),
    ekskul: String(d.ekskul || ""),
    tanggal: String(d.tanggal || ""),
    judul: String(d.judul || ""),
    deskripsi: String(d.deskripsi || ""),
    pelatih: String(d.pelatih || ""),
  };
}

export type Penilaian = {
  _id: string;
  siswaId: string;
  nama: string;
  kelas: string;
  ekskul: string;
  materiId: string;
  judul: string; // snapshot judul materi saat dinilai
  tanggal: string; // YYYY-MM-DD
  nilai: number; // 0–100
  catatan: string;
  pelatih: string; // nama pelatih penilai
};

export function docToPenilaian(d: Record<string, unknown>): Penilaian {
  return {
    _id: String(d._id),
    siswaId: String(d.siswaId || ""),
    nama: String(d.nama || ""),
    kelas: String(d.kelas || ""),
    ekskul: String(d.ekskul || ""),
    materiId: String(d.materiId || ""),
    judul: String(d.judul || ""),
    tanggal: String(d.tanggal || ""),
    nilai: Math.min(100, Math.max(0, Math.round(Number(d.nilai) || 0))),
    catatan: String(d.catatan || ""),
    pelatih: String(d.pelatih || ""),
  };
}

export type Informasi = {
  _id: string;
  judul: string;
  tanggal: string; // YYYY-MM-DD
  kategori: string; // mis. "Lomba", "Umum"
  isi: string;
  link: string;
};

export function docToInformasi(d: Record<string, unknown>): Informasi {
  return {
    _id: String(d._id),
    judul: String(d.judul || ""),
    tanggal: String(d.tanggal || ""),
    kategori: String(d.kategori || "Umum"),
    isi: String(d.isi || ""),
    link: String(d.link || ""),
  };
}

// Cabor yang diampu pelatih = gabungan jadwal latihan, siswa bimbingan, dan PIC kategori ekskul.
export function coachCabor(
  coachName: string,
  jadwal: Pick<Jadwal, "pelatih" | "ekskul">[],
  students: Pick<Student, "pelatih" | "ekskul">[],
  ekskulPelatih: Record<string, string>,
): string[] {
  if (!coachName) return [];
  const out = new Set<string>();
  for (const j of jadwal) if (j.pelatih === coachName && j.ekskul) out.add(j.ekskul);
  for (const s of students) if (s.pelatih === coachName && s.ekskul) out.add(s.ekskul);
  for (const [e, p] of Object.entries(ekskulPelatih)) if (p === coachName && e) out.add(e);
  return [...out].sort((a, b) => a.localeCompare(b, "id"));
}
