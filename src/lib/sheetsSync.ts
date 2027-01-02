// Mesin sinkronisasi dua arah Google Sheets <-> MongoDB.
import crypto from "node:crypto";
import { revalidatePath } from "next/cache";
import type { Db, Document } from "mongodb";
import { getDb } from "./mongodb";
import { HARI, mAdd, sppStat, todayLocal } from "./data";
import {
  ekskulMetaDb, registeredCoachNames, idInFilter,
  saveStudentDb, deleteStudentDb, saveJadwalDb, deleteJadwalDb,
  saveMateriDb, deleteMateriDb, savePenilaianDb, deletePenilaianDb,
  saveAttendanceRowsDb, deleteAttendanceDb, saveSppDb, catatBayarSppDb, deleteSppDb,
} from "./domainOps";
import {
  TAB_SPECS, TAB_ORDER, colNames, norm, parseBoolTrue, parseTanggal, parseBulan, parseUang, parseStatusAbsensi, lastMonths,
  mergeColumns as mergeRowForSync, type ColKind,
} from "./sheetsSchema";
import {
  extractSpreadsheetId, getSpreadsheet, batchUpdateRequests, batchGetValues,
  updateValues, appendValues, clearValues, colLetter, type SheetMeta,
} from "./sheetsApi";

export type TabStat = { dariSheet: number; keSheet: number; dihapus: number; gagal: number; konflik: number };
export type SyncSummary = {
  lastSyncAt: string;
  durationMs: number;
  source: string;
  totalChanges: number;
  tabs: Record<string, TabStat>;
  errors: { tab: string; baris: number; pesan: string }[];
};

type StudentLite = { _id: string; nama: string; kelas: string; ekskul: string; pelatih: string };
type MateriLite = { _id: string; judul: string; ekskul: string; tanggal: string };
type SheetRow = { rowNum: number; data: Record<string, string>; raw: Record<string, string> };

function emptyStat(): TabStat { return { dariSheet: 0, keSheet: 0, dihapus: 0, gagal: 0, konflik: 0 }; }

function mergedHeaders(existing: string[], expected: string[]): string[] {
  const out: string[] = [];
  for (const h of existing) if (expected.includes(h) && !out.includes(h)) out.push(h);
  for (const k of expected) if (!out.includes(k)) out.push(k);
  return out;
}

function resolveStudent(students: StudentLite[], namaSiswa: string, ekskulHint: string, siswaIdHint?: string): StudentLite {
  const sid = norm(siswaIdHint);
  if (sid) {
    const byId = students.find((s) => s._id === sid);
    if (byId) return byId;
  }
  const name = norm(namaSiswa).toLowerCase();
  if (!name) throw new Error("namaSiswa wajib diisi untuk baris baru.");
  let cands = students.filter((s) => s.nama.toLowerCase() === name);
  if (!cands.length) throw new Error(`Murid "${namaSiswa}" tidak ditemukan. Ketik nama persis seperti di Daftar Siswa.`);
  const ek = norm(ekskulHint).toLowerCase();
  if (ek) {
    cands = cands.filter((s) => s.ekskul.toLowerCase() === ek);
    if (!cands.length) throw new Error(`Murid "${namaSiswa}" tidak terdaftar pada cabang ekskul "${ekskulHint}".`);
  }
  const distinctEkskul = [...new Set(cands.map((s) => s.ekskul))];
  if (distinctEkskul.length > 1) throw new Error(`Murid "${namaSiswa}" terdaftar di beberapa ekskul; isi kolom ekskul untuk memilih cabang.`);
  return cands[0];
}

function resolveMateri(materi: MateriLite[], judul: string, ekskul: string, materiIdHint?: string): MateriLite {
  const mid = norm(materiIdHint);
  if (mid) {
    const byId = materi.find((m) => m._id === mid);
    if (byId) return byId;
  }
  const j = norm(judul).toLowerCase();
  if (!j) throw new Error("materiJudul wajib diisi.");
  const cands = materi
    .filter((m) => m.judul.toLowerCase() === j && m.ekskul === ekskul)
    .sort((a, b) => b.tanggal.localeCompare(a.tanggal));
  if (!cands.length) throw new Error(`Materi "${judul}" untuk cabor ${ekskul} tidak ditemukan. Tambahkan dulu di tab Materi.`);
  return cands[0];
}

export function docToSheetRow(tab: string, d: Record<string, unknown>, today: string): Record<string, string> {
  const s = (k: string) => String(d[k] ?? "");
  const out: Record<string, string> = {};
  for (const k of colNames(tab)) out[k] = "";

  out._id = s("_id");
  if (tab === "Siswa") {
    for (const k of ["nama", "kelas", "jk", "ekskul", "pelatih", "hp", "keterangan"]) out[k] = s(k);
    out.aktif = d.aktif === false ? "FALSE" : "TRUE";
  } else if (tab === "Jadwal") {
    for (const k of ["ekskul", "pelatih", "hari", "jam", "keterangan"]) out[k] = s(k);
  } else if (tab === "Materi") {
    for (const k of ["ekskul", "tanggal", "judul", "deskripsi", "pelatih"]) out[k] = s(k);
  } else if (tab === "Absensi") {
    out.namaSiswa = s("nama"); out.tanggal = s("tanggal"); out.ekskul = s("ekskul"); out.status = s("status");
    out.siswaId = s("siswaId"); out.kelas = s("kelas");
  } else if (tab === "Penilaian") {
    out.namaSiswa = s("nama"); out.ekskul = s("ekskul"); out.materiJudul = s("judul");
    out.tanggal = s("tanggal"); out.nilai = s("nilai"); out.catatan = s("catatan");
    out.siswaId = s("siswaId"); out.materiId = s("materiId"); out.kelas = s("kelas"); out.pelatih = s("pelatih");
  } else if (tab === "SPP") {
    const nominal = Number(d.nominal || 0);
    const dibayar = Number(d.dibayar ?? (d.status === "Lunas" ? nominal : 0));
    const tempo = s("tempo") || (d.bulan ? mAdd(String(d.bulan), 1) + "-12" : "");
    const st = sppStat({ nominal, dibayar, tempo }, today);
    out.namaSiswa = s("nama"); out.ekskul = s("ekskul"); out.bulan = s("bulan");
    out.nominal = String(nominal); out.tempo = tempo; out.keterangan = s("keterangan");
    out.siswaId = s("siswaId"); out.kelas = s("kelas"); out.dibayar = String(dibayar);
    out.sisa = String(st.sisa); out.status = st.st; out.tanggalBayar = s("tanggalBayar");
  }
  return out;
}

async function fetchCollectionWindow(
  db: Db, tab: string, minMonth: string, candidateIds: string[],
): Promise<Document[]> {
  const col = db.collection(TAB_SPECS[tab].collection);
  if (tab !== "Absensi" && tab !== "SPP") return col.find().toArray();
  const idFilterPart = idInFilter(candidateIds);
  if (tab === "SPP") return col.find({ $or: [{ bulan: { $gte: minMonth } }, idFilterPart] }).toArray();
  return col.find({ $or: [{ tanggal: { $gte: minMonth + "-01" } }, idFilterPart] }).toArray();
}

async function loadStudentsLite(db: Db): Promise<StudentLite[]> {
  const docs = await db.collection("students").find().toArray();
  return docs.map((d) => ({ _id: String(d._id), nama: String(d.nama || ""), kelas: String(d.kelas || ""), ekskul: String(d.ekskul || ""), pelatih: String(d.pelatih || "") }));
}

async function loadMateriLite(db: Db): Promise<MateriLite[]> {
  const docs = await db.collection("materi").find().toArray();
  return docs.map((d) => ({ _id: String(d._id), judul: String(d.judul || ""), ekskul: String(d.ekskul || ""), tanggal: String(d.tanggal || "") }));
}

export async function setupSpreadsheetTabs(spreadsheetIdRaw: string): Promise<{ ok: boolean; message: string }> {
  const spreadsheetId = extractSpreadsheetId(spreadsheetIdRaw);
  if (!spreadsheetId) throw new Error("URL atau ID Google Spreadsheet tidak valid.");

  const db = await getDb();
  if (!db) throw new Error("Database belum dikonfigurasi (MONGODB_URI).");

  const meta = await getSpreadsheet(spreadsheetId);
  const existingTitles = new Set((meta.sheets || []).map((s) => s.properties.title));
  const addReqs: Record<string, unknown>[] = [];
  for (const tab of TAB_ORDER) if (!existingTitles.has(tab)) addReqs.push({ addSheet: { properties: { title: tab } } });
  if (addReqs.length) await batchUpdateRequests(spreadsheetId, addReqs);

  const meta2 = await getSpreadsheet(spreadsheetId);
  const sheetByTitle = new Map<string, SheetMeta>();
  for (const s of meta2.sheets || []) sheetByTitle.set(s.properties.title, s);

  const { list: ekskulList, map: ekskulMap } = await ekskulMetaDb(db);
  const coachNames = await registeredCoachNames(db);
  const materiPel = (await db.collection("materi").find({}, { projection: { pelatih: 1 } }).toArray()).map((d) => String(d.pelatih || ""));
  const pelatihOptions = [...new Set([...coachNames, ...materiPel].filter(Boolean))].slice(0, 50);

  const dropdownFor = (tab: string, key: string): string[] | null => {
    if (key === "jk") return ["L", "P"];
    if (key === "aktif" && tab === "Siswa") return ["TRUE", "FALSE"];
    if (key === "hari") return [...HARI];
    if (key === "ekskul") return ekskulList;
    if (key === "pelatih" && (tab === "Siswa" || tab === "Jadwal" || tab === "Materi")) return pelatihOptions;
    if (key === "status" && tab === "Absensi") return ["H", "I", "S", "A"];
    if (key === "metodeBayar") return ["Tunai", "Transfer", "QRIS"];
    if (key === "hapus") return ["TRUE"];
    void ekskulMap;
    return null;
  };

  const textFormatCols = new Set(["_id", "siswaId", "materiId", "hp", "tanggal", "bulan", "tempo", "tglBayarBaru", "jam", "kelas"]);
  const wideCols = new Set(["nama", "namaSiswa", "judul", "deskripsi", "catatan", "keterangan", "Status Sync"]);

  for (const tab of TAB_ORDER) {
    const sheet = sheetByTitle.get(tab);
    if (!sheet) continue;
    const sheetId = sheet.properties.sheetId;
    const rowCount = Math.min(Math.max(sheet.properties.gridProperties?.rowCount || 1000, 1000), 10000);

    const hVals = await batchGetValues(spreadsheetId, [`'${tab}'!1:1`]);
    const existingHeader = ((hVals[0] || [])[0] || []).map((x) => String(x).trim()).filter(Boolean);
    const headers = mergedHeaders(existingHeader, colNames(tab));
    await updateValues(spreadsheetId, [{ range: `'${tab}'!A1:${colLetter(headers.length - 1)}1`, values: [headers] }]);

    const reqs: Record<string, unknown>[] = [];
    reqs.push({ updateSheetProperties: { properties: { sheetId, gridProperties: { frozenRowCount: 1 } }, fields: "gridProperties.frozenRowCount" } });
    reqs.push({
      repeatCell: {
        range: { sheetId, startRowIndex: 0, endRowIndex: 1, startColumnIndex: 0, endColumnIndex: headers.length },
        cell: { userEnteredFormat: { backgroundColor: { red: 0.13, green: 0.17, blue: 0.23 }, textFormat: { foregroundColor: { red: 1, green: 1, blue: 1 }, bold: true } } },
        fields: "userEnteredFormat(backgroundColor,textFormat)",
      },
    });

    headers.forEach((h, idx) => {
      const key = h;
      if (textFormatCols.has(key)) {
        reqs.push({
          repeatCell: {
            range: { sheetId, startRowIndex: 1, endRowIndex: rowCount, startColumnIndex: idx, endColumnIndex: idx + 1 },
            cell: { userEnteredFormat: { numberFormat: { type: "TEXT" } } },
            fields: "userEnteredFormat.numberFormat",
          },
        });
      }
      const dd = dropdownFor(tab, key);
      if (dd && dd.length) {
        reqs.push({
          setDataValidation: {
            range: { sheetId, startRowIndex: 1, endRowIndex: rowCount, startColumnIndex: idx, endColumnIndex: idx + 1 },
            rule: {
              condition: { type: "ONE_OF_LIST", values: dd.map((v) => ({ userEnteredValue: v })) },
              strict: false,
              showCustomUi: true,
            },
          },
        });
      }
      const px = key === "_id" ? 90 : key === "Status Sync" ? 260 : wideCols.has(key) ? 220 : 125;
      reqs.push({
        updateDimensionProperties: {
          range: { sheetId, dimension: "COLUMNS", startIndex: idx, endIndex: idx + 1 },
          properties: { pixelSize: px },
          fields: "pixelSize",
        },
      });
    });
    await batchUpdateRequests(spreadsheetId, reqs);
  }

  return { ok: true, message: `6 tab (${TAB_ORDER.join(", ")}) siap dipakai, lengkap dengan header, format teks, dan dropdown.` };
}

async function acquireLock(db: Db): Promise<string | null> {
  const owner = crypto.randomUUID();
  try {
    await db.collection("sync_locks").updateOne(
      { _id: "sheets-sync", $or: [{ lockedUntil: { $lt: new Date() } }, { lockedUntil: { $exists: false } }] } as Record<string, unknown>,
      { $set: { lockedUntil: new Date(Date.now() + 5 * 60_000), owner, startedAt: new Date() } },
      { upsert: true },
    );
    return owner;
  } catch (e) {
    if ((e as { code?: number })?.code === 11000) return null; // sedang berjalan
    throw e;
  }
}

async function releaseLock(db: Db, owner: string): Promise<void> {
  await db.collection("sync_locks").deleteOne({ _id: "sheets-sync", owner } as Record<string, unknown>);
}

function parseSheetValues(tab: string, values: unknown[][]): { headers: string[]; rows: SheetRow[] } {
  const rawHeader = ((values[0] || []) as unknown[]).map((x) => String(x).trim());
  const headers = mergedHeaders(rawHeader, colNames(tab));
  const keys = colNames(tab);
  const idxOf = (k: string) => rawHeader.indexOf(k);
  const rows: SheetRow[] = [];
  for (let r = 1; r < values.length; r++) {
    const arr = values[r] || [];
    const data: Record<string, string> = {};
    const raw: Record<string, string> = {};
    for (const k of keys) {
      const i = idxOf(k);
      raw[k] = i >= 0 ? String(arr[i] ?? "") : "";
      data[k] = raw[k].trim();
    }
    // lewati baris kosong (atau baris yang hanya berisi Status Sync sisa)
    if (keys.every((k) => k === "Status Sync" || k === "hapus" || data[k] === "")) continue;
    rows.push({ rowNum: r + 1, data, raw });
  }
  return { headers: headers.length ? headers : colNames(tab), rows };
}

function cellWritesForDiff(tab: string, sheetIdPrefix: string, rowNum: number, sheetRow: SheetRow, desired: Record<string, string>, headers: string[]): { range: string; values: unknown[][] }[] {
  const writes: { colIdx: number; val: string }[] = [];
  for (const k of colNames(tab)) {
    const nextVal = desired[k];
    if (nextVal === undefined) continue;
    const curVal = sheetRow.raw[k] ?? "";
    if (nextVal === curVal) continue;
    const ci = headers.indexOf(k);
    if (ci < 0) continue;
    writes.push({ colIdx: ci, val: nextVal });
  }
  // gabung kolom berurutan menjadi satu range agar hemat request
  writes.sort((a, b) => a.colIdx - b.colIdx);
  const out: { range: string; values: unknown[][] }[] = [];
  let runStart = -1, runPrev = -1, vals: string[] = [];
  for (const w of writes) {
    if (runStart >= 0 && w.colIdx === runPrev + 1) {
      vals.push(w.val);
    } else {
      if (runStart >= 0) out.push({ range: `'${tab}'!${colLetter(runStart)}${rowNum}:${colLetter(runPrev)}${rowNum}`, values: [vals] });
      runStart = w.colIdx;
      vals = [w.val];
    }
    runPrev = w.colIdx;
  }
  if (runStart >= 0) out.push({ range: `'${tab}'!${colLetter(runStart)}${rowNum}:${colLetter(runPrev)}${rowNum}`, values: [vals] });
  void sheetIdPrefix;
  return out;
}

export async function pushInitialToSheets(spreadsheetIdRaw: string): Promise<{ ok: boolean; message: string }> {
  const spreadsheetId = extractSpreadsheetId(spreadsheetIdRaw);
  if (!spreadsheetId) return { ok: false, message: "URL atau ID Google Spreadsheet tidak valid." };
  const db = await getDb();
  if (!db) return { ok: false, message: "Database belum dikonfigurasi (MONGODB_URI)." };

  const owner = await acquireLock(db);
  if (!owner) return { ok: false, message: "Sinkronisasi sedang berjalan, coba beberapa saat lagi." };
  try {
    await setupSpreadsheetTabs(spreadsheetId);
    const hRows = await batchGetValues(spreadsheetId, TAB_ORDER.map((t) => `'${t}'!1:1`));
    const today = todayLocal();
    const months = lastMonths(today, await monthsSetting(db));
    const minMonth = months[0];
    const baseline: Record<string, Record<string, Record<string, string>>> = {};
    const tabsStat: Record<string, TabStat> = {};

    for (const [ti, tab] of TAB_ORDER.entries()) {
      await clearValues(spreadsheetId, `'${tab}'!A2:ZZ100000`);
      const h = ((hRows[ti]?.[0] || []) as unknown[]).map((x) => String(x).trim()).filter(Boolean);
      const headers = h.length ? h : colNames(tab);
      const docs = await fetchCollectionWindow(db, tab, minMonth, []);
      const rows = docs.map((d) => docToSheetRow(tab, d as Record<string, unknown>, today));
      await appendValues(spreadsheetId, tab, rows.map((r) => headers.map((k) => r[k] ?? "")));
      baseline[tab] = {};
      for (const r of rows) baseline[tab][r._id] = r;
      tabsStat[tab] = { ...emptyStat(), keSheet: rows.length };
    }

    await db.collection("settings").updateOne(
      { _id: "site" } as Record<string, unknown>,
      { $set: { spreadsheetId, updatedAt: new Date() } },
      { upsert: true },
    );
    const totalChanges = TAB_ORDER.reduce((n, t) => n + tabsStat[t].keSheet, 0);
    await saveSyncState(db, spreadsheetId, { durationMs: 0, source: "push-initial", tabsStat, errors: [], baseline, totalChanges });
    return { ok: true, message: `Spreadsheet diisi dari MongoDB (${totalChanges} baris ditulis).` };
  } finally {
    await releaseLock(db, owner);
  }
}

async function monthsSetting(db: Db): Promise<number> {
  const s = await db.collection("settings").findOne({ _id: "site" } as Record<string, unknown>);
  const n = Number(s?.sheetSyncMonths);
  return Number.isFinite(n) && n >= 1 && n <= 12 ? n : 3;
}

async function saveSyncState(
  db: Db,
  spreadsheetId: string,
  data: {
    durationMs: number; source: string; tabsStat: Record<string, TabStat>;
    errors: { tab: string; baris: number; pesan: string }[];
    baseline: Record<string, Record<string, Record<string, string>>>; totalChanges: number;
  },
): Promise<void> {
  await db.collection("sync_state").updateOne(
    { _id: spreadsheetId } as Record<string, unknown>,
    { $set: { ...data, lastSyncAt: new Date() } },
    { upsert: true },
  );
}

export async function runSheetsSync(opts?: { source?: string }): Promise<{ ok: boolean; skipped?: boolean; message: string; summary?: SyncSummary }> {
  const startedAt = Date.now();
  const source = opts?.source || "manual";
  const db = await getDb();
  if (!db) return { ok: false, message: "Database belum dikonfigurasi (MONGODB_URI)." };

  const sDoc = await db.collection("settings").findOne({ _id: "site" } as Record<string, unknown>);
  const spreadsheetId = extractSpreadsheetId(String(sDoc?.spreadsheetId || process.env.GOOGLE_SPREADSHEET_ID || ""));
  if (!spreadsheetId) return { ok: false, message: "Spreadsheet ID belum diatur." };
  if (source === "cron" && sDoc?.sheetSyncEnabled === false) {
    return { ok: true, skipped: true, message: "Sinkron otomatis sedang dinonaktifkan." };
  }

  const owner = await acquireLock(db);
  if (!owner) return { ok: true, skipped: true, message: "Sinkronisasi lain sedang berjalan, dilewati." };

  try {
    // Pastikan 6 tab & header ada
    const meta = await getSpreadsheet(spreadsheetId);
    const titles = new Set((meta.sheets || []).map((s) => s.properties.title));
    if (TAB_ORDER.some((t) => !titles.has(t))) {
      await setupSpreadsheetTabs(spreadsheetId);
    }

    const metaFresh = await getSpreadsheet(spreadsheetId);
    const sheetIdByTitle: Record<string, number> = {};
    for (const s of metaFresh.sheets || []) {
      if ((TAB_ORDER as readonly string[]).includes(s.properties.title)) sheetIdByTitle[s.properties.title] = s.properties.sheetId;
    }

    const rawValues = await batchGetValues(spreadsheetId, TAB_ORDER.map((t) => `'${t}'!A1:ZZ`));
    const parsed: Record<string, { headers: string[]; rows: SheetRow[] }> = {};
    const headerFixes: { range: string; values: unknown[][] }[] = [];
    TAB_ORDER.forEach((t, i) => {
      parsed[t] = parseSheetValues(t, rawValues[i] || []);
      const rawH = ((rawValues[i]?.[0] || []) as unknown[]).map((x) => String(x).trim());
      while (rawH.length && rawH[rawH.length - 1] === "") rawH.pop();
      if (rawH.join("\u0000") !== parsed[t].headers.join("\u0000")) {
        headerFixes.push({ range: `'${t}'!A1:${colLetter(parsed[t].headers.length - 1)}1`, values: [parsed[t].headers] });
      }
    });
    if (headerFixes.length) await updateValues(spreadsheetId, headerFixes);

    const stateDoc = await db.collection("sync_state").findOne({ _id: spreadsheetId } as Record<string, unknown>);
    const prevBase = ((stateDoc?.baseline || {}) as Record<string, Record<string, Record<string, string>>>);
    const today = todayLocal();
    const months = lastMonths(today, await monthsSetting(db));
    const minMonth = months[0];
    const metaEkskul = await ekskulMetaDb(db);

    const stats: Record<string, TabStat> = {};
    for (const t of TAB_ORDER) stats[t] = emptyStat();
    const errors: { tab: string; baris: number; pesan: string }[] = [];

    type Outcome = {
      mongoId?: string; deleteRow?: boolean; failedNew?: boolean; failedExisting?: boolean;
      keepPaymentInputs?: boolean; statusMsg?: string; conflicts?: string[]; fromSheetChange?: boolean;
    };
    const outcomes: Record<string, Map<number, Outcome>> = {};
    for (const t of TAB_ORDER) outcomes[t] = new Map();

    const ADMIN_ACTOR = { role: "admin" as const, coachName: "" };

    // ================= FASE 1: SHEET -> MONGODB =================
    for (const tab of TAB_ORDER) {
      const { rows } = parsed[tab];
      const sheetIds = rows.map((r) => r.data._id).filter(Boolean);
      const mongoDocs = sheetIds.length
        ? await db.collection(TAB_SPECS[tab].collection).find(idInFilter(sheetIds)).toArray()
        : [];
      const mongoMap = new Map(mongoDocs.map((d) => [String(d._id), d]));
      const seenIds = new Set<string>();
      const baseTab = prevBase[tab] || {};

      const needStudents = tab === "Absensi" || tab === "Penilaian" || tab === "SPP";
      const studentsList = needStudents ? await loadStudentsLite(db) : [];
      const materiList = tab === "Penilaian" ? await loadMateriLite(db) : [];

      for (const r of rows) {
        const { rowNum, data } = r;
        const id = data._id;

        // 1) Penghapusan eksplisit lewat kolom hapus=TRUE
        if (parseBoolTrue(data.hapus)) {
          if (id && mongoMap.has(id)) {
            let res;
            if (tab === "Siswa") res = await deleteStudentDb(db, id);
            else if (tab === "Jadwal") res = await deleteJadwalDb(db, id);
            else if (tab === "Materi") res = await deleteMateriDb(db, id, ADMIN_ACTOR);
            else if (tab === "Absensi") res = await deleteAttendanceDb(db, id);
            else if (tab === "Penilaian") res = await deletePenilaianDb(db, id, ADMIN_ACTOR);
            else res = await deleteSppDb(db, id);
            if (res.ok) {
              stats[tab].dihapus++;
              outcomes[tab].set(rowNum, { deleteRow: true });
              mongoMap.delete(id);
              continue;
            }
            stats[tab].gagal++;
            errors.push({ tab, baris: rowNum, pesan: res.error || "Gagal hapus." });
            outcomes[tab].set(rowNum, { statusMsg: "GAGAL HAPUS: " + (res.error || "") });
            continue;
          }
          // sudah tidak ada di Mongo -> hapus barisnya dari Sheet
          outcomes[tab].set(rowNum, { deleteRow: true });
          continue;
        }

        // 2) Cegah _id duplikat pada dua baris di Sheet
        if (id) {
          if (seenIds.has(id)) {
            stats[tab].gagal++;
            errors.push({ tab, baris: rowNum, pesan: `_id ${id} muncul lebih dari sekali di tab ${tab}.` });
            outcomes[tab].set(rowNum, { statusMsg: "GAGAL: _id duplikat dengan baris lain di tab ini" });
            continue;
          }
          seenIds.add(id);
        }

        // 3) Baris BARU dari Sheet (_id kosong)
        if (!id) {
          try {
            if (tab === "Siswa") {
              const aktifRaw = String(data.aktif ?? "TRUE").trim().toUpperCase();
              const aktif = !(aktifRaw === "FALSE" || aktifRaw === "0" || aktifRaw === "TIDAK" || aktifRaw === "NO" || aktifRaw === "NONAKTIF");
              const res = await saveStudentDb(db, {
                nama: data.nama, kelas: data.kelas, jk: data.jk || "L", ekskul: data.ekskul,
                pelatih: data.pelatih, hp: data.hp, keterangan: data.keterangan, aktif,
              });
              if (!res.ok) throw new Error(res.error);
              outcomes[tab].set(rowNum, { mongoId: res.id, fromSheetChange: true });
              stats[tab].dariSheet++;
            } else if (tab === "Jadwal") {
              const res = await saveJadwalDb(db, { ekskul: data.ekskul, pelatih: data.pelatih, hari: data.hari, jam: data.jam, keterangan: data.keterangan });
              if (!res.ok) throw new Error(res.error);
              outcomes[tab].set(rowNum, { mongoId: res.id, fromSheetChange: true });
              stats[tab].dariSheet++;
            } else if (tab === "Materi") {
              const tgl = parseTanggal(data.tanggal) || data.tanggal;
              const defPel = data.pelatih || metaEkskul.map[data.ekskul] || "Admin";
              const res = await saveMateriDb(db, { ekskul: data.ekskul, tanggal: tgl, judul: data.judul, deskripsi: data.deskripsi, pelatih: defPel }, { role: "admin", coachName: defPel }, { fromSheet: true });
              if (!res.ok) throw new Error(res.error);
              outcomes[tab].set(rowNum, { mongoId: res.id, fromSheetChange: true });
              stats[tab].dariSheet++;
            } else if (tab === "Absensi") {
              const s = resolveStudent(studentsList, data.namaSiswa, data.ekskul, data.siswaId);
              const tgl = parseTanggal(data.tanggal);
              if (!tgl) throw new Error("Tanggal tidak valid (format YYYY-MM-DD).");
              const st = parseStatusAbsensi(data.status);
              if (!st) throw new Error("Status absensi harus H/I/S/A (atau Hadir/Izin/Sakit/Alpha).");
              const res = await saveAttendanceRowsDb(db, { tanggal: tgl, ekskul: s.ekskul, rows: [{ siswaId: s._id, status: st }] }, ADMIN_ACTOR);
              if (!res.ok) throw new Error(res.error);
              const found = await db.collection("attendance").findOne({ siswaId: s._id, tanggal: tgl, ekskul: s.ekskul });
              if (!found) throw new Error("Data absensi gagal disimpan ulang.");
              outcomes[tab].set(rowNum, { mongoId: String(found._id), fromSheetChange: true });
              stats[tab].dariSheet++;
            } else if (tab === "Penilaian") {
              const s = resolveStudent(studentsList, data.namaSiswa, data.ekskul, data.siswaId);
              const m = resolveMateri(materiList, data.materiJudul, s.ekskul, data.materiId);
              const tgl = data.tanggal ? (parseTanggal(data.tanggal) || "") : m.tanggal;
              if (!tgl) throw new Error("Tanggal penilaian tidak valid (format YYYY-MM-DD).");
              const res = await savePenilaianDb(db, { siswaId: s._id, materiId: m._id, tanggal: tgl, nilai: data.nilai, catatan: data.catatan }, { role: "admin", coachName: s.pelatih || "Admin" });
              if (!res.ok) throw new Error(res.error);
              outcomes[tab].set(rowNum, { mongoId: res.id, fromSheetChange: true });
              stats[tab].dariSheet++;
            } else if (tab === "SPP") {
              const s = resolveStudent(studentsList, data.namaSiswa, data.ekskul, data.siswaId);
              const bulan = parseBulan(data.bulan);
              if (!bulan) throw new Error("Periode (bulan) tidak valid (format YYYY-MM).");
              const res = await saveSppDb(db, { siswaId: s._id, bulan, nominal: parseUang(data.nominal), tempo: data.tempo ? parseTanggal(data.tempo) || "invalid" : "", keterangan: data.keterangan });
              if (!res.ok) throw new Error(res.error);
              const sppId = res.id!;
              stats[tab].dariSheet++;
              const bayarMsg = await runBayarBaruIfAny(db, sppId, data, today);
              if (bayarMsg) {
                outcomes[tab].set(rowNum, { mongoId: sppId, keepPaymentInputs: true, statusMsg: "Tagihan tersimpan, tetapi " + bayarMsg });
              } else {
                outcomes[tab].set(rowNum, { mongoId: sppId, fromSheetChange: true });
              }
            }
          } catch (e) {
            const pesan = e instanceof Error ? e.message : String(e);
            stats[tab].gagal++;
            errors.push({ tab, baris: rowNum, pesan });
            outcomes[tab].set(rowNum, { failedNew: true, statusMsg: "GAGAL: " + pesan });
          }
          continue;
        }

        // 4) Baris LAMA (sudah punya _id)
        const mDoc = mongoMap.get(id);
        if (!mDoc) {
          if (baseTab[id]) {
            // sudah dihapus di website sejak sinkron terakhir
            outcomes[tab].set(rowNum, { deleteRow: true });
          } else {
            stats[tab].gagal++;
            errors.push({ tab, baris: rowNum, pesan: `_id ${id} tidak ditemukan di MongoDB.` });
            outcomes[tab].set(rowNum, { statusMsg: "GAGAL: _id tidak ditemukan di MongoDB" });
          }
          continue;
        }

        const mCanon = docToSheetRow(tab, mDoc as Record<string, unknown>, today);
        const merged = mergeRowForSync(tab, baseTab[id], data, mCanon);

        try {
          let changedInMongo = false;
          let r: { ok?: boolean; error?: string; id?: string } = { ok: true };
          const tm = merged.toMongo;

          if (tab === "Siswa" && Object.keys(tm).length) {
            const patch: Record<string, unknown> = { id, ...tm };
            if (tm.aktif !== undefined) {
              const v = String(tm.aktif).trim().toUpperCase();
              patch.aktif = !(v === "FALSE" || v === "0" || v === "TIDAK" || v === "NO" || v === "NONAKTIF");
            }
            r = await saveStudentDb(db, patch);
          } else if (tab === "Jadwal" && Object.keys(tm).length) {
            r = await saveJadwalDb(db, { id, ...tm });
          } else if (tab === "Materi" && Object.keys(tm).length) {
            const patch: Record<string, unknown> = { id, ...tm };
            if (tm.tanggal !== undefined) patch.tanggal = parseTanggal(tm.tanggal) || tm.tanggal;
            r = await saveMateriDb(db, patch, { role: "admin", coachName: strFallback(mCanon.pelatih) }, { fromSheet: true });
          } else if (tab === "Absensi") {
            if (tm.status !== undefined) {
              const st = parseStatusAbsensi(tm.status);
              if (!st) throw new Error("Status absensi harus H/I/S/A (atau Hadir/Izin/Sakit/Alpha).");
              r = await saveAttendanceRowsDb(db, { tanggal: mCanon.tanggal, ekskul: mCanon.ekskul, rows: [{ siswaId: mCanon.siswaId, status: st }] }, ADMIN_ACTOR);
            }
          } else if (tab === "Penilaian" && Object.keys(tm).length) {
            const patch: Record<string, unknown> = { id, ...tm };
            if (tm.tanggal !== undefined) patch.tanggal = parseTanggal(tm.tanggal) || "invalid";
            if (tm.materiJudul !== undefined) {
              const m = resolveMateri(materiList, tm.materiJudul, mCanon.ekskul, "");
              patch.materiId = m._id;
            }
            r = await savePenilaianDb(db, patch, { role: "admin", coachName: mCanon.pelatih || "Admin" });
          } else if (tab === "SPP" && Object.keys(tm).length) {
            const patch: Record<string, unknown> = { id, ...tm };
            if (tm.nominal !== undefined) patch.nominal = parseUang(tm.nominal);
            if (tm.tempo !== undefined) patch.tempo = parseTanggal(tm.tempo) || "invalid";
            r = await saveSppDb(db, patch);
          }

          if (!r.ok) {
            stats[tab].gagal++;
            errors.push({ tab, baris: rowNum, pesan: r.error || "Gagal validasi baris." });
            outcomes[tab].set(rowNum, { mongoId: id, failedExisting: true, statusMsg: "GAGAL: " + (r.error || "validasi gagal") });
            continue;
          }
          changedInMongo = Object.keys(tm).length > 0 && tab !== "Absensi" ? true : Object.keys(tm).length > 0;

          let statusMsg = "OK";
          let bayarOk = false;
          if (tab === "SPP") {
            const bayarMsg = await runBayarBaruIfAny(db, id, data, today);
            if (bayarMsg) {
              if (changedInMongo) stats[tab].dariSheet++;
              outcomes[tab].set(rowNum, { mongoId: id, keepPaymentInputs: true, statusMsg: "GAGAL BAYAR: " + bayarMsg });
              stats[tab].gagal++;
              errors.push({ tab, baris: rowNum, pesan: "Gagal bayar: " + bayarMsg });
              continue;
            }
            bayarOk = Boolean(norm(data.bayarBaru));
          }

          if (changedInMongo || bayarOk) stats[tab].dariSheet++;
          if (merged.conflicts.length) {
            stats[tab].konflik += merged.conflicts.length;
            statusMsg = `OK (konflik sel [${merged.conflicts.join(", ")}] mengikuti website)`;
          }
          outcomes[tab].set(rowNum, { mongoId: id, conflicts: merged.conflicts, fromSheetChange: changedInMongo, statusMsg });
        } catch (e) {
          const pesan = e instanceof Error ? e.message : String(e);
          stats[tab].gagal++;
          errors.push({ tab, baris: rowNum, pesan });
          outcomes[tab].set(rowNum, { mongoId: id, failedExisting: true, statusMsg: "GAGAL: " + pesan });
        }
      }
    }

    // ================= FASE 2: MONGODB -> SHEET & SNAPSHOT =================
    const nextBase: Record<string, Record<string, Record<string, string>>> = {};
    for (const t of TAB_ORDER) nextBase[t] = {};

    for (const tab of TAB_ORDER) {
      const { headers, rows } = parsed[tab];
      const sheetIds: string[] = [];
      for (const r of rows) {
        const oc = outcomes[tab].get(r.rowNum);
        const mid = oc?.mongoId || r.data._id;
        if (mid) sheetIds.push(mid);
      }
      const candidateIds = [...new Set([...sheetIds, ...Object.keys(prevBase[tab] || {})])];
      const mongoDocs = await fetchCollectionWindow(db, tab, minMonth, candidateIds);
      const canonMap = new Map(mongoDocs.map((d) => [String(d._id), docToSheetRow(tab, d as Record<string, unknown>, today)]));

      const cellUpdates: { range: string; values: unknown[][] }[] = [];
      const toDeleteRows: number[] = [];
      const toAppend: { row: Record<string, string>; statusMsg: string }[] = [];
      const claimedIds = new Set<string>();
      let keSheetCount = 0;

      for (const r of rows) {
        const oc = outcomes[tab].get(r.rowNum);
        const desired: Record<string, string> = { ...r.data };
        // Status Sync / hapus tidak ikut menentukan format cell number
        if (oc?.deleteRow) { toDeleteRows.push(r.rowNum); continue; }

        // Baris baru gagal dibuat: jangan timpa ketikan user, cukup tulis pesan error
        if (oc?.failedNew) {
          desired["Status Sync"] = oc.statusMsg || "GAGAL";
          cellUpdates.push(...cellWritesForDiff(tab, tab, r.rowNum, r, { "Status Sync": desired["Status Sync"] }, headers));
          continue;
        }

        // Pesan khusus tanpa mongoId (mis. _id duplikat atau tidak dikenal)
        if (oc?.statusMsg && (!oc.mongoId || (oc.mongoId && !canonMap.has(oc.mongoId) && !oc.failedExisting))) {
          desired["Status Sync"] = oc.statusMsg;
          cellUpdates.push(...cellWritesForDiff(tab, tab, r.rowNum, r, { "Status Sync": desired["Status Sync"] }, headers));
          continue;
        }

        const mongoId = oc?.mongoId || r.data._id;
        if (!mongoId || !canonMap.has(mongoId)) {
          // _id sudah tidak ada di Mongo (dihapus di web sebelumnya / cascade) -> hapus dari Sheet bila sebelumnya tersinkron
          if (mongoId && prevBase[tab]?.[mongoId]) toDeleteRows.push(r.rowNum);
          continue;
        }

        if (claimedIds.has(mongoId)) {
          // Dua baris di Sheet merujuk dokumen Mongo yang sama (mis. upsert) -> rapikan baris duplikat
          toDeleteRows.push(r.rowNum);
          continue;
        }
        claimedIds.add(mongoId);

        const canon = canonMap.get(mongoId)!;
        const kindOf = (k: string): ColKind => TAB_SPECS[tab].cols.find((c) => c.key === k)?.kind || "system";

        if (oc?.failedExisting) {
          // Gagal update: pertahankan teks kolom editable milik user, perbarui kolom sistem saja
          for (const k of colNames(tab)) if (kindOf(k) === "system" || kindOf(k) === "newOnly") desired[k] = canon[k];
          desired["Status Sync"] = oc.statusMsg || "GAGAL";
          cellUpdates.push(...cellWritesForDiff(tab, tab, r.rowNum, r, desired, headers));
          nextBase[tab][mongoId] = canon;
          continue;
        }

        // Sukses (baru / update / tidak berubah / gagal bayar parsial)
        for (const k of colNames(tab)) if (kindOf(k) !== "input") desired[k] = canon[k];

        if (tab === "SPP") {
          if (oc?.keepPaymentInputs) {
            desired.bayarBaru = r.data.bayarBaru;
            desired.tglBayarBaru = r.data.tglBayarBaru;
          } else {
            desired.bayarBaru = "";
            desired.tglBayarBaru = "";
          }
        }

        if (oc?.statusMsg && oc.statusMsg !== "OK") desired["Status Sync"] = oc.statusMsg;
        else if (!r.data._id && oc?.mongoId) desired["Status Sync"] = "BARU — tersimpan";
        else desired["Status Sync"] = "OK";
        desired.hapus = "";

        const hadChangesFromMongo = !oc?.fromSheetChange && colNames(tab).some((k) => kindOf(k) !== "input" && desired[k] !== r.raw[k]);
        if (hadChangesFromMongo) keSheetCount++;

        cellUpdates.push(...cellWritesForDiff(tab, tab, r.rowNum, r, desired, headers));
        nextBase[tab][mongoId] = canon;
      }

      // Baris Mongo yang tidak muncul di Sheet
      for (const [id, canon] of canonMap) {
        if (claimedIds.has(id)) continue;
        // pastikan tidak sedang dalam proses hapus valid (claimedIds sudah melewati baris deleteRow)
        const wasDeletedExplicitly = parsed[tab].rows.some((r) => {
          const oc = outcomes[tab].get(r.rowNum);
          return oc?.deleteRow && (r.data._id === id);
        });
        if (wasDeletedExplicitly) continue;

        if (prevBase[tab]?.[id]) {
          // Ada di snapshot sebelumnya tetapi barisnya hilang dari Sheet -> user menghapus baris langsung (bukan via hapus=TRUE)
          toAppend.push({ row: canon, statusMsg: "Dikembalikan dari MongoDB (untuk hapus, isi kolom hapus = TRUE)" });
        } else {
          // Data baru dari website
          toAppend.push({ row: canon, statusMsg: "OK" });
        }
        nextBase[tab][id] = canon;
        keSheetCount++;
      }

      if (cellUpdates.length) await updateValues(spreadsheetId, cellUpdates);
      if (toDeleteRows.length && sheetIdByTitle[tab] !== undefined) {
        const desc = [...toDeleteRows].sort((a, b) => b - a);
        await batchUpdateRequests(spreadsheetId, desc.map((rn) => ({
          deleteDimension: { range: { sheetId: sheetIdByTitle[tab], dimension: "ROWS", startIndex: rn - 1, endIndex: rn } },
        })));
      }
      if (toAppend.length) {
        await appendValues(spreadsheetId, tab, toAppend.map((a) => headers.map((k) => (k === "Status Sync" ? a.statusMsg : a.row[k] ?? ""))));
      }
      stats[tab].keSheet = keSheetCount;
    }

    const durationMs = Date.now() - startedAt;
    const totalChanges = TAB_ORDER.reduce((n, t) => n + stats[t].dariSheet + stats[t].keSheet + stats[t].dihapus, 0);
    await saveSyncState(db, spreadsheetId, { durationMs, source, tabsStat: stats, errors: errors.slice(0, 50), baseline: nextBase, totalChanges });
    if (totalChanges > 0) revalidatePath("/");

    const summary: SyncSummary = {
      lastSyncAt: new Date().toISOString(), durationMs, source, totalChanges, tabs: stats, errors: errors.slice(0, 50),
    };
    const msg = `Sinkron selesai: ${totalChanges} perubahan diterapkan, ${errors.length} baris bermasalah (${Math.round(durationMs / 100) / 10} dtk).`;
    return { ok: true, message: msg, summary };
  } catch (e) {
    const pesan = e instanceof Error ? e.message : String(e);
    return { ok: false, message: pesan };
  } finally {
    await releaseLock(db, owner);
  }
}

function strFallback(v: string) { return v || "Admin"; }

// Mengembalikan pesan error (string) bila bayarBaru gagal, atau null bila tidak ada bayarBaru / sukses.
async function runBayarBaruIfAny(db: Db, sppId: string, data: Record<string, string>, today: string): Promise<string | null> {
  const bayarStr = norm(data.bayarBaru);
  if (!bayarStr) return null;
  const jumlah = parseUang(bayarStr);
  if (!Number.isFinite(jumlah)) return `Nominal bayarBaru "${bayarStr}" tidak valid.`;
  let tgl = today;
  if (norm(data.tglBayarBaru)) {
    tgl = parseTanggal(data.tglBayarBaru);
    if (!tgl) return "Tanggal pembayaran (tglBayarBaru) tidak valid.";
  }
  const res = await catatBayarSppDb(db, { id: sppId, jumlah, metode: data.metodeBayar || "Tunai", ref: "SHEET", tgl });
  return res.ok ? null : (res.error || "Pembayaran ditolak.");
}


