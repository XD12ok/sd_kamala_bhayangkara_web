"use client";

import { useActionState, useCallback, useEffect, useId, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { saveSpp, deleteSpp, catatBayarSpp, buatTagihanBulanan, saveSettings, saveAttendance, saveJadwal, deleteJadwal, saveCoach, deleteCoach, addEkskul, renameEkskul, deleteEkskul, saveMateri, deleteMateri, savePenilaian, deletePenilaian, saveInformasi, deleteInformasi, saveSheetSyncSettings, setupSpreadsheetNow, pushInitialSheetNow, syncSheetsNow, type ActionState } from "./actions";
import { HARI, mAdd, todayLocal, rp, pl, fdt, sppStat, type Student, type Attendance, type Spp, type SppTagihanStatus, type Jadwal, type SiteSettings, type Materi, type Penilaian, type Informasi } from "@/lib/data";
import { JENIS_SERT, certSvg, tglPanjang } from "@/lib/cert";
import { DEFAULT_SCHOOL_LOGO } from "@/lib/logoData";
import type { CoachInfo, SheetSyncSummary } from "@/lib/store";
import { Award, Banknote, CalendarDays, ChevronDown, CircleAlert, ClipboardList, Copy, Download, ExternalLink, Eye, MessageCircle, Pencil, Plus, Printer, Receipt, RefreshCw, Share2, Sheet, Trash2, Trophy, UserCheck, Users, Wallet, X } from "lucide-react";

export type RecapRow = Student & { H: number; I: number; S: number; A: number; total: number; persen: number };

const inp = "w-full rounded-lg border border-[var(--card-border)] px-3 py-2 text-sm outline-none focus:border-orange-500 focus:ring-2 focus:ring-orange-500/20";
const btn = "press rounded-lg bg-orange-500 px-4 py-2 text-sm font-medium text-white hover:bg-orange-600 hover:shadow-[0_8px_20px_-8px_rgba(249,115,22,0.7)] disabled:opacity-60";

function Field({ label, children }: { label: React.ReactNode; children: React.ReactNode }) {
  return <label className="block"><span className="mb-1 block text-sm text-[var(--card-muted)]">{label}</span>{children}</label>;
}
function SectionHead({ title, subtitle }: { title: string; subtitle: string }) {
  return (
    <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
      <div>
        <h1 className="text-xl font-semibold text-[var(--card-fg)]">{title}</h1>
        <p className="text-sm text-[var(--card-muted)]">{subtitle}</p>
      </div>
      <button onClick={() => window.print()} className={`press no-print ${btn}`}><Printer className="mr-1.5 inline h-4 w-4" />Cetak PDF</button>
    </div>
  );
}
function MiniStat({ label, value, note, icon: Icon }: { label: string; value: string; note: string; icon: typeof Users }) {
  return (
    <div className="card-hover rounded-2xl border border-[var(--card-border)] bg-[var(--card)] p-5 shadow-sm">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm font-medium text-[var(--card-muted)]">{label}</p>
          <p className="mt-2 text-[clamp(1.75rem,3vw,2.5rem)] font-bold leading-none text-[var(--card-fg)]">{value}</p>
          <p className="mt-2 text-xs text-[var(--card-muted)]">{note}</p>
        </div>
        <Icon className="h-9 w-9 shrink-0 text-orange-500" />
      </div>
    </div>
  );
}
function predikat(persen: number) {
  return persen >= 90 ? "Sangat Baik" : persen >= 80 ? "Baik" : persen >= 70 ? "Cukup" : "Perlu Perhatian";
}
function waOpen(n: string, t: string) {
  window.open("https://wa.me/" + (n || "") + "?text=" + encodeURIComponent(t), "_blank", "noopener");
}
function waNum(hp: string | undefined) {
  let d = String(hp || "").replace(/\D/g, "");
  if (!d) return "";
  if (d.startsWith("0")) d = "62" + d.slice(1);
  else if (d.startsWith("8")) d = "62" + d;
  return d.length >= 10 && d.length <= 15 ? d : "";
}

const STATUS_LABEL: Record<string, string> = { H: "Hadir", I: "Izin", S: "Sakit", A: "Alpha" };

export function DeleteForm({ action, confirmText, children, className }: {
  action: (prev: ActionState | undefined, form: FormData) => Promise<ActionState>;
  confirmText: string; children: ReactNode; className?: string;
}) {
  const [state, formAction] = useActionState(action, undefined);
  return (
    <form action={formAction} className={className} onSubmit={(e) => { if (!confirm(confirmText)) e.preventDefault(); }}>
      {children}
      {state?.error ? <p className="mt-1 max-w-xs text-xs font-normal text-red-600">{state.error}</p> : null}
    </form>
  );
}

export function AbsenMuridSection({ students, attMap, tanggal, onChangeTanggal }: { students: Student[]; attMap: Map<string, Attendance["status"]>; tanggal: string; onChangeTanggal: (t: string) => void }) {
  const ekskuls = [...new Set(students.map((s) => s.ekskul).filter(Boolean))];
  const [branch, setBranch] = useState(ekskuls[0] || "");
  const [search, setSearch] = useState("");
  const [openStatus, setOpenStatus] = useState<string | null>(null);
  const [vals, setVals] = useState<Record<string, string>>(() =>
    Object.fromEntries(students.map((s) => [s._id, attMap.get(s._id) || "H"]))
  );
  const [state, action, pending] = useActionState(saveAttendance, undefined);

  useEffect(() => {
    if (!openStatus) return;
    const onPointerDown = (e: PointerEvent) => {
      if (!(e.target as HTMLElement).closest("[data-status-menu]")) setOpenStatus(null);
    };
    const onKeyDown = (e: KeyboardEvent) => { if (e.key === "Escape") setOpenStatus(null); };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [openStatus]);

  const branchStudents = students.filter((s) => !branch || s.ekskul === branch);
  const list = branchStudents.filter((s) => !search || s.nama.toLowerCase().includes(search.toLowerCase()));
  const rows = branchStudents.map((s) => ({ siswaId: s._id, status: vals[s._id] || "H" }));
  const hadir = rows.filter((r) => r.status === "H").length;

  return (
    <>
      <div className="mb-6 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-[var(--card-fg)]">Absen Murid</h1>
          <p className="text-sm text-[var(--card-muted)]">Kelola kehadiran murid ekstrakurikuler</p>
        </div>
      </div>

      <div className="mb-5 rounded-2xl border border-[var(--card-border)] bg-[var(--card)] p-4 shadow-sm">
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="Cabang ekskul">
            <select value={branch} onChange={(e) => setBranch(e.target.value)} className={inp}>
              {ekskuls.length === 0 ? <option value="">Tidak ada ekskul</option> : ekskuls.map((e) => <option key={e} value={e}>{e}</option>)}
            </select>
          </Field>
          <Field label="Tanggal">
            <input type="date" value={tanggal} onChange={(e) => { if (/^\d{4}-\d{2}-\d{2}$/.test(e.target.value)) onChangeTanggal(e.target.value); }} className={inp} />
          </Field>
          <Field label="Cari murid">
            <input type="text" placeholder="Nama murid..." value={search} onChange={(e) => setSearch(e.target.value)} className={inp} />
          </Field>
        </div>
      </div>

      <form action={action} className="anim-fade-up rounded-2xl border border-[var(--card-border)] bg-[var(--card)] p-5 shadow-sm">
        <input type="hidden" name="tanggal" value={tanggal} />
        <input type="hidden" name="ekskul" value={branch} />
        <input type="hidden" name="rows" value={JSON.stringify(rows)} />

        <h2 className="mb-3 text-base font-semibold text-[var(--card-fg)]">Daftar Kehadiran</h2>
        <table className="w-full text-left text-sm">
          <thead className="border-b border-[var(--card-border)] bg-[var(--card-soft)] text-xs uppercase tracking-wide text-[var(--card-muted)]">
            <tr>{["No", "Nama", "Status"].map((h) => <th key={h} className="px-3 py-2">{h}</th>)}</tr>
          </thead>
          <tbody className="divide-y divide-[var(--card-border)]">
            {list.length === 0 ? (
              <tr><td colSpan={3} className="px-3 py-10 text-center text-[var(--card-muted)]">Murid tidak ditemukan.</td></tr>
            ) : list.map((s, i) => {
              const st = vals[s._id] || "H";
              return (
                <tr key={s._id} className="hover:bg-[var(--card-soft)]">
                  <td className="px-3 py-2 text-[var(--card-muted)]">{i + 1}</td>
                  <td className="px-3 py-2">
                    <div className="font-medium text-[var(--card-fg)]">{s.nama}</div>
                    <div className="text-xs text-[var(--card-muted)]">{s.kelas}</div>
                  </td>
                  <td className="relative px-3 py-2">
                    <div data-status-menu className="relative w-36">
                      <button type="button" aria-haspopup="listbox" aria-expanded={openStatus === s._id}
                        onClick={() => setOpenStatus(openStatus === s._id ? null : s._id)}
                        className="press flex w-full items-center justify-between gap-2 rounded-lg border border-[var(--card-border)] bg-[var(--card)] px-3 py-2 text-sm text-[var(--card-fg)] hover:bg-[var(--card-soft)]">
                        <span>{STATUS_LABEL[st]}</span><ChevronDown className="h-4 w-4 shrink-0 text-[var(--card-muted)]" />
                      </button>
                      {openStatus === s._id ? (
                        <div role="listbox" aria-label={`Status ${s.nama}`} className="absolute right-0 z-20 mt-1 w-36 rounded-xl border border-[var(--card-border)] bg-[var(--card)] p-1 shadow-lg">
                          {(["H", "I", "S", "A"] as const).map((k) => (
                            <button key={k} type="button" role="option" aria-selected={st === k}
                              onClick={() => { setVals((v) => ({ ...v, [s._id]: k })); setOpenStatus(null); }}
                              className={`press block w-full rounded-lg px-3 py-2 text-left text-sm ${st === k ? "bg-orange-500/10 font-semibold text-orange-500" : "text-[var(--card-fg)] hover:bg-[var(--card-soft)]"}`}>
                              {STATUS_LABEL[k]}
                            </button>
                          ))}
                        </div>
                      ) : null}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <p className="mt-3 text-xs text-[var(--card-muted)]">Total murid: {branchStudents.length} · Hadir: {hadir}</p>

        {state?.error ? <p className="mt-3 text-sm text-red-600">{state.error}</p> : null}
        {state?.ok ? <p className="mt-3 text-sm text-orange-500">Absensi tersimpan.</p> : null}
        <button type="submit" disabled={pending || !branch || rows.length === 0} className={`${btn} mt-4 w-full sm:w-auto`}>
          {pending ? "Menyimpan..." : "Simpan Absensi"}
        </button>
      </form>
    </>
  );
}

export function PelatihSection({ coaches, ekskulList, isAdmin }: { coaches: CoachInfo[]; ekskulList: string[]; isAdmin: boolean }) {
  const [editing, setEditing] = useState<CoachInfo | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [ver, setVer] = useState(0);
  const [state, action, pending] = useActionState(async (prev: ActionState | undefined, form: FormData) => {
    const r = await saveCoach(prev, form);
    if (r?.ok) { setEditing(null); setShowForm(false); setVer((v) => v + 1); }
    return r;
  }, undefined);
  const close = () => { setEditing(null); setShowForm(false); };
  const ekskulOpts = [...new Set([...ekskulList, ...(editing?.ekskul || [])])];


  return (
    <>
      <div className="mb-6 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-[var(--card-fg)]">Daftar Pelatih</h1>
          <p className="text-sm text-[var(--card-muted)]">Data pelatih dan cabang ekskul yang diampu</p>
        </div>
        {isAdmin ? <div className="flex flex-wrap gap-2 no-print">
          <button onClick={() => window.print()} className="press rounded-lg bg-[var(--card-soft)] px-4 py-2 text-sm font-medium text-[var(--card-fg)] ring-1 ring-[var(--card-border)] hover:bg-[var(--shell-hover)]">Cetak</button>
          <button onClick={() => { setEditing(null); setShowForm(true); }} className="press inline-flex items-center gap-2 rounded-lg bg-orange-500 px-4 py-2 text-sm font-medium text-white hover:bg-orange-600 hover:shadow-[0_8px_20px_-8px_rgba(249,115,22,0.7)]"><Plus className="h-4 w-4" /> Tambah Pelatih</button>
        </div> : null}
      </div>
      {showForm || editing ? (
        <div className="no-print fixed inset-0 z-[60] flex items-center justify-center bg-black/40 p-4" onClick={(e) => { if (e.target === e.currentTarget) close(); }}>
          <section className="anim-fade-up max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-[var(--card-border)] bg-[var(--card)] p-5 shadow-xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-[var(--card-fg)]">{editing ? "Edit Pelatih" : "Tambah Pelatih"}</h2>
                <p className="mt-1 text-xs text-[var(--card-muted)]">Akun pelatih otomatis terhubung ke murid bimbingannya.</p>
              </div>
              <button type="button" onClick={close} className="press rounded-lg p-1.5 text-[var(--card-muted)] hover:bg-[var(--card-soft)]" aria-label="Tutup"><X className="h-5 w-5" /></button>
            </div>
            <form key={editing ? editing.username : `new-${ver}`} action={action} className="mt-4 space-y-3">
              <Field label="Nama pelatih *"><input name="nama" required defaultValue={editing?.nama || ""} className={inp} placeholder="mis. Pak Budi" /></Field>
              <Field label="Username *">
                <input name="username" required readOnly={!!editing} defaultValue={editing?.username || ""} className={inp + (editing ? " opacity-70" : "")} placeholder="mis. pakbudi" />
              </Field>
              <Field label={editing ? "Password baru (opsional)" : "Password *"}>
                <input name="password" type="password" required={!editing} minLength={6} className={inp} placeholder={editing ? "Kosongkan jika tidak diganti" : "Minimal 6 karakter"} />
              </Field>
              <Field label="No. HP/WA"><input name="hp" defaultValue={editing?.hp || ""} className={inp} placeholder="08..." /></Field>
              <div>
                <span className="mb-1.5 block text-sm font-medium text-[var(--card-muted)]">Cabang ekskul yang diampu</span>
                <div className="grid grid-cols-2 gap-2 rounded-xl border border-[var(--card-border)] bg-[var(--card-soft)]/40 p-3">
                  {ekskulOpts.length === 0 ? <p className="col-span-2 text-xs text-[var(--card-muted)]">Belum ada kategori ekskul.</p> : ekskulOpts.map((e) => (
                    <label key={e} className="flex items-center gap-2 text-sm text-[var(--card-fg)]">
                      <input type="checkbox" name="ekskul" value={e} defaultChecked={editing?.ekskul.includes(e) || false} className="h-4 w-4 accent-orange-500" />
                      <span>{e}</span>
                    </label>
                  ))}
                </div>
                <p className="mt-1 text-xs text-[var(--card-muted)]">Centang cabor yang diampu pelatih ini.</p>
              </div>
              {state?.error ? <p className="text-sm text-red-600">{state.error}</p> : null}
              <div className="flex gap-2 pt-1">
                <button type="submit" disabled={pending} className={btn}>{pending ? "Menyimpan..." : editing ? "Simpan perubahan" : "Tambah pelatih"}</button>
                <button type="button" onClick={close} className="press rounded-lg px-4 py-2 text-sm text-[var(--card-muted)] ring-1 ring-[var(--card-border)] hover:bg-[var(--card-soft)]">Batal</button>
              </div>
            </form>
          </section>
        </div>
      ) : null}

      <section className="anim-fade-up rounded-2xl border border-[var(--card-border)] bg-[var(--card)] p-5 shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-left text-sm">
            <thead className="border-b border-[var(--card-border)] bg-[var(--card-soft)] text-xs uppercase tracking-wide text-[var(--card-muted)]">
              <tr>{["No", "Nama Pelatih", "Username", "Cabang Ekskul", "Jumlah Siswa", "Kontak", ...(isAdmin ? ["Aksi"] : [])].map((h) => <th key={h} className={`px-3 py-2 ${h === "Aksi" ? "no-print" : ""}`}>{h}</th>)}</tr>
            </thead>
            <tbody className="divide-y divide-[var(--card-border)]">
              {coaches.length === 0 ? <tr><td colSpan={isAdmin ? 7 : 6} className="px-3 py-10 text-center text-[var(--card-muted)]">Belum ada data pelatih.</td></tr> : coaches.map((c, i) => (
                <tr key={c.nama} className="hover:bg-[var(--card-soft)]">
                  <td className="px-3 py-2 text-[var(--card-muted)]">{i + 1}</td>
                  <td className="px-3 py-2 font-medium text-[var(--card-fg)]">{c.nama}</td>
                  <td className="px-3 py-2 text-[var(--card-muted)]">{c.username || "-"}</td>
                  <td className="px-3 py-2">{c.ekskul.length ? c.ekskul.join(", ") : "-"}</td>
                  <td className="px-3 py-2">{c.jumlahSiswa}</td>
                  <td className="px-3 py-2">{c.hp || "-"}</td>
                  {isAdmin ? <td className="no-print px-3 py-2"><div className="flex gap-2">
                    {c.username ? <>
                      <button onClick={() => { setEditing(c); setShowForm(true); }} className="press font-medium text-orange-500 hover:underline">Edit</button>
                      <DeleteForm action={deleteCoach} confirmText={`Hapus akun pelatih ${c.nama}? Data murid dan absensi tetap tersimpan.`}>
                        <input type="hidden" name="username" value={c.username} />
                        <button className="press font-medium text-red-600 hover:underline">Hapus</button>
                      </DeleteForm>
                    </> : <span className="text-[var(--card-muted)]">Belum ada akun</span>}
                  </div></td> : null}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}

function CoachInput({ name, defaultValue = "", options, required }: { name: string; defaultValue?: string; options: string[]; required?: boolean }) {
  const id = useId();
  return (
    <>
      <input name={name} list={id} defaultValue={defaultValue} required={required} minLength={required ? 2 : undefined} maxLength={60} placeholder="Pilih pelatih terdaftar atau ketik nama baru" className={inp} />
      <datalist id={id}>{options.map((c) => <option key={c} value={c} />)}</datalist>
    </>
  );
}

export function AddEkskulButton({ pill, coachOptions = [] }: { pill?: boolean; coachOptions?: string[] }) {
  const [open, setOpen] = useState(false);
  const [ver, setVer] = useState(0);
  const [state, action, pending] = useActionState(async (prev: ActionState | undefined, form: FormData) => {
    const r = await addEkskul(prev, form);
    if (r?.ok) { setOpen(false); setVer((v) => v + 1); }
    return r;
  }, undefined);
  const close = () => setOpen(false);

  return (
    <>
      {pill ? (
        <button type="button" onClick={() => setOpen(true)} title="Tambah kategori ekskul" aria-label="Tambah kategori ekskul" className="press inline-flex h-8 w-8 items-center justify-center rounded-full bg-orange-500/10 text-orange-500 ring-1 ring-orange-500/30 hover:bg-orange-500 hover:text-white">
          <Plus className="h-4 w-4" />
        </button>
      ) : (
        <button type="button" onClick={() => setOpen(true)} className="anim-fade-up flex h-full flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-orange-500/40 bg-[var(--card)] p-5 text-orange-500 shadow-sm transition hover:border-orange-500 hover:bg-orange-500/5">
          <span className="flex h-10 w-10 items-center justify-center rounded-full bg-orange-500/15"><Plus className="h-5 w-5" /></span>
          <span className="text-sm font-semibold text-[var(--card-fg)]">Tambah Ekskul</span>
        </button>
      )}
      {open ? (
        <div className="no-print fixed inset-0 z-[60] flex items-center justify-center bg-black/40 p-4" onClick={(e) => { if (e.target === e.currentTarget) close(); }}>
          <section className="anim-fade-up w-full max-w-md rounded-2xl border border-[var(--card-border)] bg-[var(--card)] p-5 shadow-xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-[var(--card-fg)]">Tambah Kategori Ekskul</h2>
                <p className="mt-1 text-xs text-[var(--card-muted)]">Kategori baru langsung muncul di filter, menu, dan form siswa/jadwal.</p>
              </div>
              <button type="button" onClick={close} className="press rounded-lg p-1.5 text-[var(--card-muted)] hover:bg-[var(--card-soft)]" aria-label="Tutup"><X className="h-5 w-5" /></button>
            </div>
            <form key={ver} action={action} className="mt-4 space-y-3">
              <Field label="Nama ekskul baru *">
                <input name="nama" required minLength={2} maxLength={40} autoFocus placeholder="mis. Futsal, Pencak Silat, Drumband" className={inp} />
              </Field>
              <Field label="Nama pelatih *">
                <CoachInput name="pelatih" options={coachOptions} required />
              </Field>
              <p className="-mt-1 text-xs text-[var(--card-muted)]">Pelatih yang dipilih/diketik menjadi pelatih utama kategori ini. Untuk akun login pelatih baru, tambahkan juga di menu Daftar Pelatih.</p>
              {state?.error ? <p className="text-sm text-red-600">{state.error}</p> : null}
              <div className="flex gap-2 pt-1">
                <button type="submit" disabled={pending} className={btn}>{pending ? "Menyimpan..." : "Tambah ekskul"}</button>
                <button type="button" onClick={close} className="press rounded-lg px-3 py-2 text-sm text-[var(--card-muted)] ring-1 ring-[var(--card-border)]">Batal</button>
              </div>
            </form>
          </section>
        </div>
      ) : null}
    </>
  );
}

function EkskulEditModal({ nama, defaultPelatih, coachOptions, onClose }: { nama: string; defaultPelatih: string; coachOptions: string[]; onClose: () => void }) {
  const [state, action, pending] = useActionState(async (prev: ActionState | undefined, form: FormData) => {
    const r = String(form.get("intent")) === "delete" ? await deleteEkskul(prev, form) : await renameEkskul(prev, form);
    if (r?.ok) onClose();
    return r;
  }, undefined);

  return (
    <div className="no-print fixed inset-0 z-[60] flex items-center justify-center bg-black/40 p-4" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <section className="anim-fade-up w-full max-w-md rounded-2xl border border-[var(--card-border)] bg-[var(--card)] p-5 shadow-xl">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-[var(--card-fg)]">Edit Kategori Ekskul</h2>
            <p className="mt-1 text-xs text-[var(--card-muted)]">Mengubah nama otomatis memperbarui data siswa, jadwal, riwayat absensi, dan tagihan SPP terkait.</p>
          </div>
          <button type="button" onClick={onClose} className="press rounded-lg p-1.5 text-[var(--card-muted)] hover:bg-[var(--card-soft)]" aria-label="Tutup"><X className="h-5 w-5" /></button>
        </div>
        <form action={action} className="mt-4 space-y-3">
          <input type="hidden" name="oldNama" value={nama} />
          <Field label="Nama ekskul *">
            <input name="nama" required minLength={2} maxLength={40} defaultValue={nama} className={inp} />
          </Field>
          <Field label="Nama pelatih (kosongkan untuk menghapus pelatih utama)">
            <CoachInput name="pelatih" defaultValue={defaultPelatih} options={coachOptions} />
          </Field>
          {state?.error ? <p className="text-sm text-red-600">{state.error}</p> : null}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
            <button
              type="submit" name="intent" value="delete" formNoValidate disabled={pending}
              onClick={(e) => { if (!confirm(`Hapus kategori ekskul "${nama}"? Jadwal latihan, materi, dan penilaian ekskul ini ikut dihapus.`)) e.preventDefault(); }}
              className="press inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium text-red-600 ring-1 ring-red-500/30 hover:bg-red-500/10 disabled:opacity-60"
            >
              <Trash2 className="h-4 w-4" />Hapus
            </button>
            <div className="flex gap-2">
              <button type="button" onClick={onClose} className="press rounded-lg px-3 py-2 text-sm text-[var(--card-muted)] ring-1 ring-[var(--card-border)]">Batal</button>
              <button type="submit" name="intent" value="rename" disabled={pending} className={btn}>{pending ? "Menyimpan..." : "Simpan"}</button>
            </div>
          </div>
        </form>
      </section>
    </div>
  );
}

export function EkskulSection({ students, monthLabel, ekskulList, ekskulPelatih, coachOptions = [], isAdmin }: { students: Student[]; monthLabel: string; ekskulList: string[]; ekskulPelatih: Record<string, string>; coachOptions?: string[]; isAdmin: boolean }) {
  const [editing, setEditing] = useState<string | null>(null);
  return (
    <>
      <SectionHead title="Kategori Ekskul" subtitle={`Cabang ekstrakurikuler aktif — ${monthLabel}`} />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {ekskulList.map((e, i) => {
          const list = students.filter((s) => s.ekskul === e);
          const pic = ekskulPelatih[e];
          const coaches = [...new Set([...(pic ? [pic] : []), ...list.map((s) => s.pelatih)].filter(Boolean))];
          return (
            <div key={e} className={`anim-fade-up rounded-2xl border border-[var(--card-border)] bg-[var(--card)] p-5 shadow-sm ${i > 2 ? "anim-delay-2" : ""}`}>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="text-lg font-semibold text-[var(--card-fg)]">{e}</h2>
                  <p className="mt-0.5 text-xs text-[var(--card-muted)]">{list.length} siswa terdaftar</p>
                </div>
                <div className="flex items-center gap-2">
                  {isAdmin ? (
                    <button type="button" onClick={() => setEditing(e)} aria-label={`Edit ekskul ${e}`} title="Edit / hapus kategori" className="press no-print rounded-lg p-2 text-[var(--card-muted)] ring-1 ring-[var(--card-border)] hover:text-orange-500 hover:ring-orange-500/40">
                      <Pencil className="h-4 w-4" />
                    </button>
                  ) : null}
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-orange-500/15 text-orange-500"><Award className="h-5 w-5" /></div>
                </div>
              </div>
              <div className="mt-4 text-sm">
                <div className="flex justify-between gap-3"><span className="text-[var(--card-muted)]">Pelatih</span><span className="text-right font-medium text-[var(--card-fg)]">{coaches.join(", ") || "-"}</span></div>
              </div>
            </div>
          );
        })}
        {isAdmin ? <AddEkskulButton coachOptions={coachOptions} /> : null}
      </div>
      {editing !== null ? <EkskulEditModal key={editing} nama={editing} defaultPelatih={ekskulPelatih[editing] || ""} coachOptions={coachOptions} onClose={() => setEditing(null)} /> : null}
    </>
  );
}

export function MateriSection({ materi, ekskulList, isAdmin }: { materi: Materi[]; ekskulList: string[]; isAdmin: boolean }) {
  const [branch, setBranch] = useState("");
  const [search, setSearch] = useState("");
  const [editing, setEditing] = useState<Materi | null>(null);
  const [showForm, setShowForm] = useState(false);
  const close = () => { setEditing(null); setShowForm(false); };
  const activeBranch = isAdmin ? branch : (branch || ekskulList[0] || "");

  const list = materi
    .filter((m) => (!activeBranch || m.ekskul === activeBranch) && (!search || `${m.judul} ${m.deskripsi}`.toLowerCase().includes(search.toLowerCase())))
    .sort((a, b) => b.tanggal.localeCompare(a.tanggal));

  return (
    <>
      <div className="mb-6 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-[var(--card-fg)]">Materi Latihan</h1>
          <p className="text-sm text-[var(--card-muted)]">
            {isAdmin ? "Daftar materi yang akan diajarkan di seluruh cabang ekskul." : `Cabor yang Anda ampu: ${ekskulList.join(", ") || "belum ada"}`}
          </p>
        </div>
        <div className="no-print flex flex-wrap gap-2">
          <button type="button" onClick={() => window.print()} className="press rounded-lg bg-[var(--card-soft)] px-4 py-2 text-sm font-medium text-[var(--card-fg)] ring-1 ring-[var(--card-border)] hover:bg-[var(--shell-hover)]">Cetak</button>
          {ekskulList.length > 0 ? (
            <button type="button" onClick={() => { setEditing(null); setShowForm(true); }} className={`inline-flex items-center gap-2 ${btn}`}><Plus className="h-4 w-4" /> Tambah Materi</button>
          ) : null}
        </div>
      </div>

      <div className="no-print mb-5 rounded-2xl border border-[var(--card-border)] bg-[var(--card)] p-4 shadow-sm">
        <div className="flex flex-wrap items-center gap-2">
          <span className="mr-2 text-sm font-medium text-[var(--card-muted)]">Cabang Ekskul:</span>
          {(isAdmin ? ["", ...ekskulList] : ekskulList).map((e) => (
            <button key={e || "all"} type="button" onClick={() => setBranch(e)} className={`press rounded-full px-3 py-1.5 text-sm font-medium ${(isAdmin ? branch === e : activeBranch === e) ? "bg-orange-500 text-white" : "bg-[var(--card-soft)] text-[var(--card-muted)] hover:bg-[var(--shell-hover)]"}`}>
              {e || "Semua"}
            </button>
          ))}
        </div>
        <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Cari judul atau isi materi..." className={`${inp} mt-3 max-w-sm`} />
      </div>

      <section className="anim-fade-up rounded-2xl border border-[var(--card-border)] bg-[var(--card)] p-5 shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-left text-sm">
            <thead className="border-b border-[var(--card-border)] bg-[var(--card-soft)] text-xs uppercase tracking-wide text-[var(--card-muted)]">
              <tr>{["No", "Tanggal", "Cabang Ekskul", "Judul Materi", "Deskripsi / Target", "Diinput Oleh", "Aksi"].map((h) => <th key={h} className={`px-3 py-2 ${h === "Aksi" ? "no-print" : ""}`}>{h}</th>)}</tr>
            </thead>
            <tbody className="divide-y divide-[var(--card-border)]">
              {list.length === 0 ? (
                <tr><td colSpan={7} className="px-3 py-10 text-center text-[var(--card-muted)]">Belum ada materi pada filter ini.</td></tr>
              ) : list.map((m, i) => (
                <tr key={m._id} className="align-top hover:bg-[var(--card-soft)]">
                  <td className="px-3 py-3 text-[var(--card-muted)]">{i + 1}</td>
                  <td className="whitespace-nowrap px-3 py-3 text-[var(--card-muted)]">{fdt(m.tanggal)}</td>
                  <td className="px-3 py-3"><span className="inline-block rounded-full bg-orange-500/10 px-2.5 py-0.5 text-xs font-medium text-orange-500">{m.ekskul}</span></td>
                  <td className="px-3 py-3 font-medium text-[var(--card-fg)]">{m.judul}</td>
                  <td className="max-w-xs px-3 py-3 text-[var(--card-muted)]"><span className="whitespace-pre-wrap break-words">{m.deskripsi || "-"}</span></td>
                  <td className="px-3 py-3 text-[var(--card-muted)]">{m.pelatih || "-"}</td>
                  <td className="no-print px-3 py-3">
                    <div className="flex items-center gap-2">
                      <button type="button" onClick={() => { setEditing(m); setShowForm(true); }} aria-label={`Edit materi ${m.judul}`} title="Edit materi" className="press rounded-lg p-1.5 text-[var(--card-muted)] ring-1 ring-[var(--card-border)] hover:text-orange-500 hover:ring-orange-500/40"><Pencil className="h-4 w-4" /></button>
                      <DeleteForm action={deleteMateri} confirmText={`Hapus materi "${m.judul}"?`}>
                        <input type="hidden" name="id" value={m._id} />
                        <button type="submit" aria-label={`Hapus materi ${m.judul}`} title="Hapus materi" className="press rounded-lg p-1.5 text-red-500 ring-1 ring-red-500/30 hover:bg-red-500/10"><Trash2 className="h-4 w-4" /></button>
                      </DeleteForm>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {showForm ? (
        <div className="no-print fixed inset-0 z-[60] flex items-center justify-center bg-black/40 p-4" onClick={(e) => { if (e.target === e.currentTarget) close(); }}>
          <MateriForm editing={editing} ekskulList={ekskulList} defaultBranch={branch} onClose={close} />
        </div>
      ) : null}
    </>
  );
}

export function InformasiSection({ items, isAdmin }: { items: Informasi[]; isAdmin: boolean }) {
  const [kategori, setKategori] = useState("");
  const [search, setSearch] = useState("");
  const [editing, setEditing] = useState<Informasi | null>(null);
  const [showForm, setShowForm] = useState(false);
  const close = () => { setEditing(null); setShowForm(false); };

  const list = items
    .filter((i) => (!kategori || i.kategori === kategori) && (!search || `${i.judul} ${i.isi}`.toLowerCase().includes(search.toLowerCase())))
    .sort((a, b) => b.tanggal.localeCompare(a.tanggal));

  return (
    <>
      <div className="mb-6 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-[var(--card-fg)]">Pusat Informasi Lomba</h1>
          <p className="text-sm text-[var(--card-muted)]">Informasi lomba, kejuaraan, dan pengumuman terbaru untuk semua pengguna.</p>
        </div>
        <div className="no-print flex flex-wrap gap-2">
          <button type="button" onClick={() => window.print()} className="press rounded-lg bg-[var(--card-soft)] px-4 py-2 text-sm font-medium text-[var(--card-fg)] ring-1 ring-[var(--card-border)] hover:bg-[var(--shell-hover)]"><Printer className="mr-1.5 inline h-4 w-4" />Cetak</button>
          {isAdmin ? (
            <button type="button" onClick={() => { setEditing(null); setShowForm(true); }} className={`inline-flex items-center gap-2 ${btn}`}><Plus className="h-4 w-4" /> Tambah Informasi</button>
          ) : null}
        </div>
      </div>

      <div className="no-print mb-5 rounded-2xl border border-[var(--card-border)] bg-[var(--card)] p-4 shadow-sm">
        <div className="flex flex-wrap items-center gap-2">
          <span className="mr-2 text-sm font-medium text-[var(--card-muted)]">Kategori:</span>
          {["", "Lomba", "Umum"].map((k) => (
            <button key={k || "all"} type="button" onClick={() => setKategori(k)} className={`press rounded-full px-3 py-1.5 text-sm font-medium ${kategori === k ? "bg-orange-500 text-white" : "bg-[var(--card-soft)] text-[var(--card-muted)] hover:bg-[var(--shell-hover)]"}`}>
              {k || "Semua"}
            </button>
          ))}
        </div>
        <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Cari judul atau isi informasi..." className={`${inp} mt-3 max-w-sm`} />
      </div>

      {list.length === 0 ? (
        <section className="anim-fade-up rounded-2xl border border-[var(--card-border)] bg-[var(--card)] p-10 text-center text-sm text-[var(--card-muted)] shadow-sm">Belum ada informasi lomba.</section>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {list.map((i) => (
            <article key={i._id} className="anim-fade-up flex flex-col rounded-2xl border border-[var(--card-border)] bg-[var(--card)] p-5 shadow-sm">
              <div className="mb-3 flex items-start justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-orange-500/10 px-2.5 py-1 text-xs font-medium text-orange-500 ring-1 ring-orange-500/20"><Trophy className="h-3.5 w-3.5" />{i.kategori}</span>
                <span className="inline-flex items-center gap-1 text-xs text-[var(--card-muted)]"><CalendarDays className="h-3.5 w-3.5" />{fdt(i.tanggal)}</span>
              </div>
              <h2 className="text-base font-semibold text-[var(--card-fg)]">{i.judul}</h2>
              <p className="mt-2 flex-1 whitespace-pre-wrap break-words text-sm text-[var(--card-muted)]">{i.isi}</p>
              {i.link ? (
                <a href={i.link} target="_blank" rel="noopener noreferrer" className="no-print mt-3 inline-flex items-center gap-1.5 text-sm font-medium text-orange-500 hover:underline">
                  Buka Tautan / Brosur <ExternalLink className="h-3.5 w-3.5" />
                </a>
              ) : null}
              {isAdmin ? (
                <div className="no-print mt-4 flex items-center gap-2 border-t border-[var(--card-border)] pt-3">
                  <button type="button" onClick={() => { setEditing(i); setShowForm(true); }} className="press inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-medium text-[var(--card-fg)] ring-1 ring-[var(--card-border)] hover:bg-[var(--card-soft)]"><Pencil className="h-3.5 w-3.5" /> Edit</button>
                  <DeleteForm action={deleteInformasi} confirmText={`Hapus informasi "${i.judul}"?`}>
                    <input type="hidden" name="id" value={i._id} />
                    <button type="submit" className="press inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-medium text-red-500 ring-1 ring-red-500/30 hover:bg-red-500/10"><Trash2 className="h-3.5 w-3.5" /> Hapus</button>
                  </DeleteForm>
                </div>
              ) : null}
            </article>
          ))}
        </div>
      )}

      {showForm && isAdmin ? (
        <div className="no-print fixed inset-0 z-[60] flex items-center justify-center bg-black/40 p-4" onClick={(e) => { if (e.target === e.currentTarget) close(); }}>
          <InformasiForm editing={editing} onClose={close} />
        </div>
      ) : null}
    </>
  );
}

function InformasiForm({ editing, onClose }: { editing: Informasi | null; onClose: () => void }) {
  const [state, action, pending] = useActionState(async (prev: ActionState | undefined, form: FormData) => {
    const r = await saveInformasi(prev, form);
    if (r?.ok) onClose();
    return r;
  }, undefined);

  return (
    <section className="anim-fade-up max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-[var(--card-border)] bg-[var(--card)] p-5 shadow-xl">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-[var(--card-fg)]">{editing ? "Edit Informasi" : "Tambah Informasi Lomba"}</h2>
          <p className="mt-1 text-xs text-[var(--card-muted)]">Informasi ini dapat dilihat oleh admin, pelatih, dan murid.</p>
        </div>
        <button type="button" onClick={onClose} className="press rounded-lg p-1.5 text-[var(--card-muted)] hover:bg-[var(--card-soft)]" aria-label="Tutup"><X className="h-5 w-5" /></button>
      </div>
      <form action={action} className="mt-4 space-y-3">
        <input type="hidden" name="id" value={editing?._id || ""} />
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Kategori *">
            <select name="kategori" required defaultValue={editing?.kategori || "Lomba"} className={inp}>
              <option value="Lomba">Lomba</option>
              <option value="Umum">Umum</option>
            </select>
          </Field>
          <Field label="Tanggal *"><input type="date" name="tanggal" required defaultValue={editing?.tanggal || todayLocal()} className={inp} /></Field>
        </div>
        <Field label="Judul *"><input name="judul" required minLength={2} maxLength={150} autoFocus defaultValue={editing?.judul || ""} placeholder="mis. Olimpiade Sains Nasional 2027" className={inp} /></Field>
        <Field label="Isi informasi *"><textarea name="isi" required rows={4} maxLength={3000} defaultValue={editing?.isi || ""} placeholder="Jelaskan syarat, jadwal, atau detail lomba..." className={inp} /></Field>
        <Field label="Link brosur / pendaftaran (opsional)"><input name="link" type="url" defaultValue={editing?.link || ""} placeholder="https://..." className={inp} /></Field>
        {state?.error ? <p className="text-sm text-red-600">{state.error}</p> : null}
        <div className="flex gap-2 pt-1">
          <button type="submit" disabled={pending} className={btn}>{pending ? "Menyimpan..." : "Simpan Informasi"}</button>
          <button type="button" onClick={onClose} className="press rounded-lg px-3 py-2 text-sm text-[var(--card-muted)] ring-1 ring-[var(--card-border)]">Batal</button>
        </div>
      </form>
    </section>
  );
}

function MateriForm({ editing, ekskulList, defaultBranch, onClose }: { editing: Materi | null; ekskulList: string[]; defaultBranch: string; onClose: () => void }) {
  const [state, action, pending] = useActionState(async (prev: ActionState | undefined, form: FormData) => {
    const r = await saveMateri(prev, form);
    if (r?.ok) onClose();
    return r;
  }, undefined);
  const initialBranch = editing?.ekskul || (ekskulList.includes(defaultBranch) ? defaultBranch : ekskulList[0]) || "";
  const opts = editing && !ekskulList.includes(editing.ekskul) ? [editing.ekskul, ...ekskulList] : ekskulList;

  return (
    <section className="anim-fade-up max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-[var(--card-border)] bg-[var(--card)] p-5 shadow-xl">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-[var(--card-fg)]">{editing ? "Edit Materi" : "Tambah Materi"}</h2>
          <p className="mt-1 text-xs text-[var(--card-muted)]">Materi yang akan diajarkan pada cabang ekskul yang dipilih.</p>
        </div>
        <button type="button" onClick={onClose} className="press rounded-lg p-1.5 text-[var(--card-muted)] hover:bg-[var(--card-soft)]" aria-label="Tutup"><X className="h-5 w-5" /></button>
      </div>
      <form action={action} className="mt-4 space-y-3">
        <input type="hidden" name="id" value={editing?._id || ""} />
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Cabang ekskul *">
            <select name="ekskul" required defaultValue={initialBranch} className={inp}>
              <option value="">Pilih ekskul...</option>
              {opts.map((e) => <option key={e} value={e}>{e}</option>)}
            </select>
          </Field>
          <Field label="Tanggal *"><input type="date" name="tanggal" required defaultValue={editing?.tanggal || todayLocal()} className={inp} /></Field>
        </div>
        <Field label="Judul materi *"><input name="judul" required minLength={2} maxLength={120} autoFocus defaultValue={editing?.judul || ""} placeholder="mis. Teknik dasar passing" className={inp} /></Field>
        <Field label="Deskripsi / target latihan"><textarea name="deskripsi" rows={4} maxLength={2000} defaultValue={editing?.deskripsi || ""} placeholder="Jelaskan materi atau target yang akan diajarkan..." className={inp} /></Field>
        {state?.error ? <p className="text-sm text-red-600">{state.error}</p> : null}
        <div className="flex gap-2 pt-1">
          <button type="submit" disabled={pending} className={btn}>{pending ? "Menyimpan..." : "Simpan Materi"}</button>
          <button type="button" onClick={onClose} className="press rounded-lg px-3 py-2 text-sm text-[var(--card-muted)] ring-1 ring-[var(--card-border)]">Batal</button>
        </div>
      </form>
    </section>
  );
}

export function PenilaianSection({ students, materi, penilaian, ekskulList, isAdmin, coachName }: { students: Student[]; materi: Materi[]; penilaian: Penilaian[]; ekskulList: string[]; isAdmin: boolean; coachName: string }) {
  const [branch, setBranch] = useState("");
  const [bulan, setBulan] = useState("");
  const [pelatihFilter, setPelatihFilter] = useState("");
  const [search, setSearch] = useState("");
  const [editing, setEditing] = useState<Penilaian | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [presetSiswa, setPresetSiswa] = useState("");
  const close = () => { setEditing(null); setShowForm(false); };

  const cabors = [...new Set([...ekskulList, ...students.map((s) => s.ekskul)].filter(Boolean))];
  const pelatihNames = [...new Set(students.map((s) => s.pelatih).filter(Boolean))].sort((a, b) => a.localeCompare(b, "id"));

  const rows = penilaian
    .filter((p) =>
      (!branch || p.ekskul === branch) &&
      (!bulan || p.tanggal.startsWith(bulan)) &&
      (!pelatihFilter || p.pelatih === pelatihFilter) &&
      (!search || p.nama.toLowerCase().includes(search.toLowerCase()))
    )
    .sort((a, b) => b.tanggal.localeCompare(a.tanggal));

  const studList = students.filter((s) =>
    (!branch || s.ekskul === branch) &&
    (!pelatihFilter || s.pelatih === pelatihFilter) &&
    (!search || s.nama.toLowerCase().includes(search.toLowerCase()))
  );
  const gradedCount = studList.filter((s) => rows.some((r) => r.siswaId === s._id)).length;
  const avgAll = rows.length ? Math.round(rows.reduce((n, r) => n + r.nilai, 0) / rows.length) : null;

  return (
    <>
      <div className="mb-6 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-[var(--card-fg)]">Penilaian Murid</h1>
          <p className="text-sm text-[var(--card-muted)]">
            {isAdmin ? "Laporan nilai kemampuan siswa dari seluruh pelatih (mode lihat)." : "Beri nilai kemampuan 0–100 untuk murid bimbingan Anda berdasarkan materi latihan."}
          </p>
        </div>
        <div className="no-print flex flex-wrap items-center gap-2">
          {isAdmin ? (
            <span className="rounded-full bg-[var(--card-soft)] px-3 py-1.5 text-xs font-medium text-[var(--card-muted)]">Nilai diinput oleh pelatih bimbingan</span>
          ) : students.length > 0 ? (
            <button type="button" onClick={() => { setEditing(null); setPresetSiswa(""); setShowForm(true); }} className={`inline-flex items-center gap-2 ${btn}`}><Plus className="h-4 w-4" /> Input Nilai</button>
          ) : null}
          <button type="button" onClick={() => window.print()} className="press rounded-lg bg-[var(--card-soft)] px-4 py-2 text-sm font-medium text-[var(--card-fg)] ring-1 ring-[var(--card-border)] hover:bg-[var(--shell-hover)]">Cetak</button>
        </div>
      </div>

      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <MiniStat label="Rata-rata Nilai" value={avgAll !== null ? String(avgAll) : "-"} note={avgAll !== null ? predikat(avgAll) : "Belum ada nilai"} icon={Award} />
        <MiniStat label="Penilaian Tercatat" value={String(rows.length)} note="Catatan nilai pada filter" icon={ClipboardList} />
        <MiniStat label="Murid Ternilai" value={`${gradedCount}/${studList.length}`} note="Murid yang sudah punya nilai" icon={Users} />
      </div>

      <div className="no-print mb-5 rounded-2xl border border-[var(--card-border)] bg-[var(--card)] p-4 shadow-sm">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Field label="Cabang ekskul">
            <select value={branch} onChange={(e) => setBranch(e.target.value)} className={inp}>
              <option value="">Semua cabang</option>
              {cabors.map((e) => <option key={e} value={e}>{e}</option>)}
            </select>
          </Field>
          {isAdmin ? (
            <Field label="Pelatih">
              <select value={pelatihFilter} onChange={(e) => setPelatihFilter(e.target.value)} className={inp}>
                <option value="">Semua pelatih</option>
                {pelatihNames.map((p) => <option key={p} value={p}>{p}</option>)}
              </select>
            </Field>
          ) : null}
          <Field label="Bulan penilaian">
            <input type="month" value={bulan} onChange={(e) => setBulan(e.target.value)} className={inp} />
          </Field>
          <Field label="Cari murid">
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Nama murid..." className={inp} />
          </Field>
        </div>
        {bulan ? <button type="button" onClick={() => setBulan("")} className="mt-2 text-xs text-orange-500 hover:underline">Tampilkan semua periode</button> : null}
      </div>

      <section className="anim-fade-up mb-6 rounded-2xl border border-[var(--card-border)] bg-[var(--card)] p-5 shadow-sm">
        <h2 className="mb-3 text-base font-semibold text-[var(--card-fg)]">Rekap Nilai per Murid</h2>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[680px] text-left text-sm">
            <thead className="border-b border-[var(--card-border)] bg-[var(--card-soft)] text-xs uppercase tracking-wide text-[var(--card-muted)]">
              <tr>{["No", "Nama Murid", "Kelas", "Ekskul", ...(isAdmin ? ["Pelatih"] : []), "Jml Nilai", "Rata-rata", "Predikat", ...(isAdmin ? [] : ["Aksi"])].map((h) => <th key={h} className={`px-3 py-2 ${h === "Aksi" ? "no-print" : ""}`}>{h}</th>)}</tr>
            </thead>
            <tbody className="divide-y divide-[var(--card-border)]">
              {studList.length === 0 ? (
                <tr><td colSpan={isAdmin ? 8 : 8} className="px-3 py-8 text-center text-[var(--card-muted)]">Murid tidak ditemukan pada filter ini.</td></tr>
              ) : studList.map((s, i) => {
                const mine = rows.filter((r) => r.siswaId === s._id);
                const avg = mine.length ? Math.round(mine.reduce((n, r) => n + r.nilai, 0) / mine.length) : null;
                return (
                  <tr key={s._id} className="hover:bg-[var(--card-soft)]">
                    <td className="px-3 py-2.5 text-[var(--card-muted)]">{i + 1}</td>
                    <td className="px-3 py-2.5 font-medium text-[var(--card-fg)]">{s.nama}</td>
                    <td className="px-3 py-2.5">{s.kelas}</td>
                    <td className="px-3 py-2.5">{s.ekskul}</td>
                    {isAdmin ? <td className="px-3 py-2.5 text-[var(--card-muted)]">{s.pelatih || "-"}</td> : null}
                    <td className="px-3 py-2.5">{mine.length}</td>
                    <td className="px-3 py-2.5 font-semibold text-orange-500">{avg !== null ? avg : "-"}</td>
                    <td className="px-3 py-2.5 text-xs text-[var(--card-muted)]">{avg !== null ? predikat(avg) : "Belum dinilai"}</td>
                    {!isAdmin ? (
                      <td className="no-print px-3 py-2.5">
                        <button type="button" onClick={() => { setEditing(null); setPresetSiswa(s._id); setShowForm(true); }} className="press rounded-lg bg-orange-500/10 px-3 py-1 text-xs font-medium text-orange-500 hover:bg-orange-500 hover:text-white">Nilai</button>
                      </td>
                    ) : null}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      <section className="anim-fade-up rounded-2xl border border-[var(--card-border)] bg-[var(--card)] p-5 shadow-sm">
        <h2 className="mb-3 text-base font-semibold text-[var(--card-fg)]">Riwayat Penilaian per Materi</h2>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[820px] text-left text-sm">
            <thead className="border-b border-[var(--card-border)] bg-[var(--card-soft)] text-xs uppercase tracking-wide text-[var(--card-muted)]">
              <tr>{["Tanggal", "Nama Murid", "Ekskul", "Materi", "Nilai", "Catatan", "Pelatih", ...(isAdmin ? [] : ["Aksi"])].map((h) => <th key={h} className={`px-3 py-2 ${h === "Aksi" ? "no-print" : ""}`}>{h}</th>)}</tr>
            </thead>
            <tbody className="divide-y divide-[var(--card-border)]">
              {rows.length === 0 ? (
                <tr><td colSpan={isAdmin ? 7 : 8} className="px-3 py-8 text-center text-[var(--card-muted)]">Belum ada penilaian pada filter ini.</td></tr>
              ) : rows.map((r) => (
                <tr key={r._id} className="align-top hover:bg-[var(--card-soft)]">
                  <td className="whitespace-nowrap px-3 py-2.5 text-[var(--card-muted)]">{fdt(r.tanggal)}</td>
                  <td className="px-3 py-2.5 font-medium text-[var(--card-fg)]">{r.nama}<span className="block text-xs font-normal text-[var(--card-muted)]">{r.kelas}</span></td>
                  <td className="px-3 py-2.5">{r.ekskul}</td>
                  <td className="max-w-xs px-3 py-2.5">{r.judul}</td>
                  <td className="px-3 py-2.5"><span className="inline-block rounded-full bg-orange-500/10 px-2.5 py-0.5 text-xs font-bold text-orange-500">{r.nilai}</span></td>
                  <td className="max-w-xs px-3 py-2.5 text-[var(--card-muted)]">{r.catatan || "-"}</td>
                  <td className="px-3 py-2.5 text-[var(--card-muted)]">{r.pelatih || "-"}</td>
                  {!isAdmin ? (
                    <td className="no-print px-3 py-2.5">
                      {r.pelatih === coachName ? (
                        <div className="flex flex-wrap items-center gap-2">
                          <button type="button" onClick={() => { setEditing(r); setShowForm(true); }} aria-label={`Edit nilai ${r.nama}`} title="Edit nilai" className="press rounded-lg p-1.5 text-[var(--card-muted)] ring-1 ring-[var(--card-border)] hover:text-orange-500 hover:ring-orange-500/40"><Pencil className="h-4 w-4" /></button>
                          <DeleteForm action={deletePenilaian} confirmText={`Hapus nilai ${r.nama} untuk "${r.judul}"?`}>
                            <input type="hidden" name="id" value={r._id} />
                            <button type="submit" aria-label={`Hapus nilai ${r.nama}`} title="Hapus nilai" className="press rounded-lg p-1.5 text-red-500 ring-1 ring-red-500/30 hover:bg-red-500/10"><Trash2 className="h-4 w-4" /></button>
                          </DeleteForm>
                        </div>
                      ) : <span className="text-xs text-[var(--card-muted)]" title={`Diisi oleh ${r.pelatih || "-"}`}>-</span>}
                    </td>
                  ) : null}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {!isAdmin && showForm ? (
        <div className="no-print fixed inset-0 z-[60] flex items-center justify-center bg-black/40 p-4" onClick={(e) => { if (e.target === e.currentTarget) close(); }}>
          <PenilaianForm students={students} materi={materi} editing={editing} presetSiswa={presetSiswa} onClose={close} />
        </div>
      ) : null}
    </>
  );
}

function PenilaianForm({ students, materi, editing, presetSiswa, onClose }: { students: Student[]; materi: Materi[]; editing: Penilaian | null; presetSiswa: string; onClose: () => void }) {
  const initialSiswa = editing?.siswaId || (students.some((s) => s._id === presetSiswa) ? presetSiswa : students[0]?._id) || "";
  const [siswaId, setSiswaId] = useState(initialSiswa);
  const [materiId, setMateriId] = useState(editing?.materiId || "");
  const [tanggal, setTanggal] = useState(editing?.tanggal || todayLocal());
  const [state, action, pending] = useActionState(async (prev: ActionState | undefined, form: FormData) => {
    const r = await savePenilaian(prev, form);
    if (r?.ok) onClose();
    return r;
  }, undefined);

  const selStudent = students.find((s) => s._id === siswaId);
  const caborMateri = materi
    .filter((m) => m.ekskul === selStudent?.ekskul)
    .sort((a, b) => b.tanggal.localeCompare(a.tanggal));
  const materiOpts = editing && editing.materiId && !caborMateri.some((m) => m._id === editing.materiId)
    ? [{ _id: editing.materiId, judul: editing.judul, tanggal: editing.tanggal }, ...caborMateri]
    : caborMateri;

  return (
    <section className="anim-fade-up max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-[var(--card-border)] bg-[var(--card)] p-5 shadow-xl">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-[var(--card-fg)]">{editing ? "Edit Penilaian" : "Input Nilai Murid"}</h2>
          <p className="mt-1 text-xs text-[var(--card-muted)]">Penilaian kemampuan per murid berdasarkan materi latihan (skala 0–100).</p>
        </div>
        <button type="button" onClick={onClose} className="press rounded-lg p-1.5 text-[var(--card-muted)] hover:bg-[var(--card-soft)]" aria-label="Tutup"><X className="h-5 w-5" /></button>
      </div>
      <form action={action} className="mt-4 space-y-3">
        <input type="hidden" name="id" value={editing?._id || ""} />
        <Field label="Murid bimbingan *">
          {editing ? (
            <>
              <input readOnly value={`${editing.nama} — ${editing.kelas} (${editing.ekskul})`} className={inp + " bg-[var(--card-soft)]"} />
              <input type="hidden" name="siswaId" value={editing.siswaId} />
            </>
          ) : (
            <select name="siswaId" required value={siswaId} onChange={(e) => { setSiswaId(e.target.value); setMateriId(""); }} className={inp}>
              {students.map((s) => <option key={s._id} value={s._id}>{s.nama} — {s.kelas} ({s.ekskul})</option>)}
            </select>
          )}
        </Field>
        <Field label="Materi yang dinilai *">
          <select
            name="materiId" required value={materiId}
            onChange={(e) => {
              setMateriId(e.target.value);
              const m = caborMateri.find((x) => x._id === e.target.value);
              if (m && !editing) setTanggal(m.tanggal);
            }}
            className={inp}
          >
            <option value="">Pilih materi...</option>
            {materiOpts.map((m) => <option key={m._id} value={m._id}>{fdt(m.tanggal)} — {m.judul}</option>)}
          </select>
        </Field>
        {!editing && selStudent && caborMateri.length === 0 ? (
          <p className="rounded-lg bg-orange-500/10 px-3 py-2 text-xs text-orange-500">Belum ada materi untuk cabor {selStudent.ekskul}. Isi dulu di menu Materi Latihan agar bisa dinilai.</p>
        ) : null}
        <div className="grid grid-cols-2 gap-3">
          <Field label="Tanggal penilaian *"><input type="date" name="tanggal" required value={tanggal} onChange={(e) => setTanggal(e.target.value)} className={inp} /></Field>
          <Field label="Nilai (0–100) *"><input type="number" name="nilai" min={0} max={100} step={1} required defaultValue={editing?.nilai ?? ""} placeholder="mis. 85" className={inp} /></Field>
        </div>
        <Field label="Catatan perkembangan"><textarea name="catatan" rows={3} maxLength={1000} defaultValue={editing?.catatan || ""} placeholder="Catatan singkat hasil latihan siswa (opsional)" className={inp} /></Field>
        <p className="text-xs text-[var(--card-muted)]">Jika murid, materi, dan tanggal yang sama disimpan ulang, nilai sebelumnya akan diperbarui.</p>
        {state?.error ? <p className="text-sm text-red-600">{state.error}</p> : null}
        <div className="flex gap-2 pt-1">
          <button type="submit" disabled={pending} className={btn}>{pending ? "Menyimpan..." : "Simpan Nilai"}</button>
          <button type="button" onClick={onClose} className="press rounded-lg px-3 py-2 text-sm text-[var(--card-muted)] ring-1 ring-[var(--card-border)]">Batal</button>
        </div>
      </form>
    </section>
  );
}

function NilaiChart({ rows }: { rows: Penilaian[] }) {
  if (rows.length === 0) return <span className="text-[var(--card-muted)]">-</span>;
  const w = 240; const h = 72; const pad = 10;
  const pts = rows.map((r, i) => {
    const x = rows.length === 1 ? w / 2 : pad + (i * (w - pad * 2)) / (rows.length - 1);
    const n = Math.max(0, Math.min(100, r.nilai));
    const y = h - pad - (n / 100) * (h - pad * 2);
    return { x, y, r, n };
  });
  const d = pts.map((p, i) => `${i ? "L" : "M"}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(" ");
  return (
    <div className="min-w-[180px]">
      <svg viewBox={`0 0 ${w} ${h}`} className="h-[72px] w-full max-w-[240px]" role="img" aria-label={`Grafik nilai ${rows.length} materi`}>
        <line x1={pad} y1={h - pad} x2={w - pad} y2={h - pad} stroke="var(--card-border)" />
        <line x1={pad} y1={pad} x2={w - pad} y2={pad} stroke="var(--card-border)" strokeDasharray="3 3" opacity="0.6" />
        <path d={d} fill="none" stroke="#f97316" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
        {pts.map((p) => (
          <g key={p.r._id}>
            <circle cx={p.x} cy={p.y} r="3.5" fill="#f97316" />
            <text x={p.x} y={Math.max(9, p.y - 7)} textAnchor="middle" fontSize="8" fill="var(--card-muted)">{p.n}</text>
            <title>{`${fdt(p.r.tanggal)} · ${p.r.judul}: ${p.n}`}</title>
          </g>
        ))}
      </svg>
      <div className="mt-0.5 flex max-w-[240px] justify-between gap-1 text-[9px] text-[var(--card-muted)]">
        <span className="truncate">{rows[0].judul}</span>
        {rows.length > 1 ? <span className="truncate text-right">{rows[rows.length - 1].judul}</span> : null}
      </div>
    </div>
  );
}

export function PerkembanganSection({ students, penilaian, ekskulList }: { students: Student[]; penilaian: Penilaian[]; ekskulList: string[] }) {
  const [branch, setBranch] = useState("");
  const [bulan, setBulan] = useState("");
  const [search, setSearch] = useState("");

  const rows = penilaian
    .filter((p) => (!branch || p.ekskul === branch) && (!bulan || p.tanggal.startsWith(bulan)))
    .sort((a, b) => a.tanggal.localeCompare(b.tanggal));
  const studList = students.filter((s) =>
    (!branch || s.ekskul === branch) &&
    (!search || s.nama.toLowerCase().includes(search.toLowerCase()))
  );
  const perStudent = studList.map((s) => {
    const mine = rows.filter((p) => p.siswaId === s._id);
    const avg = mine.length ? Math.round(mine.reduce((n, p) => n + p.nilai, 0) / mine.length) : null;
    return { s, mine, avg };
  });

  const allShown = perStudent.flatMap((x) => x.mine);
  const avgAll = allShown.length ? Math.round(allShown.reduce((n, p) => n + p.nilai, 0) / allShown.length) : null;
  const baik = perStudent.filter((x) => x.avg !== null && x.avg >= 80).length;
  const perlu = perStudent.filter((x) => x.avg !== null && x.avg < 70).length;
  const cabors = [...new Set([...ekskulList, ...students.map((s) => s.ekskul)].filter(Boolean))];

  return (
    <>
      <SectionHead title="Perkembangan Nilai Materi" subtitle="Perkembangan nilai materi latihan dan rata-rata nilai per siswa" />
      <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <MiniStat label="Rata-rata Nilai Materi" value={avgAll !== null ? String(avgAll) : "-"} note={avgAll !== null ? `${predikat(avgAll)} · dari ${allShown.length} nilai` : "Belum ada nilai"} icon={Award} />
        <MiniStat label="Predikat Baik+" value={String(baik)} note="Rata-rata nilai ≥ 80" icon={UserCheck} />
        <MiniStat label="Perlu Perhatian" value={String(perlu)} note="Rata-rata nilai < 70" icon={ClipboardList} />
      </div>
      <div className="no-print mb-5 rounded-2xl border border-[var(--card-border)] bg-[var(--card)] p-4 shadow-sm">
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="Cabang ekskul">
            <select value={branch} onChange={(e) => setBranch(e.target.value)} className={inp}>
              <option value="">Semua cabang</option>
              {cabors.map((e) => <option key={e} value={e}>{e}</option>)}
            </select>
          </Field>
          <Field label="Bulan penilaian">
            <input type="month" value={bulan} onChange={(e) => setBulan(e.target.value)} className={inp} />
          </Field>
          <Field label="Cari murid">
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Nama murid..." className={inp} />
          </Field>
        </div>
        {bulan ? <button type="button" onClick={() => setBulan("")} className="mt-2 text-xs text-orange-500 hover:underline">Tampilkan semua periode ({pl(bulan)} sedang dipilih)</button> : null}
      </div>
      <section className="print-sheet anim-fade-up rounded-2xl border border-[var(--card-border)] bg-[var(--card)] p-5 shadow-sm">
        <div className="mb-3 hidden text-xs font-medium text-[var(--card-muted)] print:block">
          Periode: {bulan ? pl(bulan) : "Semua Periode"}
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[860px] text-left text-sm">
            <thead className="border-b border-[var(--card-border)] bg-[var(--card-soft)] text-xs uppercase tracking-wide text-[var(--card-muted)]">
              <tr>{["No", "Nama", "Kelas", "Ekskul", "Grafik Perkembangan Nilai", "Jml Materi", "Nilai Rata-rata", "Predikat"].map((h) => <th key={h} className="px-3 py-2">{h}</th>)}</tr>
            </thead>
            <tbody className="divide-y divide-[var(--card-border)]">
              {perStudent.length === 0 ? <tr><td colSpan={8} className="px-3 py-10 text-center text-[var(--card-muted)]">Belum ada data siswa pada filter ini.</td></tr> : perStudent.map(({ s, mine, avg }, i) => (
                <tr key={s._id} className="align-top hover:bg-[var(--card-soft)]">
                  <td className="px-3 py-2.5 text-[var(--card-muted)]">{i + 1}</td>
                  <td className="px-3 py-2.5 font-medium text-[var(--card-fg)]">{s.nama}</td>
                  <td className="px-3 py-2.5">{s.kelas}</td>
                  <td className="px-3 py-2.5">{s.ekskul}</td>
                  <td className="px-3 py-2.5">
                    <NilaiChart rows={mine} />
                  </td>
                  <td className="px-3 py-2.5">{mine.length}</td>
                  <td className="px-3 py-2.5">
                    {avg !== null ? (
                      <div className="flex items-center gap-2">
                        <div className="h-2 w-20 overflow-hidden rounded-full bg-[var(--card-soft)] ring-1 ring-[var(--card-border)]"><div className={`h-full rounded-full ${avg < 70 ? "bg-red-500" : "bg-orange-500"}`} style={{ width: `${avg}%` }} /></div>
                        <span className="font-semibold text-orange-500">{avg}</span>
                      </div>
                    ) : <span className="text-[var(--card-muted)]">-</span>}
                  </td>
                  <td className="px-3 py-2.5 text-xs text-[var(--card-muted)]">{avg !== null ? predikat(avg) : "Belum Dinilai"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-4 text-xs text-[var(--card-muted)]">Skala nilai 0–100 · Predikat: ≥90 Sangat Baik, ≥80 Baik, ≥70 Cukup, &lt;70 Perlu Perhatian.</p>
      </section>
    </>
  );
}

function downloadDocumentHtml(innerHtml: string, name: string, landscape: boolean) {
  const css = [...document.styleSheets].flatMap((s) => {
    try { return [...s.cssRules].map((r) => r.cssText); } catch { return []; }
  }).join("\n");
  const extra = landscape
    ? "@page{size:A4 landscape;margin:0}body{margin:0;padding:12px;background:#fff}.cert-page{break-after:page;page-break-after:always}.cert-page:last-child{break-after:auto;page-break-after:auto}svg{width:100%;height:auto}"
    : "@page{size:A4 portrait;margin:12mm}body{margin:0;padding:12px;background:#fff;color:#0f172a}.print-sheet{background:#fff!important;color:#0f172a!important;padding:0!important;--card:#fff;--card-fg:#0f172a;--card-muted:#475569;--card-border:#e2e8f0;--card-soft:#f8fafc}";
  const html = `<!doctype html><html lang="id"><head><meta charset="utf-8"><title>${name}</title><style>${css}\n${extra}</style></head><body>${innerHtml}</body></html>`;
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([html], { type: "text/html;charset=utf-8" }));
  a.download = name + ".html";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 3000);
}

type PrintBatch = { nodes: ReactNode[]; mode: "print" | "download"; name: string };

function SheetPrintHost({ batch, onDone }: { batch: PrintBatch | null; onDone: () => void }) {
  useEffect(() => {
    if (!batch) return;
    const el = document.getElementById("sheetprint");
    if (!el) return;
    if (batch.mode === "download") {
      downloadDocumentHtml(el.innerHTML, batch.name, false);
      onDone();
      return;
    }
    document.body.classList.remove("cert-print-mode");
    document.body.classList.add("sheet-print-mode");
    const t = setTimeout(() => {
      window.print();
      document.body.classList.remove("sheet-print-mode");
      onDone();
    }, 60);
    return () => { clearTimeout(t); document.body.classList.remove("sheet-print-mode"); };
  }, [batch, onDone]);
  return batch ? createPortal(batch.nodes, document.getElementById("sheetprint")!) : null;
}

function DocumentTable({ items, title, subtitle, label, cabor, cabors, onChangeCabor, periode, onChangePeriode, showAllPeriodes, onLihat, onCetak, onCetakSemua, onUnduhSemua }: {
  items: Student[]; title: string; subtitle: string; label: string;
  cabor: string; cabors: string[]; onChangeCabor: (v: string) => void;
  periode: string; onChangePeriode: (v: string) => void; showAllPeriodes: boolean;
  onLihat: (s: Student) => void; onCetak: (s: Student) => void; onCetakSemua: () => void; onUnduhSemua: () => void;
}) {
  const list = items.filter((s) => !cabor || s.ekskul === cabor);
  return (
    <>
      <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-[var(--card-fg)]">{title}</h1>
          <p className="text-sm text-[var(--card-muted)]">{subtitle}</p>
        </div>
      </div>
      <div className="no-print mb-4 flex flex-wrap items-end gap-3 rounded-2xl border border-[var(--card-border)] bg-[var(--card)] p-4 shadow-sm">
        <label className="block w-52">
          <span className="mb-1 block text-xs text-[var(--card-muted)]">Cabang ekskul</span>
          <select value={cabor} onChange={(e) => onChangeCabor(e.target.value)} className={inp}>
            <option value="">Semua cabor</option>
            {cabors.map((e) => <option key={e} value={e}>{e}</option>)}
          </select>
        </label>
        <label className="block w-44">
          <span className="mb-1 block text-xs text-[var(--card-muted)]">Periode</span>
          <input type="month" value={periode} onChange={(e) => { if (/^\d{4}-\d{2}$/.test(e.target.value)) onChangePeriode(e.target.value); }} className={inp} />
        </label>
        {showAllPeriodes && periode ? <button type="button" onClick={() => onChangePeriode("")} className="press rounded-lg bg-[var(--card-soft)] px-3 py-2 text-sm font-medium text-orange-500 ring-1 ring-[var(--card-border)]">Semua periode</button> : null}
        <div className="ml-auto flex flex-wrap gap-2">
          <button type="button" onClick={onCetakSemua} disabled={list.length === 0} className={btn}><Printer className="mr-1.5 inline h-4 w-4" />Cetak Semua {label}</button>
          <button type="button" onClick={onUnduhSemua} disabled={list.length === 0} className="press rounded-lg border border-[var(--card-border)] bg-[var(--card)] px-4 py-2 text-sm font-medium text-[var(--card-fg)] hover:bg-[var(--card-soft)] disabled:opacity-60"><Download className="mr-1.5 inline h-4 w-4" />Unduh Semua {label}</button>
        </div>
      </div>
      <div className="no-print overflow-x-auto rounded-2xl border border-[var(--card-border)] bg-[var(--card)] shadow-sm">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-[var(--card-border)] bg-[var(--card-soft)] text-xs uppercase tracking-wide text-[var(--card-muted)]">
            <tr>{["No", "Nama", "Kelas", "Cabang Ekskul", "Aksi"].map((h) => <th key={h} className={`px-4 py-2.5 ${h === "Aksi" ? "text-right" : ""}`}>{h}</th>)}</tr>
          </thead>
          <tbody className="divide-y divide-[var(--card-border)]">
            {list.length === 0 ? (
              <tr><td colSpan={5} className="px-4 py-10 text-center text-[var(--card-muted)]">Belum ada data siswa.</td></tr>
            ) : list.map((s, i) => (
              <tr key={s._id} className="hover:bg-[var(--card-soft)]">
                <td className="px-4 py-2.5 text-[var(--card-muted)]">{i + 1}</td>
                <td className="px-4 py-2.5 font-medium text-[var(--card-fg)]">{s.nama}</td>
                <td className="px-4 py-2.5">{s.kelas}</td>
                <td className="px-4 py-2.5">{s.ekskul}</td>
                <td className="px-4 py-2.5 text-right">
                  <div className="flex justify-end gap-2">
                    <button type="button" onClick={() => onLihat(s)} className="press inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-[var(--card-border)] bg-[var(--card)] px-3 py-1.5 text-xs font-medium text-[var(--card-fg)] hover:bg-[var(--card-soft)]"><Eye className="h-3.5 w-3.5" />Lihat {label}</button>
                    <button type="button" onClick={() => onCetak(s)} className="press inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-orange-500 px-3 py-1.5 text-xs font-medium text-white hover:bg-orange-600"><Printer className="h-3.5 w-3.5" />Cetak {label}</button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

function RaportSheet({ st, penilaian, attendance, bulan, settings }: { st: Student; penilaian: Penilaian[]; attendance: Attendance[]; bulan: string; settings: SiteSettings }) {
  const rows = penilaian.filter((p) => p.siswaId === st._id && (!bulan || p.tanggal.startsWith(bulan))).sort((a, b) => a.tanggal.localeCompare(b.tanggal));
  // shortcut: absensi hanya dari bulan yang dimuat Dashboard; periode di luar jendela itu tidak muncul
  const att = attendance.filter((a) => a.siswaId === st._id && (!bulan || a.tanggal.startsWith(bulan)));
  const attCount = (k: Attendance["status"]) => att.filter((a) => a.status === k).length;
  const attPersen = att.length ? Math.round(attCount("H") / att.length * 100) : 0;
  const avg = rows.length ? Math.round(rows.reduce((n, p) => n + p.nilai, 0) / rows.length) : null;
  const periodeLabel = bulan ? pl(bulan) : "Semua Periode";

  return (
    <section className="print-sheet rounded-2xl border border-[var(--card-border)] bg-[var(--card)] p-6 shadow-sm sm:p-8">
      <div className="border-b-2 border-[var(--card-border)] pb-4 text-center">
        <p className="text-lg font-bold uppercase text-[var(--card-fg)]">{settings.namaSekolah}</p>
        <p className="text-xs text-[var(--card-muted)]">{settings.alamat} · Tahun Pelajaran {settings.tahunAjaran}</p>
        <p className="mt-3 inline-block rounded-full bg-orange-500/15 px-4 py-1 text-sm font-semibold text-orange-500">RAPORT EKSTRAKURIKULER</p>
      </div>

      <div className="mt-5 grid gap-x-6 text-sm sm:grid-cols-2">
        {[["Nama Siswa", st.nama], ["Kelas", st.kelas], ["Cabang Ekskul", st.ekskul], ["Pelatih", st.pelatih || "-"], ["Periode", periodeLabel], ["Predikat", avg !== null ? predikat(avg) : "Belum Dinilai"]].map(([k, v]) => (
          <div key={k} className="flex justify-between gap-3 border-b border-[var(--card-border)] py-2"><span className="text-[var(--card-muted)]">{k}</span><span className="font-medium text-[var(--card-fg)]">{v}</span></div>
        ))}
      </div>

      <h3 className="mt-7 text-sm font-bold text-[var(--card-fg)]">A. Nilai Materi Latihan</h3>
      <table className="mt-2 w-full border-collapse text-left text-sm">
        <thead className="bg-[var(--card-soft)] text-xs uppercase tracking-wide text-[var(--card-muted)]">
          <tr><th className="border border-[var(--card-border)] px-4 py-2">Nama Materi</th><th className="w-24 border border-[var(--card-border)] px-4 py-2">Nilai</th></tr>
        </thead>
        <tbody>
          {rows.length === 0 ? (
            <tr><td colSpan={2} className="border border-[var(--card-border)] px-4 py-8 text-center text-[var(--card-muted)]">Belum ada nilai materi untuk siswa ini pada periode tersebut.</td></tr>
          ) : rows.map((p) => (
            <tr key={p._id}>
              <td className="border border-[var(--card-border)] px-4 py-2.5 font-medium text-[var(--card-fg)]">{p.judul}</td>
              <td className="border border-[var(--card-border)] px-4 py-2.5 font-bold text-orange-500">{p.nilai}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <h3 className="mt-7 text-sm font-bold text-[var(--card-fg)]">B. Ketidakhadiran</h3>
      <table className="mt-2 w-full text-left text-sm">
        <thead className="border-b border-[var(--card-border)] bg-[var(--card-soft)] text-xs uppercase tracking-wide text-[var(--card-muted)]">
          <tr><th className="px-4 py-2">Keterangan</th><th className="w-32 px-4 py-2">Jumlah Hari</th></tr>
        </thead>
        <tbody className="divide-y divide-[var(--card-border)]">
          {(["H", "I", "S", "A"] as const).map((k) => (
            <tr key={k}><td className="px-4 py-2">{STATUS_LABEL[k]}</td><td className="px-4 py-2 font-medium text-[var(--card-fg)]">{attCount(k)}</td></tr>
          ))}
        </tbody>
      </table>
      <p className="mt-2 text-xs text-[var(--card-muted)]">Total catatan: {att.length} hari · Persentase kehadiran: {attPersen}%</p>
      <p className="mt-4 text-xs text-[var(--card-muted)]">Skala nilai 0–100 · Predikat: ≥90 Sangat Baik, ≥80 Baik, ≥70 Cukup, &lt;70 Perlu Perhatian.</p>

      <div className="mt-10 grid grid-cols-2 gap-8 text-center text-xs text-[var(--card-muted)]">
        <div><p>Pelatih Ekskul</p><div className="mb-2 h-16" /><p className="font-medium text-[var(--card-fg)]">{st.pelatih || "________________"}</p></div>
        <div><p>Mengetahui, Kepala Sekolah</p><div className="mb-2 h-16" /><p className="font-medium text-[var(--card-fg)]">{settings.kepalaSekolah}</p></div>
      </div>
    </section>
  );
}

export function RaportSection({ students, penilaian, attendance, settings }: { students: Student[]; penilaian: Penilaian[]; attendance: Attendance[]; settings: SiteSettings }) {
  const [cabor, setCabor] = useState("");
  const [bulan, setBulan] = useState("");
  const [lihat, setLihat] = useState<Student | null>(null);
  const [batch, setBatch] = useState<PrintBatch | null>(null);
  const done = useCallback(() => setBatch(null), []);
  const cabors = [...new Set(students.map((s) => s.ekskul).filter(Boolean))];
  const list = students.filter((s) => !cabor || s.ekskul === cabor);
  const sheet = (s: Student) => <RaportSheet st={s} penilaian={penilaian} attendance={attendance} bulan={bulan} settings={settings} />;
  const runBatch = (mode: "print" | "download", target: Student[]) => setBatch({ nodes: target.map(sheet), mode, name: `Raport-${cabor || "Semua"}${bulan ? "-" + bulan : ""}` });

  return (
    <>
      <DocumentTable items={students} title="Raport Ekskul" subtitle="Laporan nilai materi dan ketidakhadiran per siswa" label="Rapor"
        cabor={cabor} cabors={cabors} onChangeCabor={setCabor} periode={bulan} onChangePeriode={setBulan} showAllPeriodes
        onLihat={setLihat} onCetak={(s) => runBatch("print", [s])}
        onCetakSemua={() => runBatch("print", list)} onUnduhSemua={() => runBatch("download", list)} />
      {lihat ? (
        <div className="no-print fixed inset-0 z-[60] flex items-start justify-center overflow-y-auto bg-black/50 p-4" onClick={(e) => { if (e.target === e.currentTarget) setLihat(null); }}>
          <div className="anim-fade-up my-4 w-full max-w-3xl rounded-2xl border border-[var(--card-border)] bg-[var(--card)] shadow-xl">
            <div className="flex items-center justify-between gap-3 border-b border-[var(--card-border)] px-5 py-3">
              <p className="text-sm font-semibold text-[var(--card-fg)]">Rapor — {lihat.nama}</p>
              <div className="flex gap-2">
                <button type="button" onClick={() => runBatch("print", [lihat])} className={btn}><Printer className="mr-1.5 inline h-4 w-4" />Cetak Rapor</button>
                <button type="button" onClick={() => setLihat(null)} aria-label="Tutup" className="press rounded-lg p-1.5 text-[var(--card-muted)] hover:bg-[var(--card-soft)]"><X className="h-5 w-5" /></button>
              </div>
            </div>
            <div className="p-4 sm:p-6">{sheet(lihat)}</div>
          </div>
        </div>
      ) : null}
      <SheetPrintHost batch={batch} onDone={done} />
    </>
  );
}

function defaultCertText(jenis: string, r: RecapRow, monthLabel: string, namaSekolah: string) {
  if (jenis === "Kehadiran") return {
    judul: `Penghargaan Kehadiran Ekstrakurikuler ${r.ekskul}`,
    ket: `Atas tingkat kehadiran ${r.persen}% dengan predikat ${predikat(r.persen)} selama periode ${monthLabel}.`,
  };
  if (jenis === "Prestasi Lomba") return {
    judul: "Prestasi Lomba Ekstrakurikuler",
    ket: `Atas capaian dan dedikasi luar biasa dalam kegiatan ${r.ekskul} ${namaSekolah}.`,
  };
  if (jenis === "Penghargaan Khusus") return {
    judul: "Penghargaan Khusus",
    ket: `Atas dedikasi, kedisiplinan, dan sikap positif dalam kegiatan ekstrakurikuler ${r.ekskul}.`,
  };
  return {
    judul: `Sertifikat Partisipasi Ekstrakurikuler ${r.ekskul}`,
    ket: `Atas partisipasi aktif dalam kegiatan ekstrakurikuler ${r.ekskul} periode ${monthLabel}.`,
  };
}

function certSvgFor(r: RecapRow, index: number, monthLabel: string, settings: SiteSettings) {
  const d = defaultCertText("Partisipasi", r, monthLabel, settings.namaSekolah);
  const tgl = todayLocal();
  return certSvg({
    sekolah: settings.namaSekolah, jenis: "Partisipasi", nama: r.nama, judul: d.judul, ket: d.ket,
    kota: settings.alamat.split(",")[0].trim() || "Semarang", tgl,
    ttd1: r.pelatih || "", ttd2: settings.kepalaSekolah || "", peran2: "Kepala Sekolah",
    no: `SRT/${tgl.slice(0, 4)}/${String(index + 1).padStart(3, "0")}`,
    logo: DEFAULT_SCHOOL_LOGO, clipId: `lgc-${r._id}`,
  });
}

function printCertPages(svgs: string[]) {
  const el = document.getElementById("certprint");
  if (!el) return;
  el.innerHTML = svgs.map((s) => `<div class="cert-page">${s}</div>`).join("");
  document.body.classList.remove("sheet-print-mode");
  document.body.classList.add("cert-print-mode");
  setTimeout(() => {
    window.print();
    el.innerHTML = "";
    document.body.classList.remove("cert-print-mode");
  }, 60);
}

function CertEditor({ r, index, monthLabel, settings, onSelectStudent, allRecap }: {
  r: RecapRow; index: number; monthLabel: string; settings: SiteSettings;
  onSelectStudent: (id: string) => void; allRecap: RecapRow[];
}) {
  const d0 = defaultCertText("Partisipasi", r, monthLabel, settings.namaSekolah);
  const [jenis, setJenis] = useState<string>("Partisipasi");
  const [judul, setJudul] = useState(d0.judul);
  const [ket, setKet] = useState(d0.ket);
  const [tgl, setTgl] = useState(todayLocal());
  const [kota, setKota] = useState(settings.alamat.split(",")[0].trim() || "Semarang");
  const [ttd1, setTtd1] = useState(r.pelatih || "");
  const [ttd2, setTtd2] = useState(settings.kepalaSekolah || "");
  const [no, setNo] = useState(`SRT/${tgl.slice(0, 4)}/${String(index + 1).padStart(3, "0")}`);
  const [logo, setLogo] = useState(DEFAULT_SCHOOL_LOGO);
  const [errMsg, setErrMsg] = useState("");

  const certData = {
    sekolah: settings.namaSekolah, jenis, nama: r.nama, judul, ket, kota, tgl,
    ttd1, ttd2, peran2: "Kepala Sekolah", no, logo,
  };
  const previewSvg = certSvg({ ...certData, clipId: "lgc-preview" });
  const printSvg = certSvg({ ...certData, clipId: "lgc-print" });

  // #certprint is rendered as a direct child of <body> in RootLayout (used by @media print rules).
  useEffect(() => {
    const el = document.getElementById("certprint");
    if (!el) return;
    el.innerHTML = printSvg;
    document.body.classList.add("cert-print-mode");
    return () => { el.innerHTML = ""; document.body.classList.remove("cert-print-mode"); };
  }, [printSvg]);

  const changeJenis = (j: string) => {
    setJenis(j);
    const d = defaultCertText(j, r, monthLabel, settings.namaSekolah);
    setJudul(d.judul);
    setKet(d.ket);
  };

  const changeLogo = (file?: File) => {
    if (!file) return;
    if (file.size > 1024 * 1024) { setErrMsg("Ukuran logo maksimal 1 MB."); return; }
    const fr = new FileReader();
    fr.onload = () => { setLogo(String(fr.result || DEFAULT_SCHOOL_LOGO)); setErrMsg(""); };
    fr.readAsDataURL(file);
  };

  const dlCert = () => {
    const im = new Image();
    im.onload = () => {
      const cv = document.createElement("canvas");
      cv.width = 2246; cv.height = 1588;
      const g = cv.getContext("2d");
      if (!g) { setErrMsg("Gambar tidak bisa dibuat. Gunakan Cetak / Simpan PDF."); return; }
      g.fillStyle = "#fff"; g.fillRect(0, 0, cv.width, cv.height);
      g.drawImage(im, 0, 0, cv.width, cv.height);
      cv.toBlob((b) => {
        if (!b) { setErrMsg("Gambar tidak bisa dibuat. Gunakan Cetak / Simpan PDF."); return; }
        const a = document.createElement("a");
        a.href = URL.createObjectURL(b);
        a.download = "Sertifikat-" + no.replace(/\//g, "-") + ".png";
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 3000);
      });
    };
    im.onerror = () => setErrMsg("Gambar tidak bisa dibuat. Gunakan Cetak / Simpan PDF.");
    im.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(printSvg);
  };

  const shareCert = () => {
    setErrMsg("");
    waOpen("", `Sertifikat ${judul} atas nama ${r.nama}\nNo. ${no} - ${tglPanjang(tgl)}\n${settings.namaSekolah}`);
  };

  return (
    <>
      <div className="grid gap-5 lg:grid-cols-[22rem_1fr]">
        <section className="anim-fade-up h-fit rounded-2xl border border-[var(--card-border)] bg-[var(--card)] p-5 shadow-sm">
          <h2 className="text-base font-semibold text-[var(--card-fg)]">Data sertifikat</h2>
          <p className="mt-1 text-xs text-[var(--card-muted)]">Ubah isi sertifikat — hasil cetak A4 lanskap mengikuti pratinjau.</p>
          <div className="mt-4 space-y-3">
            <Field label="Siswa">
              <select value={r._id} onChange={(e) => onSelectStudent(e.target.value)} className={inp}>
                {allRecap.map((s) => <option key={s._id} value={s._id}>{s.nama} — {s.kelas} ({s.ekskul})</option>)}
              </select>
            </Field>
            <Field label="Jenis">
              <select value={jenis} onChange={(e) => changeJenis(e.target.value)} className={inp}>
                {JENIS_SERT.map((j) => <option key={j} value={j}>{j}</option>)}
              </select>
            </Field>
            <Field label="Judul"><input value={judul} onChange={(e) => setJudul(e.target.value)} className={inp} /></Field>
            <Field label="Keterangan (opsional)"><textarea rows={3} value={ket} onChange={(e) => setKet(e.target.value)} className={inp} /></Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Tanggal terbit"><input type="date" value={tgl} onChange={(e) => setTgl(e.target.value)} className={inp} /></Field>
              <Field label="Kota"><input value={kota} onChange={(e) => setKota(e.target.value)} className={inp} /></Field>
            </div>
            <Field label="Nomor sertifikat"><input value={no} onChange={(e) => setNo(e.target.value)} className={inp} placeholder="SRT/2026/001" /></Field>
            <Field label="Penandatangan 1 (Pelatih)"><input value={ttd1} onChange={(e) => setTtd1(e.target.value)} className={inp} /></Field>
            <Field label="Penandatangan 2 (Kepala Sekolah)"><input value={ttd2} onChange={(e) => setTtd2(e.target.value)} className={inp} /></Field>
            <Field label="Logo sekolah (opsional, PNG/JPG maks. 1 MB)">
              <input type="file" accept="image/png,image/jpeg,image/svg+xml" onChange={(e) => changeLogo(e.target.files?.[0])} className={inp + " text-xs file:mr-2 file:rounded file:border-0 file:bg-orange-500/10 file:px-2 file:py-1 file:text-orange-600"} />
            </Field>
            {logo !== DEFAULT_SCHOOL_LOGO ? <button type="button" onClick={() => setLogo(DEFAULT_SCHOOL_LOGO)} className="text-xs font-medium text-orange-500 hover:underline">Kembali ke logo default</button> : null}
          </div>
        </section>

        <section className="min-w-0">
          <div className="overflow-hidden rounded-2xl border border-[var(--card-border)] bg-white shadow-sm">
            <div dangerouslySetInnerHTML={{ __html: previewSvg }} />
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            <button type="button" onClick={() => window.print()} className={btn}><Printer className="mr-1.5 inline h-4 w-4" />Cetak / Simpan PDF</button>
            <button type="button" onClick={dlCert} className="press rounded-lg border border-[var(--card-border)] bg-[var(--card)] px-4 py-2 text-sm font-medium text-[var(--card-fg)] hover:bg-[var(--card-soft)]"><Download className="mr-1.5 inline h-4 w-4" />Unduh gambar</button>
            <button type="button" onClick={shareCert} className="press rounded-lg bg-green-700 px-4 py-2 text-sm font-medium text-white hover:bg-green-800"><Share2 className="mr-1.5 inline h-4 w-4" />Bagikan ke WhatsApp</button>
          </div>
          {errMsg ? <p className="mt-2 text-sm text-red-600">{errMsg}</p> : null}
          <p className="mt-3 text-xs text-[var(--card-muted)]">Tips: pada dialog Cetak, pilih kertas A4 lanskap dan centang &ldquo;Background graphics / Grafik latar belakang&rdquo; agar warna bingkai dan gelombang tercetak sempurna. Logo default adalah emblem contoh — unggah logo resmi sekolah bila tersedia.</p>
        </section>
      </div>
    </>
  );
}

export function SertifikatSection({ recap, month, monthLabel, settings, onChangeMonth }: { recap: RecapRow[]; month: string; monthLabel: string; settings: SiteSettings; onChangeMonth: (m: string) => void }) {
  const [cabor, setCabor] = useState("");
  const [lihat, setLihat] = useState<RecapRow | null>(null);
  const cabors = [...new Set(recap.map((r) => r.ekskul).filter(Boolean))];
  const list = recap.filter((r) => !cabor || r.ekskul === cabor);
  const svgs = () => list.map((r, i) => certSvgFor(r, i, monthLabel, settings));

  return (
    <>
      <DocumentTable items={recap} title="Cetak Sertifikat" subtitle={`Sertifikat partisipasi dan penghargaan siswa — ${monthLabel}`} label="Sertifikat"
        cabor={cabor} cabors={cabors} onChangeCabor={setCabor} periode={month} onChangePeriode={onChangeMonth} showAllPeriodes={false}
        onLihat={(s) => setLihat(recap.find((x) => x._id === s._id) || null)}
        onCetak={(s) => {
          const r = recap.find((x) => x._id === s._id);
          if (r) printCertPages([certSvgFor(r, Math.max(0, recap.indexOf(r)), monthLabel, settings)]);
        }}
        onCetakSemua={() => printCertPages(svgs())}
        onUnduhSemua={() => downloadDocumentHtml(svgs().map((s) => `<div class="cert-page">${s}</div>`).join(""), `Sertifikat-${cabor || "Semua"}-${month}`, true)} />
      {lihat ? (
        <div className="no-print fixed inset-0 z-[60] flex items-start justify-center overflow-y-auto bg-black/50 p-4" onClick={(e) => { if (e.target === e.currentTarget) setLihat(null); }}>
          <div className="anim-fade-up my-4 w-full max-w-6xl rounded-2xl border border-[var(--card-border)] bg-[var(--card)] shadow-xl">
            <div className="flex items-center justify-between gap-3 border-b border-[var(--card-border)] px-5 py-3">
              <p className="text-sm font-semibold text-[var(--card-fg)]">Sertifikat — {lihat.nama}</p>
              <button type="button" onClick={() => setLihat(null)} aria-label="Tutup" className="press rounded-lg p-1.5 text-[var(--card-muted)] hover:bg-[var(--card-soft)]"><X className="h-5 w-5" /></button>
            </div>
            <div className="p-4 sm:p-6">
              <CertEditor key={lihat._id + "-" + Math.max(0, recap.indexOf(lihat)) + "-" + month} r={lihat} index={Math.max(0, recap.indexOf(lihat))} monthLabel={monthLabel} settings={settings} allRecap={list} onSelectStudent={(id) => setLihat(recap.find((x) => x._id === id) || null)} />
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}

const SPP_BADGE: Record<SppTagihanStatus, [string, string, string]> = {
  Lunas: ["#DCFCE7", "#14532D", "#16A34A"],
  Sebagian: ["#FEF3C7", "#78350F", "#D97706"],
  "Belum bayar": ["#E2E8F0", "#334155", "#64748B"],
  Terlambat: ["#FEE2E2", "#7F1D1D", "#DC2626"],
};

function SppBadge({ st }: { st: SppTagihanStatus }) {
  const [bg, fg, dot] = SPP_BADGE[st];
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-bold" style={{ background: bg, color: fg }}>
      <span className="h-2 w-2 rounded-full" style={{ background: dot }} />{st}
    </span>
  );
}

function SppPayPanel({ t, today, onClose }: { t: Spp; today: string; onClose: () => void }) {
  const sisa = sppStat(t, today).sisa;
  const [state, action, pending] = useActionState(async (prev: ActionState | undefined, form: FormData) => {
    const r = await catatBayarSpp(prev, form);
    if (r?.ok) onClose();
    return r;
  }, undefined);
  return (
    <div className="mb-4 rounded-2xl border-2 border-orange-500/60 bg-[var(--card)] p-5 shadow-sm">
      <h2 className="text-base font-semibold text-[var(--card-fg)]">Catat pembayaran · {t.nama} · {pl(t.bulan)}</h2>
      <p className="mt-1 text-sm font-medium text-[var(--card-muted)]">Sisa tagihan {rp(sisa)}</p>
      <form action={action} className="mt-4">
        <input type="hidden" name="id" value={t._id} />
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="Jumlah (Rp)"><input type="number" name="jumlah" min={1} max={sisa} required defaultValue={sisa} className={inp} /></Field>
          <Field label="Metode">
            <select name="metode" defaultValue="Tunai" className={inp}>
              <option value="Tunai">Tunai</option>
              <option value="Transfer">Transfer</option>
              <option value="QRIS">QRIS</option>
            </select>
          </Field>
          <Field label="Referensi"><input name="ref" placeholder="Opsional" className={inp} /></Field>
        </div>
        {state?.error ? <p className="mt-3 text-sm text-red-600">{state.error}</p> : null}
        <div className="mt-4 flex flex-wrap gap-2">
          <button type="submit" disabled={pending} className={btn}>{pending ? "Menyimpan..." : "Simpan pembayaran"}</button>
          <button type="button" onClick={onClose} className="press rounded-lg border border-[var(--card-border)] px-5 py-2 text-sm font-medium text-[var(--card-fg)] hover:bg-[var(--card-soft)]">Batal</button>
        </div>
      </form>
    </div>
  );
}

export function SppSection({ spp, students, month, namaSekolah }: { spp: Spp[]; students: Student[]; month: string; namaSekolah: string }) {
  const today = todayLocal();
  const [pf, setPf] = useState(month);
  const [payId, setPayId] = useState("");
  const [editing, setEditing] = useState<Spp | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [waError, setWaError] = useState("");
  const [gBulan, setGBulan] = useState(month);
  const [gNominal, setGNominal] = useState("50000");
  const [gTempo, setGTempo] = useState(mAdd(month, 1) + "-12");

  const [formState, formAction, formPending] = useActionState(async (prev: ActionState | undefined, form: FormData) => {
    const r = await saveSpp(prev, form);
    if (r?.ok) { setEditing(null); setShowForm(false); }
    return r;
  }, undefined);
  const [genState, genAction, genPending] = useActionState(async (prev: ActionState | undefined, form: FormData) => {
    const r = await buatTagihanBulanan(prev, form);
    if (r?.ok) { setPf(String(form.get("bulan") || prev)); setPayId(""); }
    return r;
  }, undefined);

  const per = [...new Set([month, pf, ...spp.map((t) => t.bulan)].filter(Boolean))].sort().reverse();
  const activePf = per.includes(pf) ? pf : per[0];
  const cur = spp.filter((t) => t.bulan === activePf);
  const sum = (a: Spp[], f: (t: Spp) => number) => a.reduce((x, t) => x + f(t), 0);

  const cards = [
    { label: "Total tagihan", value: rp(sum(cur, (t) => t.nominal)), Icon: Receipt },
    { label: "Terkumpul", value: rp(sum(cur, (t) => t.dibayar)), Icon: Banknote },
    { label: "Belum lunas", value: cur.filter((t) => sppStat(t, today).sisa > 0).length + " siswa", Icon: CircleAlert },
    { label: "Total tunggakan", value: rp(sum(spp, (t) => sppStat(t, today).sisa)), Icon: Wallet },
  ];

  const pt = spp.find((t) => t._id === payId) || null;
  const closeModal = () => { setEditing(null); setShowForm(false); };

  function sppMsg(t: Spp) {
    const s = sppStat(t, today);
    return `Yth. Bapak/Ibu orang tua/wali dari ${t.nama},\n\nMengingatkan SPP ${namaSekolah} bulan ${pl(t.bulan)}:\n- Tagihan: ${rp(t.nominal)}\n- Sudah dibayar: ${rp(t.dibayar)}\n- Sisa: ${rp(s.sisa)}\n- Jatuh tempo: ${fdt(t.tempo)}\n\nMohon konfirmasi jika sudah membayar. Terima kasih.\n${namaSekolah}`;
  }
  function openSppWA(t: Spp) {
    const stu = students.find((s) => s._id === t.siswaId);
    const n = waNum(stu?.hp);
    if (!n) { setWaError(`Nomor HP orang tua/wali ${t.nama} belum diisi atau tidak valid. Lengkapi di menu Daftar Siswa.`); return; }
    setWaError("");
    waOpen(n, sppMsg(t));
  }
  function shareSppRekap() {
    const bl = cur.filter((t) => sppStat(t, today).sisa > 0);
    setWaError("");
    waOpen("", `Rekap SPP ${pl(activePf)} - ${namaSekolah}\n\nTotal tagihan: ${rp(sum(cur, (t) => t.nominal))}\nTerkumpul: ${rp(sum(cur, (t) => t.dibayar))}\nBelum lunas: ${bl.length} dari ${cur.length} siswa\n` + (bl.length ? "\nBelum lunas:\n" + bl.map((t, i) => `${i + 1}. ${t.nama} - sisa ${rp(sppStat(t, today).sisa)}`).join("\n") : "\nSemua tagihan sudah lunas."));
  }

  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-[var(--card-fg)]">Administrasi SPP</h1>
          <p className="text-sm text-[var(--card-muted)]">Tagihan, pembayaran, dan tunggakan</p>
        </div>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {cards.map(({ label, value, Icon }) => (
          <div key={label} className="card-hover rounded-2xl border border-[var(--card-border)] bg-[var(--card)] p-4 shadow-sm">
            <Icon className="h-6 w-6 text-orange-500" />
            <p className="mt-2 text-lg font-bold tabular-nums text-[var(--card-fg)] sm:text-xl">{value}</p>
            <p className="mt-0.5 text-sm font-medium text-[var(--card-muted)]">{label}</p>
          </div>
        ))}
      </div>

      <div className="no-print mt-4 flex gap-2 overflow-x-auto pb-1">
        {per.map((p) => (
          <button key={p} type="button" aria-pressed={activePf === p} onClick={() => { setPf(p); setPayId(""); }} className={`press shrink-0 rounded-full border px-4 py-2 text-sm font-semibold ${activePf === p ? "border-orange-500 bg-orange-500 text-white" : "border-[var(--card-border)] bg-[var(--card)] text-[var(--card-fg)] hover:bg-[var(--card-soft)]"}`}>
            {pl(p)}
          </button>
        ))}
      </div>

      <div className="no-print mt-3 flex flex-wrap items-center gap-2">
        <button type="button" onClick={shareSppRekap} className="press inline-flex items-center gap-2 rounded-lg bg-green-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-green-800">
          <Share2 className="h-4 w-4" />Bagikan rekap ke WhatsApp
        </button>
        <button type="button" onClick={() => { setEditing(null); setShowForm(true); }} className="press inline-flex items-center gap-1.5 rounded-lg border border-[var(--card-border)] bg-[var(--card)] px-4 py-2.5 text-sm font-semibold text-[var(--card-fg)] hover:bg-[var(--card-soft)]">
          <Plus className="h-4 w-4" />Tagihan manual
        </button>
        {waError ? <p className="w-full text-sm text-red-600">{waError}</p> : null}
      </div>

      <div className="mt-4">
        {pt ? (
          <div className="no-print">
            <SppPayPanel key={pt._id} t={pt} today={today} onClose={() => setPayId("")} />
          </div>
        ) : null}
        <section className="anim-fade-up min-w-0 overflow-x-auto rounded-2xl border border-[var(--card-border)] bg-[var(--card)] shadow-sm">
          <table className="w-full min-w-[880px] text-left text-sm">
            <thead className="bg-[var(--card-soft)] text-xs font-semibold text-[var(--card-muted)]">
              <tr>
                {["Siswa", "Kelas", "Tagihan", "Dibayar", "Sisa", "Jatuh tempo", "Status", "Aksi"].map((h) => (
                  <th key={h} className={`px-4 py-2.5 ${h === "Aksi" ? "no-print" : ""}`}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--card-border)]">
              {cur.length === 0 ? (
                <tr><td colSpan={8} className="px-4 py-6 text-center text-[var(--card-muted)]">Belum ada tagihan. Buat tagihan di bawah.</td></tr>
              ) : cur.map((t) => {
                const s = sppStat(t, today);
                return (
                  <tr key={t._id} className="hover:bg-[var(--card-soft)]">
                    <td className="px-4 py-3">
                      <span className="font-semibold text-[var(--card-fg)]">{t.nama}</span>
                      {t.ekskul ? <span className="block text-xs text-[var(--card-muted)]">{t.ekskul}</span> : null}
                    </td>
                    <td className="px-4 py-3 text-[var(--card-fg)]">{t.kelas || "-"}</td>
                    <td className="px-4 py-3 tabular-nums text-[var(--card-fg)]">{rp(t.nominal)}</td>
                    <td className="px-4 py-3 tabular-nums text-[var(--card-fg)]">{rp(t.dibayar)}</td>
                    <td className="px-4 py-3 tabular-nums text-[var(--card-fg)]">{rp(s.sisa)}</td>
                    <td className="whitespace-nowrap px-4 py-3 text-[var(--card-muted)]">{fdt(t.tempo)}</td>
                    <td className="px-4 py-3"><SppBadge st={s.st} /></td>
                    <td className="no-print px-4 py-3">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {s.sisa > 0 ? (
                          <>
                            <button type="button" onClick={() => setPayId(t._id === payId ? "" : t._id)} className="press rounded-lg bg-orange-500 px-3 py-1.5 text-xs font-semibold text-white hover:bg-orange-600">Catat bayar</button>
                            <button type="button" onClick={() => openSppWA(t)} aria-label={`Kirim tagihan ${t.nama} lewat WhatsApp`} className="press inline-flex items-center gap-1 rounded-lg bg-green-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-green-800"><MessageCircle className="h-3.5 w-3.5" />WA</button>
                          </>
                        ) : null}
                        <button type="button" onClick={() => { setEditing(t); setShowForm(true); }} aria-label={`Edit tagihan ${t.nama}`} title="Edit tagihan" className="press rounded-lg p-1.5 text-[var(--card-muted)] ring-1 ring-[var(--card-border)] hover:text-orange-500"><Pencil className="h-3.5 w-3.5" /></button>
                        <DeleteForm action={deleteSpp} confirmText={`Hapus tagihan ${t.nama} (${pl(t.bulan)})?`}>
                          <input type="hidden" name="id" value={t._id} />
                          <button aria-label={`Hapus tagihan ${t.nama}`} title="Hapus tagihan" className="press rounded-lg p-1.5 text-red-600 ring-1 ring-[var(--card-border)] hover:bg-red-500/10"><Trash2 className="h-3.5 w-3.5" /></button>
                        </DeleteForm>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </section>
      </div>

      <section className="no-print anim-fade-up mt-5 rounded-2xl border border-[var(--card-border)] bg-[var(--card)] p-5 shadow-sm">
        <h2 className="text-base font-semibold text-[var(--card-fg)]">Buat tagihan bulanan</h2>
        <p className="mt-1 text-sm text-[var(--card-muted)]">Dibuat untuk semua siswa yang belum punya tagihan pada periode itu.</p>
        <form action={genAction} className="mt-4">
          <div className="grid gap-3 sm:grid-cols-3">
            <Field label="Periode">
              <input type="month" name="bulan" required value={gBulan} onChange={(e) => { const v = e.target.value; setGBulan(v); if (v) setGTempo(mAdd(v, 1) + "-12"); }} className={inp} />
            </Field>
            <Field label="Nominal per siswa (Rp)">
              <input type="number" name="nominal" min={1} required value={gNominal} onChange={(e) => setGNominal(e.target.value)} className={inp} />
            </Field>
            <Field label="Jatuh tempo">
              <input type="date" name="tempo" required value={gTempo} onChange={(e) => setGTempo(e.target.value)} className={inp} />
            </Field>
          </div>
          {genState?.error ? <p className="mt-3 text-sm text-red-600">{genState.error}</p> : null}
          {genState?.ok && genState.message ? <p className="mt-3 text-sm text-green-700 dark:text-green-400">{genState.message}</p> : null}
          <button type="submit" disabled={genPending || !gBulan} className={btn + " mt-4"}>{genPending ? "Membuat..." : "Buat tagihan"}</button>
        </form>
      </section>

      {showForm ? (
        <div className="no-print fixed inset-0 z-[60] flex items-center justify-center bg-black/40 p-4" onClick={(e) => { if (e.target === e.currentTarget) closeModal(); }}>
          <section className="anim-fade-up max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-[var(--card-border)] bg-[var(--card)] p-5 shadow-xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-[var(--card-fg)]">{editing ? "Edit tagihan SPP" : "Tambah tagihan SPP"}</h2>
                <p className="mt-1 text-xs text-[var(--card-muted)]">Pembayaran dicatat lewat tombol &ldquo;Catat bayar&rdquo; di tabel.</p>
              </div>
              <button type="button" onClick={closeModal} className="press rounded-lg p-1.5 text-[var(--card-muted)] hover:bg-[var(--card-soft)]" aria-label="Tutup"><X className="h-5 w-5" /></button>
            </div>
            <form key={editing ? editing._id : `new-${activePf}`} action={formAction} className="mt-4 space-y-3">
              <input type="hidden" name="id" value={editing?._id || ""} />
              {editing ? <input type="hidden" name="siswaId" value={editing.siswaId} /> : null}
              <Field label="Siswa *">
                {editing ? (
                  <input readOnly value={`${editing.nama} — ${editing.kelas} (${editing.ekskul})`} className={inp + " bg-[var(--card-soft)]"} />
                ) : (
                  <select name="siswaId" required defaultValue="" className={inp}>
                    <option value="">Pilih siswa...</option>
                    {students.map((s) => <option key={s._id} value={s._id}>{s.nama} — {s.kelas} ({s.ekskul})</option>)}
                  </select>
                )}
              </Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Periode *"><input type="month" name="bulan" required readOnly={!!editing} defaultValue={editing?.bulan || activePf} className={inp + (editing ? " bg-[var(--card-soft)]" : "")} /></Field>
                <Field label="Nominal (Rp) *"><input type="number" name="nominal" required min={1} defaultValue={editing?.nominal ?? 50000} className={inp} /></Field>
              </div>
              <Field label="Jatuh tempo *"><input type="date" name="tempo" required defaultValue={editing?.tempo || mAdd(activePf, 1) + "-12"} className={inp} /></Field>
              <Field label="Keterangan"><input name="keterangan" defaultValue={editing?.keterangan || ""} className={inp} placeholder="Opsional" /></Field>
              {formState?.error ? <p className="text-sm text-red-600">{formState.error}</p> : null}
              <div className="flex gap-2 pt-1">
                <button type="submit" disabled={formPending} className={btn}>{formPending ? "Menyimpan..." : "Simpan tagihan"}</button>
                <button type="button" onClick={closeModal} className="press rounded-lg px-3 py-2 text-sm text-[var(--card-muted)] ring-1 ring-[var(--card-border)]">Batal</button>
              </div>
            </form>
          </section>
        </div>
      ) : null}
    </>
  );
}

export function JadwalLatihanSection({ jadwal, coaches, isAdmin, ekskulList }: { jadwal: Jadwal[]; coaches: CoachInfo[]; isAdmin: boolean; ekskulList: string[] }) {
  const [editing, setEditing] = useState<Jadwal | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [ver, setVer] = useState(0);
  const [state, action, pending] = useActionState(async (prev: ActionState | undefined, form: FormData) => {
    const r = await saveJadwal(prev, form);
    if (r?.ok) { setEditing(null); setShowForm(false); setVer((v) => v + 1); }
    return r;
  }, undefined);
  const hariIni = HARI[new Date().getDay()];
  const days = ["Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu", "Minggu"].filter((h) => jadwal.some((j) => j.hari === h));
  const close = () => { setEditing(null); setShowForm(false); };

  return (
    <>
      <div className="mb-6 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-[var(--card-fg)]">Jadwal Latihan</h1>
          <p className="text-sm text-[var(--card-muted)]">Jadwal latihan ekstrakurikuler per cabang dan pelatih</p>
        </div>
        <div className="flex flex-wrap gap-2 no-print">
          <button onClick={() => window.print()} className="press rounded-lg bg-[var(--card-soft)] px-4 py-2 text-sm font-medium text-[var(--card-fg)] ring-1 ring-[var(--card-border)] hover:bg-[var(--shell-hover)]">Cetak</button>
          {isAdmin ? <button onClick={() => { setEditing(null); setShowForm(true); }} className="press inline-flex items-center gap-2 rounded-lg bg-orange-500 px-4 py-2 text-sm font-medium text-white hover:bg-orange-600 hover:shadow-[0_8px_20px_-8px_rgba(249,115,22,0.7)]"><Plus className="h-4 w-4" /> Tambah Jadwal</button> : null}
        </div>
      </div>

      {showForm || editing ? (
        <div className="no-print fixed inset-0 z-[60] flex items-center justify-center bg-black/40 p-4" onClick={(e) => { if (e.target === e.currentTarget) close(); }}>
          <section className="anim-fade-up max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-[var(--card-border)] bg-[var(--card)] p-5 shadow-xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-[var(--card-fg)]">{editing ? "Edit Jadwal" : "Tambah Jadwal"}</h2>
                <p className="mt-1 text-xs text-[var(--card-muted)]">Atur hari dan jam latihan untuk cabang ekskul.</p>
              </div>
              <button type="button" onClick={close} className="press rounded-lg p-1.5 text-[var(--card-muted)] hover:bg-[var(--card-soft)]" aria-label="Tutup"><X className="h-5 w-5" /></button>
            </div>
            <form key={editing ? editing._id : `new-${ver}`} action={action} className="mt-4 space-y-3">
              <input type="hidden" name="id" value={editing?._id || ""} />
              <Field label="Cabang ekskul *">
                <select name="ekskul" required defaultValue={editing?.ekskul || ""} className={inp}>
                  <option value="">Pilih ekskul...</option>
                  {ekskulList.map((e) => <option key={e} value={e}>{e}</option>)}
                </select>
              </Field>
              <Field label="Pelatih *">
                <select name="pelatih" required defaultValue={editing?.pelatih || ""} className={inp}>
                  <option value="">Pilih pelatih...</option>
                  {coaches.filter((c) => c.username).map((c) => <option key={c.nama} value={c.nama}>{c.nama}</option>)}
                  {editing?.pelatih && !coaches.some((c) => c.username && c.nama === editing.pelatih) ? <option value={editing.pelatih}>{editing.pelatih} (belum terdaftar)</option> : null}
                </select>
              </Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Hari *">
                  <select name="hari" required defaultValue={editing?.hari || "Senin"} className={inp}>
                    {HARI.map((h) => <option key={h} value={h}>{h}</option>)}
                  </select>
                </Field>
                <Field label="Jam *"><input name="jam" required defaultValue={editing?.jam || ""} className={inp} placeholder="15.00-17.00" /></Field>
              </div>
              <Field label="Keterangan"><input name="keterangan" defaultValue={editing?.keterangan || ""} className={inp} placeholder="Opsional, mis. Lapangan sekolah" /></Field>
              {state?.error ? <p className="text-sm text-red-600">{state.error}</p> : null}
              <div className="flex gap-2 pt-1">
                <button type="submit" disabled={pending} className={btn}>{pending ? "Menyimpan..." : editing ? "Simpan perubahan" : "Tambah jadwal"}</button>
                <button type="button" onClick={close} className="press rounded-lg px-4 py-2 text-sm text-[var(--card-muted)] ring-1 ring-[var(--card-border)] hover:bg-[var(--card-soft)]">Batal</button>
              </div>
            </form>
          </section>
        </div>
      ) : null}

      {days.length === 0 ? (
        <section className="rounded-2xl border border-[var(--card-border)] bg-[var(--card)] p-10 text-center shadow-sm">
          <CalendarDays className="mx-auto h-9 w-9 text-orange-500" />
          <p className="mt-3 text-sm text-[var(--card-muted)]">Belum ada jadwal latihan.</p>
        </section>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {days.map((hari) => (
            <section key={hari} className={`anim-fade-up rounded-2xl border bg-[var(--card)] p-5 shadow-sm ${hari === hariIni ? "border-orange-500/50 ring-1 ring-orange-500/20" : "border-[var(--card-border)]"}`}>
              <div className="mb-3 flex items-center justify-between">
                <h2 className="text-base font-semibold text-[var(--card-fg)]">{hari}</h2>
                {hari === hariIni ? <span className="rounded-full bg-orange-500/15 px-2.5 py-0.5 text-xs font-medium text-orange-500 ring-1 ring-orange-500/30">Hari ini</span> : null}
              </div>
              <div className="space-y-3">
                {jadwal.filter((j) => j.hari === hari).map((j) => (
                  <div key={j._id} className="flex items-start justify-between gap-3 rounded-xl border border-[var(--card-border)] bg-[var(--card-soft)] p-3">
                    <div className="flex min-w-0 items-start gap-3">
                      <span className="min-w-[7.5rem] shrink-0 rounded-xl bg-orange-500/15 px-3.5 py-2 text-center text-lg font-bold text-orange-500">{j.jam || "-"}</span>
                      <div className="min-w-0">
                        <p className="font-medium text-[var(--card-fg)]">{j.ekskul}</p>
                        <p className="mt-0.5 text-xs text-[var(--card-muted)]">Pelatih: {j.pelatih || "-"}</p>
                        {j.keterangan ? <p className="mt-0.5 text-xs text-[var(--card-muted)]">{j.keterangan}</p> : null}
                      </div>
                    </div>
                    {isAdmin ? <div className="no-print flex shrink-0 flex-wrap items-center gap-2 text-xs">
                      <button onClick={() => { setEditing(j); setShowForm(true); }} className="press font-medium text-orange-500 hover:underline">Edit</button>
                      <DeleteForm action={deleteJadwal} confirmText={`Hapus jadwal ${j.ekskul} (${hari})?`}>
                        <input type="hidden" name="id" value={j._id} />
                        <button className="press font-medium text-red-600 hover:underline">Hapus</button>
                      </DeleteForm>
                    </div> : null}
                  </div>
                ))}
              </div>
            </section>
          ))}
        </div>
      )}
    </>
  );
}

export function PengaturanSection({ settings }: { settings: SiteSettings }) {
  const [ver, setVer] = useState(0);
  const [state, action, pending] = useActionState(async (prev: ActionState | undefined, form: FormData) => {
    const r = await saveSettings(prev, form);
    if (r?.ok) setVer((v) => v + 1);
    return r;
  }, undefined);
  return (
    <>
      <div className="mb-5"><h1 className="text-xl font-semibold text-[var(--card-fg)]">Pengaturan Web</h1><p className="text-sm text-[var(--card-muted)]">Identitas sekolah yang dipakai pada raport dan sertifikat</p></div>
      <section className="anim-fade-up max-w-2xl rounded-2xl border border-[var(--card-border)] bg-[var(--card)] p-5 shadow-sm">
        <form key={ver} action={action} className="space-y-3">
          <Field label="Nama sekolah *"><input name="namaSekolah" required defaultValue={settings.namaSekolah} className={inp} /></Field>
          <Field label="Alamat"><input name="alamat" defaultValue={settings.alamat} className={inp} /></Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Tahun ajaran"><input name="tahunAjaran" defaultValue={settings.tahunAjaran} className={inp} /></Field>
            <Field label="Kontak"><input name="kontak" defaultValue={settings.kontak} className={inp} /></Field>
          </div>
          <Field label="Kepala sekolah"><input name="kepalaSekolah" defaultValue={settings.kepalaSekolah} className={inp} /></Field>
          <Field label="Keterangan"><input name="keterangan" defaultValue={settings.keterangan} className={inp} /></Field>
          {state?.error ? <p className="text-sm text-red-600">{state.error}</p> : null}
          {state?.ok ? <p className="text-sm text-orange-500">Pengaturan tersimpan.</p> : null}
          <button type="submit" disabled={pending} className={btn}>{pending ? "Menyimpan..." : "Simpan pengaturan"}</button>
        </form>
      </section>
    </>
  );
}

const APPS_SCRIPT_SNIPPET = `// Tempel di Google Spreadsheet: Extensions > Apps Script.
// Simpan SHEETS_SYNC_SECRET di Project Settings > Script Properties (key: SHEETS_SYNC_SECRET).
// Ganti APP_URL dengan domain website Anda setelah deploy.
const APP_URL = 'https://domain-anda.com';

function sinkronKeWebsite() {
  const secret = PropertiesService.getScriptProperties().getProperty('SHEETS_SYNC_SECRET');
  const res = UrlFetchApp.fetch(APP_URL + '/api/sync/sheets', {
    method: 'post',
    contentType: 'application/json',
    headers: { Authorization: 'Bearer ' + secret },
    muteHttpExceptions: true,
  });
  console.log(res.getResponseCode() + ': ' + res.getContentText());
}

// Jalankan fungsi ini SEKALI secara manual untuk memasang timer otomatis 5 menit.
function pasangTimer5Menit() {
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === 'sinkronKeWebsite') ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger('sinkronKeWebsite').timeBased().everyMinutes(5).create();
}`;

export function SpreadsheetSection({ settings, syncSummary, serviceAccountEmail, secretConfigured }: {
  settings: SiteSettings;
  syncSummary: SheetSyncSummary | null;
  serviceAccountEmail: string;
  secretConfigured: boolean;
}) {
  const [sState, sAction, sPending] = useActionState(saveSheetSyncSettings, undefined);
  const [setupState, setupAction, setupPending] = useActionState(async () => setupSpreadsheetNow(), undefined);
  const [pushState, pushAction, pushPending] = useActionState(async () => pushInitialSheetNow(), undefined);
  const [syncState, syncAction, syncPending] = useActionState(async () => syncSheetsNow(), undefined);
  const [copied, setCopied] = useState<string | null>(null);
  const anyPending = sPending || setupPending || pushPending || syncPending;
  const sheetUrl = settings.spreadsheetId ? `https://docs.google.com/spreadsheets/d/${settings.spreadsheetId}/edit` : "";

  async function copyText(text: string, tag: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(tag);
      setTimeout(() => setCopied((c) => (c === tag ? null : c)), 2000);
    } catch {
      setCopied(null);
    }
  }

  const tabOrder = ["Siswa", "Jadwal", "Materi", "Absensi", "Penilaian", "SPP"];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-[var(--card-fg)]">Sinkron Google Spreadsheet</h1>
          <p className="text-sm text-[var(--card-muted)]">Kelola 6 data utama (Siswa, Jadwal, Materi, Absensi, Penilaian, SPP) langsung dari Google Sheets. Database website tetap MongoDB.</p>
        </div>
        {sheetUrl ? (
          <a href={sheetUrl} target="_blank" rel="noopener noreferrer" className={`press ${btn} inline-flex items-center gap-2`}>
            <Sheet className="h-4 w-4" /> Buka Google Spreadsheet
          </a>
        ) : null}
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <MiniStat label="Status Sinkron Otomatis" value={settings.sheetSyncEnabled !== false ? "Aktif" : "Nonaktif"} note="Endpoint API hanya menerima Bearer token rahasia" icon={RefreshCw} />
        <MiniStat label="Rentang Absensi & SPP" value={`${settings.sheetSyncMonths ?? 3} bulan`} note="Bulan ini + bulan sebelumnya (data lama tetap utuh)" icon={CalendarDays} />
        <MiniStat label="Sinkron Terakhir" value={syncSummary ? `${Math.round(syncSummary.durationMs / 100) / 10} dtk` : "Belum pernah"} note={syncSummary?.lastSyncAt ? new Date(syncSummary.lastSyncAt).toLocaleString("id-ID", { dateStyle: "medium", timeStyle: "short" }) : "Klik Siapkan 6 Tab lalu Sinkronkan Sekarang"} icon={ClipboardList} />
        <MiniStat label="Perubahan Terakhir" value={syncSummary ? String(syncSummary.totalChanges) : "0"} note={syncSummary ? `${syncSummary.errors.length} baris gagal pada sinkron terakhir` : "Belum ada riwayat sinkronisasi"} icon={Sheet} />
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <section className="rounded-2xl border border-[var(--card-border)] bg-[var(--card)] p-5 shadow-sm">
          <h2 className="mb-3 font-semibold text-[var(--card-fg)]">1. Pengaturan Spreadsheet</h2>
          <form action={sAction} className="space-y-3">
            <Field label="URL atau ID Google Spreadsheet">
              <input name="spreadsheetId" defaultValue={settings.spreadsheetId || ""} placeholder="https://docs.google.com/spreadsheets/d/..." className={inp} />
            </Field>
            <Field label="Rentang bulan Absensi & SPP yang disalin ke Sheet (1–12 bulan)">
              <input type="number" name="sheetSyncMonths" min={1} max={12} defaultValue={settings.sheetSyncMonths ?? 3} className={inp} />
            </Field>
            <label className="flex items-center gap-2 text-sm text-[var(--card-fg)]">
              <input type="checkbox" name="sheetSyncEnabled" defaultChecked={settings.sheetSyncEnabled !== false} className="h-4 w-4 accent-orange-500" />
              Izinkan sinkronisasi otomatis terjadwal (via Apps Script timer)
            </label>
            {sState?.error ? <p className="text-sm text-red-600">{sState.error}</p> : null}
            {sState?.ok ? <p className="text-sm text-emerald-600">{sState.message || "Pengaturan disimpan."}</p> : null}
            <button type="submit" disabled={sPending} className={btn}>{sPending ? "Menyimpan..." : "Simpan Pengaturan"}</button>
          </form>

          <div className="mt-5 border-t border-[var(--card-border)] pt-4">
            <p className="mb-1 text-sm font-medium text-[var(--card-fg)]">Email Service Account (harus di-share sebagai Editor):</p>
            <div className="flex flex-wrap items-center gap-2">
              <code className="flex-1 break-all rounded-lg bg-[var(--card-soft)] px-3 py-2 text-xs text-[var(--card-fg)]">{serviceAccountEmail || "(GOOGLE_SERVICE_ACCOUNT_EMAIL belum diset)"}</code>
              <button type="button" onClick={() => copyText(serviceAccountEmail, "sa")} className="press inline-flex items-center gap-1 rounded-lg border border-[var(--card-border)] px-3 py-2 text-xs font-medium text-[var(--card-fg)] hover:bg-[var(--card-soft)]">
                <Copy className="h-3.5 w-3.5" /> {copied === "sa" ? "Tersalin!" : "Salin"}
              </button>
            </div>
            <p className="mt-2 text-xs text-[var(--card-muted)]">Buka Google Spreadsheet &gt; tombol <b>Share / Bagikan</b> &gt; masukkan email di atas dengan akses <b>Editor</b>.</p>
          </div>
        </section>

        <section className="rounded-2xl border border-[var(--card-border)] bg-[var(--card)] p-5 shadow-sm">
          <h2 className="mb-1 font-semibold text-[var(--card-fg)]">2. Aksi Sinkronisasi</h2>
          <p className="mb-4 text-xs text-[var(--card-muted)]">Tombol ini berjalan langsung di server website, jadi <b>bisa dites di localhost</b> tanpa domain publik dan tanpa Apps Script.</p>
          <div className="space-y-3">
            <form action={setupAction} className="rounded-xl border border-[var(--card-border)] p-3">
              <button type="submit" disabled={anyPending} className={`${btn} w-full`}>{setupPending ? "Menyiapkan..." : "A. Siapkan 6 Tab, Header & Dropdown"}</button>
              <p className="mt-2 text-xs text-[var(--card-muted)]">Membuat tab Siswa, Jadwal, Materi, Absensi, Penilaian, SPP + kolom sistem dan dropdown. Aman dijalankan berulang.</p>
              {setupState?.error ? <p className="mt-2 text-xs text-red-600">{setupState.error}</p> : null}
              {setupState?.ok ? <p className="mt-2 text-xs text-emerald-600">{setupState.message}</p> : null}
            </form>

            <form action={syncAction} className="rounded-xl border border-[var(--card-border)] p-3">
              <button type="submit" disabled={anyPending} className={`${btn} w-full`}>{syncPending ? "Menyinkronkan..." : "B. Sinkronkan Sekarang (2 Arah)"}</button>
              <p className="mt-2 text-xs text-[var(--card-muted)]">Menjalankan sinkron dua arah penuh (Sheet ↔ MongoDB) sesuai isi sel saat ini.</p>
              {syncState?.error ? <p className="mt-2 text-xs text-red-600">{syncState.error}</p> : null}
              {syncState?.ok ? <p className="mt-2 text-xs text-emerald-600">{syncState.message}</p> : null}
            </form>

            <form action={pushAction} onSubmit={(e) => { if (!window.confirm("Mengisi ulang semua 6 tab dari MongoDB. Perubahan di Sheet yang belum disinkronkan akan ditimpa. Lanjutkan?")) e.preventDefault(); }} className="rounded-xl border border-red-200 p-3">
              <button type="submit" disabled={anyPending} className="press w-full rounded-lg bg-red-600 px-4 py-2 text-sm font-medium text-white hover:bg-red-700 disabled:opacity-60">
                {pushPending ? "Mengisi..." : "C. Reset: Isi Ulang Sheet dari MongoDB"}
              </button>
              <p className="mt-2 text-xs text-[var(--card-muted)]">Hanya dipakai saat pertama kali setup bersih atau ingin mengulang isi Sheet dari database.</p>
              {pushState?.error ? <p className="mt-2 text-xs text-red-600">{pushState.error}</p> : null}
              {pushState?.ok ? <p className="mt-2 text-xs text-emerald-600">{pushState.message}</p> : null}
            </form>
          </div>
          {!secretConfigured ? (
            <p className="mt-3 flex items-center gap-2 rounded-lg bg-amber-50 p-3 text-xs text-amber-800"><CircleAlert className="h-4 w-4 shrink-0" /> SHEETS_SYNC_SECRET belum diatur di .env.local — timer Apps Script tidak akan bisa mengakses endpoint.</p>
          ) : null}
        </section>
      </div>

      <section className="rounded-2xl border border-[var(--card-border)] bg-[var(--card)] p-5 shadow-sm">
        <h2 className="mb-3 font-semibold text-[var(--card-fg)]">3. Hasil Sinkronisasi Terakhir</h2>
        {syncSummary ? (
          <>
            <p className="mb-3 text-xs text-[var(--card-muted)]">
              Waktu: <b>{syncSummary.lastSyncAt ? new Date(syncSummary.lastSyncAt).toLocaleString("id-ID") : "-"}</b> · Sumber: <b>{syncSummary.source}</b> · Durasi: <b>{Math.round(syncSummary.durationMs / 100) / 10} dtk</b>
            </p>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[var(--card-soft)] text-[var(--card-muted)]">
                  <tr><th className="px-3 py-2">Tab</th><th className="px-3 py-2">Dari Sheet → Mongo</th><th className="px-3 py-2">Ke Sheet dari Mongo</th><th className="px-3 py-2">Dihapus</th><th className="px-3 py-2">Gagal</th><th className="px-3 py-2">Konflik</th></tr>
                </thead>
                <tbody>
                  {tabOrder.map((t) => {
                    const r = syncSummary.tabs[t];
                    return (
                      <tr key={t} className="border-t border-[var(--card-border)]">
                        <td className="px-3 py-2 font-medium text-[var(--card-fg)]">{t}</td>
                        <td className="px-3 py-2">{r?.dariSheet ?? 0}</td>
                        <td className="px-3 py-2">{r?.keSheet ?? 0}</td>
                        <td className="px-3 py-2">{r?.dihapus ?? 0}</td>
                        <td className={`px-3 py-2 ${r?.gagal ? "font-semibold text-red-600" : ""}`}>{r?.gagal ?? 0}</td>
                        <td className="px-3 py-2">{r?.konflik ?? 0}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <h3 className="mb-2 mt-5 text-sm font-semibold text-[var(--card-fg)]">Baris Bermasalah (kolom Status Sync di Sheet juga berisi alasan ini)</h3>
            {syncSummary.errors.length ? (
              <div className="max-h-64 overflow-auto rounded-lg border border-red-200">
                <table className="w-full text-left text-xs">
                  <thead className="bg-red-50 text-red-800"><tr><th className="px-3 py-2">Tab</th><th className="px-3 py-2">Baris</th><th className="px-3 py-2">Alasan Gagal</th></tr></thead>
                  <tbody>
                    {syncSummary.errors.map((e, i) => (
                      <tr key={`${e.tab}-${e.baris}-${i}`} className="border-t border-red-100">
                        <td className="px-3 py-1.5 font-medium">{e.tab}</td>
                        <td className="px-3 py-1.5">{e.baris || "-"}</td>
                        <td className="px-3 py-1.5">{e.pesan}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="text-xs text-emerald-600">Tidak ada baris bermasalah pada sinkron terakhir.</p>
            )}
          </>
        ) : (
          <p className="text-sm text-[var(--card-muted)]">Belum ada riwayat sinkronisasi. Mulai dengan tombol <b>A. Siapkan 6 Tab</b> lalu <b>B. Sinkronkan Sekarang</b>.</p>
        )}
      </section>

      <section className="rounded-2xl border border-[var(--card-border)] bg-[var(--card)] p-5 shadow-sm">
        <h2 className="mb-2 font-semibold text-[var(--card-fg)]">4. Cara Kerja & Aturan Mengedit di Spreadsheet</h2>
        <ul className="list-disc space-y-1.5 pl-5 text-xs leading-relaxed text-[var(--card-muted)]">
          <li><b>Siswa</b>: kolom <code>nama, kelas, jk, ekskul, pelatih, hp, keterangan</code> bisa diedit. Baris baru cukup isi nama & ekskul. Jika pelatih dikosongkan, tidak berubah (baru: kosong diperbolehkan).</li>
          <li><b>Jadwal</b>: isi <code>ekskul, pelatih, hari, jam, keterangan</code>. Hari mengikuti daftar hari Indonesia (Senin–Sabtu).</li>
          <li><b>Materi</b>: isi <code>ekskul, tanggal (YYYY-MM-DD atau DD/MM/YYYY), judul, deskripsi</code>. Jika <code>pelatih</code> kosong pada baris baru, otomatis diisi PIC cabor atau &quot;Admin&quot;.</li>
          <li><b>Penilaian</b>: nilai 0–100. Untuk baris baru isi <code>namaSiswa</code> (harus persis sama dengan Daftar Siswa), <code>materiJudul</code>, dan <code>nilai</code> (+ opsional <code>tanggal</code>). <code>siswaId</code> tidak bisa dipindah setelah dibuat.</li>
          <li><b>Absensi</b>: untuk baris baru isi <code>namaSiswa</code> dan <code>tanggal</code>, lalu pilih <code>status</code> (H/I/S/A atau Hadir/Izin/Sakit/Alpha). Baris yang sudah ada hanya perlu mengubah <code>status</code>.</li>
          <li><b>SPP</b>: tagihan baru isi <code>namaSiswa</code>, <code>bulan</code> (YYYY-MM), dan <code>nominal</code>. Untuk mencatat pembayaran, isi kolom <code>bayarBaru</code> (angka nominal, 1 sampai sisa tagihan) + opsional <code>metodeBayar</code> (Tunai/Transfer/QRIS) dan <code>tglBayarBaru</code>. Setelah berhasil, kolom <code>bayarBaru</code> otomatis dikosongkan dan <code>dibayar/status</code> diperbarui. Jika gagal, isi <code>bayarBaru</code> tetap ada dan alasan muncul di <code>Status Sync</code>.</li>
          <li><b>Menghapus data</b>: jangan hapus baris lewat klik kanan Sheets (baris itu akan dikembalikan oleh sistem). Isi kolom <b>hapus = TRUE</b> pada baris yang ingin dihapus — data di MongoDB ikut terhapus beserta turunannya dan baris hilang dari Sheet.</li>
          <li><b>Kolom sistem</b> (<code>_id</code>, <code>siswaId</code>, <code>materiId</code>, <code>kelas</code>, <code>dibayar</code>, <code>sisa</code>, <code>status</code> SPP, dll.) jangan diubah — selalu ditimpa oleh data website. Jangan memindah/memotong header baris 1; memindah posisi kolom boleh karena sistem membaca nama header.</li>
          <li><b>Bentrok edit</b>: jika kolom berbeda diedit di website dan di Sheet bersamaan, keduanya digabung. Jika sel yang sama diedit bersamaan, data website (MongoDB) yang menang dan kolom <code>Status Sync</code> menandai konflik.</li>
        </ul>
      </section>

      <section className="rounded-2xl border border-[var(--card-border)] bg-[var(--card)] p-5 shadow-sm">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-semibold text-[var(--card-fg)]">5. Timer Otomatis 5 Menit (Setelah Deploy ke Domain Publik)</h2>
          <button type="button" onClick={() => copyText(APPS_SCRIPT_SNIPPET, "script")} className="press inline-flex items-center gap-1.5 rounded-lg border border-[var(--card-border)] px-3 py-1.5 text-xs font-medium text-[var(--card-fg)] hover:bg-[var(--card-soft)]">
            <Copy className="h-3.5 w-3.5" /> {copied === "script" ? "Tersalin!" : "Salin Kode Apps Script"}
          </button>
        </div>
        <ol className="mb-3 list-decimal space-y-1 pl-5 text-xs leading-relaxed text-[var(--card-muted)]">
          <li>Buka Google Spreadsheet Anda &gt; menu <b>Extensions / Ekstensi &gt; Apps Script</b>.</li>
          <li>Hapus isi editor lalu tempel kode di bawah. Di baris <code>APP_URL</code>, ganti dengan domain website Anda (contoh: <code>https://ekskul.sekolahanda.sch.id</code>).</li>
          <li>Buka ikon roda gigi <b>Project Settings</b> &gt; bagian <b>Script Properties</b> &gt; tambahkan property bernama <code>SHEETS_SYNC_SECRET</code> dengan value persis sama seperti <code>SHEETS_SYNC_SECRET</code> di <code>.env.local</code> (atau Environment Variables di hosting Vercel).</li>
          <li>Kembali ke editor, pilih fungsi <code>pasangTimer5Menit</code> di dropdown atas, lalu klik <b>Run / Jalankan</b> satu kali dan berikan izin akses. Selesai — timer berjalan otomatis tiap 5 menit tanpa perlu dijalankan lagi.</li>
          <li><b>Penting</b>: saat website berjalan di <code>localhost</code>, server Google tidak bisa menghubungi komputer Anda. Untuk mencoba di lokal, gunakan tombol <b>B. Sinkronkan Sekarang</b> di halaman ini, atau pasang tunnel sementara (misalnya ngrok/cloudflared) ke <code>APP_URL</code>.</li>
        </ol>
        <pre className="overflow-x-auto rounded-xl bg-slate-900 p-4 text-xs leading-relaxed text-slate-100"><code>{APPS_SCRIPT_SNIPPET}</code></pre>
      </section>
    </div>
  );
}
