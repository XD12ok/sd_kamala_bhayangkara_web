"use client";

import { useActionState, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { saveStudent, deleteStudent, saveAttendance, saveCoachAttendance } from "./actions";
import { HARI, mAdd, todayLocal, monthEndLocal, daysAgoLocal, type Student, type Attendance, type Session, type CoachAttendance, type Spp, type Jadwal, type SiteSettings, type Materi, type Penilaian, type Informasi } from "@/lib/data";
import { AbsenMuridSection, PelatihSection, EkskulSection, PerkembanganSection, RaportSection, SertifikatSection, SppSection, PengaturanSection, JadwalLatihanSection, MateriSection, PenilaianSection, SpreadsheetSection, InformasiSection, AddEkskulButton, DeleteForm, type RecapRow } from "./Sections";
import type { CoachInfo, PjokData, PjokTeacher, SheetSyncSummary } from "@/lib/store";
import { ROLE_LABEL } from "@/lib/permissions";
import {
  PjokDashboard, PjokAbsensiSection, PjokPenilaianSection, PjokKeaktifanSection, PjokMateriSection, PjokAdministrasiSection, PjokPrestasiSection, GuruPjokSection,
} from "./PjokSections";
import { LayoutDashboard, Database, ClipboardList, Award, Wallet, Settings, Users, UserCheck, Menu, X, ChevronRight, CalendarDays, Plus, Sheet, Trophy } from "lucide-react";

type MenuChild = { label: string; ekskul?: string; view: string };
type MenuItem =
  | { label: string; icon: typeof LayoutDashboard; view?: string }
  | { label: string; icon: typeof LayoutDashboard; children: MenuChild[] };

function menuFor(role: Session["role"], ekskulList: string[]): MenuItem[] {
  if (role === "guru_pjok") return [
    { label: "Dashboard PJOK", icon: LayoutDashboard, view: "home" },
    { label: "Absensi & Penilaian", icon: ClipboardList, children: [{ label: "Absensi", view: "pjok-absensi" }, { label: "Penilaian", view: "pjok-penilaian" }, { label: "Keaktifan", view: "pjok-keaktifan" }] },
    { label: "Materi & Administrasi", icon: Database, children: [{ label: "Materi PJOK", view: "pjok-materi" }, { label: "Administrasi PJOK", view: "pjok-administrasi" }] },
    { label: "Siswa Berprestasi", icon: Trophy, view: "pjok-prestasi" },
  ];
  if (role === "pelatih") return [
    { label: "Dashboard", icon: LayoutDashboard, view: "home" },
    { label: "Kegiatan & Absen", icon: ClipboardList, children: [{ label: "Absen Siswa", view: "absensi" }, { label: "Absen Saya", view: "absen-saya" }, { label: "Jadwal Latihan", view: "jadwal-latihan" }, { label: "Riwayat", view: "jadwal" }, { label: "Materi Latihan", view: "materi" }, { label: "Penilaian Murid", view: "penilaian" }, { label: "Perkembangan Siswa", view: "perkembangan" }, { label: "Raport Ekskul", view: "raport" }] },
    { label: "Pusat Informasi", icon: Trophy, view: "informasi" },
  ];
  if (role === "murid") return [
    { label: "Dashboard", icon: LayoutDashboard, view: "home" },
    { label: "Jadwal Latihan", icon: CalendarDays, view: "jadwal-latihan" },
    { label: "Riwayat Kehadiran", icon: ClipboardList, view: "jadwal" },
    { label: "Pusat Informasi", icon: Trophy, view: "informasi" },
  ];
  return [
    { label: "Dashboard", icon: LayoutDashboard, view: "home" },
    { label: "Master Data", icon: Database, children: [{ label: "Daftar Siswa", view: "siswa" }, { label: "Daftar Pelatih", view: "pelatih" }, { label: "Akun Guru PJOK", view: "guru-pjok" }, { label: "Kategori Ekskul", view: "ekskul" }] },
    { label: "Kegiatan & Absen", icon: ClipboardList, children: [{ label: "Rekap Kehadiran", view: "absensi" }, { label: "Jadwal Latihan", view: "jadwal-latihan" }, { label: "Riwayat Jadwal", view: "jadwal" }, { label: "Materi Latihan", view: "materi" }, { label: "Penilaian Murid", view: "penilaian" }, ...ekskulList.map((e) => ({ label: e, ekskul: e, view: "siswa" }))] },
    { label: "Evaluasi & Hasil", icon: Award, children: [{ label: "Perkembangan", view: "perkembangan" }, { label: "Raport Ekskul", view: "raport" }, { label: "Cetak Sertifikat", view: "sertifikat" }] },
    { label: "Keuangan", icon: Wallet, children: [{ label: "Administrasi SPP", view: "spp" }] },
    { label: "Pusat Informasi", icon: Trophy, view: "informasi" },
    { label: "Sinkron Spreadsheet", icon: Sheet, view: "spreadsheet" },
    { label: "Pengaturan Web", icon: Settings, view: "pengaturan" },
  ];
}

export function Dashboard({
  session, rows, all, filter, q, user, coachName, totalPelatih, dbError, logout, view, month, tanggal, attendance, attendanceMonth, homeAttendance, attendanceHistory, range, from, to, coachAttendanceRange, coachAttendanceToday, coaches, jadwal, spp, settings, materi, penilaian, informasi, caborDiampu, sheetSyncSummary, serviceAccountEmail, sheetSecretConfigured, pjokData, pjokTeachers,
}: {
  session: Session; rows: Student[]; all: Student[]; filter: string; q: string; user: string; coachName: string;
  totalPelatih: number; dbError: string | null; logout: () => Promise<void>;
  view: string; month: string; tanggal: string; attendance: Attendance[]; attendanceMonth: Attendance[]; homeAttendance: Attendance[]; attendanceHistory: Attendance[]; range: string; from: string; to: string;
  coachAttendanceRange: CoachAttendance[]; coachAttendanceToday: Attendance["status"] | null;
  coaches: CoachInfo[]; jadwal: Jadwal[]; spp: Spp[]; settings: SiteSettings;
  materi: Materi[]; penilaian: Penilaian[]; informasi: Informasi[]; caborDiampu: string[];
  sheetSyncSummary: SheetSyncSummary | null; serviceAccountEmail: string; sheetSecretConfigured: boolean;
  pjokData: PjokData | null; pjokTeachers: PjokTeacher[];
}) {
  const router = useRouter();
  const [editing, setEditing] = useState<Student | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [statusFilter, setStatusFilter] = useState<"aktif" | "nonaktif" | "semua">("aktif");
  const [ver, setVer] = useState(0);
  const [openNav, setOpenNav] = useState(false);
  const [openMenus, setOpenMenus] = useState<Record<string, boolean>>({ "Master Data": false, "Kegiatan & Absen": true });
  const [state, formAction, pending] = useActionState(async (prev: { error?: string; ok?: boolean } | undefined, form: FormData) => {
    const r = await saveStudent(prev, form);
    if (r?.ok) { setEditing(null); setShowForm(false); setVer((v) => v + 1); }
    return r;
  }, undefined);
  const [aState, aAction, aPending] = useActionState(saveAttendance, undefined);
  const [cState, cAction, cPending] = useActionState(saveCoachAttendance, undefined);
  const formKey = editing ? editing._id : `new-${ver}`;
  const ekskulList = settings.ekskul;
  const MENU = menuFor(session.role, ekskulList);

  function go(next: { ekskul?: string; q?: string; view?: string; month?: string; tanggal?: string; range?: string; from?: string; to?: string }) {
    const p = new URLSearchParams();
    const v = next.view ?? view;
    const e = next.ekskul ?? filter;
    const qq = next.q ?? q;
    const m = next.month ?? month;
    const t = next.tanggal ?? tanggal;
    const r = next.range ?? range;
    let f = next.from ?? from;
    let tt = next.to ?? to;
    if (next.from && f > tt) tt = f;
    if (next.to && tt < f) f = tt;
    if (v && v !== "home") p.set("view", v);
    if (e) p.set("ekskul", e);
    if (qq && v !== "absensi") p.set("q", qq);
    if (v === "absensi" || v === "absen-saya" || v === "sertifikat" || v === "pjok-absensi" || v === "pjok-penilaian" || v === "pjok-keaktifan") { p.set("month", m); p.set("tanggal", t); }
    if (v === "jadwal") { p.set("from", f); p.set("to", tt); }
    if (r && r !== "30") p.set("range", r);
    router.push(p.size ? `/?${p}` : "/");
  }

  const today = new Date();
  const todayText = today.toLocaleDateString("id-ID", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
  const monthLabel = new Date(month + "-01T00:00:00").toLocaleDateString("id-ID", { month: "long", year: "numeric" });
  const prevMonth = mAdd(month, -1);
  const coachAccounts = coaches.filter((c) => c.username);

  const activeAll = useMemo(() => all.filter((s) => s.aktif !== false), [all]);
  const siswaEkskul = useMemo(() => activeAll.filter((s) => (filter ? s.ekskul === filter : true)), [activeAll, filter]);
  const attMap = useMemo(() => {
    const m = new Map<string, Attendance["status"]>();
    for (const a of attendance) m.set(a.siswaId, a.status);
    return m;
  }, [attendance]);

  const recap: RecapRow[] = useMemo(() => {
    const base = activeAll.filter((s) => (filter ? s.ekskul === filter : true));
    return base.map((s) => {
      const mine = attendanceMonth.filter((a) => a.siswaId === s._id);
      const H = mine.filter((a) => a.status === "H").length;
      const I = mine.filter((a) => a.status === "I").length;
      const S = mine.filter((a) => a.status === "S").length;
      const A = mine.filter((a) => a.status === "A").length;
      const total = H + I + S + A;
      return { ...s, H, I, S, A, total, persen: total ? Math.round((H / total) * 100) : 0 };
    });
  }, [activeAll, attendanceMonth, filter]);

  const datesInMonth = useMemo(() => {
    const set = new Set<string>();
    for (const a of attendanceMonth) set.add(a.tanggal);
    return [...set].sort();
  }, [attendanceMonth]);

  // dashboard stats (filter by selected time range, lintas bulan untuk today/7/30 hari)
  const todayIso = todayLocal();
  const rangeDays = range === "today" ? 1 : range === "7" ? 7 : range === "30" ? 30 : 0;
  const cutoff = daysAgoLocal(Math.max(0, rangeDays - 1));
  const inRange = (d: string) => range === "all" ? d.slice(0, 7) === month : d >= cutoff && d <= todayIso;
  const attendanceRange = homeAttendance.filter((a) => inRange(a.tanggal));
  const hadirSiswa = attendanceRange.filter((a) => a.status === "H").length;
  const totalRecordSiswa = attendanceRange.length;
  const persenSiswa = totalRecordSiswa ? Math.round((hadirSiswa / totalRecordSiswa) * 100) : 0;
  const coachRange = coachAttendanceRange.filter((a) => inRange(a.tanggal));
  const hadirPelatih = coachRange.filter((a) => a.status === "H").length;
  const totalRecordPelatih = coachRange.length;
  const persenPelatih = totalRecordPelatih ? Math.round((hadirPelatih / totalRecordPelatih) * 100) : 0;
  const kasSpp = spp.reduce((n, s) => n + s.dibayar, 0);
  const rangeLabel = range === "today" ? "Hari ini" : range === "7" ? "7 hari terakhir" : range === "all" ? `Bulan ${monthLabel}` : "30 hari terakhir";

  // coach (self) attendance stats
  const coachAttRange = coachRange;
  const coachHadir = coachAttRange.filter((a) => a.status === "H").length;
  const coachTotal = coachAttRange.length;
  const coachPersen = coachTotal ? Math.round((coachHadir / coachTotal) * 100) : 0;
  const coachAttendanceSelected = coachAttendanceRange.find((a) => a.tanggal === tanggal)?.status || (tanggal === todayIso ? coachAttendanceToday : null);

  // murid (self) stats (respect selected range)
  const myAttendance = attendanceRange;
  const myH = myAttendance.filter((a) => a.status === "H").length;
  const myI = myAttendance.filter((a) => a.status === "I").length;
  const myS = myAttendance.filter((a) => a.status === "S").length;
  const myA = myAttendance.filter((a) => a.status === "A").length;
  const myTotal = myAttendance.length;
  const myPersen = myTotal ? Math.round((myH / myTotal) * 100) : 0;

  const hariIni = HARI[today.getDay()];
  const jadwalHariIni = jadwalRingkas(jadwal).filter((j) => j.jadwal.toLowerCase().includes(hariIni.toLowerCase()));

  const isHome = view === "home";

  return (
    <div className="min-h-screen bg-[var(--content)] text-[var(--foreground)]">
      <div className="flex min-h-screen">
        <aside className={`no-print fixed inset-y-0 left-0 z-30 w-64 overflow-hidden rounded-r-3xl bg-[var(--shell)] text-[var(--shell-fg)] shadow-[8px_0_30px_-16px_rgba(0,0,0,0.2)] transition-transform duration-300 ease-out lg:sticky lg:top-0 lg:h-screen lg:self-start lg:translate-x-0 lg:rounded-none lg:shadow-none ${openNav ? "translate-x-0" : "-translate-x-full"}`}>
          <div className="flex h-[4.5rem] items-center gap-3 px-5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-orange-500/100 text-xs font-bold text-white">SD</div>
            <div className="leading-tight">
              <div className="text-xs font-bold tracking-wide text-[var(--shell-fg)]">EKSTRAKURIKULER</div>
              <div className="text-[10px] text-[var(--shell-muted)]">{settings.namaSekolah}</div>
            </div>
            <button onClick={() => setOpenNav(false)} className="press ml-auto rounded p-1 text-[var(--shell-muted)] hover:bg-[var(--shell-hover)] lg:hidden" aria-label="Tutup"><X className="h-4 w-4" /></button>
          </div>
          <div className="mx-5 h-px bg-[var(--shell-border)]" />
          <nav className="h-[calc(100vh-4.5rem)] overflow-y-auto px-3 py-4">
            <p className="px-3 pb-2 text-[11px] font-semibold uppercase tracking-wider text-[var(--shell-faint)]">Menu Utama</p>
            {MENU.map((m) => {
              if (!("children" in m)) {
                const active = m.view === "home" ? isHome : !!m.view && view === m.view;
                const Icon = m.icon;
                return (
                  <button key={m.label} onClick={() => { go({ view: m.view || "home", ekskul: "", q: "" }); setOpenNav(false); }}
                    className={`press mb-1 flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm ${active ? "bg-orange-500 text-white shadow-[0_6px_18px_-6px_rgba(249,115,22,0.7)]" : "text-[var(--shell-muted)] hover:bg-[var(--shell-hover)] hover:translate-x-0.5"}`}>
                    <Icon className="h-4 w-4 opacity-90" /><span>{m.label}</span>
                  </button>
                );
              }
              const opened = !!openMenus[m.label];
              const Icon = m.icon;
              return (
                <div key={m.label} className="mb-1">
                  <button onClick={() => setOpenMenus((s) => ({ ...s, [m.label]: !s[m.label] }))}
                    className="press flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm text-[var(--shell-muted)] hover:bg-[var(--shell-hover)]">
                    <Icon className="h-4 w-4 opacity-90" />
                    <span className="flex-1">{m.label}</span>
                    <ChevronRight className={`h-4 w-4 text-[var(--shell-faint)] transition-transform ${opened ? "rotate-90" : ""}`} />
                  </button>
                  {opened ? (
                    <div className="mt-1 ml-4 space-y-0.5 border-l border-[var(--shell-border)] pl-3">
                      {m.children.map((c) => {
                        const active = c.view === "siswa" ? view === "siswa" && (c.ekskul || "") === filter : view === c.view;
                        return (
                          <button key={c.label} onClick={() => { go({ view: c.view || "home", ekskul: c.ekskul || "" }); setOpenNav(false); }}
                            className={`press flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm ${active ? "bg-[var(--shell-hover)] text-orange-500" : "text-[var(--shell-muted)] hover:bg-[var(--shell-hover)] hover:text-[var(--shell-fg)] hover:translate-x-0.5"}`}>
                            <span className="h-1 w-1 rounded-full bg-current opacity-70" /><span>{c.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  ) : null}
                </div>
              );
            })}
          </nav>
        </aside>
        <div className={`no-print fixed inset-0 z-20 bg-black/50 transition-opacity duration-300 lg:hidden ${openNav ? 'opacity-100' : 'pointer-events-none opacity-0'}`} onClick={() => setOpenNav(false)} />

        <div className="flex min-w-0 flex-1 flex-col bg-[var(--content)]">
          <header className="no-print sticky top-0 z-10 flex h-[4.5rem] items-center justify-between gap-3 bg-[var(--shell)] px-4 text-[var(--shell-fg)] sm:px-6">
            <div className="flex items-center gap-3">
              <button onClick={() => setOpenNav((v) => !v)} className="press rounded-lg p-2 text-[var(--shell-muted)] hover:bg-[var(--shell-hover)] lg:hidden" aria-label="Menu">
                <Menu className="h-5 w-5" />
              </button>
              <div>
                <div className="text-sm font-semibold text-[var(--shell-fg)]">Sistem Ekstrakurikuler</div>
                <div className="hidden text-[11px] text-[var(--shell-muted)] sm:block">{settings.namaSekolah}</div>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <div className="hidden text-right sm:block">
                <div className="text-sm font-medium text-[var(--shell-fg)]">{user}</div>
                <div className="text-[11px] text-[var(--shell-muted)]">{ROLE_LABEL[session.role]}</div>
              </div>
              <div className="flex h-9 w-9 items-center justify-center rounded-full bg-orange-500 text-sm font-semibold text-white">{user.slice(0, 1).toUpperCase()}</div>
              <form action={logout}>
                <button className="press rounded-lg border border-[var(--shell-border)] px-3 py-1.5 text-sm text-[var(--shell-muted)] hover:bg-[var(--shell-hover)]">Logout</button>
              </form>
            </div>
          </header>
          {/* curve connector under the bars (desktop) */}
          <div className="no-print pointer-events-none sticky top-[4.5rem] z-10 -mb-10 hidden h-10 lg:block" aria-hidden="true">
            <svg className="h-10 w-10 text-[var(--shell)]" viewBox="0 0 40 40" fill="currentColor">
              <path d="M0 0H40A40 40 0 0 0 0 40Z" />
            </svg>
          </div>

          <main className="anim-fade-in min-w-0 flex-1 bg-[var(--content)] p-4 pt-6 sm:p-6 sm:pt-8">
            {dbError ? <div className="mb-4 rounded-xl border border-orange-500/30 bg-orange-500/10 px-4 py-3 text-sm text-orange-200">{dbError}</div> : null}

            {isHome ? (session.role === "guru_pjok" && pjokData ? (
              <PjokDashboard students={activeAll} data={pjokData} month={month} monthLabel={monthLabel} />
            ) : (
              <>
                <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
                  <div>
                    <h1 className="text-3xl font-bold text-[var(--card-fg)]">Dashboard</h1>
                    <p className="mt-1 text-sm text-[var(--card-muted)]">Ringkasan kegiatan ekstrakurikuler — {todayText}</p>
                  </div>
                  <div className="block">
                    {session.role !== "admin" ? <span className="mb-1.5 block text-xs text-[var(--card-muted)]">Jangka waktu</span> : null}
                    <div className="inline-flex max-w-full flex-wrap gap-1 rounded-xl border border-[var(--card-border)] bg-[var(--card)] p-1 shadow-sm">
                      {[
                        { v: "today", l: "Hari ini" },
                        { v: "7", l: "7 hari" },
                        { v: "30", l: "30 hari" },
                        { v: "all", l: "Bulan" },
                      ].map((o) => {
                        const active = range === o.v;
                        return (
                          <button key={o.v} onClick={() => go({ range: o.v })}
                            className={`press rounded-lg px-3 py-1.5 text-sm transition-all duration-200 ${active ? "bg-orange-500 text-white shadow-[0_6px_14px_-6px_rgba(249,115,22,0.7)]" : "text-[var(--card-muted)] hover:bg-[var(--card-soft)] hover:text-[var(--card-fg)]"}`}>
                            {o.l}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                {session.role === "murid" ? (
                  <>
                    <div className="space-y-4">
                      {jadwalHariIni.length === 0 ? (
                        <section className="anim-fade-up rounded-[28px] border border-[var(--card-border)] bg-[var(--card)] p-5 sm:p-6 shadow-sm">
                          <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
                            <span className="text-4xl font-bold tracking-tight text-[var(--card-fg)] sm:text-5xl">{todayText.split(",")[0]},</span>
                            <span className="text-sm font-medium text-[var(--card-muted)]">{todayText.split(",").slice(1).join(",").trim()}</span>
                          </div>
                          <p className="mt-5 text-sm text-[var(--card-muted)]">Tidak ada jadwal latihan hari ini.</p>
                          <div className="mt-5 flex items-center justify-between border-t border-[var(--card-border)] pt-3 text-xs text-[var(--card-muted)]">
                            <span>Jadwal latihan hari ini</span>
                            <span className="inline-flex items-center gap-2"><span className="h-1.5 w-1.5 rounded-full bg-[var(--card-border)]" />Tidak ada jadwal</span>
                          </div>
                        </section>
                      ) : jadwalHariIni.map((j, idx) => {
                        const jam = j.jadwal.replace(new RegExp("^\\s*" + hariIni + "\\s*,?\\s*", "i"), "").trim();
                        const [jamMulai, jamSelesai] = jam.includes("-") ? jam.split("-").map((s) => s.trim()) : [jam, ""];
                        return (
                          <section key={j.key} className={`anim-fade-up ${idx ? "" : "anim-delay-1"} rounded-[28px] border border-[var(--card-border)] bg-[var(--card)] p-5 sm:p-6 shadow-sm`}>
                            <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
                              <span className="text-4xl font-bold tracking-tight text-[var(--card-fg)] sm:text-5xl">{todayText.split(",")[0]},</span>
                              <span className="text-sm font-medium text-[var(--card-muted)]">{todayText.split(",").slice(1).join(",").trim()}</span>
                            </div>
                            <div className="mt-4 flex flex-wrap items-center gap-3">
                              <h2 className="text-3xl font-bold tracking-tight text-[var(--card-fg)] sm:text-4xl">{j.ekskul}</h2>
                              <span className="rounded-lg bg-[var(--card-soft)] px-2.5 py-1 text-xs font-semibold text-[var(--card-muted)] ring-1 ring-[var(--card-border)]">{j.pelatih || "-"}</span>
                            </div>
                            <div className="mt-4 flex items-center gap-3 text-3xl font-bold tracking-tight text-[var(--card-fg)] sm:text-5xl">
                              <span>{jamMulai || "-"}</span>
                              {jamSelesai ? <><span className="text-2xl text-[var(--card-muted)] sm:text-3xl">–</span><span>{jamSelesai}</span></> : null}
                            </div>
                            <div className="mt-5 flex items-center justify-between border-t border-[var(--card-border)] pt-3 text-xs text-[var(--card-muted)]">
                              <span>Jadwal latihan hari ini</span>
                              <span className="inline-flex items-center gap-2"><span className="h-1.5 w-1.5 rounded-full bg-orange-500" />Terjadwal</span>
                            </div>
                          </section>
                        );
                      })}
                    </div>

                    <section className="anim-fade-up anim-delay-2 mt-4 rounded-[28px] border border-[var(--card-border)] bg-[var(--card)] p-5 sm:p-6 shadow-sm">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[var(--card-muted)]">Statistik Kehadiran</p>
                          <h2 className="mt-2 text-xl font-semibold text-[var(--card-fg)] sm:text-2xl">Persentase Kehadiran Murid</h2>
                        </div>
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--card-soft)] ring-1 ring-[var(--card-border)] text-orange-500">
                          <UserCheck className="h-5 w-5" />
                        </div>
                      </div>

                      <div className="mt-6 flex flex-wrap items-end gap-x-3 gap-y-1">
                        <p className="text-5xl font-bold leading-none text-[var(--card-fg)] sm:text-6xl">{myTotal ? myPersen : "—"}<span className="text-2xl text-[var(--card-muted)] sm:text-3xl">{myTotal ? "%" : ""}</span></p>
                        <span className="pb-1 text-sm text-[var(--card-muted)]">{myTotal ? `${myH} hadir dari ${myTotal} catatan` : "Belum ada data"}</span>
                      </div>

                      <div className="mt-4 h-2 w-full overflow-hidden rounded-full bg-[var(--card-soft)] ring-1 ring-[var(--card-border)]">
                        <div className="h-full rounded-full bg-orange-500 transition-[width] duration-700 ease-out" style={{ width: `${myPersen}%` }} />
                      </div>

                      <div className="mt-5 grid grid-cols-4 gap-2 border-t border-[var(--card-border)] pt-4 text-center">
                        {[["Hadir", myH], ["Izin", myI], ["Sakit", myS], ["Alpha", myA]].map(([label, val]) => (
                          <div key={String(label)}>
                            <p className="text-lg font-semibold text-[var(--card-fg)]">{val}</p>
                            <p className="text-[11px] text-[var(--card-muted)]">{label}</p>
                          </div>
                        ))}
                      </div>

                      <button onClick={() => go({ view: "jadwal" })} className="press mt-5 flex w-full items-center justify-between border-t border-[var(--card-border)] pt-4 text-sm text-[var(--card-muted)] hover:text-[var(--card-fg)]">
                        <span>Riwayat kehadiran</span>
                        <span className="text-lg text-orange-500">→</span>
                      </button>
                      <p className="mt-2 text-[11px] text-[var(--card-muted)]">Periode {rangeLabel}</p>
                    </section>
                  </>
                ) : session.role === "pelatih" ? (
                  <>
                    <div className="grid gap-4 sm:grid-cols-2">
                      <div className="anim-fade-up anim-delay-1"><SummaryCard label="Siswa Bimbingan" value={String(activeAll.length)} note="Siswa aktif" icon={Users} accent="orange" /></div>
                      <div className="anim-fade-up anim-delay-2"><SummaryCard label="Cabang Ekskul" value={String(new Set(activeAll.map(s=>s.ekskul)).size)} note="Yang diampu" icon={Award} accent="dark" /></div>
                    </div>
                    <div key={range} className="anim-fade-up mt-6 grid gap-4 lg:grid-cols-2">
                      <AttendanceCard title="Kehadiran Siswa Bimbingan" total={hadirSiswa} percent={persenSiswa} note={`Periode ${rangeLabel} · ${totalRecordSiswa} catatan`} icon={Users} />
                      <AttendanceCard title="Kehadiran Saya (Pelatih)" total={coachHadir} percent={coachPersen} note={`Periode ${rangeLabel} · ${coachTotal} catatan`} icon={UserCheck} />
                    </div>
                  </>
                ) : (
                  <>
                    <div className="grid gap-4 sm:grid-cols-3">
                      <div className="anim-fade-up anim-delay-1"><SummaryCard label="Total Siswa" value={String(activeAll.length)} note="Siswa aktif" icon={Users} accent="orange" /></div>
                      <div className="anim-fade-up anim-delay-2"><SummaryCard label="Total Pelatih" value={String(totalPelatih)} note="Pelatih aktif" icon={UserCheck} accent="dark" /></div>
                      <div className="anim-fade-up anim-delay-3"><SummaryCard label="Kas SPP" value={formatRp(kasSpp)} note="Total pemasukan tercatat" icon={Wallet} accent="orange" smallValue /></div>
                    </div>
                    <div key={range} className="anim-fade-up mt-6 grid gap-4 lg:grid-cols-2">
                      <AttendanceCard title="Total Kehadiran Siswa" total={hadirSiswa} percent={persenSiswa} note={`Periode ${rangeLabel} · ${totalRecordSiswa} catatan`} icon={Users} />
                      <AttendanceCard title="Total Kehadiran Pelatih" total={hadirPelatih} percent={persenPelatih} note={totalRecordPelatih ? `Periode ${rangeLabel} · ${totalRecordPelatih} catatan` : "Belum ada data kehadiran pelatih"} icon={UserCheck} />
                    </div>
                  </>
                )}

                {session.role !== "murid" ? (
                  <section className="anim-fade-up anim-delay-4 mt-6 rounded-2xl border border-[var(--card-border)] bg-[var(--card)] p-5">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <div>
                        <h2 className="text-sm font-semibold text-[var(--card-fg)]">Jadwal Latihan Hari Ini</h2>
                        <p className="mt-0.5 text-xs text-[var(--card-muted)]">{todayText}</p>
                      </div>
                      <span className="text-xs text-[var(--card-muted)]">{hariIni}</span>
                    </div>
                    <div className="mt-3">
                      {jadwalHariIni.length === 0 ? (
                        <p className="py-4 text-sm text-[var(--card-muted)]">Tidak ada jadwal latihan hari ini.</p>
                      ) : jadwalHariIni.map((j) => {
                        const jl = jadwalLabel(j.jadwal);
                        return (
                          <div key={j.key} className="flex items-baseline justify-between gap-4 border-t border-[var(--card-border)] py-2.5 text-sm first:border-t-0">
                            <div className="min-w-0">
                              <span className="text-[var(--card-fg)]">{j.ekskul}</span>
                              <span className="ml-2 text-xs text-[var(--card-muted)]">{j.pelatih || "-"}</span>
                            </div>
                            <span className="shrink-0 text-xs text-[var(--card-muted)]">{jl.tanggal}{jl.jam ? `, ${jl.jam}` : ""}</span>
                          </div>
                        );
                      })}
                    </div>
                  </section>
                ) : null}
              </>
            )) : view === "pjok-absensi" && pjokData ? (
              <PjokAbsensiSection students={activeAll} data={pjokData} tanggal={tanggal} month={month} onChangeTanggal={(t) => go({ tanggal: t })} onChangeMonth={(m) => go({ month: m })} />
            ) : view === "pjok-penilaian" && pjokData ? (
              <PjokPenilaianSection students={activeAll} data={pjokData} month={month} onChangeMonth={(m) => go({ month: m })} />
            ) : view === "pjok-keaktifan" && pjokData ? (
              <PjokKeaktifanSection students={activeAll} data={pjokData} month={month} onChangeMonth={(m) => go({ month: m })} />
            ) : view === "pjok-materi" && pjokData ? (
              <PjokMateriSection students={activeAll} data={pjokData} />
            ) : view === "pjok-administrasi" && pjokData ? (
              <PjokAdministrasiSection data={pjokData} />
            ) : view === "pjok-prestasi" && pjokData ? (
              <PjokPrestasiSection students={activeAll} data={pjokData} />
            ) : view === "guru-pjok" && session.role === "admin" ? (
              <GuruPjokSection teachers={pjokTeachers} />
            ) : view === "jadwal-latihan" ? (
              <JadwalLatihanSection jadwal={jadwal} coaches={coaches} isAdmin={session.role === "admin"} ekskulList={ekskulList} />
            ) : view === "informasi" ? (
              <InformasiSection items={informasi} isAdmin={session.role === "admin"} />
            ) : view === "materi" ? (
              <MateriSection materi={materi} ekskulList={session.role === "admin" ? ekskulList : caborDiampu} isAdmin={session.role === "admin"} />
            ) : view === "penilaian" ? (
              <PenilaianSection students={activeAll} materi={materi} penilaian={penilaian} ekskulList={session.role === "admin" ? ekskulList : caborDiampu} isAdmin={session.role === "admin"} coachName={coachName} />
            ) : view === "jadwal" ? (
              <section className="anim-fade-up rounded-2xl border border-[var(--card-border)] bg-[var(--card)] p-5 shadow-sm">
                <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h1 className="text-xl font-semibold text-[var(--card-fg)]">{session.role === "murid" ? "Riwayat Kehadiran" : "Riwayat Jadwal Latihan"}</h1>
                    <p className="text-sm text-[var(--card-muted)]">{session.role === "murid" ? "Catatan kehadiran pribadi berdasarkan periode/tanggal." : "Catatan kehadiran latihan berdasarkan periode/tanggal."}</p>
                  </div>
                  <button onClick={() => window.print()} className="press no-print rounded-lg bg-orange-500 px-4 py-2 text-sm font-medium text-white hover:bg-orange-600 hover:shadow-[0_8px_20px_-8px_rgba(249,115,22,0.7)]">Cetak PDF</button>
                </div>

                <div className="no-print mb-5 rounded-xl border border-[var(--card-border)] bg-[var(--card-soft)] p-4">
                  <div className="flex flex-wrap items-end gap-3">
                    <label className="block">
                      <span className="mb-1 block text-sm text-[var(--card-muted)]">Cabang ekskul</span>
                      <select value={filter} onChange={(e) => go({ ekskul: e.target.value })} className={inp + " w-44"}>
                        <option value="">Semua</option>
                        {(session.role === "admin" ? ekskulList : session.role === "pelatih" ? [...new Set([...caborDiampu, ...activeAll.map((s) => s.ekskul)])] : [...new Set(activeAll.map((s) => s.ekskul))]).map((e) => <option key={e} value={e}>{e}</option>)}
                      </select>
                    </label>
                    <label className="block">
                      <span className="mb-1 block text-sm text-[var(--card-muted)]">Dari tanggal</span>
                      <input type="date" value={from} onChange={(e) => { if (/^\d{4}-\d{2}-\d{2}$/.test(e.target.value)) go({ from: e.target.value }); }} className={inp} />
                    </label>
                    <label className="block">
                      <span className="mb-1 block text-sm text-[var(--card-muted)]">Sampai tanggal</span>
                      <input type="date" value={to} onChange={(e) => { if (/^\d{4}-\d{2}-\d{2}$/.test(e.target.value)) go({ to: e.target.value }); }} className={inp} />
                    </label>
                    <div className="flex gap-2">
                      <button onClick={() => go({ from: todayLocal(), to: todayLocal() })} className="press rounded-lg px-3 py-2 text-sm text-orange-500 ring-1 ring-orange-500/30 hover:bg-orange-500/10">Hari ini</button>
                      <button onClick={() => go({ from: daysAgoLocal(6), to: todayLocal() })} className="press rounded-lg px-3 py-2 text-sm text-orange-500 ring-1 ring-orange-500/30 hover:bg-orange-500/10">7 hari</button>
                      <button onClick={() => { const m = todayIso.slice(0, 7); go({ from: m + "-01", to: monthEndLocal(m) }); }} className="press rounded-lg px-3 py-2 text-sm text-orange-500 ring-1 ring-orange-500/30 hover:bg-orange-500/10">Bulan ini</button>
                    </div>
                  </div>
                </div>

                {session.role === "murid" ? (
                  <div className="space-y-2">
                    <p className="mb-3 text-xs text-[var(--card-muted)]">{attendanceHistory.length} catatan kehadiran pada periode ini</p>
                    {attendanceHistory.length === 0 ? (
                      <p className="py-6 text-sm text-[var(--card-muted)]">Belum ada catatan kehadiran pada periode ini.</p>
                    ) : [...attendanceHistory].sort((a, b) => b.tanggal.localeCompare(a.tanggal)).map((a) => (
                      <div key={a._id} className="flex items-center justify-between gap-4 rounded-xl border border-[var(--card-border)] px-4 py-2.5 text-sm">
                        <div className="min-w-0">
                          <p className="font-medium text-[var(--card-fg)]">{new Date(a.tanggal + "T00:00:00").toLocaleDateString("id-ID", { weekday: "long", day: "numeric", month: "long", year: "numeric" })}</p>
                          <p className="text-xs text-[var(--card-muted)]">{a.ekskul}</p>
                        </div>
                        <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold ${a.status === "H" ? "bg-green-500/15 text-green-700 dark:text-green-400" : a.status === "A" ? "bg-red-500/15 text-red-600" : "bg-orange-500/15 text-orange-500"}`}>
                          {{ H: "Hadir", I: "Izin", S: "Sakit", A: "Alpha" }[a.status]}
                        </span>
                      </div>
                    ))}
                  </div>
                ) : (() => {
                  const byDate = new Map<string, Attendance[]>();
                  for (const a of attendanceHistory) {
                    const arr = byDate.get(a.tanggal) || [];
                    arr.push(a);
                    byDate.set(a.tanggal, arr);
                  }
                  const dates = [...byDate.keys()].sort((a,b) => b.localeCompare(a));
                  return (
                    <div className="space-y-4">
                      <p className="text-xs text-[var(--card-muted)]">{dates.length} hari tercatat · {attendanceHistory.length} catatan kehadiran</p>
                      {dates.length === 0 ? (
                        <p className="py-6 text-sm text-[var(--card-muted)]">Belum ada catatan jadwal/kehadiran pada periode ini.</p>
                      ) : dates.map((d) => {
                        const items = byDate.get(d)!;
                        const groups = new Map<string, { ekskul: string; pelatih: string; hadir: number; total: number }>();
                        for (const a of items) {
                          const pelatih = all.find((s) => s._id === a.siswaId)?.pelatih || "-";
                          const k = `${a.ekskul}|${pelatih}`;
                          const g = groups.get(k) || { ekskul: a.ekskul, pelatih, hadir: 0, total: 0 };
                          g.total += 1;
                          if (a.status === "H") g.hadir += 1;
                          groups.set(k, g);
                        }
                        const label = new Date(d + "T00:00:00").toLocaleDateString("id-ID", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
                        return (
                          <div key={d} className="rounded-xl border border-[var(--card-border)]">
                            <div className="border-b border-[var(--card-border)] bg-[var(--card-soft)] px-4 py-2.5 text-sm font-medium text-[var(--card-fg)]">{label}</div>
                            <div className="divide-y divide-[var(--card-border)]">
                              {[...groups.values()].map((g) => (
                                <div key={g.ekskul + g.pelatih} className="flex items-baseline justify-between gap-4 px-4 py-2.5 text-sm">
                                  <div className="min-w-0">
                                    <span className="text-[var(--card-fg)]">{g.ekskul}</span>
                                    <span className="ml-2 text-xs text-[var(--card-muted)]">Pelatih: {g.pelatih}</span>
                                  </div>
                                  <span className="shrink-0 text-xs text-[var(--card-muted)]">Hadir {g.hadir}/{g.total}</span>
                                </div>
                              ))}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  );
                })()}
              </section>
            ) : view === "absen-saya" ? (
              <section className="anim-fade-up mx-auto w-full max-w-[700px] rounded-2xl border border-[var(--card-border)] bg-[var(--card)] p-6 shadow-sm sm:p-7">
                <h1 className="text-xl font-semibold text-[var(--card-fg)] sm:text-2xl">Absen Kehadiran Pelatih</h1>
                <div className="mt-5 flex flex-wrap items-baseline gap-x-2 gap-y-1">
                  <span className="text-3xl font-bold leading-none text-[var(--card-fg)] sm:text-4xl">{HARI[new Date(tanggal + "T00:00:00").getDay()]},</span>
                  <span className="text-base text-[var(--card-muted)] sm:text-lg">{new Date(tanggal + "T00:00:00").toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric" })}</span>
                </div>
                <form key={tanggal} action={cAction} className="mt-6 space-y-4">
                  <label className="block">
                    <span className="mb-1.5 block text-sm text-[var(--card-muted)]">Tanggal</span>
                    <input type="date" name="tanggal" value={tanggal} onChange={(e) => { if (/^\d{4}-\d{2}-\d{2}$/.test(e.target.value)) go({ tanggal: e.target.value }); }} className={inp} />
                  </label>
                  <label className="block">
                    <span className="mb-1.5 block text-sm text-[var(--card-muted)]">Status</span>
                    <select name="status" defaultValue={coachAttendanceSelected || "H"} className={inp}>
                      <option value="H">Hadir</option>
                      <option value="I">Izin</option>
                      <option value="S">Sakit</option>
                      <option value="A">Alpha</option>
                    </select>
                  </label>
                  {cState?.error ? <p className="text-sm text-red-500">{cState.error}</p> : null}
                  {cState?.ok ? <p className="text-sm text-orange-500">Tersimpan.</p> : null}
                  <button type="submit" disabled={cPending} className="press w-full rounded-lg bg-orange-500 px-4 py-3 text-sm font-semibold text-white hover:bg-orange-600 disabled:opacity-60 sm:w-auto sm:min-w-40">{cPending ? "Menyimpan..." : "Simpan absen"}</button>
                </form>
              </section>
            ) : view === "absensi" ? (
              session.role === "pelatih" ? (
                <AbsenMuridSection key={tanggal} students={activeAll} attMap={attMap} tanggal={tanggal} onChangeTanggal={(t) => { if (/^\d{4}-\d{2}-\d{2}$/.test(t)) go({ tanggal: t }); }} />
              ) : (
              <section className="anim-fade-up rounded-2xl border border-[var(--card-border)] bg-[var(--card)] p-5 shadow-sm">
                <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h1 className="text-xl font-semibold text-[var(--card-fg)]">Rekap Kehadiran Siswa</h1>
                    <p className="text-sm text-[var(--card-muted)]">Kehadiran klub ekstrakurikuler PJOK — {monthLabel}</p>
                  </div>
                  <button onClick={() => window.print()} className="press no-print rounded-lg bg-orange-500 px-4 py-2 text-sm font-medium text-white hover:bg-orange-600 hover:shadow-[0_8px_20px_-8px_rgba(249,115,22,0.7)]">Cetak PDF</button>
                </div>

                <div className="no-print mb-5 rounded-xl border border-[var(--card-border)] bg-[var(--card-soft)] p-4">
                  <div className="flex flex-wrap items-end gap-3">
                    <label className="block">
                      <span className="mb-1 block text-sm text-[var(--card-muted)]">Cabang ekskul</span>
                      <select value={filter} onChange={(e) => go({ ekskul: e.target.value })} className={inp + " w-44"}>
                        <option value="">Semua</option>
                        {ekskulList.map((e) => <option key={e} value={e}>{e}</option>)}
                      </select>
                    </label>
                    <label className="block">
                      <span className="mb-1 block text-sm text-[var(--card-muted)]">Bulan rekap</span>
                      <input type="month" value={month} onChange={(e) => { if (/^\d{4}-\d{2}$/.test(e.target.value)) go({ month: e.target.value }); }} className={inp} />
                    </label>
                    <button onClick={() => go({ month: prevMonth })} className="press rounded-lg px-3 py-2 text-sm text-orange-500 ring-1 ring-orange-500/30 hover:bg-orange-500/10">Bulan lalu</button>
                    <label className="block">
                      <span className="mb-1 block text-sm text-[var(--card-muted)]">Tanggal input</span>
                      <input type="date" value={tanggal} onChange={(e) => { if (/^\d{4}-\d{2}-\d{2}$/.test(e.target.value)) go({ tanggal: e.target.value }); }} className={inp} />
                    </label>
                  </div>
                </div>

                <div className="grid gap-6 xl:grid-cols-[420px_1fr]">
                  <section className="anim-fade-up no-print h-fit rounded-xl border border-[var(--card-border)] bg-[var(--card)] p-5 shadow-sm transition-shadow duration-200">
                    <h2 className="text-base font-semibold text-[var(--card-fg)]">Input Kehadiran</h2>
                    <p className="mt-1 text-xs text-[var(--card-muted)]">Tanggal {tanggal}{filter ? ` — ${filter}` : " — semua ekskul"}. Pilih status lalu simpan.</p>
                    {!filter ? <p className="mt-4 text-sm text-orange-500">Pilih cabang ekskul dulu untuk input kehadiran.</p> : siswaEkskul.length === 0 ? <p className="mt-4 text-sm text-[var(--card-muted)]">Belum ada siswa di ekskul ini.</p> : (
                      <form action={aAction} className="mt-4 space-y-3">
                        <input type="hidden" name="tanggal" value={tanggal} />
                        <input type="hidden" name="ekskul" value={filter} />
                        <AttendanceInputs key={tanggal + "|" + filter} siswa={siswaEkskul} attMap={attMap} />
                        {aState?.error ? <p className="text-sm text-red-600">{aState.error}</p> : null}
                        {aState?.ok ? <p className="text-sm text-orange-500">Kehadiran tersimpan.</p> : null}
                        <button type="submit" disabled={aPending} className="press rounded-lg bg-orange-500/100 px-4 py-2 text-sm font-medium text-white hover:bg-orange-600 hover:shadow-[0_8px_20px_-8px_rgba(249,115,22,0.7)] disabled:opacity-60">
                          {aPending ? "Menyimpan..." : "Simpan kehadiran"}
                        </button>
                      </form>
                    )}
                  </section>

                  <section className="anim-fade-up rounded-xl border border-[var(--card-border)] bg-[var(--card)] p-5 shadow-sm transition-shadow duration-200">
                    <div className="mb-4">
                      <h2 className="text-base font-semibold text-[var(--card-fg)]">Rekap Bulanan</h2>
                      <p className="text-xs text-[var(--card-muted)]">{monthLabel}{filter ? ` — ${filter}` : ""} · {recap.length} siswa · {datesInMonth.length} hari tercatat</p>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full min-w-[620px] text-left text-sm">
                        <thead className="border-b border-[var(--card-border)] bg-[var(--card-soft)] text-xs uppercase tracking-wide text-[var(--card-muted)]">
                          <tr>
                            {["No","Nama","Kelas","Ekskul","H","I","S","A","Total","% Hadir"].map((h) => <th key={h} className="px-3 py-2">{h}</th>)}
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[var(--card-border)]">
                          {recap.length === 0 ? (
                            <tr><td colSpan={10} className="px-3 py-10 text-center text-[var(--card-muted)]">Belum ada data siswa.</td></tr>
                          ) : recap.map((r, i) => (
                            <tr key={r._id} className="transition-colors duration-150 hover:bg-orange-500/10/50">
                              <td className="px-3 py-2 text-[var(--card-muted)]">{i + 1}</td>
                              <td className="px-3 py-2 font-medium text-[var(--card-fg)]">{r.nama}</td>
                              <td className="px-3 py-2">{r.kelas}</td>
                              <td className="px-3 py-2">{r.ekskul}</td>
                              <td className="px-3 py-2">{r.H}</td>
                              <td className="px-3 py-2">{r.I}</td>
                              <td className="px-3 py-2">{r.S}</td>
                              <td className="px-3 py-2">{r.A}</td>
                              <td className="px-3 py-2">{r.total}</td>
                              <td className="px-3 py-2">{r.persen}%</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                    <p className="mt-3 text-xs text-[var(--card-muted)]">Keterangan: H = Hadir, I = Izin, S = Sakit, A = Alpha.</p>
                  </section>
                </div>
              </section>
              )
            ) : view === "pelatih" ? (
              <PelatihSection coaches={coaches} ekskulList={ekskulList} isAdmin={session.role === "admin"} />
            ) : view === "ekskul" ? (
              <EkskulSection students={activeAll} monthLabel={monthLabel} ekskulList={ekskulList} ekskulPelatih={settings.ekskulPelatih} coachOptions={coaches.map((c) => c.nama)} isAdmin={session.role === "admin"} />
            ) : view === "perkembangan" ? (
              <PerkembanganSection students={activeAll} penilaian={penilaian} ekskulList={session.role === "admin" ? ekskulList : caborDiampu} />
            ) : view === "raport" ? (
              <RaportSection students={activeAll} penilaian={penilaian} attendance={homeAttendance} settings={settings} />
            ) : view === "sertifikat" ? (
              <SertifikatSection recap={recap} month={month} monthLabel={monthLabel} settings={settings} onChangeMonth={(m) => { if (/^\d{4}-\d{2}$/.test(m)) go({ month: m }); }} />
            ) : view === "spp" ? (
              <SppSection spp={spp} students={activeAll} allStudents={all} month={month} namaSekolah={settings.namaSekolah} />
            ) : view === "pengaturan" ? (
              <PengaturanSection settings={settings} />
            ) : view === "spreadsheet" && session.role === "admin" ? (
              <SpreadsheetSection settings={settings} syncSummary={sheetSyncSummary} serviceAccountEmail={serviceAccountEmail} secretConfigured={sheetSecretConfigured} />
            ) : (
              <>
                <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h1 className="text-xl font-semibold text-[var(--card-fg)]">Data Siswa</h1>
                    <p className="text-sm text-[var(--card-muted)]">Kelola anggota klub ekstrakurikuler PJOK</p>
                  </div>
                  <button onClick={() => { setEditing(null); setShowForm(true); }} className="press inline-flex items-center gap-2 rounded-lg bg-orange-500/100 px-4 py-2 text-sm font-medium text-white hover:bg-orange-600 hover:shadow-[0_8px_20px_-8px_rgba(249,115,22,0.7)]">
                    <Plus className="h-4 w-4" /> Tambah Murid
                  </button>
                </div>

                <div className="mb-5 rounded-2xl border border-[var(--card-border)] bg-[var(--card)] p-4 shadow-sm">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="mr-2 text-sm font-medium text-[var(--card-muted)]">Filter Cabang Ekskul:</span>
                    {["", ...ekskulList].map((e) => (
                      <button key={e || "all"} onClick={() => go({ ekskul: e, view: "siswa" })} className={`press rounded-full px-3 py-1.5 text-sm font-medium ${filter === e ? "bg-orange-500/100 text-white shadow-[0_6px_14px_-6px_rgba(249,115,22,0.7)]" : "bg-[var(--card-soft)] text-[var(--card-muted)] hover:bg-[var(--shell-hover)]"}`}>
                        {e || "Semua"}
                      </button>
                    ))}
                    {session.role === "admin" ? <AddEkskulButton pill coachOptions={coaches.map((c) => c.nama)} /> : null}
                  </div>
                  <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-[var(--card-border)] pt-3">
                    <span className="mr-2 text-sm font-medium text-[var(--card-muted)]">Status Siswa:</span>
                    {([["aktif", "Aktif"], ["nonaktif", "Nonaktif"], ["semua", "Semua"]] as const).map(([v, l]) => (
                      <button key={v} onClick={() => setStatusFilter(v)} className={`press rounded-full px-3 py-1.5 text-sm font-medium ${statusFilter === v ? "bg-orange-500/100 text-white shadow-[0_6px_14px_-6px_rgba(249,115,22,0.7)]" : "bg-[var(--card-soft)] text-[var(--card-muted)] hover:bg-[var(--shell-hover)]"}`}>
                        {l}
                      </button>
                    ))}
                  </div>
                </div>

                {showForm || editing ? (
                  <div className="no-print fixed inset-0 z-[60] flex items-center justify-center bg-black/40 p-4" onClick={(e) => { if (e.target === e.currentTarget) { setEditing(null); setShowForm(false); } }}>
                    <section className="anim-fade-up w-full max-w-lg rounded-2xl border border-[var(--card-border)] bg-[var(--card)] p-5 shadow-xl max-h-[90vh] overflow-y-auto">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <h2 className="text-base font-semibold text-[var(--card-fg)]">{editing ? "Edit Siswa" : "Tambah Siswa"}</h2>
                          <p className="mt-1 text-xs text-[var(--card-muted)]">Isi data anggota klub ekskul PJOK.</p>
                        </div>
                        <button type="button" onClick={() => { setEditing(null); setShowForm(false); }} className="press rounded-lg p-1.5 text-[var(--card-muted)] hover:bg-[var(--card-soft)]" aria-label="Tutup"><X className="h-5 w-5" /></button>
                      </div>
                      <form key={formKey} action={formAction} className="mt-4 space-y-3">
                        <input type="hidden" name="id" value={editing?._id || ""} />
                        <Field label="Nama siswa *"><input name="nama" required defaultValue={editing?.nama || ""} className={inp} placeholder="Nama lengkap" /></Field>
                        <div className="grid grid-cols-2 gap-3">
                          <Field label="Kelas"><input name="kelas" defaultValue={editing?.kelas || ""} className={inp} placeholder="mis. 4A" /></Field>
                          <Field label="L/P">
                            <select name="jk" defaultValue={editing?.jk || "L"} className={inp}>
                              <option value="L">Laki-laki</option>
                              <option value="P">Perempuan</option>
                            </select>
                          </Field>
                        </div>
                        <Field label="Cabang ekskul *">
                          <select name="ekskul" required defaultValue={editing?.ekskul || ""} className={inp}>
                            <option value="">Pilih ekskul...</option>
                            {ekskulList.map((e) => <option key={e} value={e}>{e}</option>)}
                          </select>
                        </Field>
                        <Field label="Pelatih">
                          <select name="pelatih" defaultValue={editing?.pelatih || ""} className={inp}>
                            <option value="">Pilih pelatih...</option>
                            {coachAccounts.map((c) => <option key={c.nama} value={c.nama}>{c.nama}</option>)}
                            {editing?.pelatih && !coachAccounts.some((c) => c.nama === editing.pelatih) ? <option value={editing.pelatih}>{editing.pelatih} (belum terdaftar)</option> : null}
                          </select>
                        </Field>
                        <Field label="No. HP/WA"><input name="hp" defaultValue={editing?.hp || ""} className={inp} placeholder="08..." /></Field>
                        <Field label="Keterangan"><input name="keterangan" defaultValue={editing?.keterangan || ""} className={inp} placeholder="Opsional" /></Field>
                        <Field label="Status siswa">
                          <select name="aktif" defaultValue={editing ? String(editing.aktif !== false) : "true"} className={inp}>
                            <option value="true">Aktif</option>
                            <option value="false">Nonaktif</option>
                          </select>
                        </Field>
                        {state?.error ? <p className="text-sm text-red-600">{state.error}</p> : null}
                        <div className="flex gap-2 pt-1">
                          <button type="submit" disabled={pending} className="press rounded-lg bg-orange-500/100 px-4 py-2 text-sm font-medium text-white hover:bg-orange-600 hover:shadow-[0_8px_20px_-8px_rgba(249,115,22,0.7)] disabled:opacity-60">
                            {pending ? "Menyimpan..." : editing ? "Simpan perubahan" : "Tambah siswa"}
                          </button>
                          <button type="button" onClick={() => { setEditing(null); setShowForm(false); }} className="press rounded-lg px-4 py-2 text-sm text-[var(--card-muted)] ring-1 ring-[var(--card-border)] hover:bg-[var(--card-soft)]">Batal</button>
                        </div>
                      </form>
                    </section>
                  </div>
                ) : null}

                <section className="anim-fade-up rounded-2xl border border-[var(--card-border)] bg-[var(--card)] p-5 shadow-sm min-w-0">
                  <div className="no-print mb-4 flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h2 className="text-base font-semibold text-[var(--card-fg)]">Daftar Siswa{filter ? ` — ${filter}` : ""}</h2>
                      <p className="text-xs text-[var(--card-muted)]">{rows.filter((r) => statusFilter === "semua" ? true : statusFilter === "aktif" ? r.aktif !== false : r.aktif === false).length} data ditampilkan</p>
                    </div>
                    <div className="flex gap-2">
                      <SearchInput value={q} onSearch={(val) => go({ q: val })} />
                      <button onClick={() => window.print()} className="press rounded-lg bg-[var(--card-soft)] px-4 py-2 text-sm font-medium text-[var(--card-fg)] ring-1 ring-[var(--card-border)] hover:bg-[var(--shell-hover)]">Cetak</button>
                    </div>
                  </div>
                    <div className="overflow-x-auto">
                      <table className="w-full min-w-[820px] text-left text-sm">
                        <thead className="border-b border-[var(--card-border)] bg-[var(--card-soft)] text-xs uppercase tracking-wide text-[var(--card-muted)]">
                          <tr>
                            {["No","Nama","Kelas","L/P","Ekskul","Pelatih","Status","HP/WA","Ket.","Aksi"].map((h) => (
                              <th key={h} className={`px-3 py-2 ${h === "Aksi" ? "no-print" : ""}`}>{h}</th>
                            ))}
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[var(--card-border)]">
                          {(() => { const shown = rows.filter((r) => statusFilter === "semua" ? true : statusFilter === "aktif" ? r.aktif !== false : r.aktif === false); return shown.length === 0 ? (
                            <tr><td colSpan={10} className="px-3 py-10 text-center text-[var(--card-muted)]">Belum ada data.</td></tr>
                          ) : shown.map((r, i) => (
                            <tr key={r._id} className={`hover:bg-[var(--card-soft)]/70 ${r.aktif === false ? "opacity-60" : ""}`}>
                              <td className="px-3 py-2 text-[var(--card-muted)]">{i + 1}</td>
                              <td className="px-3 py-2 font-medium text-[var(--card-fg)]">{r.nama}</td>
                              <td className="px-3 py-2">{r.kelas}</td>
                              <td className="px-3 py-2">{r.jk}</td>
                              <td className="px-3 py-2"><span className="rounded-full bg-orange-500/15 px-2 py-0.5 text-xs font-medium text-orange-500 ring-1 ring-orange-500/30">{r.ekskul}</span></td>
                              <td className="px-3 py-2">{r.pelatih}</td>
                              <td className="px-3 py-2"><span className={`inline-flex rounded-full px-2 py-0.5 text-xs font-semibold ${r.aktif === false ? "bg-red-500/10 text-red-500 ring-1 ring-red-500/20" : "bg-green-500/10 text-green-600 ring-1 ring-green-500/20"}`}>{r.aktif === false ? "Nonaktif" : "Aktif"}</span></td>
                              <td className="px-3 py-2">{r.hp}</td>
                              <td className="px-3 py-2">{r.keterangan}</td>
                              <td className="no-print px-3 py-2">
                                <div className="flex flex-wrap items-center gap-2">
                                  <button onClick={() => { setEditing(r); setShowForm(true); }} className="press font-medium text-orange-500 hover:underline">Edit</button>
                                  <DeleteForm action={deleteStudent} confirmText={`Hapus ${r.nama}?`}>
                                    <input type="hidden" name="id" value={r._id} />
                                    <button className="press font-medium text-red-600 hover:underline">Hapus</button>
                                  </DeleteForm>
                                </div>
                              </td>
                            </tr>
                          )); })()}
                        </tbody>
                      </table>
                    </div>
                  </section>
              </>
            )}
          </main>
        </div>
      </div>
    </div>
  );
}

function SummaryCard({ label, value, note, icon: Icon, accent, smallValue }: { label: string; value: string; note: string; icon: typeof Users; accent: "orange" | "dark"; smallValue?: boolean }) {
  const iconCls = accent === "orange" ? "text-orange-500" : "text-[var(--card-fg)]";
  return (
    <div className="card-hover h-full rounded-2xl border border-[var(--card-border)] bg-[var(--card)] p-5 shadow-sm">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="text-2xl font-bold text-[var(--card-muted)]">{label}</p>
          <p className={`mt-2 font-bold leading-none tracking-tight text-[var(--card-fg)] ${smallValue ? "text-[clamp(1.25rem,2vw,1.75rem)]" : "text-[clamp(2rem,4vw,3.5rem)]"}`}>{value}</p>
          <p className="mt-3 text-xs text-[var(--card-muted)]">{note}</p>
        </div>
        <Icon className={`h-[clamp(2.75rem,4.5vw,4.5rem)] w-[clamp(2.75rem,4.5vw,4.5rem)] shrink-0 ${iconCls}`} />
      </div>
    </div>
  );
}

function AttendanceCard({ title, total, percent, note, icon: Icon }: { title: string; total: number; percent: number; note: string; icon: typeof Users }) {
  const r = 42;
  const c = 2 * Math.PI * r;
  const dash = (Math.max(0, Math.min(100, percent)) / 100) * c;
  return (
    <div className="card-hover rounded-2xl border border-[var(--card-border)] bg-[var(--card)] p-4 sm:p-5 shadow-sm">
      <div className="flex items-center justify-between gap-4">
        <div className="min-w-0">
          <p className="text-sm font-medium text-[var(--card-muted)]">{title}</p>
          <p className="mt-1 text-[clamp(1.75rem,3.2vw,2.75rem)] font-bold leading-none tracking-tight text-[var(--card-fg)]">{total}</p>

          <p className="mt-2 text-xs text-[var(--card-muted)]">{note}</p>
        </div>
        <div className="flex shrink-0 items-center gap-3">
          <div className="relative aspect-square w-[clamp(5.5rem,8vw,7.5rem)]">
            <svg viewBox="0 0 100 100" className="h-full w-full -rotate-90" aria-label={`Persentase hadir ${percent}%`}>
              <circle cx="50" cy="50" r={r} fill="none" stroke="var(--card-border)" strokeWidth="10" />
              <circle cx="50" cy="50" r={r} fill="none" stroke="#f97316" strokeWidth="10" strokeLinecap="round" strokeDasharray={`${dash} ${c - dash}`} className="transition-[stroke-dasharray] duration-700 ease-out" />
            </svg>
            <div className="absolute inset-0 flex items-center justify-center">
              <span className="text-[clamp(1.1rem,1.8vw,1.6rem)] font-bold leading-none text-[var(--card-fg)]">{percent}%</span>
            </div>
          </div>
          <div className="hidden sm:block text-xs text-[var(--card-muted)]">
            <div className="flex items-center gap-1.5"><Icon className="h-4 w-4 text-orange-500" /></div>
          </div>
        </div>
      </div>
    </div>
  );
}

function AttendanceInputs({ siswa, attMap }: { siswa: Student[]; attMap: Map<string, string> }) {
  const [vals, setVals] = useState<Record<string, string>>(() => {
    const o: Record<string, string> = {};
    for (const s of siswa) o[s._id] = attMap.get(s._id) || "H";
    return o;
  });
  const rows = siswa.map((s) => ({ siswaId: s._id, nama: s.nama, kelas: s.kelas, status: vals[s._id] || attMap.get(s._id) || "H" }));
  return (
    <>
      <input type="hidden" name="rows" value={JSON.stringify(rows)} />
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="border-b border-[var(--card-border)] text-xs text-[var(--card-muted)]">
            <tr><th className="py-2 pr-2 text-left">Nama</th><th className="py-2 text-left">Status</th></tr>
          </thead>
          <tbody className="divide-y divide-[var(--card-border)]">
            {siswa.map((s) => (
              <tr key={s._id}>
                <td className="py-2 pr-2">
                  <div className="font-medium text-[var(--card-fg)]">{s.nama}</div>
                  <div className="text-xs text-[var(--card-muted)]">{s.kelas}</div>
                </td>
                <td className="py-2">
                  <div className="flex gap-2">
                    {(["H","I","S","A"] as const).map((st) => (
                      <label key={st} className={`press cursor-pointer rounded-md px-2 py-1 text-xs font-medium ring-1 ${ (vals[s._id] || attMap.get(s._id) || "H") === st ? "bg-orange-500/100 text-white ring-orange-500 shadow-sm" : "text-[var(--card-muted)] ring-[var(--card-border)] hover:bg-[var(--card-soft)]"}`}>
                        <input type="radio" name={`st-${s._id}`} value={st} className="sr-only"
                          checked={(vals[s._id] || attMap.get(s._id) || "H") === st}
                          onChange={() => setVals((v) => ({ ...v, [s._id]: st }))} />
                        {st}
                      </label>
                    ))}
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

function jadwalRingkas(rows: Jadwal[]) {
  const seen = new Map<string, { key: string; ekskul: string; jadwal: string; pelatih: string }>();
  for (const r of rows) {
    if (!r.ekskul) continue;
    const jadwal = `${r.hari}, ${r.jam}`.trim();
    const key = `${r.ekskul}|${jadwal}|${r.pelatih}`;
    if (!seen.has(key)) seen.set(key, { key, ekskul: r.ekskul, jadwal, pelatih: r.pelatih });
  }
  return [...seen.values()];
}

function jadwalLabel(jadwal: string) {
  const hari = HARI.find((h) => jadwal.toLowerCase().includes(h.toLowerCase()));
  const now = new Date();
  let d = now;
  if (hari) {
    const target = HARI.indexOf(hari);
    const diff = (target - now.getDay() + 7) % 7;
    d = new Date(now);
    d.setDate(now.getDate() + diff);
  }
  const tanggal = d.toLocaleDateString("id-ID", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
  const jam = hari ? jadwal.replace(new RegExp("^\\s*" + hari + "\\s*,?\\s*", "i"), "").trim() : jadwal.trim();
  return { tanggal, jam };
}

function formatRp(n: number) {
  return "Rp " + n.toLocaleString("id-ID");
}

function SearchInput({ value, onSearch }: { value: string; onSearch: (v: string) => void }) {
  const [val, setVal] = useState(value);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastSent = useRef(value);
  useEffect(() => {
    if (value !== lastSent.current) { lastSent.current = value; setVal(value); }
  }, [value]);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);
  return (
    <input
      value={val}
      onChange={(e) => {
        const v = e.target.value;
        setVal(v);
        if (timer.current) clearTimeout(timer.current);
        timer.current = setTimeout(() => { lastSent.current = v; onSearch(v); }, 350);
      }}
      placeholder="Cari nama..."
      className="w-44 rounded-lg border border-[var(--card-border)] px-3 py-2 text-sm outline-none focus:border-orange-500"
    />
  );
}

const inp = "w-full rounded-lg border border-[var(--card-border)] px-3 py-2 text-sm outline-none focus:border-orange-500 focus:ring-2 focus:ring-orange-500/20";
function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return <label className="block"><span className="mb-1 block text-sm text-[var(--card-muted)]">{label}</span>{children}</label>;
}
