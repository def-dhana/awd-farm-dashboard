# Kandang AWD Farm — Dashboard Penggemukan Sapi

Aplikasi web dashboard untuk manajemen data penggemukan sapi di **Kandang AWD Farm**, mencakup pencatatan populasi ternak, input penimbangan berkala, perhitungan otomatis **Average Daily Gain (ADG)**, pemantauan status kesiapan panen ($\ge 450\text{ kg}$), serta ekspor data ke format CSV.

## Live Demo
- **Production URL:** https://awd-farm-dashboard.vercel.app
- **Repository:** `def-dhana/awd-farm-dashboard`

## Tech Stack
- **Frontend:** React, TypeScript, Vite
- **Backend & Database:** Supabase (PostgreSQL)
- **Hosting / Deployment:** Vercel

## Fitur Utama
- **Ringkasan Metrik Kandang:** Menampilkan populasi aktif, rata-rata bobot terkini, rata-rata ADG terakhir, dan jumlah ternak siap panen ($\ge 450\text{ kg}$).
- **Manajemen Ternak (`ternak`):** Menambahkan data sapi baru (nomor tag, ras/jenis sapi, bobot awal, tanggal masuk) dan melihat daftar populasi ternak.
- **Penimbangan Berkala & ADG (`riwayat_timbang`):** Mencatat bobot terkini beserta tanggal timbang dan memperbarui nilai ADG serta bobot terkini ternak.
- **Ekspor Laporan CSV:** Mengunduh rekap populasi ternak dan riwayat penimbangan dalam format `.csv`.

## Struktur Proyek
```text
├── src/
│   ├── lib/
│   │   └── supabase.ts     # Inisialisasi client Supabase
│   ├── types/
│   │   └── ternak.ts       # Definisi tipe data ternak & riwayat timbang
│   ├── App.tsx             # Komponen utama & logika dashboard
│   └── main.tsx            # Entry point aplikasi React
├── .env.example            # Contoh variabel lingkungan (tanpa nilai rahasia)
├── package.json
└── vite.config.ts
