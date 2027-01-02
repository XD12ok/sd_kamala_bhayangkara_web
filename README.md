# SD Kemala Bhayangkara 04 — Ekstrakurikuler

Aplikasi absensi, jadwal, penilaian, rapor, dan sertifikat ekstrakurikuler (Next.js + MongoDB).

## Production

1. Salin `.env.example` ke `.env.local` (atau set variabel di platform deploy) dan isi semua nilai:

   - `MONGODB_URI`, `MONGODB_DB`
   - `SESSION_SECRET`, `SHEETS_SYNC_SECRET` (acak, minimal 32 karakter)
   - `GOOGLE_SERVICE_ACCOUNT_EMAIL`, `GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY`, `GOOGLE_SPREADSHEET_ID` (untuk sinkron Google Sheets)

2. Jalankan:

   ```bash
   npm ci
   npm run build
   npm run start
   ```

3. Pastikan aplikasi diakses lewat **HTTPS** (cookie sesi lebih aman) dan `MONGODB_URI` terjangkau dari server.

Pada `NODE_ENV=production`, akun demo dan data demo dinonaktifkan; semua akun/login harus berasal dari MongoDB. Akun **Guru PJOK** (`role: "guru_pjok"`) dibuat/dikelola Super Admin lewat menu **Master Data → Akun Guru PJOK**; role ini hanya mengakses modul PJOK & Siswa Berprestasi (dibatasi di frontend dan server action). Sinkroniset Google Sheets dapat dipicu via `POST /api/sync/sheets` dengan header `Authorization: Bearer <SHEETS_SYNC_SECRET>`.

## Development

```bash
npm run dev
```
