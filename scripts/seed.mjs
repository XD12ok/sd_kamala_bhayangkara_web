import { MongoClient } from "mongodb";
import { randomBytes, scryptSync } from "crypto";
import fs from "fs";

function loadEnv(file) {
  if (!fs.existsSync(file)) return;
  for (const line of fs.readFileSync(file, "utf8").split(/\r?\n/)) {
    const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2];
  }
}
loadEnv(".env.local");
loadEnv(".env");

const uri = process.env.MONGODB_URI;
const dbName = process.env.MONGODB_DB || "sd_bhayangkara";
if (!uri) { console.error("MONGODB_URI belum diset"); process.exit(1); }

function hashPassword(password) {
  const salt = randomBytes(16).toString("hex");
  const hash = scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${hash}`;
}

const students = [
  { _id: "d1", nama: "Ahmad Fauzan", kelas: "4A", jk: "L", ekskul: "Sepak Bola", pelatih: "Pak Budi", jadwal: "Sabtu, 15.00-17.00", hp: "081234567801", keterangan: "", aktif: true },
  { _id: "d2", nama: "Siti Nurhaliza", kelas: "4B", jk: "P", ekskul: "Renang", pelatih: "Bu Sari", jadwal: "Jumat, 15.00-16.30", hp: "081234567802", keterangan: "", aktif: true },
  { _id: "d3", nama: "Rizky Pratama", kelas: "5A", jk: "L", ekskul: "Karate", pelatih: "Pak Dedi", jadwal: "Rabu, 15.30-17.00", hp: "081234567803", keterangan: "", aktif: true },
  { _id: "d4", nama: "Dewi Lestari", kelas: "3B", jk: "P", ekskul: "Tari", pelatih: "Bu Rina", jadwal: "Kamis, 14.00-15.30", hp: "081234567804", keterangan: "", aktif: true },
  { _id: "d5", nama: "Bagas Saputra", kelas: "5B", jk: "L", ekskul: "OSN", pelatih: "Pak Andi", jadwal: "Selasa, 14.00-15.30", hp: "081234567805", keterangan: "", aktif: true },
  { _id: "d6", nama: "Nabila Putri", kelas: "4A", jk: "P", ekskul: "Renang", pelatih: "Bu Sari", jadwal: "Jumat, 15.00-16.30", hp: "081234567806", keterangan: "", aktif: true },
];

function iso(d) { return d.toISOString().slice(0, 10); }
function attendanceForMonth(month) {
  const [y, m] = month.split("-").map(Number);
  const days = [3, 10, 17, 24].map((day) => iso(new Date(y, m - 1, day)));
  const statuses = ["H", "H", "I", "H", "H", "S"];
  const out = [];
  days.forEach((tanggal, di) => {
    students.forEach((s, si) => {
      const status = si === 2 && di === 2 ? "A" : si === 5 && di === 1 ? "S" : si === 1 && di === 0 ? "I" : statuses[(si + di) % statuses.length];
      out.push({ siswaId: s._id, nama: s.nama, kelas: s.kelas, ekskul: s.ekskul, tanggal, status });
    });
  });
  return out;
}

function coachAttendanceForMonth(month, coachName) {
  const [y, m] = month.split("-").map(Number);
  const days = [3, 10, 17, 24].map((day) => iso(new Date(y, m - 1, day)));
  const pattern = ["H", "H", "H", "I"];
  return days.map((tanggal, i) => ({ coachName, tanggal, status: pattern[i % pattern.length] }));
}

const coachPasswordHash = hashPassword("pelatih123");
const users = [
  { username: "admin", passwordHash: hashPassword("admin123"), role: "admin", name: "Admin" },
  { username: "pelatih", passwordHash: coachPasswordHash, role: "pelatih", name: "Pak Budi", coachName: "Pak Budi" },
  { username: "busari", passwordHash: coachPasswordHash, role: "pelatih", name: "Bu Sari", coachName: "Bu Sari" },
  { username: "pakedi", passwordHash: coachPasswordHash, role: "pelatih", name: "Pak Dedi", coachName: "Pak Dedi" },
  { username: "burina", passwordHash: coachPasswordHash, role: "pelatih", name: "Bu Rina", coachName: "Bu Rina" },
  { username: "pakandi", passwordHash: coachPasswordHash, role: "pelatih", name: "Pak Andi", coachName: "Pak Andi" },
  { username: "murid", passwordHash: hashPassword("murid123"), role: "murid", name: "Ahmad Fauzan", studentIds: ["d1"] },
];

const jadwal = [
  { ekskul: "Sepak Bola", pelatih: "Pak Budi", hari: "Sabtu", jam: "15.00-17.00", keterangan: "" },
  { ekskul: "Renang", pelatih: "Bu Sari", hari: "Jumat", jam: "15.00-16.30", keterangan: "" },
  { ekskul: "Karate", pelatih: "Pak Dedi", hari: "Rabu", jam: "15.30-17.00", keterangan: "" },
  { ekskul: "Tari", pelatih: "Bu Rina", hari: "Kamis", jam: "14.00-15.30", keterangan: "" },
  { ekskul: "OSN", pelatih: "Pak Andi", hari: "Selasa", jam: "14.00-15.30", keterangan: "" },
];

const settings = {
  _id: "site",
  namaSekolah: "SD Kemala Bhayangkara 04 AKPOL",
  alamat: "Semarang, Jawa Tengah",
  tahunAjaran: "2026/2027",
  kepalaSekolah: "Drs. H. Bambang Suryanto, M.Pd.",
  kontak: "(024) 000-0000",
  keterangan: "Program ekstrakurikuler pembinaan minat dan bakat siswa.",
  ekskul: ["Sepak Bola", "Renang", "Karate", "Tari", "OSN"],
};

const now = new Date();
const months = [0, -1].map((off) => { const d = new Date(now.getFullYear(), now.getMonth() + off, 1); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}`; });

const client = new MongoClient(uri);
await client.connect();
const db = client.db(dbName);

for (const name of ["users", "students", "attendance", "coach_attendance", "spp", "jadwal", "settings"]) {
  const exists = await db.listCollections({ name }).toArray();
  if (!exists.length) await db.createCollection(name);
}

await db.collection("users").createIndex({ username: 1 }, { unique: true });
await db.collection("students").createIndex({ nama: 1 });
await db.collection("attendance").createIndex({ siswaId: 1, tanggal: 1, ekskul: 1 }, { unique: true });
await db.collection("coach_attendance").createIndex({ coachName: 1, tanggal: 1 }, { unique: true });
await db.collection("spp").createIndex({ siswaId: 1, bulan: 1 });
await db.collection("jadwal").createIndex({ ekskul: 1, hari: 1 });

for (const s of students) {
  const doc = { ...s };
  delete doc.jadwal;
  await db.collection("students").updateOne({ _id: s._id }, { $set: doc, $unset: { jadwal: "" } }, { upsert: true });
}
for (const j of jadwal) {
  await db.collection("jadwal").updateOne({ ekskul: j.ekskul, pelatih: j.pelatih, hari: j.hari }, { $set: j }, { upsert: true });
}
for (const u of users) {
  await db.collection("users").updateOne({ username: u.username }, { $setOnInsert: u }, { upsert: true });
}
await db.collection("settings").updateOne({ _id: "site" }, { $setOnInsert: settings }, { upsert: true });

for (const month of months) {
  for (const a of attendanceForMonth(month)) {
    await db.collection("attendance").updateOne({ siswaId: a.siswaId, tanggal: a.tanggal, ekskul: a.ekskul }, { $set: a }, { upsert: true });
  }
  for (const coachName of ["Pak Budi", "Bu Sari", "Pak Dedi", "Bu Rina", "Pak Andi"]) {
    for (const ca of coachAttendanceForMonth(month, coachName)) {
      await db.collection("coach_attendance").updateOne({ coachName: ca.coachName, tanggal: ca.tanggal }, { $set: ca }, { upsert: true });
    }
  }
  for (const [i, s] of students.slice(0, 4).entries()) {
    const [y, m] = month.split("-").map(Number);
    const next = new Date(y, m, 1);
    const tempo = `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, "0")}-12`;
    const doc = {
      siswaId: s._id, nama: s.nama, kelas: s.kelas, ekskul: s.ekskul, bulan: month,
      nominal: 50000, dibayar: i === 3 ? 0 : 50000, tempo, tanggalBayar: i === 3 ? "" : `${month}-05`,
      status: i === 3 ? "Belum Lunas" : "Lunas", keterangan: "",
      pembayaran: i === 3 ? [] : [{ tgl: `${month}-05`, jumlah: 50000, metode: "Tunai", ref: "" }],
    };
    await db.collection("spp").updateOne({ siswaId: s._id, bulan: month }, { $setOnInsert: doc }, { upsert: true });
  }
}

const counts = {};
for (const name of ["users","students","attendance","coach_attendance","spp","jadwal","settings"]) counts[name] = await db.collection(name).countDocuments();
console.log("Seed OK", { db: dbName, months, counts });
await client.close();
