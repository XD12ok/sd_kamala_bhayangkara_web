// Operasi domain murni terhadap MongoDB (validasi + cascade), dipakai oleh server actions
// (dengan penjaga sesi di src/app/actions.ts) maupun mesin sinkron spreadsheet.
import { ObjectId, type Db, type Document, type Filter } from "mongodb";
import { EKSKUL, HARI, mAdd, rp, todayLocal, coachCabor, type SppPayment } from "./data";

export type OpResult = { ok?: boolean; error?: string; message?: string; id?: string };
export type Actor = { role: "admin" | "pelatih"; coachName: string };

function err(msg: string): OpResult { return { error: msg }; }
function str(v: unknown): string { return String(v ?? "").trim(); }
function numOrNaN(v: unknown): number { return str(v) === "" ? NaN : Number(v); }

// seeded students may use string _id while newly added ones use ObjectId
export function idValue(id: string): ObjectId | string {
  try { return new ObjectId(id); } catch { return id; }
}
export function idValues(ids: string[]): (ObjectId | string)[] {
  const out: (ObjectId | string)[] = [];
  const seen = new Set<string>();
  for (const raw of ids) {
    const s = String(raw);
    for (const v of [s, idValue(s)]) {
      const key = (v instanceof ObjectId ? "o:" : "s:") + String(v);
      if (!seen.has(key)) { seen.add(key); out.push(v); }
    }
  }
  return out;
}
export function idFilter(id: string): Filter<Document> { return { _id: { $in: idValues([id]) } } as Filter<Document>; }
export function idInFilter(ids: string[]): Filter<Document> { return { _id: { $in: idValues(ids) } } as Filter<Document>; }

export async function isRegisteredCoach(db: Db, name: string): Promise<boolean> {
  const users = await db.collection("users").find({ role: "pelatih" }).toArray();
  return users.some((u) => String(u.coachName || u.name || "") === name);
}

export async function registeredCoachNames(db: Db): Promise<string[]> {
  const users = await db.collection("users").find({ role: "pelatih" }).toArray();
  const names = users.map((u) => String(u.coachName || u.name || "").trim()).filter(Boolean);
  return [...new Set(names)];
}

export async function ekskulMetaDb(db: Db): Promise<{ list: string[]; map: Record<string, string> }> {
  const s = await db.collection("settings").findOne({ _id: "site" } as Record<string, unknown>);
  const arr = s && Array.isArray(s.ekskul) ? (s.ekskul as unknown[]).map(String).filter(Boolean) : [...EKSKUL];
  const list = [...new Set(arr)];
  const rawMap = s && s.ekskulPelatih && typeof s.ekskulPelatih === "object" ? (s.ekskulPelatih as Record<string, unknown>) : {};
  const map: Record<string, string> = {};
  for (const e of list) {
    const p = String(rawMap[e] || "").trim();
    if (p) map[e] = p;
  }
  return { list, map };
}

export async function ekskulListDb(db: Db): Promise<string[]> {
  return (await ekskulMetaDb(db)).list;
}

export async function saveEkskulListDb(db: Db, list: string[], map: Record<string, string>): Promise<void> {
  await db.collection("settings").updateOne(
    { _id: "site" } as Record<string, unknown>,
    { $set: { ekskul: list, ekskulPelatih: map, updatedAt: new Date() } },
    { upsert: true }
  );
}

export async function validEkskul(db: Db, ekskul: string): Promise<boolean> {
  return ekskulListDb(db).then((l) => l.includes(ekskul));
}

export async function coachCaborDb(db: Db, coachName: string): Promise<string[]> {
  const [s, jadwalDocs, studentDocs] = await Promise.all([
    db.collection("settings").findOne({ _id: "site" } as Record<string, unknown>),
    db.collection("jadwal").find({ pelatih: coachName }).toArray(),
    db.collection("students").find({ pelatih: coachName }).toArray(),
  ]);
  const rawMap = s && s.ekskulPelatih && typeof s.ekskulPelatih === "object" ? (s.ekskulPelatih as Record<string, unknown>) : {};
  const map: Record<string, string> = {};
  for (const [k, v] of Object.entries(rawMap)) map[k] = String(v || "");
  return coachCabor(
    coachName,
    jadwalDocs.map((j) => ({ pelatih: String(j.pelatih || ""), ekskul: String(j.ekskul || "") })),
    studentDocs.map((st) => ({ pelatih: String(st.pelatih || ""), ekskul: String(st.ekskul || "") })),
    map
  );
}

export async function saveInformasiDb(db: Db, input: Record<string, unknown>): Promise<OpResult> {
  const id = str(input.id);
  const judul = str(input.judul), isi = str(input.isi), tanggal = str(input.tanggal);
  const kategori = str(input.kategori) || "Umum";
  const link = str(input.link);
  if (!judul || !isi) return err("Judul dan isi informasi wajib diisi.");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(tanggal)) return err("Tanggal tidak valid.");
  if (link && !/^https?:\/\//i.test(link)) return err("Link harus diawali http:// atau https://.");
  const doc = { judul, tanggal, kategori, isi, link, updatedAt: new Date() };
  if (id) {
    const r = await db.collection("informasi").updateOne(idFilter(id), { $set: doc });
    if (!r.matchedCount) return err("Informasi tidak ditemukan.");
    return { ok: true, id };
  }
  const ins = await db.collection("informasi").insertOne({ ...doc, createdAt: new Date() });
  return { ok: true, id: String(ins.insertedId) };
}

export async function deleteInformasiDb(db: Db, id: string): Promise<OpResult> {
  if (!id) return err("ID informasi kosong.");
  await db.collection("informasi").deleteOne(idFilter(id));
  return { ok: true };
}

export async function saveStudentDb(db: Db, input: Record<string, unknown>): Promise<OpResult> {
  const id = str(input.id);
  const existing = id ? await db.collection("students").findOne(idFilter(id)) : null;
  if (id && !existing) return err("Data siswa tidak ditemukan.");

  const pick = (k: string) => (input[k] !== undefined ? str(input[k]) : str(existing?.[k]));
  const rawJk = input.jk !== undefined ? str(input.jk).toUpperCase() : existing?.jk === "P" ? "P" : "L";
  if (!["L", "P"].includes(rawJk)) return err("Jenis kelamin harus L atau P.");
  const jk = rawJk as "L" | "P";

  const nama = pick("nama"), kelas = pick("kelas"), ekskul = pick("ekskul");
  const pelatih = pick("pelatih"), hp = pick("hp"), keterangan = pick("keterangan");
  const aktif = input.aktif !== undefined ? (input.aktif === false || str(input.aktif) === "false" ? false : true) : (existing?.aktif !== false);

  if (!nama) return err("Nama wajib diisi.");
  if (!(await validEkskul(db, ekskul))) return err("Pilih cabang ekskul.");
  if (pelatih && !(await isRegisteredCoach(db, pelatih))) return err("Pilih pelatih yang terdaftar.");

  const doc = { nama, kelas, jk, ekskul, pelatih, hp, keterangan, aktif, updatedAt: new Date() };
  if (id) {
    await db.collection("students").updateOne(idFilter(id), { $set: doc, $unset: { jadwal: "" } });
    return { ok: true, id };
  }
  const ins = await db.collection("students").insertOne({ ...doc, createdAt: new Date() });
  return { ok: true, id: String(ins.insertedId) };
}

export async function deleteStudentDb(db: Db, id: string): Promise<OpResult> {
  if (!id) return err("ID siswa kosong.");
  await db.collection("students").deleteOne(idFilter(id));
  const siswaMatch = { $in: idValues([id]) };
  await db.collection("attendance").deleteMany({ siswaId: siswaMatch });
  await db.collection("penilaian").deleteMany({ siswaId: siswaMatch });
  await db.collection("spp").deleteMany({ siswaId: siswaMatch });
  await db.collection("users").updateMany({ studentIds: id }, { $pull: { studentIds: id } } as Record<string, unknown>);
  return { ok: true };
}

export async function saveJadwalDb(db: Db, input: Record<string, unknown>): Promise<OpResult> {
  const id = str(input.id);
  const existing = id ? await db.collection("jadwal").findOne(idFilter(id)) : null;
  if (id && !existing) return err("Data jadwal tidak ditemukan.");
  const pick = (k: string) => (input[k] !== undefined ? str(input[k]) : str(existing?.[k]));

  const ekskul = pick("ekskul"), pelatih = pick("pelatih"), hari = pick("hari"), jam = pick("jam"), keterangan = pick("keterangan");
  if (!(await validEkskul(db, ekskul))) return err("Pilih cabang ekskul.");
  if (!HARI.includes(hari as (typeof HARI)[number])) return err("Pilih hari latihan.");
  if (!jam || jam.length > 60) return err("Jam latihan wajib diisi.");
  if (!pelatih || !(await isRegisteredCoach(db, pelatih))) return err("Pilih pelatih yang terdaftar.");

  const doc = { ekskul, pelatih, hari, jam, keterangan, updatedAt: new Date() };
  if (id) {
    await db.collection("jadwal").updateOne(idFilter(id), { $set: doc });
    return { ok: true, id };
  }
  const ins = await db.collection("jadwal").insertOne({ ...doc, createdAt: new Date() });
  return { ok: true, id: String(ins.insertedId) };
}

export async function deleteJadwalDb(db: Db, id: string): Promise<OpResult> {
  if (!id) return err("ID jadwal kosong.");
  await db.collection("jadwal").deleteOne(idFilter(id));
  return { ok: true };
}

export async function saveMateriDb(db: Db, input: Record<string, unknown>, actor: Actor, opts?: { fromSheet?: boolean }): Promise<OpResult> {
  const id = str(input.id);
  const existing = id ? await db.collection("materi").findOne(idFilter(id)) : null;
  if (id && !existing) return err("Materi tidak ditemukan.");
  const pick = (k: string) => (input[k] !== undefined ? str(input[k]) : str(existing?.[k]));

  const ekskul = pick("ekskul"), tanggal = pick("tanggal"), judul = pick("judul"), deskripsi = pick("deskripsi");
  const pelatihInput = pick("pelatih");

  if (!(await validEkskul(db, ekskul))) return err("Pilih cabang ekskul.");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(tanggal)) return err("Tanggal tidak valid.");
  if (judul.length < 2 || judul.length > 120) return err("Judul materi harus 2–120 karakter.");
  if (deskripsi.length > 2000) return err("Deskripsi materi maksimal 2000 karakter.");

  if (actor.role === "pelatih") {
    const cabor = await coachCaborDb(db, actor.coachName);
    if (!cabor.includes(ekskul)) return err("Anda hanya bisa mengisi materi di cabor yang Anda ampu.");
    if (existing && !cabor.includes(String(existing.ekskul || ""))) return err("Anda hanya bisa mengubah materi di cabor yang Anda ampu.");
  }

  const penginput = opts?.fromSheet
    ? pelatihInput || actor.coachName
    : existing
      ? String(existing.pelatih || actor.coachName)
      : actor.coachName;

  const doc = { ekskul, tanggal, judul, deskripsi, pelatih: penginput, updatedAt: new Date() };
  if (id) {
    await db.collection("materi").updateOne(idFilter(id), { $set: doc });
    return { ok: true, id };
  }
  const ins = await db.collection("materi").insertOne({ ...doc, createdAt: new Date() });
  return { ok: true, id: String(ins.insertedId) };
}

export async function deleteMateriDb(db: Db, id: string, actor: Actor): Promise<OpResult> {
  if (!id) return err("ID materi kosong.");
  const existing = await db.collection("materi").findOne(idFilter(id));
  if (!existing) return { ok: true };
  if (actor.role === "pelatih") {
    const cabor = await coachCaborDb(db, actor.coachName);
    if (!cabor.includes(String(existing.ekskul || ""))) return err("Akses ditolak.");
  }
  await db.collection("materi").deleteOne(idFilter(id));
  return { ok: true };
}

export async function savePenilaianDb(db: Db, input: Record<string, unknown>, actor: Actor): Promise<OpResult> {
  const id = str(input.id);
  const existing = id ? await db.collection("penilaian").findOne(idFilter(id)) : null;
  if (id && !existing) return err("Penilaian tidak ditemukan.");

  const siswaId = input.siswaId !== undefined ? str(input.siswaId) : str(existing?.siswaId);
  const materiId = input.materiId !== undefined ? str(input.materiId) : str(existing?.materiId);
  const tanggal = input.tanggal !== undefined ? str(input.tanggal) : str(existing?.tanggal);
  const nilai = input.nilai !== undefined ? numOrNaN(input.nilai) : Number(existing?.nilai);
  const catatan = input.catatan !== undefined ? str(input.catatan) : str(existing?.catatan);

  if (!siswaId || !materiId) return err("Pilih siswa dan materi penilaian.");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(tanggal)) return err("Tanggal penilaian tidak valid.");
  if (!Number.isInteger(nilai) || nilai < 0 || nilai > 100) return err("Nilai harus berupa bilangan bulat 0–100.");
  if (catatan.length > 1000) return err("Catatan maksimal 1000 karakter.");

  const s = await db.collection("students").findOne(idFilter(siswaId));
  if (!s) return err("Siswa tidak ditemukan.");
  if (actor.role === "pelatih" && String(s.pelatih || "") !== actor.coachName) return err("Anda hanya bisa menilai siswa bimbingan Anda.");

  const m = await db.collection("materi").findOne(idFilter(materiId));
  if (!m) return err("Materi tidak ditemukan. Silakan tambah materi terlebih dahulu.");
  if (String(m.ekskul || "") !== String(s.ekskul || "")) return err("Materi yang dipilih tidak sesuai cabor siswa.");

  if (existing && str(existing.siswaId) !== siswaId) return err("Siswa pada penilaian yang sudah ada tidak dapat diubah.");
  if (existing && actor.role === "pelatih" && str(existing.pelatih) !== actor.coachName) return err("Hanya pelatih pengisi yang dapat mengubah penilaian ini.");

  const clash = await db.collection("penilaian").findOne({ siswaId: String(s._id), materiId: String(m._id), tanggal });
  if (clash) {
    if (existing && String(clash._id) !== String(existing._id)) return err("Penilaian pada tanggal ini sudah ada untuk materi tersebut.");
    if (actor.role === "pelatih" && str(clash.pelatih) !== actor.coachName) return err("Nilai pada tanggal ini sudah diisi oleh pelatih lain.");
  }

  const pelatih = actor.role === "pelatih"
    ? actor.coachName
    : str(existing?.pelatih || s.pelatih || input.pelatih || actor.coachName || "Admin");

  const doc = {
    siswaId: String(s._id), nama: String(s.nama || ""), kelas: String(s.kelas || ""), ekskul: String(s.ekskul || ""),
    materiId: String(m._id), judul: String(m.judul || ""), tanggal, nilai, catatan, pelatih, updatedAt: new Date(),
  };
  if (id) {
    await db.collection("penilaian").updateOne(idFilter(id), { $set: doc });
    return { ok: true, id, message: "Nilai tersimpan." };
  }
  await db.collection("penilaian").updateOne(
    { siswaId: doc.siswaId, materiId: doc.materiId, tanggal },
    { $set: doc, $setOnInsert: { createdAt: new Date() } },
    { upsert: true }
  );
  const found = await db.collection("penilaian").findOne({ siswaId: doc.siswaId, materiId: doc.materiId, tanggal });
  return { ok: true, id: found ? String(found._id) : undefined, message: "Nilai tersimpan." };
}

export async function deletePenilaianDb(db: Db, id: string, actor: Actor): Promise<OpResult> {
  if (!id) return err("ID penilaian kosong.");
  const existing = await db.collection("penilaian").findOne(idFilter(id));
  if (!existing) return { ok: true };
  if (actor.role === "pelatih" && str(existing.pelatih) !== actor.coachName) return err("Akses ditolak.");
  await db.collection("penilaian").deleteOne(idFilter(id));
  return { ok: true };
}

export async function saveAttendanceRowsDb(
  db: Db,
  input: { tanggal: string; ekskul: string; rows: { siswaId: string; status: string }[] },
  actor: Actor,
): Promise<OpResult> {
  const { tanggal, ekskul, rows } = input;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(tanggal)) return err("Tanggal tidak valid.");
  if (!(await validEkskul(db, ekskul))) return err("Ekskul tidak valid.");
  if (!Array.isArray(rows) || rows.length === 0) return err("Tidak ada data siswa.");

  const students = await db.collection("students").find(idInFilter(rows.map((r) => r.siswaId))).toArray();
  const byId = new Map(students.map((s) => [String(s._id), s]));
  for (const r of rows) {
    const s = byId.get(String(r.siswaId));
    if (!s) return err("Ada siswa yang tidak ditemukan.");
    if (actor.role === "pelatih" && str(s.pelatih) !== actor.coachName) return err("Anda hanya bisa mengabsen siswa bimbingan Anda.");
    if (str(s.ekskul) !== ekskul) return err("Data ekskul tidak cocok.");
    if (!["H", "I", "S", "A"].includes(r.status)) return err("Status absensi tidak valid (H/I/S/A).");
  }
  for (const r of rows) {
    const s = byId.get(String(r.siswaId))!;
    const status = r.status as "H" | "I" | "S" | "A";
    await db.collection("attendance").updateOne(
      { siswaId: String(s._id), tanggal, ekskul },
      { $set: { siswaId: String(s._id), nama: String(s.nama || ""), kelas: String(s.kelas || ""), ekskul, tanggal, status, updatedAt: new Date() }, $setOnInsert: { createdAt: new Date() } },
      { upsert: true }
    );
  }
  return { ok: true };
}

export async function deleteAttendanceDb(db: Db, id: string): Promise<OpResult> {
  if (!id) return err("ID absensi kosong.");
  await db.collection("attendance").deleteOne(idFilter(id));
  return { ok: true };
}

export async function saveSppDb(db: Db, input: Record<string, unknown>): Promise<OpResult> {
  const id = str(input.id);
  const existing = id ? await db.collection("spp").findOne(idFilter(id)) : null;
  if (id && !existing) return err("Tagihan tidak ditemukan.");

  const siswaId = input.siswaId !== undefined ? str(input.siswaId) : str(existing?.siswaId);
  const bulan = input.bulan !== undefined ? str(input.bulan) : str(existing?.bulan);
  const nominal = input.nominal !== undefined ? numOrNaN(input.nominal) : Number(existing?.nominal || 0);
  const tempo = str(input.tempo !== undefined ? input.tempo : existing?.tempo) || (bulan ? mAdd(bulan, 1) + "-12" : "");
  const keterangan = input.keterangan !== undefined ? str(input.keterangan) : str(existing?.keterangan);

  if (!siswaId || !/^\d{4}-\d{2}$/.test(bulan)) return err("Pilih siswa dan periode.");
  if (!Number.isFinite(nominal) || nominal <= 0) return err("Nominal harus lebih dari 0.");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(tempo)) return err("Tanggal jatuh tempo tidak valid.");

  const s = await db.collection("students").findOne(idFilter(siswaId));
  if (!s) return err("Siswa tidak ditemukan.");

  let dibayar = 0, tanggalBayar = "";
  if (id && existing) {
    if (str(existing.siswaId) !== siswaId) return err("Siswa pada tagihan yang sudah ada tidak dapat diubah.");
    dibayar = Number(existing.dibayar ?? (existing.status === "Lunas" ? existing.nominal : 0));
    tanggalBayar = String(existing.tanggalBayar || "");
    if (nominal < dibayar) return err(`Nominal tidak boleh kurang dari yang sudah dibayar (${rp(dibayar)}).`);
  } else if (await db.collection("spp").findOne({ siswaId, bulan })) {
    return err("Tagihan siswa pada periode ini sudah ada.");
  }

  const doc = {
    siswaId, nama: String(s.nama || ""), kelas: String(s.kelas || ""), ekskul: String(s.ekskul || ""),
    bulan, nominal, dibayar, tempo, tanggalBayar, status: dibayar >= nominal ? "Lunas" : "Belum Lunas", keterangan, updatedAt: new Date(),
  };
  if (id) {
    await db.collection("spp").updateOne(idFilter(id), { $set: doc });
    return { ok: true, id };
  }
  const ins = await db.collection("spp").insertOne({ ...doc, pembayaran: [], createdAt: new Date() });
  return { ok: true, id: String(ins.insertedId) };
}

export async function catatBayarSppDb(db: Db, input: { id: string; jumlah: number; metode?: string; ref?: string; tgl?: string }): Promise<OpResult> {
  const id = str(input.id);
  const jumlah = Number(input.jumlah);
  const metode = String(input.metode || "Tunai");
  const ref = str(input.ref);
  if (!id) return err("Tagihan tidak valid.");
  if (!["Tunai", "Transfer", "QRIS"].includes(metode)) return err("Metode pembayaran tidak valid.");

  const t = await db.collection("spp").findOne(idFilter(id));
  if (!t) return err("Tagihan tidak ditemukan.");
  const nominal = Number(t.nominal || 0);
  const dibayar = Number(t.dibayar ?? (t.status === "Lunas" ? nominal : 0));
  const sisa = Math.max(0, nominal - dibayar);
  if (!Number.isFinite(jumlah) || jumlah <= 0 || jumlah > sisa) return err(`Jumlah harus antara 1 dan sisa tagihan (${rp(sisa)}).`);

  const tgl = str(input.tgl) || todayLocal();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(tgl)) return err("Tanggal pembayaran tidak valid.");

  const nextDibayar = dibayar + jumlah;
  await db.collection<{ pembayaran?: SppPayment[] }>("spp").updateOne(
    idFilter(id),
    {
      $set: { dibayar: nextDibayar, tanggalBayar: tgl, status: nextDibayar >= nominal ? "Lunas" : "Belum Lunas", updatedAt: new Date() },
      $push: { pembayaran: { tgl, jumlah, metode, ref } },
    }
  );
  return { ok: true, id, message: "Pembayaran tercatat." };
}

export async function deleteSppDb(db: Db, id: string): Promise<OpResult> {
  if (!id) return err("ID tagihan kosong.");
  await db.collection("spp").deleteOne(idFilter(id));
  return { ok: true };
}
