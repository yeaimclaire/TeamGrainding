# Grainding

Aplikasi demonstrasi budidaya dengan dua antarmuka. Petani mencatat panen dan residu melalui web mobile. Pengelola memantau catatan kelompok dari dashboard desktop. Keduanya memakai basis data demo yang sama.

## Menjalankan secara lokal

Gunakan Node.js 22.12+ dan Python 3.11+. Dari direktori ini, siapkan dependensi:

```sh
npm ci
python3 -m venv .venv
.venv/bin/pip install -r backend/requirements.txt
```

Jalankan API dan antarmuka di terminal berbeda:

```sh
.venv/bin/uvicorn backend.api:app --host 127.0.0.1 --port 8000
npm run dev
```

Buka [pilihan ruang kerja](http://127.0.0.1:5173) untuk memilih salah satu tampilan.

| Tampilan | Cara membuka | Isi |
|---|---|---|
| Petani (web mobile) | [`/petani`](http://127.0.0.1:5173/petani) | Masuk otomatis sebagai Pak Sinta. Navigasi bawah dan tata letak satu kolom tetap terlihat saat dibuka di laptop. |
| Pengelola (web desktop) | [`/pengelola`](http://127.0.0.1:5173/pengelola), lalu **Masuk sebagai Pengelola** | Bu Rahma dapat memantau kelompok, meninjau rencana atas nama petani, menelusuri riwayat residu, dan mengunduh CSV. |

Pilih **Pilih tampilan** di header untuk kembali ke halaman pemilihan. Sesi Pengelola berlaku untuk rute Pengelola. Saat membuka Petani, akun Pak Sinta tetap dipakai. Gunakan **Muat ulang data** di dashboard setelah mencatat kegiatan dari tab Petani.

Buka detail panen, lalu pilih **Tinjau Rencana**. Petani dapat menyimpan keputusan **Pertahankan Rencana** atau **Ubah Rencana** tanpa persetujuan Pengelola. Pengelola dapat melakukan keduanya atas nama petani yang berhak diakses dalam kelompoknya. **Riwayat Perubahan** menampilkan keputusan, pencatat, dan petani yang diwakili.

Kontrak API tersedia di [Swagger UI](http://127.0.0.1:8000/docs). Penyimpanan default adalah `backend/grainding-demo.sqlite3`. Saat backend pertama kali menjalankan skenario lengkap, basis data lokal ditambah dengan 6 konteks tanam, 14 rencana, 24 pencatatan hasil panen, dan 12 catatan residu secara keseluruhan. Data ini merupakan fixture lokal untuk pengujian alur. Data lama tetap tersimpan ketika catatan tambahan dipasang.

Gunakan `GRAINDING_SAMPLE_DATA=base` sebelum menyiapkan basis data baru jika hanya perlu catatan dasar. Untuk basis data khusus yang ditentukan lewat variabel lingkungan, pakai `GRAINDING_SAMPLE_DATA=extended` jika memang ingin menambahkan fixture lengkap. Pilihan tersebut mengendalikan penambahan data awal dan tidak menghapus transaksi yang sudah ada.

PostgreSQL juga didukung. Jika menggunakannya, arahkan `GRAINDING_DEMO_DATABASE_URL` ke basis data demo, dengan skema terisolasi `grainding_demo` (atau `GRAINDING_DEMO_SCHEMA=grainding_demo_<nama>`). Aplikasi membuat tabel demo pada startup. Gunakan loopback untuk demo karena integrasi autentikasi koordinator masih terbuka.

## Membuka Petani di HP melalui Wi-Fi lokal

Sambungkan HP dan laptop ke Wi-Fi yang sama. Biarkan backend berjalan seperti pada langkah sebelumnya, lalu jalankan frontend dengan akses jaringan lokal:

```sh
npx vite --host 0.0.0.0
```

Di HP, buka alamat **Network** yang tercetak di terminal Vite dan tambahkan `/petani`. Contoh alamatnya `http://192.168.1.10:5173/petani`. Gunakan jaringan tepercaya untuk demo ini.

## Verifikasi

```sh
npm run format:check
npm run lint
npm run typecheck
npm run build
npm test
.venv/bin/ruff check backend
.venv/bin/ruff format --check backend
.venv/bin/python -m pytest -q backend/tests
npm run test:e2e
```

Playwright menyalakan server dan basis data demo sementara. Di macOS, konfigurasi menggunakan Google Chrome jika tersedia. Untuk menggunakan Chromium Playwright, instal dengan `npx playwright install chromium`. Dengan `GRAINDING_CAPTURE=1 npm run test:e2e`, bukti visual ditulis ke `docs/clarissa/screenshots`. Tes API bisa menggunakan PostgreSQL melalui `GRAINDING_TEST_POSTGRES_URL` pada basis data uji tersendiri.

Laporan pelaksanaan, batas integrasi, tangkapan layar, dan pemetaan kebutuhan ada di [bukti implementasi Bab IV](docs/clarissa/IMPLEMENTATION_EVIDENCE.md).
