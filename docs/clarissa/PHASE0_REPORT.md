# Pemeriksaan awal IV.2.1 dan IV.2.2

Pada 28 November 2026 direktori Project kosong, termasuk berkas tersembunyi. `git status --short --branch` mengembalikan “not a git repository”. Tidak ada histori, cabang, modul, skema basis data, migrasi, API, autentikasi, token, pengujian atau pengaturan lingkungan yang dapat dijalankan sebagai baseline. Direktori induk berisi artefak capstone dan proposal.

Rujukan implementasi adalah CLARISSA_IMPLEMENTATION_BASELINE, CLARISSA_UI_UX_DESIGN_SYSTEM, CLARISSA_CODEX_HANDOFF, CLARISSA_OPEN_DECISIONS, draf Bab IV.2.1–2.2, Rekonsiliasi Baseline Final dan Project Decision Package. Status usulan mengikuti dokumen keputusan terbuka. ERD §6 di baseline menjadi rujukan struktur. Gambar I.2, I.4, dan I.5 pada proposal Bab III terbaru diperiksa sebagai rujukan motivasi dan alur kerja. Tidak ditemukan berkas sumber ERD atau ArchiMate yang berdiri sendiri, notulen penerimaan ADR, repositori tim, skema Yazid, maupun API koordinator.

Asumsi implementasi lokal adalah React, TypeScript, Vite, FastAPI, dan SQLAlchemy. PostgreSQL didukung untuk basis data demo khusus. SQLite menjadi default agar demo berjalan tanpa layanan tambahan. Skema demo dibuat pada saat startup dan terisolasi dari migrasi tim.
