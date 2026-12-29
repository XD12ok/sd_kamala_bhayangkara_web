const BLN = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"];

export const JENIS_SERT = ["Partisipasi", "Kehadiran", "Prestasi Lomba", "Penghargaan Khusus"] as const;
export const LABEL_SERT: Record<string, string> = {
  Partisipasi: "Partisipasi",
  Kehadiran: "Kehadiran",
  "Prestasi Lomba": "Prestasi Lomba",
  "Penghargaan Khusus": "Penghargaan Khusus",
};

export const tglPanjang = (i: string) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(i);
  if (!m) return i;
  return `${Number(m[3])} ${BLN[Number(m[2]) - 1]} ${m[1]}`;
};

const esc = (t: unknown) =>
  String(t ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export const wrapT = (t: string, m: number): string[] => {
  const l: string[] = [];
  let c = "";
  String(t || "").split(/\s+/).filter(Boolean).forEach((x) => {
    if ((c + " " + x).trim().length > m && c) { l.push(c); c = x; } else c = (c + " " + x).trim();
  });
  if (c) l.push(c);
  return l;
};

export type CertData = {
  sekolah: string;
  jenis: string;
  nama: string;
  judul: string;
  ket: string;
  kota: string;
  tgl: string; // YYYY-MM-DD
  ttd1: string;
  ttd2: string;
  peran2?: string;
  no: string;
  logo: string;
  clipId?: string;
};

// Geometry matches reference certSvg 1:1 (A4 landscape 1123x794).
export function certSvg(c: CertData): string {
  const X = esc;
  const ns = Math.max(30, Math.min(56, Math.floor(880 / (0.6 * (c.nama.length || 1)))));
  const jl = wrapT(c.judul, 44).slice(0, 2), kl = wrapT(c.ket, 84).slice(0, 3);
  let y = 455;
  const jt = jl.map((t, i) => `<text x="561.5" y="${y + i * 38}" text-anchor="middle" font-size="30" font-weight="700" fill="#0F4C81">${X(t)}</text>`).join("");
  y += jl.length * 38 + 8;
  const kt = kl.map((t, i) => `<text x="561.5" y="${y + i * 26}" text-anchor="middle" font-size="18" fill="#334155">${X(t)}</text>`).join("");
  const sg = (x: number, n: string, t: string) => `<line x1="${x - 110}" y1="676" x2="${x + 110}" y2="676" stroke="#0F294A" stroke-width="1.5"/><text x="${x}" y="700" text-anchor="middle" font-size="18" font-weight="700" fill="#0F294A">${X(n || "")}</text><text x="${x}" y="722" text-anchor="middle" font-size="15" fill="#475569">${X(t)}</text>`;
  const clipId = c.clipId || "lgc";
  const logo = c.logo.startsWith("data:image/") ? c.logo : "";
  return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 1123 794" width="1123" height="794" style="max-width:100%;height:auto;display:block" font-family="'Plus Jakarta Sans',Arial,Helvetica,sans-serif"><rect width="1123" height="794" fill="#FFFFFF"/>
<path d="M0 690 Q140 640 280 690 T560 690 T840 690 T1123 690 V794 H0 Z" fill="#00A8E8" opacity=".14"/><path d="M0 725 Q140 685 280 725 T560 725 T840 725 T1123 725 V794 H0 Z" fill="#F4A2B8" opacity=".3"/>
<rect x="26" y="26" width="1071" height="742" fill="none" stroke="#0F294A" stroke-width="8"/><rect x="46" y="46" width="1031" height="702" fill="none" stroke="#00A8E8" stroke-width="2"/>
<clipPath id="${X(clipId)}"><rect x="509.5" y="46" width="104" height="104" rx="16"/></clipPath><image href="${X(logo)}" xlink:href="${X(logo)}" x="509.5" y="46" width="104" height="104" clip-path="url(#${X(clipId)})" preserveAspectRatio="xMidYMid slice"/>
<text x="561.5" y="184" text-anchor="middle" font-size="21" font-weight="700" letter-spacing="4" fill="#0F294A">${X(c.sekolah.toUpperCase())}</text>
<text x="561.5" y="246" text-anchor="middle" font-size="58" font-weight="800" letter-spacing="8" fill="#0F294A">SERTIFIKAT</text>
<text x="561.5" y="282" text-anchor="middle" font-size="20" font-weight="700" fill="#007DAE">${X((LABEL_SERT[c.jenis] || c.jenis).toUpperCase())}</text>
<text x="561.5" y="334" text-anchor="middle" font-size="18" fill="#334155">Diberikan kepada</text>
<text x="561.5" y="400" text-anchor="middle" font-size="${ns}" font-weight="800" fill="#0F294A">${X(c.nama)}</text><line x1="211" y1="420" x2="912" y2="420" stroke="#F4A2B8" stroke-width="3"/>
${jt}${kt}
<text x="561.5" y="628" text-anchor="middle" font-size="18" fill="#334155">${X(c.kota)}, ${tglPanjang(c.tgl)}</text>
${sg(300, c.ttd1, "Pelatih")}${sg(823, c.ttd2, c.peran2 || "Kepala Sekolah")}
<text x="561.5" y="738" text-anchor="middle" font-size="13" fill="#334155">No. ${X(c.no)}</text></svg>`;
}
