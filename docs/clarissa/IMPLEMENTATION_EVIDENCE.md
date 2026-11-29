# Bukti implementasi Bab IV.2.1 dan IV.2.2

**Tanggal demonstrasi 28 November 2026.** Implementasi dijalankan sebagai aplikasi web lokal dengan FastAPI, SQLAlchemy, dan React/Vite/TypeScript. Basis data demo SQLite atau PostgreSQL menyimpan transaksi dengan skema terisolasi. Lihat [pemeriksaan awal](PHASE0_REPORT.md) dan [petunjuk menjalankan demo](../../README.md).

## Pemetaan layar, API, dan data

Endpoint pada tabel menggunakan awalan `/api/v1`. Rute akses dapat dibuka langsung pada aplikasi yang berjalan.

| Bab dan kebutuhan | Layar dan komponen | API demo | Entitas yang ditulis atau dibaca | Bukti |
|---|---|---|---|---|
| IV.2.1 · HM-1, FR-H01–02 | Beranda, `/konteks/:id`, `CultivationContextCard`, ringkasan tanam dan pengamatan | `GET /konteks-tanam`, `GET /konteks-tanam/{id}`, daftar anak | `pengguna`, `lahan`, `konteks_tanam`, `pengamatan`, `rencana_panen`, `residu_tanaman` | AC-HM-01, pengujian cakupan objek dan rute responsif |
| IV.2.1 · HM-2, FR-H03–04 | `/panen`, detail `/panen/:id`, `HarvestPlanCard`, formulir Buat rencana panen | `GET/POST /konteks-tanam/{id}/rencana-panen`, `GET /rencana-panen/{id}` | `rencana_panen` | AC-HM-02, pembuatan rencana, validasi desimal dan tanggal |
| IV.2.1 · HM-3, FR-H05 | `/konteks/:id?aksi=pengamatan`, Catat kondisi tanaman | `GET/POST /konteks-tanam/{id}/pengamatan` | `pengamatan` | Pengamatan tersimpan dan muncul kembali |
| IV.2.1 · HM-4, FR-H07–08 | `/panen/:id?aksi=tinjau`, target, perkiraan, hasil tercatat, dan pilihan keputusan | `GET /rencana-panen/{id}/analitik`, `GET /pengelola/panen/{id}/analitik` | Adaptor baca dengan referensi untuk hasil perkiraan yang sesuai | AC-HM-07–09, target bebas dari perubahan otomatis, keputusan tetap tersedia saat 503 atau data kurang |
| IV.2.1 · HM-5 dan HM-7, FR-H09–10 dan FR-H14–15 | Tinjau Rencana di Petani dan Pengelola, Pertahankan Rencana, Ubah Rencana, Riwayat Perubahan | `POST /rencana-panen/{id}/tinjauan`, `POST /pengelola/panen/{id}/tinjauan`, `GET .../linimasa`, `POST .../tutup`, `POST .../buka-kembali` | `tinjauan_rencana`, `revisi_rencana`, `atribusi_tinjauan_rencana`, `audit_log` demo | AC-HM-03–06, simpan langsung, riwayat tetap, atribusi dua identitas, konflik versi dan pemulihan draf |
| IV.2.1 · HM-6, FR-H11–13 | Catat hasil panen, linimasa, jumlah kumulatif, pembatalan beralasan | `POST /rencana-panen/{id}/realisasi`, `POST /realisasi-panen/{id}/batal` | `realisasi_panen` | AC-HM-10–12, dua realisasi 50+37 kg, total setelah pembatalan, aturan satuan |
| IV.2.2 · RS-1, FR-R01–02 | `/residu?aksi=baru`, Catat residu, realisasi terkait hanya untuk asal panen | `GET/POST /konteks-tanam/{id}/residu`, `GET /konteks-tanam/{id}/realisasi-panen` | `residu_tanaman`, `realisasi_panen` | AC-RS-01–02, residu pra-panen dan residu yang tertaut |
| IV.2.2 · RS-2 dan RS-3, FR-R03–05 | Formulir Rencanakan penanganan dan Catat penanganan, panel rencana, riwayat pelaksanaan | `POST /residu/{id}/penanganan`, `GET /residu/{id}` | `penanganan_residu` | AC-RS-03, AC-RS-07–08, rencana terpisah, dua pelaksanaan, satuan kompatibel |
| IV.2.2 · RS-4 dan RS-5, FR-R06–10 | `/residu`, filter status, `/residu/:id`, indikator status, taksiran sisa, riwayat | `GET /residu`, `GET /residu/{id}`, `POST .../tutup`, `POST .../buka-kembali`, `POST /penanganan-residu/{id}/batal` | `residu_tanaman`, `penanganan_residu`, `audit_log` demo | AC-RS-03–06, hitung ulang setelah pembatalan, tutup manual beralasan |
| Kedua bab · X-1, X-2, NFR-01–06 | `AppShell`, navigasi, `WorkForm`, tombol simpan, dialog konfirmasi pembuangan isian, status koneksi | Pemeriksaan cakupan dan izin di server, transaksi, `Idempotency-Key` dengan jendela 24 jam | `idempotency_key` serta tabel transaksi terkait | AC-X-01–02, batas akses, permintaan ulang tanpa duplikasi, lebar 360–1280 px dan pemeriksaan aksesibilitas |

Satuan dan kategori bersumber dari [kontrak demo](../../backend/contracts.py). Rute pada [API demo](../../backend/api.py) menggunakan proyeksi, izin, dan cakupan pada [logika domain](../../backend/domain.py). Skema dan seed berada di [penyimpanan demo](../../backend/db.py). Komponen berada di [panen](../../src/features/harvest.tsx), [konteks tanam](../../src/features/home.tsx), [residu](../../src/features/residue.tsx), dan [formulir bersama](../../src/components/form.tsx).

## Skenario sintetis

Pak Sinta mengelola tomat di Blok B-2. Rencana awal 100 kg direvisi menjadi 90 kg setelah pengamatan. Dua catatan panen, 50 dan 37 kg, menghasilkan 87 kg tercatat. Dari 15 kg perkiraan residu pemangkasan, 7 kg dan 5 kg tercatat ditangani, sehingga sisa perkiraan 3 kg dan status **Sebagian**. Catatan 4 kg buah afkir terhubung dengan panen 37 kg. Tanggal panen demo ditempatkan sebelum tanggal demonstrasi agar seluruh riwayat dapat ditampilkan dengan aturan tanggal yang sama seperti input baru. Perkiraan sistem berstatus `insufficient_data`.

## Integrasi dan dependensi

| Pemilik keputusan | Kebutuhan untuk integrasi tim |
|---|---|
| Yazid · OD-10, Y-1–Y-5 | Hubungkan penyedia perkiraan dan sahkan format sumber, satuan, serta ID revisi/perkiraan. Penyedia lokal mengembalikan `insufficient_data`. API dapat menyimpan ID hasil yang telah diterima untuk rencana dan versi yang sama. Referensi lokal diverifikasi dalam satu instans API. Integrasi lintas instans memerlukan penyimpanan hasil bersama atau verifikasi lintas instans. |
| Koordinator dan tim · OD-03–06, K-a–K-e | Hubungkan autentikasi nyata dan `/me`, model kelompok, master, audit, dan penyimpanan foto. Skema lokal menambah tabel `atribusi_tinjauan_rencana` untuk mengaitkan keputusan Pengelola dengan petani yang diwakili. Kolom tabel lama dan data riwayat tetap dipakai. Tim perlu menyepakati pemetaan dan migrasi aditif sebelum tabel tersebut masuk skema bersama. |
| Pembimbing, petani, dan pengurus · OD-01–02 dan OD-07–13 | Sahkan peran, penutupan/pembatalan, kategori lapangan, pilihan metode, komoditas, nama produk, kebutuhan offline, dan izin data/foto nyata. Konfirmasi batas klaim analitik dan jalankan uji penerimaan serta uji perangkat lapangan. |

Status residu dihitung dari rencana dan realisasi aktif. Pembatalan hasil yang sudah menjadi sumber sebuah residu ditahan untuk menjaga tautan sumber. Kebijakan koreksi bersama masih menunggu tim. Foto pengamatan menunggu layanan penyimpanan. Saat koneksi terputus, formulir yang terbuka mempertahankan isian dan dapat mencoba penyimpanan ulang.

## Bukti visual

| Layar Petani | Seluler | Pratinjau layout ponsel di desktop |
|---|---|---|
| Beranda | [390 px](screenshots/beranda-390.png) | [1280 px](screenshots/beranda-1280.png) |
| Tinjauan panen | [390 px](screenshots/tinjauan-panen-390.png) | [1280 px](screenshots/tinjauan-panen-1280.png) |
| Detail residu | [428 px](screenshots/detail-residu-428.png) | [1280 px](screenshots/detail-residu-1280.png) |
| Formulir Catat residu | [360 px](screenshots/catat-residu-360.png) | |
| Tinjauan panen dengan teks 200% | [360 px](screenshots/tinjauan-panen-360-teks-200.png) | |

## Verifikasi

- [Tes API](../../backend/tests/test_workflows.py) mencakup transaksi, pembatasan objek, perubahan versi, validasi, stub analitik, status residu, dan pengulangan permintaan.
- [Tes browser](../../tests/workflow.spec.ts) mencakup delapan layar dan tujuh formulir pada 360, 390, 428, 768 dan 1280 px, alur panen/residu, kegagalan, keyboard, zoom, axe dan ukuran target sentuh.
- [Tes kontrak analitik](../../src/features/analytics.test.ts) mencakup payload valid, fallback, konflik satuan, hasil yang mendahului revisi, dan prasyarat sumber.
- [Tes kontras](../../src/styles/contrast.test.ts) menghitung rasio pasangan token teks, kontrol, dan fokus. [Audit statis UI](premium-audit.json) memeriksa kontrak, komponen, dan pola yang dilarang.

Pengujian dijalankan dengan Chrome desktop dan simulasi viewport. Keyboard Android fisik, pembaca layar perangkat, Lighthouse Slow 4G, serta uji petani di lapangan masih memerlukan pelaksanaan. Dokumentasi dan tangkapan layar menggunakan data sintetis.

| Perintah yang dijalankan | Hasil |
|---|---|
| `npm run format:check`, `npm run lint`, `npm run typecheck`, `npm run build` | Lulus |
| `npm test` | 37 tes lulus |
| `.venv/bin/ruff check backend` dan `.venv/bin/ruff format --check backend` | Lulus |
| `.venv/bin/python -m pytest -q backend/tests` | 16 tes lulus pada SQLite. Tiga belas tes dari lingkup awal juga lulus pada PostgreSQL 18.6 terisolasi dengan `GRAINDING_TEST_POSTGRES_URL`. Klien tes Starlette melaporkan peringatan deprekasi transport HTTPX. |
| `GRAINDING_CAPTURE=1 npm run test:e2e` | 15 tes Chrome lulus. Axe melaporkan 0 pelanggaran pada halaman dan dialog yang dipindai. Sepuluh tangkapan layar dihasilkan. |
| `audit_project.py . --mode strict` | 0 temuan |

Pada pembaruan tinjauan 29 November 2026, 38 tes unit dan 20 tes Chrome lulus. Rangkaian 20 tes backend lulus dengan SQLite serta saat alur transaksi dan atribusi dijalankan dengan PostgreSQL terisolasi. Playwright menyimpan keputusan Petani pada 360, 390, dan 428 px serta memeriksa atribusi Pengelola di kedua ruang kerja. Tangkapan layar di atas berasal dari demonstrasi 28 November.

## Dua ruang kerja untuk demonstrasi

Halaman awal menawarkan Petani di `/petani` dan Pengelola di `/pengelola`. Petani memakai layout ponsel. Pengelola memakai dashboard desktop dan sesi Bu Rahma yang terpisah dari Pak Sinta. Dashboard memakai basis data yang sama untuk ringkasan, filter, penelusuran detail, dan ekspor CSV. Dari detail panen, Pengelola dapat meninjau rencana atas nama petani kelompoknya. Riwayat menampilkan kedua identitas. Petani dapat meninjau sendiri dan hasilnya langsung berlaku. Autentikasi tim masih perlu diintegrasikan.

[Halaman pemilihan](screenshots/pilih-ruang-kerja.png) · [Dashboard Pengelola](screenshots/pengelola-1440.png)

## Skenario lengkap untuk penelusuran alur

Basis data lokal sekarang memiliki 4 petani pada 6 konteks tanam, dengan 14 rencana, 24 pencatatan hasil panen, dan 12 catatan residu. Jumlah tersebut mencakup catatan dasar. Batch tambahan dipasang sekali dan menambah data tanpa mengganti catatan lama. Beranda Petani menampilkan pemilih konteks untuk akun yang memiliki lebih dari satu lahan.

Panel prediksi dan teks penanda sesi lokal dihapus dari antarmuka. Alur panen menampilkan target, hasil tercatat, pengamatan, dan riwayat keputusan. Endpoint analitik tetap tersedia untuk pekerjaan integrasi tim. Sumber basis data lokal tetap dijelaskan di README. Akun produksi memerlukan integrasi autentikasi sebelum data operasional dipakai.

Gunakan `GRAINDING_BROWSER_SAMPLE_DATA=extended GRAINDING_CAPTURE=1 npm run test:e2e -- --grep 'responsive routes|role picker|axe accessibility'` untuk membuat ulang tangkapan layar dari basis data uji berskenario lengkap.
