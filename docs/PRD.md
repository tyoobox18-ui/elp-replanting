# PRD · ELP Replanting Command Center

| | |
|---|---|
| **Versi dokumen** | 0.1 (draf) |
| **Tanggal** | 5 Desember 2026 |
| **Status** | Draf. Disusun dari dokumen M01–M02 dan isi database; bagian bertanda ⚠️ perlu dikonfirmasi |
| **Pemilik produk** | _(isi nama)_ |
| **Roadmap** | [ROADMAP.md](ROADMAP.md) |

---

## 1. Latar belakang & masalah

Replanting kelapa sawit melibatkan banyak bagian: agronomi (kondisi tanah, curah hujan), perencana, pembibitan, pengadaan, dan operasional kebun. Datanya tersebar di file terpisah, sehingga:

- sulit melihat **satu gambaran utuh** dari rencana sampai penanaman per blok;
- keterlambatan (misalnya kecambah belum datang, hujan belum cukup) **baru ketahuan setelah terlambat**;
- angka rumus (SPH, persen afkir, lead time) **berbeda antar orang** dan tidak bisa diaudit.

## 2. Tujuan produk

Satu aplikasi web internal yang menjadi **sumber data tunggal** replanting, dari kondisi tanah sampai tanaman tertanam, lengkap dengan peringatan dini dan dashboard manajemen.

| # | Tujuan | Ukuran keberhasilan |
|---|---|---|
| T1 | Semua data replanting (DS-01 s/d DS-08) tercatat di satu tempat | 100% blok rencana punya data DS-01 s/d DS-07 |
| T2 | Penyimpangan terlihat lebih awal | Alert muncul saat deviasi ≥ ambang kuning (10%) / merah (20%) |
| T3 | Angka rumus seragam dan bisa diaudit | Semua rumus memakai parameter berversi yang disetujui (`fn_param`) |
| T4 | Setiap orang hanya melihat dan mengubah data sesuai perannya | Hak akses dijaga di server; semua perubahan penting tercatat di log |

## 3. Pengguna (7 peran)

| Peran | Kode | Kebutuhan utama |
|---|---|---|
| Admin Sistem | ADMIN | Kelola user, peran, master data, persetujuan teknis |
| Manajemen | MGMT | Ringkasan, KPI, alert; menyetujui master plan dan ambang KPI |
| Perencana Replanting | PLANNER | Menyusun master plan RP dan kriteria pemilihan blok |
| Agronomi | AGRONOMI | Data tanah, SPH standar, curah hujan, jendela tanam |
| Pembibitan | BIBIT | Kebutuhan dan produksi kecambah/bibit, persen afkir |
| Pengadaan | PROC | PR/PO/GR kecambah dan material, lead time |
| Operasional Kebun | KEBUN | Input eksekusi replanting dan penanaman harian per afdeling (hanya kebunnya sendiri) |

Satu user boleh punya lebih dari satu peran; haknya digabung. User bisa dibatasi ke kebun tertentu.

## 4. Lingkup fitur

Hak per menu: **L**ihat · **I**nput · **U**bah · **S**etujui · **E**kspor (matriks lengkap di `docs/M02-login-admin-user.md`).

| Menu | Kode | Isi | Modul |
|---|---|---|---|
| Pengguna & hak akses | ADM_USER | Kelola user, peran, cakupan kebun, matriks akses | M02 ✅ |
| Log aktivitas | ADM_LOG | Jejak login dan perubahan, unduh CSV | M02 ✅ |
| DS-01 Kondisi tanah | DS01 | Jenis tanah, topografi, hasil analisa tanah per blok, tanda kedaluwarsa & pH | M03 ✅ |
| DS-02 Master plan RP | DS02 | Blok terpilih replanting per tahun & kebun, kriteria (umur ≥ 25 th **atau** SPH < 100, dari parameter), target bulan tumbang & tanam, persetujuan Manajemen berversi | M04 ✅ |
| DS-03 Kebutuhan kecambah | DS03 | Hitung kebutuhan kecambah per blok dari master plan berlaku + parameter, penyesuaian beralasan, jadwal semai & batas PO, persetujuan Agronomi/Manajemen berversi | M05 ✅ |
| DS-04 Produksi kecambah | DS04 | Pre-nursery, main nursery, afkir, bibit siap tanam | M06 |
| DS-05 PR · PO · GR | DS05 | Permintaan, pesanan, penerimaan kecambah dan material; lead time | M07 |
| DS-06 Eksekusi replanting | DS06 | Progres harian pekerjaan replanting per blok (⚠️ rincian tahapan dikonfirmasi di M08) | M08 |
| DS-07 Penanaman | DS07 | Realisasi tanam per blok vs rencana | M08 |
| DS-08 Curah hujan IoT | DS08 | Impor data penakar hujan / AWS, bulan kering/basah, sensor mati | M09 |
| Peringatan (alert) | ALERT | Deviasi rencana, sensor diam, hujan tidak cukup untuk tanam | M11 |
| Dashboard & peta risiko | DASHBOARD | KPI, peta blok berwarna risiko (Leaflet), grafik (ECharts) | M12 |
| Panduan data & SOP | PANDUAN | Kartu data DS-01 s/d DS-08, SOP/IK | M13 |
| Pengaturan rumus & aturan | RUMUS | Usul dan setujui nilai parameter (pembuat ≠ penyetuju) | M13 |
| Diagram relasi database | ADM_DIAGRAM | Diagram tabel untuk admin | M13 |

**Contoh rumus inti (DS-03):**
kecambah per ha = SPH standar × (1 + % cadangan sisip) ÷ ((1 − % afkir PN) × (1 − % afkir MN))
= 143 × 1,05 ÷ (0,90 × 0,85) = **196,27**

### Di luar lingkup (versi 1)
- Aplikasi HP native (cukup web yang bisa dibuka di HP)
- Login SSO perusahaan, pengiriman email/SMTP
- Integrasi langsung ke ERP/SAP (data PR/PO/GR diinput atau diimpor)
- Query spasial (radius, irisan peta); batas blok cukup GeoJSON

## 5. Kebutuhan non-fungsional

| Area | Kebutuhan | Status |
|---|---|---|
| Keamanan | Password bcrypt, kunci akun 5x salah / 15 menit, sesi habis 60 menit, cookie `httponly` + `SameSite=Strict`, CSRF di setiap simpan | ✅ M02 |
| Hak akses | Dicek di server (API), bukan hanya disembunyikan di menu | ✅ M02 |
| Audit | Login, perubahan user/akses, dan perubahan data penting tercatat | ✅ M02 (data DS mulai M03) |
| Integritas data | Database menolak data tidak valid (`CHECK`, trigger) | ✅ M01 |
| Akses web | Hanya `public/` dan `api/` yang bisa dibuka browser | ✅ |
| Kualitas | Setiap modul punya file cek otomatis `database/checks/Mxx_cek.sql` yang harus OK semua | ✅ berjalan |
| Produksi | HTTPS, `app_env=production`, akun demo nonaktif | ⏳ M14 |

## 6. Teknologi

XAMPP (Apache + PHP 8.1+ + MariaDB) · HTML/CSS/JavaScript tanpa framework · ECharts (grafik) · Leaflet (peta) · PHP PDO sebagai API JSON · Git + GitHub.

## 7. Asumsi, risiko, keputusan terbuka

| # | Hal | Dampak | Tindak lanjut |
|---|---|---|---|
| R1 | Nilai parameter awal (SPH 143, afkir PN 10% / MN 15%, lead time 45 hari, dst.) adalah angka umum, **bukan standar perusahaan** | Hasil hitung bisa salah | Pemilik parameter konfirmasi sebelum go-live (M13) |
| R2 | Format data IoT curah hujan belum pasti | M09 bisa mundur | Minta contoh file/API dari vendor sebelum M09 |
| R3 | Migrasi masih dijalankan manual lewat phpMyAdmin | Urutan bisa tertukar | Buat `migrate.php` otomatis (direncanakan M10) |
| R4 | Server produksi belum ditentukan | M14 tidak bisa dijadwalkan | Tentukan server + domain internal |
| R5 | ⚠️ Isi M10 belum terdokumentasi di repo | Lingkup tidak jelas | Konfirmasi dengan roadmap di Project Claude |

## 8. Riwayat dokumen

| Versi | Tanggal | Perubahan |
|---|---|---|
| 0.1 | 2026-12-05 | Draf awal dari dokumen M01–M02 dan isi database |
