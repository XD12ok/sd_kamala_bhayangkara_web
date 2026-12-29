import assert from "node:assert/strict";
import { sppStat, docToSpp, mAdd, pl, fdt, rp } from "../src/lib/data.ts";
import { certSvg, wrapT, tglPanjang } from "../src/lib/cert.ts";

// sppStat mirrors reference sStat
const today = "2026-12-28";
assert.deepEqual(sppStat({ nominal: 200000, dibayar: 200000, tempo: "2026-12-01" }, today), { sisa: 0, st: "Lunas" });
assert.deepEqual(sppStat({ nominal: 200000, dibayar: 0, tempo: "2026-12-12" }, today), { sisa: 200000, st: "Terlambat" });
assert.deepEqual(sppStat({ nominal: 200000, dibayar: 50000, tempo: "2027-01-12" }, today), { sisa: 150000, st: "Sebagian" });
assert.deepEqual(sppStat({ nominal: 200000, dibayar: 0, tempo: "2027-01-12" }, today), { sisa: 200000, st: "Belum bayar" });
assert.deepEqual(sppStat({ nominal: 200000, dibayar: 0, tempo: "2026-12-12" }, "2026-12-12"), { sisa: 200000, st: "Belum bayar" }); // due today not late

// legacy docs without dibayar/tempo derive sane values
const legacy = docToSpp({ _id: 1, siswaId: "s1", bulan: "2026-11", nominal: 50000, status: "Lunas", tanggalBayar: "2026-11-05" });
assert.equal(legacy.dibayar, 50000);
assert.equal(legacy.status, "Lunas");
assert.equal(legacy.tempo, "2026-12-12");

assert.equal(mAdd("2026-12", 1), "2027-01");
assert.equal(mAdd("2026-01", -1), "2025-12");
assert.equal(pl("2026-12"), "Desember 2026");
assert.equal(fdt("2027-01-12"), "12 Jan 2027");
assert.equal(rp(5600000), "Rp 5.600.000");
assert.equal(tglPanjang("2026-12-28"), "28 Desember 2026");

// wrapT matches reference line breaking
assert.deepEqual(wrapT("Atas partisipasi aktif dalam kegiatan ekstrakurikuler Renang", 44), [
  "Atas partisipasi aktif dalam kegiatan",
  "ekstrakurikuler Renang",
]);

// certSvg geometry + escaping + name font scaling
const svg = certSvg({
  sekolah: "SD Kemala & Bhayangkara <04>", jenis: "Partisipasi", nama: "Budi <Santoso>", judul: "Sertifikat Partisipasi",
  ket: "Atas partisipasi.", kota: "Semarang", tgl: "2026-12-28", ttd1: "Pak Budi", ttd2: "Kepala <Sekolah>",
  no: "SRT/2026/001", logo: "data:image/png;base64,AAAA",
});
assert.ok(svg.includes('viewBox="0 0 1123 794"'));
assert.ok(svg.includes("SD KEMALA &amp; BHAYANGKARA &lt;04&gt;"));
assert.ok(svg.includes("Budi &lt;Santoso&gt;"));
assert.ok(svg.includes("Semarang, 28 Desember 2026"));
assert.ok(svg.includes("No. SRT/2026/001"));
assert.ok(svg.includes('x1="190" y1="676" x2="410" y2="676"'));
assert.ok(svg.includes('x1="713" y1="676" x2="933" y2="676"'));
assert.ok(!svg.includes("<04>"));
const longName = certSvg({
  sekolah: "S", jenis: "Partisipasi", nama: "A".repeat(30), judul: "", ket: "", kota: "K", tgl: "2026-01-01",
  ttd1: "", ttd2: "", no: "1", logo: "",
});
assert.ok(longName.includes('font-size="48"')); // floor(880/(0.6*30)) = 48

console.log("check-spp-cert: all assertions passed");
