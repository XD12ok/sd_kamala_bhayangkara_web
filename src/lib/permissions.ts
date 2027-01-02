// Peta role -> view yang diizinkan (dipakai frontend routing & guard server page).
import type { Role, Student } from "./data";

export const ALL_VIEWS = [
  "absensi", "siswa", "jadwal", "jadwal-latihan", "pelatih", "ekskul", "perkembangan",
  "raport", "sertifikat", "spp", "pengaturan", "absen-saya", "materi", "penilaian",
  "spreadsheet", "informasi", "guru-pjok",
  "pjok-absensi", "pjok-penilaian", "pjok-keaktifan", "pjok-materi", "pjok-administrasi", "pjok-prestasi",
] as const;

export const ROLE_VIEWS: Record<Role, string[]> = {
  admin: ["home", ...ALL_VIEWS],
  pelatih: ["home", "absensi", "jadwal", "jadwal-latihan", "perkembangan", "absen-saya", "materi", "penilaian", "raport", "informasi"],
  murid: ["home", "jadwal", "jadwal-latihan", "informasi"],
  guru_pjok: ["home", "pjok-absensi", "pjok-penilaian", "pjok-keaktifan", "pjok-materi", "pjok-administrasi", "pjok-prestasi"],
};

export function canView(role: Role, view: string): boolean {
  return ROLE_VIEWS[role].includes(view);
}

export function scopePjokStudents(all: Student[]): Student[] {
  return all.filter((s) => s.aktif !== false && /^[1-6]/.test(String(s.kelas || "").trim()));
}

export const ROLE_LABEL: Record<Role, string> = {
  admin: "Administrator",
  pelatih: "Pelatih",
  murid: "Murid",
  guru_pjok: "Guru PJOK",
};
