# Kandang AWD Farm — Web Dashboard

Aplikasi web manajemen dan pemantauan pertumbuhan sapi potong untuk **Kandang AWD Farm**, mencakup pencatatan bobot awal, penimbangan berkala, perhitungan otomatis *Average Daily Gain* (ADG), pengelolaan status ternak, riwayat penimbangan, serta ekspor data CSV.

**Live Demo:** https://awd-farm-dashboard.vercel.app

## Struktur Halaman & Antarmuka
1. **Login**: Autentikasi pengelola menggunakan akun Supabase Auth (JWT/session). Username tanpa domain otomatis diarahkan ke `@awdfarm.com`.
2. **Dashboard**: Menampilkan profil singkat **Kandang AWD Farm**, ringkasan metrik utama (populasi aktif, rata-rata bobot terkini, rata-rata ADG terakhir, dan jumlah ternak siap panen), grafik perbandingan bobot terkini, serta komposisi ras dan tombol akses cepat.
3. **Input Data Sapi**:
   - **Input Data Sapi Awal**: Mencatat ternak baru (nomor tag, ras sapi, bobot awal, tanggal masuk, dan status awal) beserta log bobot awal.
   - **Input Bobot Akhir & ADG**: Mencatat penimbangan terbaru dan menghitung nilai ADG secara otomatis berdasarkan selisih bobot dan selisih hari.
4. **Data Semua Sapi**: Menampilkan daftar populasi ternak, fitur pencarian/filter, perubahan status (`Penggemukan`, `Siap Panen`, `Terjual`), tampilan modal/panel riwayat penimbangan (termasuk penghapusan log dengan hitung ulang ADG), penghapusan data ternak, serta ekspor CSV rekap dan riwayat.

## Teknologi & Keamanan
- **Frontend**: React, TypeScript, Vite
- **Backend & Database**: Supabase (PostgreSQL, Auth, dan Row Level Security / RLS)
- **Deployment**: GitHub & Vercel
- **Relasi Data**: Tabel `ternak` berelasi dengan `riwayat_timbang` melalui `ternak_id`, dengan akses data yang diatur melalui autentikasi pengguna dan kebijakan RLS.

## Menjalankan Proyek Secara Lokal
1. Clone repositori:
   ```bash
   git clone [https://github.com/def-dhana/awd-farm-dashboard.git](https://github.com/def-dhana/awd-farm-dashboard.git)
   cd awd-farm-dashboard
