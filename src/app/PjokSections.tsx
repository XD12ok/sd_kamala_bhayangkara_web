"use client";

import { useActionState, useState, type ReactNode } from "react";
import {
  Award, ClipboardList, Download, Eye, FileText, Plus, Printer, Sparkles, UserCheck, Users, X,
} from "lucide-react";
import {
  PJOK_KELAS, PJOK_LINGKUP, PJOK_NILAI_COLS, fdt, pl, todayLocal,
  type Student, type FileDoc, type PjokAbsensi, type PjokNilai,
  type PjokMateri, type PjokDokumen, type PjokPrestasi,
} from "@/lib/data";
import type { PjokData, PjokTeacher } from "@/lib/store";
import {
  savePjokAbsensi, savePjokNilai, savePjokKeaktifan, deletePjokKeaktifan,
  savePjokMateri, deletePjokMateri, savePjokDokumen, deletePjokDokumen,
  savePjokPrestasi, deletePjokPrestasi, type PjokActionState,
} from "./pjokActions";
import {
  savePjokTeacher, deletePjokTeacher, type ActionState,
} from "./actions";
import { DeleteForm, Field, MiniStat, SectionHead, StatusSelect, btn, inp, predikat } from "./Sections";

const th = "px-3 py-2";
const td = "px-3 py-2";
const tableHead = "border-b border-[var(--card-border)] bg-[var(--card-soft)] text-xs uppercase tracking-wide text-[var(--card-muted)]";
const card = "rounded-2xl border border-[var(--card-border)] bg-[var(--card)] p-5 shadow-sm";
const pill = (active: boolean) => `press rounded-full px-3 py-1.5 text-sm font-medium ${active ? "bg-orange-500/100 text-white shadow-[0_6px_14px_-6px_rgba(249,115,22,0.7)]" : "bg-[var(--card-soft)] text-[var(--card-muted)] hover:bg-[var(--shell-hover)]"}`;

function kelasOptions(students: Student[]) {
  return [...new Set(students.map((s) => s.kelas).filter(Boolean))].sort((a, b) => a.localeCompare(b, "id", { numeric: true }));
}

function Modal({ title, subtitle, onClose, children }: { title: string; subtitle?: string; onClose: () => void; children: ReactNode }) {
  return (
    <div className="no-print fixed inset-0 z-[60] flex items-center justify-center bg-black/40 p-4" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <section className="anim-fade-up max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-[var(--card-border)] bg-[var(--card)] p-5 shadow-xl">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-[var(--card-fg)]">{title}</h2>
            {subtitle ? <p className="mt-1 text-xs text-[var(--card-muted)]">{subtitle}</p> : null}
          </div>
          <button type="button" onClick={onClose} className="press rounded-lg p-1.5 text-[var(--card-muted)] hover:bg-[var(--card-soft)]" aria-label="Tutup"><X className="h-5 w-5" /></button>
        </div>
        {children}
      </section>
    </div>
  );
}

function fileBlob(file: FileDoc) {
  const bin = atob(file.data);
  const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
  return new Blob([bytes], { type: file.mime || "application/octet-stream" });
}

function FileCell({ file, label }: { file?: FileDoc; label?: string }) {
  if (!file) return <span className="text-[var(--card-muted)]">-</span>;
  const open = () => {
    const url = URL.createObjectURL(fileBlob(file));
    window.open(url, "_blank", "noopener,noreferrer");
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  };
  const download = () => {
    const url = URL.createObjectURL(fileBlob(file));
    const a = document.createElement("a");
    a.href = url;
    a.download = file.name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  };
  return (
    <div className="flex flex-wrap items-center gap-2">
      <button type="button" onClick={download} className="press inline-flex items-center gap-1 font-medium text-orange-500 hover:underline" title={`Unduh ${file.name}`}>
        <Download className="h-3.5 w-3.5" />{label || "Unduh"}
      </button>
      <button type="button" onClick={open} className="press inline-flex items-center gap-1 text-[var(--card-muted)] hover:text-[var(--card-fg)]" title={`Lihat ${file.name}`}>
        <Eye className="h-3.5 w-3.5" />Lihat
      </button>
    </div>
  );
}

function FileField({ editingFile }: { editingFile?: FileDoc }) {
  return (
    <Field label="File pendukung (opsional, maks. 2 MB)">
      <input type="file" name="file" className={inp} accept=".pdf,.png,.jpg,.jpeg,.webp,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.zip" />
      {editingFile ? <span className="mt-1 block text-xs text-[var(--card-muted)]">File saat ini: {editingFile.name} — kosongkan untuk tetap memakainya</span> : null}
    </Field>
  );
}

function KelasTabs({ value, onChange, options }: { value: string; onChange: (k: string) => void; options?: string[] }) {
  const list = options ?? [...PJOK_KELAS];
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="mr-1 text-sm font-medium text-[var(--card-muted)]">Kelas:</span>
      {["", ...list].map((k) => (
        <button key={k || "all"} type="button" onClick={() => onChange(k)} className={pill(value === k)}>{k || "Semua"}</button>
      ))}
    </div>
  );
}

// ---------- Dashboard PJOK ----------
export function PjokDashboard({
  students, data, month, monthLabel,
}: { students: Student[]; data: PjokData; month: string; monthLabel: string }) {
  const absBulan = data.absensi.filter((a) => a.tanggal.startsWith(month));
  const hadir = absBulan.filter((a) => a.status === "H").length;
  const persen = absBulan.length ? Math.round((hadir / absBulan.length) * 100) : 0;
  const nilaiBulan = data.nilai.filter((n) => n.bulan === month);
  const rata = nilaiBulan.length ? Math.round(nilaiBulan.reduce((s, n) => s + n.akhir, 0) / nilaiBulan.length) : 0;
  const poinBulan = data.keaktifan.filter((k) => k.tanggal.startsWith(month)).reduce((s, k) => s + k.poin, 0);
  const kelasList = [...new Set(students.map((s) => s.kelas).filter(Boolean))].sort((a, b) => a.localeCompare(b, "id", { numeric: true }));
  const perKelas = kelasList.map((k) => {
    const rows = absBulan.filter((a) => a.kelas === k || (a.kelas.length <= 2 && k.startsWith(a.kelas)));
    const h = rows.filter((a) => a.status === "H").length;
    return { k, total: rows.length, persen: rows.length ? Math.round((h / rows.length) * 100) : 0 };
  });

  return (
    <>
      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-3xl font-bold text-[var(--card-fg)]">Dashboard PJOK</h1>
          <p className="mt-1 text-sm text-[var(--card-muted)]">Ringkasan mata pelajaran PJOK — {monthLabel}</p>
        </div>
        <button onClick={() => window.print()} className="press inline-flex items-center gap-2 rounded-lg bg-orange-500 px-4 py-2 text-sm font-medium text-white hover:bg-orange-600"><Printer className="h-4 w-4" />Cetak</button>
      </div>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <MiniStat label="Siswa Aktif (Kelas 1–6)" value={String(students.length)} note="Terdaftar di kelas 1–6" icon={Users} />
        <MiniStat label="Kehadiran Bulan Ini" value={absBulan.length ? `${persen}%` : "—"} note={absBulan.length ? `${hadir} hadir dari ${absBulan.length} catatan` : "Belum ada absensi"} icon={UserCheck} />
        <MiniStat label="Rata-rata Nilai Akhir" value={nilaiBulan.length ? String(rata) : "—"} note={nilaiBulan.length ? `Dari ${nilaiBulan.length} siswa dinilai` : "Belum ada penilaian"} icon={Award} />
        <MiniStat label="Poin Keaktifan" value={String(poinBulan)} note={`Total poin ${monthLabel}`} icon={Sparkles} />
        <MiniStat label="Siswa Berprestasi" value={String(data.prestasi.length)} note={`${new Set(data.prestasi.map((p) => p.siswaId)).size} siswa tercatat`} icon={ClipboardList} />
        <MiniStat label="Materi PJOK" value={String(data.materi.length)} note={`${data.dokumen.length} dokumen administrasi`} icon={FileText} />
      </div>
      <section className={`${card} anim-fade-up mt-6`}>
        <h2 className="text-base font-semibold text-[var(--card-fg)]">Statistik Absensi per Kelas</h2>
        <p className="mt-1 text-xs text-[var(--card-muted)]">Persentase kehadiran bulan {monthLabel}</p>
        <div className="mt-5 space-y-3">
          {perKelas.map((r) => (
            <div key={r.k} className="flex items-center gap-3">
              <span className="w-10 shrink-0 text-sm font-medium text-[var(--card-fg)]">Kelas {r.k}</span>
              <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-[var(--card-soft)] ring-1 ring-[var(--card-border)]">
                <div className="h-full rounded-full bg-orange-500" style={{ width: `${r.persen}%` }} />
              </div>
              <span className="w-28 shrink-0 text-right text-xs text-[var(--card-muted)]">{r.total} catatan · {r.persen}%</span>
            </div>
          ))}
        </div>
      </section>
    </>
  );
}

// ---------- Absensi PJOK ----------
export function PjokAbsensiSection({
  students, data, tanggal, month, onChangeTanggal, onChangeMonth,
}: { students: Student[]; data: PjokData; tanggal: string; month: string; onChangeTanggal: (t: string) => void; onChangeMonth: (m: string) => void }) {
  const [kelas, setKelas] = useState("");
  const [mode, setMode] = useState<"input" | "laporan">("input");
  const [search, setSearch] = useState("");
  const [vals, setVals] = useState<Record<string, PjokAbsensi["status"]>>({});
  const [state, action, pending] = useActionState(async (prev: PjokActionState | undefined, form: FormData) => {
    const r = await savePjokAbsensi(prev, form);
    return r;
  }, undefined);

  const kelasOpts = kelasOptions(students);
  const allKelas = students.filter((s) => !kelas || s.kelas === kelas);
  const list = allKelas.filter((s) => !search || s.nama.toLowerCase().includes(search.toLowerCase()));
  const attMap = new Map<string, PjokAbsensi["status"]>();
  for (const a of data.absensi) if (a.tanggal === tanggal) attMap.set(a.siswaId, a.status);
  const rows = allKelas.map((s) => ({ siswaId: s._id, nama: s.nama, kelas: s.kelas, tanggal, status: vals[s._id] || attMap.get(s._id) || "H" }));
  const hadir = rows.filter((r) => r.status === "H").length;

  const monthRows = allKelas.map((s) => {
    const mine = data.absensi.filter((a) => a.siswaId === s._id && a.tanggal.startsWith(month));
    const H = mine.filter((a) => a.status === "H").length;
    const I = mine.filter((a) => a.status === "I").length;
    const S = mine.filter((a) => a.status === "S").length;
    const A = mine.filter((a) => a.status === "A").length;
    const total = H + I + S + A;
    return { s, H, I, S, A, total, persen: total ? Math.round((H / total) * 100) : 0 };
  });
  const monthList = monthRows.filter((r) => !search || r.s.nama.toLowerCase().includes(search.toLowerCase()));

  return (
    <>
      <div className="mb-6 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-[var(--card-fg)]">Absen Murid PJOK</h1>
          <p className="text-sm text-[var(--card-muted)]">Kelola kehadiran murid kelas 1–6 dan laporan bulanan</p>
        </div>
      </div>

      <div className="no-print mb-5 rounded-2xl border border-[var(--card-border)] bg-[var(--card)] p-4 shadow-sm">
        <div className="mb-3 flex flex-wrap gap-2">
          {([["input", "Input Absensi"], ["laporan", "Laporan Bulanan"]] as const).map(([v, l]) => (
            <button key={v} type="button" onClick={() => setMode(v)} className={pill(mode === v)}>{l}</button>
          ))}
        </div>
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="Kelas">
            <select value={kelas} onChange={(e) => { setKelas(e.target.value); setVals({}); }} className={inp}>
              <option value="">Semua kelas</option>
              {kelasOpts.map((k) => <option key={k} value={k}>{k}</option>)}
            </select>
          </Field>
          {mode === "input" ? (
            <Field label="Tanggal"><input type="date" value={tanggal} onChange={(e) => { if (/^\d{4}-\d{2}-\d{2}$/.test(e.target.value)) { setVals({}); onChangeTanggal(e.target.value); } }} className={inp} /></Field>
          ) : (
            <Field label="Bulan laporan"><input type="month" value={month} onChange={(e) => { if (/^\d{4}-\d{2}$/.test(e.target.value)) onChangeMonth(e.target.value); }} className={inp} /></Field>
          )}
          <Field label="Cari murid"><input type="text" placeholder="Nama murid..." value={search} onChange={(e) => setSearch(e.target.value)} className={inp} /></Field>
        </div>
      </div>

      {mode === "input" ? (
        <form action={action} className="anim-fade-up rounded-2xl border border-[var(--card-border)] bg-[var(--card)] p-5 shadow-sm">
          <input type="hidden" name="tanggal" value={tanggal} />
          <input type="hidden" name="rows" value={JSON.stringify(rows)} />
          <h2 className="mb-3 text-base font-semibold text-[var(--card-fg)]">Daftar Kehadiran</h2>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[520px] text-left text-sm">
              <thead className={tableHead}><tr>
                {["No", "Nama", "Kelas", "Status"].map((h) => <th key={h} className={th}>{h}</th>)}
              </tr></thead>
              <tbody className="divide-y divide-[var(--card-border)]">
                {list.length === 0 ? <tr><td colSpan={4} className={td + " py-10 text-center text-[var(--card-muted)]"}>Murid tidak ditemukan.</td></tr> : list.map((s, i) => {
                  const st = vals[s._id] || attMap.get(s._id) || "H";
                  return (
                    <tr key={s._id} className="hover:bg-[var(--card-soft)]">
                      <td className={td + " text-[var(--card-muted)]"}>{i + 1}</td>
                      <td className={td + " font-medium text-[var(--card-fg)]"}>{s.nama}</td>
                      <td className={td}>{s.kelas}</td>
                      <td className={td}><StatusSelect value={st} label={`Status ${s.nama}`} onChange={(k) => setVals((v) => ({ ...v, [s._id]: k as PjokAbsensi["status"] }))} /></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className="mt-3 text-xs text-[var(--card-muted)]">Total murid: {rows.length} · Hadir: {hadir}</p>
          {state?.error ? <p className="mt-3 text-sm text-red-600">{state.error}</p> : null}
          {state?.ok ? <p className="mt-3 text-sm text-orange-500">{state.message}</p> : null}
          <button type="submit" disabled={pending || !rows.length} className={`${btn} mt-4 w-full sm:w-auto`}>{pending ? "Menyimpan..." : "Simpan Absensi"}</button>
        </form>
      ) : (
        <section className="anim-fade-up rounded-2xl border border-[var(--card-border)] bg-[var(--card)] p-5 shadow-sm">
          <h2 className="mb-3 text-base font-semibold text-[var(--card-fg)]">Rekap Bulanan</h2>
          <p className="mb-3 text-xs text-[var(--card-muted)]">{pl(month)} · {monthRows.length} siswa</p>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead className={tableHead}><tr>
                {["No", "Nama", "Kelas", "H", "I", "S", "A", "Total", "% Hadir"].map((h) => <th key={h} className={th}>{h}</th>)}
              </tr></thead>
              <tbody className="divide-y divide-[var(--card-border)]">
                {monthList.length === 0 ? <tr><td colSpan={9} className={td + " py-10 text-center text-[var(--card-muted)]"}>Murid tidak ditemukan.</td></tr> : monthList.map((r, i) => (
                  <tr key={r.s._id} className="hover:bg-[var(--card-soft)]">
                    <td className={td + " text-[var(--card-muted)]"}>{i + 1}</td>
                    <td className={td + " font-medium text-[var(--card-fg)]"}>{r.s.nama}</td>
                    <td className={td}>{r.s.kelas}</td>
                    <td className={td}>{r.H}</td><td className={td}>{r.I}</td><td className={td}>{r.S}</td><td className={td}>{r.A}</td>
                    <td className={td}>{r.total}</td><td className={td}>{r.persen}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-3 text-xs text-[var(--card-muted)]">Keterangan: H = Hadir, I = Izin, S = Sakit, A = Alpha.</p>
        </section>
      )}
    </>
  );
}

// ---------- Penilaian PJOK ----------
export function PjokPenilaianSection({ students, data, month, onChangeMonth }: { students: Student[]; data: PjokData; month: string; onChangeMonth: (m: string) => void }) {
  const [kelas, setKelas] = useState("");
  const [search, setSearch] = useState("");
  const [editing, setEditing] = useState<Student | null>(null);
  const [state, action, pending] = useActionState(async (prev: PjokActionState | undefined, form: FormData) => {
    const r = await savePjokNilai(prev, form);
    if (r?.ok) setEditing(null);
    return r;
  }, undefined);
  const kelasOpts = kelasOptions(students);
  const roster = students.filter((s) => (!kelas || s.kelas === kelas) && (!search || s.nama.toLowerCase().includes(search.toLowerCase())));
  const nilaiMap = new Map(data.nilai.filter((n) => n.bulan === month).map((n) => [n.siswaId, n]));
  const nilaiList = roster.map((s) => nilaiMap.get(s._id)).filter((n): n is PjokNilai => !!n && n.akhir > 0);
  const avgAll = nilaiList.length ? Math.round(nilaiList.reduce((a, b) => a + b.akhir, 0) / nilaiList.length) : null;

  return (
    <>
      <div className="mb-6 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-[var(--card-fg)]">Penilaian Murid PJOK</h1>
          <p className="text-sm text-[var(--card-muted)]">Nilai praktik, ulangan, tugas, PTS, PAS dan rekap nilai — {pl(month)}</p>
        </div>
        <div className="no-print flex flex-wrap items-center gap-2">
          <button type="button" onClick={() => window.print()} className="press rounded-lg bg-[var(--card-soft)] px-4 py-2 text-sm font-medium text-[var(--card-fg)] ring-1 ring-[var(--card-border)] hover:bg-[var(--shell-hover)]">Cetak</button>
        </div>
      </div>

      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <MiniStat label="Rata-rata Nilai Akhir" value={avgAll !== null ? String(avgAll) : "-"} note={avgAll !== null ? predikat(avgAll) : "Belum ada nilai"} icon={Award} />
        <MiniStat label="Murid Ternilai" value={`${nilaiList.length}/${roster.length}`} note="Murid yang sudah punya nilai" icon={Users} />
        <MiniStat label="Predikat Baik+" value={String(nilaiList.filter((n) => n.akhir >= 80).length)} note="Nilai akhir ≥ 80" icon={UserCheck} />
      </div>

      <div className="no-print mb-5 rounded-2xl border border-[var(--card-border)] bg-[var(--card)] p-4 shadow-sm">
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="Kelas">
            <select value={kelas} onChange={(e) => setKelas(e.target.value)} className={inp}>
              <option value="">Semua kelas</option>
              {kelasOpts.map((k) => <option key={k} value={k}>{k}</option>)}
            </select>
          </Field>
          <Field label="Periode penilaian"><input type="month" value={month} onChange={(e) => { if (/^\d{4}-\d{2}$/.test(e.target.value)) onChangeMonth(e.target.value); }} className={inp} /></Field>
          <Field label="Cari murid"><input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Nama murid..." className={inp} /></Field>
        </div>
      </div>

      <section className="anim-fade-up rounded-2xl border border-[var(--card-border)] bg-[var(--card)] p-5 shadow-sm">
        <h2 className="mb-3 text-base font-semibold text-[var(--card-fg)]">Rekap Nilai per Murid</h2>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[900px] text-left text-sm">
            <thead className={tableHead}><tr>
              {["No", "Nama Murid", "Kelas", "Praktik", "Ulangan", "Tugas", "PTS", "PAS", "Nilai Akhir", "Predikat", "Aksi"].map((h) => <th key={h} className={`${th} ${h === "Aksi" ? "no-print" : ""}`}>{h}</th>)}
            </tr></thead>
            <tbody className="divide-y divide-[var(--card-border)]">
              {roster.length === 0 ? <tr><td colSpan={11} className={td + " py-10 text-center text-[var(--card-muted)]"}>Murid tidak ditemukan pada filter ini.</td></tr> : roster.map((s, i) => {
                const n = nilaiMap.get(s._id);
                const akhir = n && n.akhir > 0 ? n.akhir : null;
                return (
                  <tr key={s._id} className="hover:bg-[var(--card-soft)]">
                    <td className={td + " text-[var(--card-muted)]"}>{i + 1}</td>
                    <td className={td + " font-medium text-[var(--card-fg)]"}>{s.nama}</td>
                    <td className={td}>{s.kelas}</td>
                    {PJOK_NILAI_COLS.map((k) => <td key={k} className={td}>{n?.[k] ?? "-"}</td>)}
                    <td className={td + " font-semibold text-orange-500"}>{akhir ?? "-"}</td>
                    <td className={td + " text-xs text-[var(--card-muted)]"}>{akhir !== null ? predikat(akhir) : "Belum dinilai"}</td>
                    <td className={td + " no-print"}>
                      <button type="button" onClick={() => setEditing(s)} className="press rounded-lg bg-orange-500/10 px-3 py-1 text-xs font-medium text-orange-500 hover:bg-orange-500 hover:text-white">{n ? "Ubah" : "Nilai"}</button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="mt-4 text-xs text-[var(--card-muted)]">Nilai akhir = rata-rata komponen yang diisi · Skala 0–100 · Predikat: ≥90 Sangat Baik, ≥80 Baik, ≥70 Cukup, &lt;70 Perlu Perhatian.</p>
      </section>
      {editing ? (
        <Modal title={`Nilai PJOK — ${editing.nama}`} subtitle={`${editing.kelas} · ${pl(month)} · nilai akhir = rata-rata komponen yang diisi`} onClose={() => setEditing(null)}>
          <form action={action} className="mt-4 space-y-3">
            <input type="hidden" name="siswaId" value={editing._id} />
            <input type="hidden" name="bulan" value={month} />
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {PJOK_NILAI_COLS.map((k) => (
                <Field key={k} label={k === "pts" ? "PTS" : k === "pas" ? "PAS" : k[0].toUpperCase() + k.slice(1)}>
                  <input type="number" name={k} min={0} max={100} defaultValue={nilaiMap.get(editing._id)?.[k] ?? ""} placeholder="0–100" className={inp} />
                </Field>
              ))}
            </div>
            <Field label="Catatan (opsional)"><input name="catatan" defaultValue={nilaiMap.get(editing._id)?.catatan || ""} className={inp} /></Field>
            {state?.error ? <p className="text-sm text-red-600">{state.error}</p> : null}
            <div className="flex gap-2 pt-1">
              <button type="submit" disabled={pending} className={btn}>{pending ? "Menyimpan..." : "Simpan nilai"}</button>
              <button type="button" onClick={() => setEditing(null)} className="press rounded-lg px-4 py-2 text-sm text-[var(--card-muted)] ring-1 ring-[var(--card-border)]">Batal</button>
            </div>
          </form>
        </Modal>
      ) : null}
    </>
  );
}

// ---------- Keaktifan PJOK ----------
export function PjokKeaktifanSection({ students, data, month, onChangeMonth }: { students: Student[]; data: PjokData; month: string; onChangeMonth: (m: string) => void }) {
  const [state, action, pending] = useActionState(async (prev: PjokActionState | undefined, form: FormData) => {
    const r = await savePjokKeaktifan(prev, form);
    return r;
  }, undefined);
  const monthRows = data.keaktifan.filter((k) => k.tanggal.startsWith(month)).sort((a, b) => b.tanggal.localeCompare(a.tanggal));
  const rekap = students.map((s) => {
    const mine = monthRows.filter((k) => k.siswaId === s._id);
    return {
      s,
      dalam: mine.filter((k) => k.lingkup === "Dalam Kelas").reduce((a, k) => a + k.poin, 0),
      luar: mine.filter((k) => k.lingkup === "Luar Kelas").reduce((a, k) => a + k.poin, 0),
    };
  });

  return (
    <>
      <SectionHead title="Keaktifan Siswa" subtitle={`Pencatatan keaktifan dalam & luar kelas (1 poin per aktivitas) — ${pl(month)}`} />
      <div className="mb-5 grid gap-4 sm:grid-cols-3">
        <MiniStat label="Total Poin Bulan Ini" value={String(monthRows.reduce((a, k) => a + k.poin, 0))} note="Maksimal 1 poin per pencatatan" icon={Sparkles} />
        <MiniStat label="Dalam Kelas" value={String(monthRows.filter((k) => k.lingkup === "Dalam Kelas").reduce((a, k) => a + k.poin, 0))} note="Poin terkumpul" icon={Users} />
        <MiniStat label="Luar Kelas" value={String(monthRows.filter((k) => k.lingkup === "Luar Kelas").reduce((a, k) => a + k.poin, 0))} note="Poin terkumpul" icon={Award} />
      </div>
      <section className={`${card} anim-fade-up no-print mb-5`}>
        <h2 className="text-base font-semibold text-[var(--card-fg)]">Catat Aktivitas</h2>
        <form action={action} className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <Field label="Siswa *"><select name="siswaId" required defaultValue="" className={inp}><option value="">Pilih siswa...</option>{students.map((s) => <option key={s._id} value={s._id}>{s.nama} — {s.kelas}</option>)}</select></Field>
          <Field label="Tanggal *"><input type="date" name="tanggal" required defaultValue={todayLocal()} className={inp} /></Field>
          <Field label="Lingkup *"><select name="lingkup" defaultValue={PJOK_LINGKUP[0]} className={inp}>{PJOK_LINGKUP.map((l) => <option key={l} value={l}>{l}</option>)}</select></Field>
          <Field label="Aktivitas *"><input name="aktivitas" required placeholder="mis. Mengerjakan tugas kelas" className={inp} /></Field>
          <div className="flex items-end"><button type="submit" disabled={pending} className={btn + " w-full"}>{pending ? "Menyimpan..." : "Catat (+1 poin)"}</button></div>
          {state?.error ? <p className="text-sm text-red-600 sm:col-span-2">{state.error}</p> : null}
          {state?.ok ? <p className="text-sm text-green-600 sm:col-span-2">{state.message}</p> : null}
        </form>
      </section>
      <section className={`${card} anim-fade-up mb-5`}>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-base font-semibold text-[var(--card-fg)]">Rekap Poin Bulanan</h2>
          <input type="month" value={month} onChange={(e) => { if (/^\d{4}-\d{2}$/.test(e.target.value)) onChangeMonth(e.target.value); }} className={inp + " w-44 no-print"} />
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[520px] text-left text-sm">
            <thead className={tableHead}><tr>{["No", "Nama", "Kelas", "Dalam Kelas", "Luar Kelas", "Total Poin"].map((h) => <th key={h} className={th}>{h}</th>)}</tr></thead>
            <tbody className="divide-y divide-[var(--card-border)]">
              {rekap.map((r, i) => (
                <tr key={r.s._id} className="hover:bg-[var(--card-soft)]/70">
                  <td className={td + " text-[var(--card-muted)]"}>{i + 1}</td>
                  <td className={td + " font-medium text-[var(--card-fg)]"}>{r.s.nama}</td>
                  <td className={td}>{r.s.kelas}</td>
                  <td className={td}>{r.dalam}</td><td className={td}>{r.luar}</td>
                  <td className={td + " font-semibold text-orange-500"}>{r.dalam + r.luar}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      <section className={`${card} anim-fade-up`}>
        <h2 className="text-base font-semibold text-[var(--card-fg)]">Riwayat Pencatatan</h2>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[680px] text-left text-sm">
            <thead className={tableHead}><tr>{["Tanggal", "Nama", "Lingkup", "Aktivitas", "Poin", "Aksi"].map((h) => <th key={h} className={`${th} ${h === "Aksi" ? "no-print" : ""}`}>{h}</th>)}</tr></thead>
            <tbody className="divide-y divide-[var(--card-border)]">
              {monthRows.length === 0 ? <tr><td colSpan={6} className={td + " py-8 text-center text-[var(--card-muted)]"}>Belum ada pencatatan pada bulan ini.</td></tr> : monthRows.map((k) => (
                <tr key={k._id} className="hover:bg-[var(--card-soft)]/70">
                  <td className={td}>{fdt(k.tanggal)}</td>
                  <td className={td + " font-medium text-[var(--card-fg)]"}>{k.nama}</td>
                  <td className={td}>{k.lingkup}</td>
                  <td className={td}>{k.aktivitas}</td>
                  <td className={td}>{k.poin}</td>
                  <td className={td + " no-print"}><DeleteForm action={deletePjokKeaktifan} confirmText="Hapus pencatatan keaktifan ini?"><input type="hidden" name="id" value={k._id} /><button className="press font-medium text-red-600 hover:underline">Hapus</button></DeleteForm></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}

// ---------- Materi PJOK ----------
export function PjokMateriSection({ data, students }: { data: PjokData; students: Student[] }) {
  const [editing, setEditing] = useState<PjokMateri | null>(null);
  const [show, setShow] = useState(false);
  const [state, action, pending] = useActionState(async (prev: PjokActionState | undefined, form: FormData) => {
    const r = await savePjokMateri(prev, form);
    if (r?.ok) { setEditing(null); setShow(false); }
    return r;
  }, undefined);
  const close = () => { setEditing(null); setShow(false); };
  const [kelas, setKelas] = useState("");
  const rows = data.materi.filter((m) => !kelas || m.kelas === "Semua" || m.kelas === kelas || (m.kelas.length <= 2 && kelas.startsWith(m.kelas)));

  return (
    <>
      <SectionHead title="Materi PJOK" subtitle="Kelola materi pembelajaran dan file pendukung per kelas" />
      <section className={`${card} anim-fade-up`}>
        <div className="no-print mb-4 flex flex-wrap items-center justify-between gap-3">
          <KelasTabs value={kelas} onChange={setKelas} options={kelasOptions(students)} />
          <button type="button" onClick={() => { setEditing(null); setShow(true); }} className={btn}><Plus className="mr-1.5 inline h-4 w-4" />Tambah Materi</button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[680px] text-left text-sm">
            <thead className={tableHead}><tr>{["No", "Judul", "Kelas", "Tanggal", "Deskripsi", "File", "Aksi"].map((h) => <th key={h} className={`${th} ${h === "Aksi" ? "no-print" : ""}`}>{h}</th>)}</tr></thead>
            <tbody className="divide-y divide-[var(--card-border)]">
              {rows.length === 0 ? <tr><td colSpan={7} className={td + " py-10 text-center text-[var(--card-muted)]"}>Belum ada materi.</td></tr> : rows.map((m, i) => (
                <tr key={m._id} className="hover:bg-[var(--card-soft)]/70">
                  <td className={td + " text-[var(--card-muted)]"}>{i + 1}</td>
                  <td className={td + " font-medium text-[var(--card-fg)]"}>{m.judul}</td>
                  <td className={td}>{m.kelas === "Semua" ? "Semua kelas" : `Kelas ${m.kelas}`}</td>
                  <td className={td}>{fdt(m.tanggal)}</td>
                  <td className={td + " max-w-xs whitespace-pre-line break-words align-top text-[var(--card-muted)]"}>{m.deskripsi || "-"}</td>
                  <td className={td}><FileCell file={m.file} /></td>
                  <td className={td + " no-print"}><div className="flex gap-2">
                    <button type="button" onClick={() => { setEditing(m); setShow(true); }} className="press font-medium text-orange-500 hover:underline">Edit</button>
                    <DeleteForm action={deletePjokMateri} confirmText={`Hapus materi "${m.judul}"?`}><input type="hidden" name="id" value={m._id} /><button className="press font-medium text-red-600 hover:underline">Hapus</button></DeleteForm>
                  </div></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      {show ? (
        <Modal title={editing ? "Edit Materi PJOK" : "Tambah Materi PJOK"} onClose={close}>
          <form action={action} className="mt-4 space-y-3">
            <input type="hidden" name="id" value={editing?._id || ""} />
            <Field label="Judul materi *"><input name="judul" required defaultValue={editing?.judul || ""} className={inp} /></Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Kelas *"><select name="kelas" defaultValue={editing?.kelas || "Semua"} className={inp}><option value="Semua">Semua kelas</option>{kelasOptions(students).map((k) => <option key={k} value={k}>{k}</option>)}</select></Field>
              <Field label="Tanggal *"><input type="date" name="tanggal" required defaultValue={editing?.tanggal || todayLocal()} className={inp} /></Field>
            </div>
            <Field label="Deskripsi"><textarea name="deskripsi" rows={3} defaultValue={editing?.deskripsi || ""} className={inp} /></Field>
            <FileField editingFile={editing?.file} />
            {state?.error ? <p className="text-sm text-red-600">{state.error}</p> : null}
            <div className="flex gap-2 pt-1">
              <button type="submit" disabled={pending} className={btn}>{pending ? "Menyimpan..." : editing ? "Simpan perubahan" : "Tambah materi"}</button>
              <button type="button" onClick={close} className="press rounded-lg px-4 py-2 text-sm text-[var(--card-muted)] ring-1 ring-[var(--card-border)]">Batal</button>
            </div>
          </form>
        </Modal>
      ) : null}
    </>
  );
}

// ---------- Administrasi PJOK ----------
export function PjokAdministrasiSection({ data }: { data: PjokData }) {
  const [editing, setEditing] = useState<PjokDokumen | null>(null);
  const [show, setShow] = useState(false);
  const [state, action, pending] = useActionState(async (prev: PjokActionState | undefined, form: FormData) => {
    const r = await savePjokDokumen(prev, form);
    if (r?.ok) { setEditing(null); setShow(false); }
    return r;
  }, undefined);
  const close = () => { setEditing(null); setShow(false); };

  return (
    <>
      <SectionHead title="Administrasi PJOK" subtitle="Unggah, lihat, unduh, ganti, dan hapus dokumen administrasi PJOK" />
      <section className={`${card} anim-fade-up`}>
        <div className="no-print mb-4 flex justify-end">
          <button type="button" onClick={() => { setEditing(null); setShow(true); }} className={btn}><Plus className="mr-1.5 inline h-4 w-4" />Unggah Dokumen</button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead className={tableHead}><tr>{["No", "Judul", "Kategori", "Tanggal", "Dokumen", "Aksi"].map((h) => <th key={h} className={`${th} ${h === "Aksi" ? "no-print" : ""}`}>{h}</th>)}</tr></thead>
            <tbody className="divide-y divide-[var(--card-border)]">
              {data.dokumen.length === 0 ? <tr><td colSpan={6} className={td + " py-10 text-center text-[var(--card-muted)]"}>Belum ada dokumen administrasi.</td></tr> : data.dokumen.map((d, i) => (
                <tr key={d._id} className="hover:bg-[var(--card-soft)]/70">
                  <td className={td + " text-[var(--card-muted)]"}>{i + 1}</td>
                  <td className={td + " font-medium text-[var(--card-fg)]"}>{d.judul}</td>
                  <td className={td}>{d.kategori}</td>
                  <td className={td}>{fdt(d.tanggal)}</td>
                  <td className={td}><FileCell file={d.file} /></td>
                  <td className={td + " no-print"}><div className="flex gap-2">
                    <button type="button" onClick={() => { setEditing(d); setShow(true); }} className="press font-medium text-orange-500 hover:underline">Ganti</button>
                    <DeleteForm action={deletePjokDokumen} confirmText={`Hapus dokumen "${d.judul}"?`}><input type="hidden" name="id" value={d._id} /><button className="press font-medium text-red-600 hover:underline">Hapus</button></DeleteForm>
                  </div></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      {show ? (
        <Modal title={editing ? "Ganti Dokumen" : "Unggah Dokumen Administrasi"} subtitle="Format PDF, gambar, Office, teks, atau ZIP · maks. 2 MB" onClose={close}>
          <form action={action} className="mt-4 space-y-3">
            <input type="hidden" name="id" value={editing?._id || ""} />
            <Field label="Judul dokumen *"><input name="judul" required defaultValue={editing?.judul || ""} className={inp} /></Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Kategori"><input name="kategori" defaultValue={editing?.kategori || "Umum"} className={inp} placeholder="mis. Program Semester" /></Field>
              <Field label="Tanggal *"><input type="date" name="tanggal" required defaultValue={editing?.tanggal || todayLocal()} className={inp} /></Field>
            </div>
            <FileField editingFile={editing?.file} />
            {state?.error ? <p className="text-sm text-red-600">{state.error}</p> : null}
            <div className="flex gap-2 pt-1">
              <button type="submit" disabled={pending} className={btn}>{pending ? "Menyimpan..." : editing ? "Simpan perubahan" : "Unggah"}</button>
              <button type="button" onClick={close} className="press rounded-lg px-4 py-2 text-sm text-[var(--card-muted)] ring-1 ring-[var(--card-border)]">Batal</button>
            </div>
          </form>
        </Modal>
      ) : null}
    </>
  );
}

// ---------- Siswa Berprestasi ----------
export function PjokPrestasiSection({ students, data }: { students: Student[]; data: PjokData }) {
  const [editing, setEditing] = useState<PjokPrestasi | null>(null);
  const [show, setShow] = useState(false);
  const [state, action, pending] = useActionState(async (prev: PjokActionState | undefined, form: FormData) => {
    const r = await savePjokPrestasi(prev, form);
    if (r?.ok) { setEditing(null); setShow(false); }
    return r;
  }, undefined);
  const close = () => { setEditing(null); setShow(false); };
  const studentMap = new Map(students.map((s) => [s._id, s]));

  return (
    <>
      <SectionHead title="Siswa Berprestasi" subtitle="Data prestasi siswa PJOK beserta dokumentasi atau sertifikat" />
      <section className={`${card} anim-fade-up`}>
        <div className="no-print mb-4 flex justify-end">
          <button type="button" onClick={() => { setEditing(null); setShow(true); }} className={btn}><Plus className="mr-1.5 inline h-4 w-4" />Tambah Prestasi</button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-left text-sm">
            <thead className={tableHead}><tr>{["No", "Nama", "Kelas", "Kegiatan", "Tingkat", "Peringkat", "Tanggal", "Dokumentasi", "Aksi"].map((h) => <th key={h} className={`${th} ${h === "Aksi" ? "no-print" : ""}`}>{h}</th>)}</tr></thead>
            <tbody className="divide-y divide-[var(--card-border)]">
              {data.prestasi.length === 0 ? <tr><td colSpan={9} className={td + " py-10 text-center text-[var(--card-muted)]"}>Belum ada data prestasi.</td></tr> : data.prestasi.map((p, i) => (
                <tr key={p._id} className="hover:bg-[var(--card-soft)]/70">
                  <td className={td + " text-[var(--card-muted)]"}>{i + 1}</td>
                  <td className={td + " font-medium text-[var(--card-fg)]"}>{studentMap.get(p.siswaId)?.nama || p.nama}</td>
                  <td className={td}>{studentMap.get(p.siswaId)?.kelas || p.kelas}</td>
                  <td className={td}>{p.kegiatan}</td>
                  <td className={td}>{p.tingkat || "-"}</td>
                  <td className={td}>{p.peringkat || "-"}</td>
                  <td className={td}>{fdt(p.tanggal)}</td>
                  <td className={td}><FileCell file={p.file} /></td>
                  <td className={td + " no-print"}><div className="flex gap-2">
                    <button type="button" onClick={() => { setEditing(p); setShow(true); }} className="press font-medium text-orange-500 hover:underline">Edit</button>
                    <DeleteForm action={deletePjokPrestasi} confirmText="Hapus data prestasi ini?"><input type="hidden" name="id" value={p._id} /><button className="press font-medium text-red-600 hover:underline">Hapus</button></DeleteForm>
                  </div></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      {show ? (
        <Modal title={editing ? "Edit Prestasi" : "Tambah Prestasi Siswa"} subtitle="Unggah dokumentasi atau sertifikat prestasi (maks. 2 MB)" onClose={close}>
          <form action={action} className="mt-4 space-y-3">
            <input type="hidden" name="id" value={editing?._id || ""} />
            <Field label="Siswa *"><select name="siswaId" required defaultValue={editing?.siswaId || ""} className={inp}><option value="">Pilih siswa...</option>{students.map((s) => <option key={s._id} value={s._id}>{s.nama} — {s.kelas}</option>)}</select></Field>
            <Field label="Kegiatan / lomba *"><input name="kegiatan" required defaultValue={editing?.kegiatan || ""} className={inp} /></Field>
            <div className="grid grid-cols-3 gap-3">
              <Field label="Tingkat"><input name="tingkat" defaultValue={editing?.tingkat || ""} placeholder="Kecamatan/Kota" className={inp} /></Field>
              <Field label="Peringkat"><input name="peringkat" defaultValue={editing?.peringkat || ""} placeholder="Juara 1" className={inp} /></Field>
              <Field label="Tanggal *"><input type="date" name="tanggal" required defaultValue={editing?.tanggal || todayLocal()} className={inp} /></Field>
            </div>
            <FileField editingFile={editing?.file} />
            {state?.error ? <p className="text-sm text-red-600">{state.error}</p> : null}
            <div className="flex gap-2 pt-1">
              <button type="submit" disabled={pending} className={btn}>{pending ? "Menyimpan..." : editing ? "Simpan perubahan" : "Tambah prestasi"}</button>
              <button type="button" onClick={close} className="press rounded-lg px-4 py-2 text-sm text-[var(--card-muted)] ring-1 ring-[var(--card-border)]">Batal</button>
            </div>
          </form>
        </Modal>
      ) : null}
    </>
  );
}

// ---------- Pengelolaan Akun Guru PJOK (Super Admin) ----------
export function GuruPjokSection({ teachers }: { teachers: PjokTeacher[] }) {
  const [editing, setEditing] = useState<PjokTeacher | null>(null);
  const [show, setShow] = useState(false);
  const [state, action, pending] = useActionState(async (prev: ActionState | undefined, form: FormData) => {
    const r = await savePjokTeacher(prev, form);
    if (r?.ok) { setEditing(null); setShow(false); }
    return r;
  }, undefined);
  const close = () => { setEditing(null); setShow(false); };

  return (
    <>
      <div className="mb-6 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-[var(--card-fg)]">Akun Guru PJOK</h1>
          <p className="text-sm text-[var(--card-muted)]">Kelola akun, password, dan status aktif Guru PJOK</p>
        </div>
        <div className="no-print flex flex-wrap gap-2">
          <button type="button" onClick={() => window.print()} className="press rounded-lg bg-[var(--card-soft)] px-4 py-2 text-sm font-medium text-[var(--card-fg)] ring-1 ring-[var(--card-border)] hover:bg-[var(--shell-hover)]">Cetak</button>
          <button type="button" onClick={() => { setEditing(null); setShow(true); }} className="press inline-flex items-center gap-2 rounded-lg bg-orange-500 px-4 py-2 text-sm font-medium text-white hover:bg-orange-600 hover:shadow-[0_8px_20px_-8px_rgba(249,115,22,0.7)]"><Plus className="h-4 w-4" />Tambah Guru PJOK</button>
        </div>
      </div>
      <section className="anim-fade-up rounded-2xl border border-[var(--card-border)] bg-[var(--card)] p-5 shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-left text-sm">
            <thead className={tableHead}><tr>{["No", "Nama", "Username", "No. HP/WA", "Status", "Aksi"].map((h) => <th key={h} className={`${th} ${h === "Aksi" ? "no-print" : ""}`}>{h}</th>)}</tr></thead>
            <tbody className="divide-y divide-[var(--card-border)]">
              {teachers.length === 0 ? <tr><td colSpan={6} className={td + " py-10 text-center text-[var(--card-muted)]"}>Belum ada akun Guru PJOK.</td></tr> : teachers.map((t, i) => (
                <tr key={t.username} className="hover:bg-[var(--card-soft)]/70">
                  <td className={td + " text-[var(--card-muted)]"}>{i + 1}</td>
                  <td className={td + " font-medium text-[var(--card-fg)]"}>{t.nama}</td>
                  <td className={td}>{t.username}</td>
                  <td className={td}>{t.hp || "-"}</td>
                  <td className={td}><span className={`inline-flex rounded-full px-2 py-0.5 text-xs font-semibold ${t.aktif ? "bg-green-500/10 text-green-600 ring-1 ring-green-500/20" : "bg-red-500/10 text-red-500 ring-1 ring-red-500/20"}`}>{t.aktif ? "Aktif" : "Nonaktif"}</span></td>
                  <td className={td + " no-print"}>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                      <button type="button" onClick={() => { setEditing(t); setShow(true); }} className="press whitespace-nowrap font-medium text-orange-500 hover:underline">Edit</button>
                      <DeleteForm action={deletePjokTeacher} confirmText={`Hapus akun Guru PJOK ${t.nama}?`} className="inline">
                        <input type="hidden" name="username" value={t.username} />
                        <button className="press whitespace-nowrap font-medium text-red-600 hover:underline">Hapus</button>
                      </DeleteForm>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      {show ? (
        <Modal title={editing ? "Edit Akun Guru PJOK" : "Tambah Akun Guru PJOK"} subtitle={editing ? "Kosongkan password jika tidak direset" : "Akun baru langsung dapat mengakses Dashboard PJOK"} onClose={close}>
          <form action={action} className="mt-4 space-y-3">
            <Field label="Nama *"><input name="nama" required defaultValue={editing?.nama || ""} className={inp} /></Field>
            <Field label="Username *"><input name="username" required readOnly={!!editing} defaultValue={editing?.username || ""} className={inp + (editing ? " opacity-70" : "")} placeholder="mis. ibuarti" /></Field>
            <Field label={editing ? "Password baru (opsional)" : "Password *"}><input name="password" type="password" required={!editing} minLength={6} className={inp} placeholder={editing ? "Kosongkan jika tidak diganti" : "Minimal 6 karakter"} /></Field>
            <Field label="No. HP/WA"><input name="hp" defaultValue={editing?.hp || ""} className={inp} placeholder="08..." /></Field>
            {editing ? <label className="flex items-center gap-2 text-sm text-[var(--card-fg)]"><input type="checkbox" name="aktif" value="true" defaultChecked={editing.aktif} className="h-4 w-4 accent-orange-500" />Akun aktif</label>
              : <input type="hidden" name="aktif" value="true" />}
            {state?.error ? <p className="text-sm text-red-600">{state.error}</p> : null}
            <div className="flex gap-2 pt-1">
              <button type="submit" disabled={pending} className={btn}>{pending ? "Menyimpan..." : editing ? "Simpan perubahan" : "Tambah akun"}</button>
              <button type="button" onClick={close} className="press rounded-lg px-4 py-2 text-sm text-[var(--card-muted)] ring-1 ring-[var(--card-border)]">Batal</button>
            </div>
          </form>
        </Modal>
      ) : null}
    </>
  );
}
