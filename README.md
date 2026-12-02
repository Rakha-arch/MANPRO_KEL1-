# SportaSync — Platform Pemesanan Lapangan Olahraga

Aplikasi pemesanan lapangan olahraga (Futsal, Basket, Padel, Tenis) dengan:
- katalog lapangan + pencarian & filter
- cek jadwal (slot kosong / terisi / sudah lewat)
- pemesanan dengan proteksi anti double-booking
- halaman "Pesanan Saya" untuk melihat & membatalkan pesanan
- dashboard admin tersembunyi (kelola lapangan & pesanan, ekspor CSV)
- Asisten AI yang menjawab dari data lapangan di database

**Kelompok 1 — Kelas A** · Derek Dzakir Cadudasa (20240140018) · Universitas Muhammadiyah Yogyakarta

---

## 1. Teknologi

| Bagian | Teknologi |
|---|---|
| Frontend | HTML + JavaScript (ES Module), Tailwind CSS, Vite |
| Backend | Node.js + Express |
| Database | PostgreSQL (Sequelize ORM). Mode SQLite tersedia untuk demo lokal |
| AI | Groq API (opsional — ada mode jawaban lokal tanpa API key) |
| Deploy | Railway / Render / VPS / Docker |

Frontend dan backend **dijalankan sebagai satu aplikasi**: Express melayani API di `/api/*` sekaligus file hasil build frontend di `dist/`. Jadi saat deploy hanya perlu satu service.

---

## 2. Struktur folder

```
.
├── index.html            # halaman utama (template Vite)
├── src/
│   ├── main.js           # entry frontend
│   ├── app.js            # seluruh logika UI
│   ├── config.js         # ENV + alamat API
│   └── style.css         # Tailwind + CSS kustom
├── server/
│   ├── config.js         # baca & validasi environment variable
│   ├── db.js             # koneksi Sequelize + model + data contoh
│   ├── api.js            # semua endpoint REST
│   └── ai.js             # Asisten AI (Groq + fallback lokal)
├── scripts/seed.js       # script isi data contoh
├── server.js             # entry backend (API + serve frontend)
├── Dockerfile
├── tailwind.config.js
├── vite.config.js
└── .env.example
```

---

## 3. Menjalankan di komputer sendiri

### Cara cepat (tanpa install PostgreSQL)

```bash
npm install
cp .env.example .env      # Windows: copy .env.example .env
npm run build
npm start
```

Buka <http://localhost:5000>.

Secara default file `.env` yang saya sertakan memakai **SQLite** (`DB_DIALECT=sqlite`), jadi tidak perlu setup database sama sekali. Data tersimpan di file `dev.sqlite`.

### Cara dengan PostgreSQL (seperti saat deploy)

1. Buat database, misal `sportasync`.
2. Di `.env`, hapus/ubah dua baris `DB_DIALECT` dan `DB_STORAGE`, lalu isi:

```env
DB_HOST=localhost
DB_PORT=5432
DB_NAME=sportasync
DB_USER=postgres
DB_PASSWORD=password_kamu
DB_SSL=false
```

3. Jalankan:

```bash
npm run build
npm start
```

Tabel dibuat otomatis oleh Sequelize saat server pertama kali jalan.

### Mode pengembangan (hot reload)

Buka **dua terminal**:

```bash
# terminal 1 - backend
npm run dev:api

# terminal 2 - frontend (http://localhost:5173)
npm run dev
```

Vite otomatis meneruskan request `/api` ke backend di port 5000 (lihat `vite.config.js`).

---

## 4. Perintah npm

| Perintah | Fungsi |
|---|---|
| `npm run dev` | Frontend dev server (Vite, port 5173) |
| `npm run dev:api` | Backend dengan auto-restart |
| `npm run build` | Build frontend ke folder `dist/` |
| `npm start` | Jalankan aplikasi produksi (API + frontend) |
| `npm run seed` | Isi data contoh lapangan kalau tabel kosong |
| `npm run seed -- --force` | Hapus semua lapangan lalu isi ulang (ditolak jika masih ada pesanan) |

---

## 5. Variabel environment

Semua opsional kecuali database. Salin dari `.env.example`.

| Variabel | Default | Keterangan |
|---|---|---|
| `PORT` | `5000` | Port server. Di Railway/Render diisi otomatis |
| `HOST` | `0.0.0.0` | Alamat bind server |
| `NODE_ENV` | `development` | Set `production` saat deploy |
| `DATABASE_URL` | – | Connection string PostgreSQL (cara paling mudah untuk hosting) |
| `DB_HOST` / `DB_PORT` / `DB_NAME` / `DB_USER` / `DB_PASSWORD` | – | Alternatif jika tidak memakai `DATABASE_URL` |
| `DB_SSL` | `auto` | `auto` = SSL aktif kalau host bukan localhost |
| `DB_DIALECT` | `postgres` | Isi `sqlite` untuk demo tanpa PostgreSQL |
| `DB_STORAGE` | `sportasync.sqlite` | Nama file saat memakai SQLite |
| `AUTO_SEED` | `true` | Isi 4 lapangan contoh saat tabel masih kosong |
| `ADMIN_PIN` | – | PIN dashboard admin. **Wajib diisi**, kalau kosong menu admin nonaktif |
| `CORS_ORIGIN` | `*` | Domain yang boleh akses API. Bisa dipisah koma |
| `GROQ_API_KEY` | – | Opsional. Tanpa key, Asisten AI memakai jawaban lokal dari database |
| `GROQ_MODEL` | `openai/gpt-oss-120b` | Model Groq yang dipakai |

> Catatan: environment variable dari platform hosting **menimpa** isi file `.env`. File `.env` juga tidak ikut ke Git, jadi aman.

---

## 6. Masuk ke dashboard admin

Dashboard sengaja disembunyikan dari menu:

- klik **logo SportaSync 5 kali** berturut-turut, atau
- buka `https://domain-kamu/#admin`

Lalu masukkan `ADMIN_PIN`. Di sana bisa:
- melihat semua pesanan, total pendapatan, lapangan terlaris
- menghapus pesanan
- ekspor data pesanan ke CSV
- menambah, **mengubah**, dan menghapus lapangan

---

## 7. Endpoint API

| Method | Endpoint | Akses | Fungsi |
|---|---|---|---|
| GET | `/api/health` | publik | Health check + status database |
| GET | `/api/courts` | publik | Daftar lapangan |
| GET | `/api/stats` | publik | Jumlah lapangan, pesanan, cabang olahraga |
| GET | `/api/availability?court_id=&date=` | publik | Slot yang sudah terisi + daftar slot |
| POST | `/api/bookings` | publik | Buat pesanan |
| GET | `/api/my-bookings?name=` | publik | Pesanan berdasarkan nama |
| DELETE | `/api/bookings/:id` | pemesan | Batalkan pesanan (body: `user_name`) |
| POST | `/api/ai-chat` | publik | Asisten AI |
| POST | `/api/admin/login` | publik | Cek PIN admin |
| GET | `/api/bookings` | admin | Semua pesanan |
| DELETE | `/api/admin/bookings/:id` | admin | Hapus pesanan |
| POST | `/api/admin/courts` | admin | Tambah lapangan |
| PUT | `/api/admin/courts/:id` | admin | Ubah lapangan |
| DELETE | `/api/admin/courts/:id` | admin | Hapus lapangan |

Endpoint admin memakai header `x-admin-pin: <ADMIN_PIN>`.

Contoh:

```bash
curl http://localhost:5000/api/courts

curl -X POST http://localhost:5000/api/bookings \
  -H "Content-Type: application/json" \
  -d '{"court_id":1,"user_name":"Budi","booking_date":"2026-12-10","time_slot":"09:00 - 10:00"}'
```

---

## 8. Deploy gratis (tanpa kartu kredit)

Target: aplikasi dapat link publik, jalan 24 jam, **laptop tidak perlu menyala**.

### Opsi A — Vercel (paling pas kalau frontend sudah di Vercel)

Repo ini sudah punya `api/[...path].js` + `vercel.json`, jadi backend Express ikut jalan sebagai **Serverless Function** di domain Vercel yang sama. Tidak perlu hosting backend terpisah — hanya butuh database.

1. Buat database PostgreSQL gratis di <https://neon.com> (langkahnya ada di bawah) → salin connection string yang bertulis **Pooled connection**.
2. Buka dashboard Vercel → project kamu → **Settings** → **Environment Variables** → tambahkan:

   | Key | Value |
   |---|---|
   | `DATABASE_URL` | connection string Neon (yang pooled) |
   | `ADMIN_PIN` | PIN admin, misal `246810` |
   | `NODE_ENV` | `production` |
   | `DB_SSL` | `true` |

3. Buka tab **Deployments** → klik **⋯** pada deployment terakhir → **Redeploy**.
   (Environment Variable baru hanya terbaca setelah redeploy.)
4. Cek `https://domain-vercel-kamu/api/health` → harus muncul `{"status":"ok","database":"connected"}`.
5. Buka halamannya → katalog lapangan sekarang terisi.

> Tanpa `DATABASE_URL`, halaman tetap tampil tapi katalog kosong (persis seperti sekarang).

---

### Opsi B — Render (backend terpisah dari frontend)

Pakai opsi ini kalau frontend dan backend ingin dipisah.

### Langkah 0 — push ke GitHub

```bash
git add .
git commit -m "Siap deploy"
git push
```

Kalau repo belum ada: buat repo kosong baru di <https://github.com/new> (jangan centang README), lalu ikuti perintah `git remote add origin ...` yang muncul.

### Langkah 1 — Database PostgreSQL gratis (Neon)

1. Buka <https://neon.com> → **Sign up** (bisa pakai akun Google/GitHub).
2. **Create project** → nama bebas → **Create**.
3. Di dashboard, cari kotak **Connection string**, pilih yang berawalan `postgresql://` lalu **Copy**.
   Bentuknya: `postgresql://user:password@ep-xxx.aws.neon.tech/neondb?sslmode=require`
4. Simpan teks itu, nanti ditempel di Render.

### Langkah 2 — Deploy aplikasi (Render)

1. Buka <https://render.com> → **Get Started** → login **GitHub**.
2. Klik **New +** → **Web Service** → pilih repo SportaSync-mu.
3. Isi form:
   - **Name**: `sportasync` (bebas)
   - **Language**: `Node`
   - **Branch**: `main`
   - **Build Command**: `npm install --include=dev && npm run build`
   - **Start Command**: `npm start`
   - **Instance Type**: `Free`
4. Scroll ke **Environment Variables** → **Add Environment Variable**, isi 4 baris ini:

   | Key | Value |
   |---|---|
   | `DATABASE_URL` | tempel connection string Neon tadi |
   | `ADMIN_PIN` | PIN admin pilihanmu, misal `246810` |
   | `NODE_ENV` | `production` |
   | `DB_SSL` | `true` |

   (opsional) `GROQ_API_KEY` kalau ingin Asisten AI memakai model AI sungguhan.

5. Klik **Create Web Service** → tunggu build 2–4 menit.
6. Kalau status jadi **Live**, link-nya ada di atas: `https://sportasync-xxxx.onrender.com`

> Sudah ada file `render.yaml` di repo. Kalau mau lebih cepat: Render → **New +** → **Blueprint** → pilih repo → semua setting di atas terisi otomatis, kamu tinggal mengisi `DATABASE_URL` dan `ADMIN_PIN`.

### Catatan penting paket gratis Render

- Service gratis **tidur** setelah ±15 menit tanpa kunjungan. Kunjungan pertama setelah tidur butuh **30–60 detik** untuk bangun. Ini normal, bukan error.
- Database **wajib** PostgreSQL (`DATABASE_URL`). Jangan pakai SQLite di hosting — file-nya hilang setiap restart.

### Opsi lain

**Railway** — <https://railway.app> → login GitHub → **New Project** → **Deploy from GitHub repo** → Variables (`DATABASE_URL`, `ADMIN_PIN`, `NODE_ENV=production`) → Settings: Build `npm install --include=dev && npm run build`, Start `npm start` → Networking → **Generate Domain**.

**Docker / VPS**

```bash
docker build -t sportasync .
docker run -p 5000:5000 \
  -e DATABASE_URL="postgresql://user:pass@host:5432/db" \
  -e ADMIN_PIN="246810" \
  -e NODE_ENV=production \
  sportasync
```

### Setelah deploy — cek cepat

1. Buka `https://domain-kamu/api/health` → harus muncul `{"status":"ok","database":"connected"}`.
2. Buka `https://domain-kamu/` → halaman beranda tampil.
3. Coba pesan satu lapangan.
4. Buka `https://domain-kamu/#admin` → masukkan `ADMIN_PIN`.
5. Buka link yang sama dari HP → tampilan sudah responsif.

---

## 9. Kalau ada masalah

| Gejala | Penyebab & solusi |
|---|---|
| `Gagal terhubung ke database` | `DATABASE_URL`/`DB_*` salah. Untuk Neon/Railway set `DB_SSL=auto` atau `true` |
| Halaman putih / CSS berantakan | Belum di-build. Jalankan `npm run build` sebelum `npm start` |
| "Tidak bisa memuat data lapangan" | Backend mati atau alamat API salah. Cek `/api/health` |
| Menu admin bilang "ADMIN_PIN belum diatur" | Tambahkan `ADMIN_PIN` di environment variable |
| Asisten AI menjawab sederhana | Tidak ada `GROQ_API_KEY`, aplikasi otomatis memakai jawaban lokal |
| Lapangan hilang setelah restart di hosting | Di hosting, SQLite tidak menyimpan data permanen — pakai PostgreSQL (`DATABASE_URL`) |
| Semua slot hari ini "Lewat" | Waktu sistem memakai WIB. Slot yang jam mulainya sudah lewat otomatis dinonaktifkan |

---

## 10. Catatan pengembangan

- Anti double-booking dijaga dua lapis: pengecekan di API **dan** unique index di database.
- Harga pesanan selalu diambil dari database, bukan dari input browser.
- Validasi tanggal & slot dilakukan di server (termasuk menolak slot yang sudah lewat).
- Asisten AI dibatasi hanya menjawab topik SportaSync dan diberi data lapangan terbaru di setiap pertanyaan.
- Rate limit chat: 20 pesan/menit per IP.
