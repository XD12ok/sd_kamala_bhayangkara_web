// Skema kolom, parser, dan 3-way merge murni untuk sinkron Google Sheets <-> MongoDB.
// File ini sengaja tanpa import agar bisa diuji langsung dengan Node (type stripping).

export type ColKind = "editable" | "newOnly" | "system" | "input";
export type ColDef = { key: string; kind: ColKind };
export type TabSpec = { collection: string; cols: ColDef[] };

const tailCols: ColDef[] = [
  { key: "_id", kind: "system" },
  { key: "Status Sync", kind: "input" },
  { key: "hapus", kind: "input" },
];

export const TAB_SPECS: Record<string, TabSpec> = {
  Siswa: {
    collection: "students",
    cols: [
      { key: "nama", kind: "editable" },
      { key: "kelas", kind: "editable" },
      { key: "jk", kind: "editable" },
      { key: "ekskul", kind: "editable" },
      { key: "pelatih", kind: "editable" },
      { key: "hp", kind: "editable" },
      { key: "keterangan", kind: "editable" },
      { key: "aktif", kind: "editable" },
      ...tailCols,
    ],
  },
  Jadwal: {
    collection: "jadwal",
    cols: [
      { key: "ekskul", kind: "editable" },
      { key: "pelatih", kind: "editable" },
      { key: "hari", kind: "editable" },
      { key: "jam", kind: "editable" },
      { key: "keterangan", kind: "editable" },
      ...tailCols,
    ],
  },
  Materi: {
    collection: "materi",
    cols: [
      { key: "ekskul", kind: "editable" },
      { key: "tanggal", kind: "editable" },
      { key: "judul", kind: "editable" },
      { key: "deskripsi", kind: "editable" },
      { key: "pelatih", kind: "editable" },
      ...tailCols,
    ],
  },
  Absensi: {
    collection: "attendance",
    cols: [
      { key: "namaSiswa", kind: "newOnly" },
      { key: "tanggal", kind: "newOnly" },
      { key: "ekskul", kind: "newOnly" },
      { key: "status", kind: "editable" },
      { key: "siswaId", kind: "system" },
      { key: "kelas", kind: "system" },
      ...tailCols,
    ],
  },
  Penilaian: {
    collection: "penilaian",
    cols: [
      { key: "namaSiswa", kind: "newOnly" },
      { key: "ekskul", kind: "newOnly" },
      { key: "materiJudul", kind: "editable" },
      { key: "tanggal", kind: "editable" },
      { key: "nilai", kind: "editable" },
      { key: "catatan", kind: "editable" },
      { key: "siswaId", kind: "system" },
      { key: "materiId", kind: "system" },
      { key: "kelas", kind: "system" },
      { key: "pelatih", kind: "system" },
      ...tailCols,
    ],
  },
  SPP: {
    collection: "spp",
    cols: [
      { key: "namaSiswa", kind: "newOnly" },
      { key: "ekskul", kind: "newOnly" },
      { key: "bulan", kind: "newOnly" },
      { key: "nominal", kind: "editable" },
      { key: "tempo", kind: "editable" },
      { key: "keterangan", kind: "editable" },
      { key: "bayarBaru", kind: "input" },
      { key: "metodeBayar", kind: "input" },
      { key: "tglBayarBaru", kind: "input" },
      { key: "siswaId", kind: "system" },
      { key: "kelas", kind: "system" },
      { key: "dibayar", kind: "system" },
      { key: "sisa", kind: "system" },
      { key: "status", kind: "system" },
      { key: "tanggalBayar", kind: "system" },
      ...tailCols,
    ],
  },
};

export const TAB_ORDER = ["Siswa", "Jadwal", "Materi", "Absensi", "Penilaian", "SPP"] as const;

export function colNames(tab: string): string[] {
  return TAB_SPECS[tab].cols.map((c) => c.key);
}

export function norm(v: unknown): string {
  return String(v ?? "").trim();
}

export function parseBoolTrue(v: unknown): boolean {
  return /^(true|1|ya|yes|hapus)$/i.test(norm(v));
}

function validYmd(y: number, m: number, d: number): string {
  if (m < 1 || m > 12 || d < 1) return "";
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) return "";
  return `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

// Menerima YYYY-MM-DD, DD/MM/YYYY, DD-MM-YYYY, atau serial tanggal bawaan Google Sheets.
export function parseTanggal(v: unknown): string {
  if (v instanceof Date) return validYmd(v.getUTCFullYear(), v.getUTCMonth() + 1, v.getUTCDate());
  const s = norm(v);
  if (!s) return "";
  if (/^\d{4,6}(\.\d+)?$/.test(s)) {
    const days = Math.round(Number(s));
    if (days < 1 || days > 100000) return "";
    return new Date(Date.UTC(1899, 11, 30) + days * 86400000).toISOString().slice(0, 10);
  }
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (m) return validYmd(Number(m[1]), Number(m[2]), Number(m[3]));
  m = s.match(/^(\d{1,2})[/\-.](\d{1,2})[/\-.](\d{4})$/);
  if (m) return validYmd(Number(m[3]), Number(m[2]), Number(m[1]));
  return "";
}

// Menerima YYYY-MM, MM/YYYY, atau tanggal apa pun (diambil bulan-tahunnya).
export function parseBulan(v: unknown): string {
  const s = norm(v);
  if (!s) return "";
  let m = s.match(/^(\d{4})-(\d{1,2})$/);
  if (m && Number(m[2]) >= 1 && Number(m[2]) <= 12) return `${m[1]}-${String(Number(m[2])).padStart(2, "0")}`;
  m = s.match(/^(\d{1,2})[/\-.](\d{4})$/);
  if (m && Number(m[1]) >= 1 && Number(m[1]) <= 12) return `${m[2]}-${String(Number(m[1])).padStart(2, "0")}`;
  const d = parseTanggal(s);
  return d ? d.slice(0, 7) : "";
}

// Nominal rupiah bulat: "Rp 50.000", "50.000", "50000" -> 50000.
export function parseUang(v: unknown): number {
  if (typeof v === "number") return Number.isFinite(v) ? Math.round(v) : NaN;
  const s = norm(v).replace(/[^\d-]/g, "");
  if (!s || s === "-" || !/^-?\d+$/.test(s)) return NaN;
  return Number(s);
}

export function parseStatusAbsensi(v: unknown): "" | "H" | "I" | "S" | "A" {
  const s = norm(v).toLowerCase();
  if (["h", "hadir"].includes(s)) return "H";
  if (["i", "izin"].includes(s)) return "I";
  if (["s", "sakit"].includes(s)) return "S";
  if (["a", "alpha", "alpa", "tidak hadir"].includes(s)) return "A";
  return "";
}

export function lastMonths(todayYMD: string, count: number): string[] {
  const n = Math.max(1, Math.min(24, Math.round(count) || 3));
  const y = Number(todayYMD.slice(0, 4));
  const m = Number(todayYMD.slice(5, 7));
  const out: string[] = [];
  for (let i = n - 1; i >= 0; i--) {
    const d = new Date(Date.UTC(y, m - 1 - i, 1));
    out.push(`${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`);
  }
  return out;
}

export type MergeResult = {
  toMongo: Record<string, string>;
  toSheet: Record<string, string>;
  conflicts: string[];
};

// 3-way merge per kolom terhadap snapshot terakhir (base).
// - Hanya Sheet berubah -> diterapkan ke Mongo (toMongo).
// - Hanya Mongo berubah -> ditulis ke Sheet (toSheet).
// - Dua-duanya berubah di sel yang sama -> Mongo menang, sel Sheet diperbarui & konflik dicatat.
export function mergeColumns(
  tabName: string,
  base: Record<string, string> | undefined,
  sheet: Record<string, string>,
  mongo: Record<string, string>,
): MergeResult {
  const toMongo: Record<string, string> = {};
  const toSheet: Record<string, string> = {};
  const conflicts: string[] = [];

  for (const col of TAB_SPECS[tabName].cols) {
    if (col.kind === "editable") {
      const s = norm(sheet[col.key]);
      const m = norm(mongo[col.key]);
      const b = base ? norm(base[col.key]) : m;
      const sheetChanged = s !== b;
      const mongoChanged = m !== b;
      if (sheetChanged && !mongoChanged) {
        toMongo[col.key] = s;
      } else if (!sheetChanged && mongoChanged) {
        toSheet[col.key] = mongo[col.key];
      } else if (sheetChanged && mongoChanged && s !== m) {
        toSheet[col.key] = mongo[col.key];
        conflicts.push(col.key);
      }
    } else if (col.kind === "newOnly" || col.kind === "system") {
      const m = String(mongo[col.key] ?? "");
      if (String(sheet[col.key] ?? "") !== m) toSheet[col.key] = m;
    }
  }
  return { toMongo, toSheet, conflicts };
}
