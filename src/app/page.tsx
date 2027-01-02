import { Suspense } from "react";
import { io } from "next/cache";
import { redirect } from "next/navigation";
import { coachCabor, mAdd, todayLocal, monthEndLocal, daysAgoLocal, type Spp, type Jadwal, type Materi, type Penilaian } from "@/lib/data";
import { getSession } from "@/lib/auth";
import { getStudents, getAttendanceForMonths, getCoachAttendanceForMonths, getCoaches, getJadwal, getSpp, getSettings, getMateri, getPenilaian, getInformasi, getSheetSyncSummary, getPjokData, getPjokTeachers, scopeStudents, scopeAttendance, type CoachInfo } from "@/lib/store";
import { ALL_VIEWS, canView } from "@/lib/permissions";
import { serviceAccountEmail } from "@/lib/sheetsApi";
import { Dashboard } from "./Dashboard";
import { logout } from "./logout/actions";

function monthsBetween(from: string, to: string) {
  const out = new Set<string>();
  const end = to.slice(0, 7);
  let m = from.slice(0, 7);
  for (let i = 0; i < 24 && m <= end; i++) { out.add(m); m = mAdd(m, 1); }
  out.add(from.slice(0, 7)); out.add(end);
  return [...out].sort();
}

const VIEWS: readonly string[] = ALL_VIEWS;

async function Content({
  searchParams,
}: {
  searchParams: Promise<{ ekskul?: string; q?: string; view?: string; month?: string; tanggal?: string; range?: string; from?: string; to?: string }>;
}) {
  await io(); // tanggal/bulan hari ini harus dihitung saat request, bukan saat prerender
  const session = await getSession();
  if (!session) redirect("/login");
  const sp = await searchParams;
  const q = (sp.q || "").trim();
  const view = VIEWS.includes(sp.view || "") ? (sp.view as string) : "home";
  const todayIso = todayLocal();
  const month = /^\d{4}-\d{2}$/.test(sp.month || "") ? (sp.month as string) : todayIso.slice(0, 7);
  const tanggal = /^\d{4}-\d{2}-\d{2}$/.test(sp.tanggal || "") ? (sp.tanggal as string) : todayIso;
  const range = sp.range === "today" ? "today" : sp.range === "7" ? "7" : sp.range === "all" ? "all" : "30";
  const monthStart = month + "-01";
  const monthEnd = monthEndLocal(month);
  const fromRaw = /^\d{4}-\d{2}-\d{2}$/.test(sp.from || "") ? (sp.from as string) : monthStart;
  const toRaw = /^\d{4}-\d{2}-\d{2}$/.test(sp.to || "") ? (sp.to as string) : (sp.from ? todayIso : monthEnd);
  const from = fromRaw <= toRaw ? fromRaw : toRaw;
  const to = fromRaw <= toRaw ? toRaw : fromRaw;

  const [{ rows: allStudents }, settings] = await Promise.all([getStudents(), getSettings()]);
  const scoped = scopeStudents(allStudents, session);
  const scopedActive = scoped.filter((s) => s.aktif !== false);
  const activeIds = new Set(scopedActive.map((s) => s._id));
  const filter = settings.ekskul.includes(sp.ekskul || "") ? (sp.ekskul as string) : "";

  // include months covering selected dashboard range and selected input date
  const rangeStart = range === "today" ? todayIso : range === "7" ? daysAgoLocal(6) : range === "30" ? daysAgoLocal(29) : monthStart;
  const months = monthsBetween([from, monthStart, rangeStart, tanggal].sort()[0], [to, monthEnd, todayIso, tanggal].sort().slice(-1)[0]);
  const { rows: allAttendance } = await getAttendanceForMonths(months);
  const homeAttendance = scopeAttendance(allAttendance, activeIds);
  const scopedAttendance = homeAttendance.filter((a) => !filter || a.ekskul === filter);
  const attendanceMonth = scopedAttendance.filter((a) => a.tanggal.slice(0, 7) === month);
  const attendance = homeAttendance.filter((a) => a.tanggal === tanggal);
  const attendanceHistory = scopedAttendance.filter((a) => a.tanggal >= from && a.tanggal <= to);

  const coachMonths = months;
  const coachName = session.role === "pelatih" ? session.coachName || session.name : "";
  const userCoachName = session.coachName || session.name;
  const { rows: coachAttendanceAll } = await getCoachAttendanceForMonths(coachMonths, coachName);
  const coachAttendanceToday = coachAttendanceAll.find((a) => a.tanggal === todayIso && a.coachName === (coachName || a.coachName))?.status || null;

  const { rows: allJadwal } = await getJadwal(allStudents);
  const jadwal: Jadwal[] = session.role === "admin" ? allJadwal
    : session.role === "pelatih" ? allJadwal.filter((j) => j.pelatih === coachName)
      : allJadwal.filter((j) => scoped.some((s) => s.ekskul === j.ekskul));

  const canSeeMateriNilai = session.role === "admin" || session.role === "pelatih";
  const [coachesData, sppData, materiData, penilaianData, informasiData] = await Promise.all([
    session.role === "admin" ? getCoaches(allStudents.filter((s) => s.aktif !== false), allJadwal, settings.ekskulPelatih) : Promise.resolve({ rows: [] as CoachInfo[] }),
    session.role === "admin" ? getSpp() : Promise.resolve({ rows: [] as Spp[] }),
    canSeeMateriNilai ? getMateri() : Promise.resolve({ rows: [] as Materi[] }),
    canSeeMateriNilai ? getPenilaian() : Promise.resolve({ rows: [] as Penilaian[] }),
    getInformasi(),
  ]);
  const caborDiampu = session.role === "admin" ? settings.ekskul : coachCabor(coachName, allJadwal, allStudents, settings.ekskulPelatih);
  const materiRows = session.role === "admin" ? materiData.rows : materiData.rows.filter((m) => caborDiampu.includes(m.ekskul));
  const penilaianRows = penilaianData.rows.filter((p) => activeIds.has(p.siswaId));

  const rows = scoped.filter((s) => (!filter || s.ekskul === filter) && (!q || s.nama.toLowerCase().includes(q.toLowerCase())));
  const activeForStats = scopedActive.filter((s) => !filter || s.ekskul === filter);
  const pelatih = new Set(activeForStats.map((r) => r.pelatih).filter(Boolean)).size;

  // role guards for view (frontend routing & permission map)
  const safeView = canView(session.role, view) ? view : "home";

  const sheetSyncSummary = session.role === "admin" && settings.spreadsheetId ? await getSheetSyncSummary(settings.spreadsheetId) : null;
  const pjokData = session.role === "guru_pjok" ? await getPjokData(months) : null;
  const pjokTeachers = session.role === "admin" ? await getPjokTeachers() : [];

  return (
    <Dashboard
      session={session}
      rows={rows}
      all={scoped}
      filter={filter}
      q={q}
      user={session.name}
      coachName={userCoachName}
      totalPelatih={pelatih}
      dbError={null}
      logout={logout}
      view={safeView}
      month={month}
      tanggal={tanggal}
      attendance={attendance}
      attendanceMonth={attendanceMonth}
      homeAttendance={homeAttendance}
      attendanceHistory={attendanceHistory}
      range={range}
      from={from}
      to={to}
      coachAttendanceRange={coachAttendanceAll}
      coachAttendanceToday={coachAttendanceToday}
      coaches={coachesData.rows}
      jadwal={jadwal}
      spp={sppData.rows}
      settings={settings}
      materi={materiRows}
      penilaian={penilaianRows}
      informasi={informasiData.rows}
      caborDiampu={caborDiampu}
      sheetSyncSummary={sheetSyncSummary}
      serviceAccountEmail={serviceAccountEmail()}
      sheetSecretConfigured={Boolean(process.env.SHEETS_SYNC_SECRET)}
      pjokData={pjokData}
      pjokTeachers={pjokTeachers}
    />
  );
}

export default function Page({ searchParams }: { searchParams: Promise<{ ekskul?: string; q?: string; view?: string; month?: string; tanggal?: string; range?: string; from?: string; to?: string }> }) {
  return (
    <Suspense fallback={<div className="flex min-h-screen items-center justify-center bg-slate-100 text-sm text-slate-500">Memuat...</div>}>
      <Content searchParams={searchParams} />
    </Suspense>
  );
}
