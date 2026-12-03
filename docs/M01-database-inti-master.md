# M01 · Database Inti & Master

**Target selesai:** 5 migrasi dan 1 seed contoh jalan tanpa error di phpMyAdmin, file cek `M01_cek.sql` menampilkan **OK** di semua baris, dan commit `M01: database inti & master` tersimpan di Git lokal.

**Perkiraan waktu:** 30–45 menit · **Butuh:** M00 selesai (XAMPP dengan Apache + MySQL menyala, phpMyAdmin, database `elp_replanting` + tabel `sys_migration`, repo Git lokal)

---

## Isi paket M01

File sudah ditulis langsung ke `C:\xampp\htdocs\elp-replanting\` (tidak perlu ekstrak zip).

```
elp-replanting/
  database/
    migrations/
      README.md                     -> diperbarui: pola nama MMNN_
      0101_sys_user_role.sql        -> 7 peran, tabel user, akun admin
      0102_mst_kebun_afdeling.sql   -> kebun, afdeling, cakupan kebun per user
      0103_mst_stasiun_iot.sql      -> stasiun penakar hujan / AWS + trigger
      0104_mst_blok.sql             -> blok + trigger + view v_blok_lengkap
      0105_mst_parameter.sql        -> parameter berversi, trigger, view, fn_param()
    seeds/
      0101_seed_contoh_master.sql   -> data contoh fiktif (hanya lokal)
    checks/
      M01_cek.sql                   -> uji otomatis hasil M01
  docs/
    M01-database-inti-master.md     -> dokumen ini
```

**Penomoran migrasi:** `MMNN_nama.sql`, `MM` = nomor modul, `NN` = urutan. M02 nanti mulai dari `0201_...`. Pola lama di README M00 (`002_M01_...`) sudah diganti.

---

## Diagram relasi

```mermaid
erDiagram
  sys_role ||--o{ sys_user_role : ""
  sys_user ||--o{ sys_user_role : ""
  sys_user ||--o{ sys_user_kebun : "cakupan data"
  mst_kebun ||--o{ sys_user_kebun : ""
  mst_kebun ||--o{ mst_afdeling : ""
  mst_kebun ||--o{ mst_stasiun_iot : ""
  mst_afdeling ||--o{ mst_stasiun_iot : "lokasi pasang"
  mst_afdeling ||--o{ mst_blok : ""
  mst_stasiun_iot ||--o{ mst_blok : "stasiun acuan"
  sys_role ||--o{ mst_parameter : "pemilik (RACI-A)"
  mst_parameter ||--o{ mst_parameter_nilai : "versi nilai"
  mst_kebun ||--o{ mst_parameter_nilai : "override kebun"
  sys_user ||--o{ mst_parameter_nilai : "dibuat / disetujui"
```

| Tabel / objek | Fungsi | Dipakai di |
|---|---|---|
| `sys_role`, `sys_user`, `sys_user_role` | Akun & peran (ADMIN, MGMT, PLANNER, AGRONOMI, BIBIT, PROC, KEBUN) | M02 login, semua modul |
| `sys_user_kebun` | Batasi user hanya melihat kebun tertentu. Tanpa baris = semua kebun | M02, filter API |
| `mst_kebun`, `mst_afdeling` | Hierarki organisasi | Semua DS |
| `mst_blok` | Unit terkecil: luas, tahun tanam, SPH, tanah, topografi, status, batas peta | DS-01 s/d DS-07, mart KPI |
| `mst_stasiun_iot` | Penakar hujan/AWS, `device_id` jadi kunci impor | DS-08 (M09), alert sensor mati |
| `mst_parameter` + `mst_parameter_nilai` | Rumus & ambang, berversi, ada persetujuan | M05, M10, M11, M13 |
| `v_blok_lengkap` | Blok + nama kebun/afdeling + umur + jumlah pokok, siap untuk API | M03 dst. |
| `v_parameter_berlaku` | Nilai parameter yang berlaku hari ini (global & per kebun) | Panel Pengaturan Rumus |
| `fn_param(kode, kebun_id, tanggal)` | Ambil nilai parameter di dalam SQL | Rumus M05, M10, M11 |

### Penjaga data (database menolak data yang salah)

| Penjaga | Menolak |
|---|---|
| `CHECK` di tiap tabel | luas ≤ 0, tahun tanam di luar 1960–2100, status/jenis tanah/topografi di luar daftar, koordinat di luar Indonesia, GeoJSON tidak valid |
| `trg_stasiun_bi/bu` | stasiun dipasang di afdeling milik kebun lain |
| `trg_blok_bi/bu` | blok memakai stasiun hujan acuan dari kebun lain |
| `trg_param_nilai_bi/bu/bd` | nilai di luar batas wajar; nilai per kebun untuk parameter yang tidak boleh; mengubah atau menghapus nilai yang sudah DISETUJUI |
| Kolom otomatis `kunci_berlaku` | dua nilai DISETUJUI untuk parameter + kebun + tanggal mulai yang sama |

### Alur status nilai parameter

`DRAFT` → `DIAJUKAN` → `DISETUJUI` atau `DITOLAK`. Nilai `DISETUJUI` hanya boleh menjadi `DIBATALKAN`. Untuk mengubah angka, buat baris baru dengan `berlaku_mulai` baru. `fn_param` mengambil nilai khusus kebun bila ada, kalau tidak nilai global, dengan `berlaku_mulai` terbaru yang sudah lewat.

---

## Langkah 1 · Pastikan file sudah ada

1. Buka VS Code → **File → Open Folder** → `C:\xampp\htdocs\elp-replanting`.
2. Lihat panel kiri: folder `database/migrations`, `database/seeds`, `database/checks` berisi file di atas.

**Cek berhasil:** panel Source Control VS Code (ikon cabang di kiri, atau `Ctrl+Shift+G`) menampilkan 8 file baru (U) dan 1 file berubah (M: `migrations/README.md`).

---

## Langkah 2 · Pastikan MariaDB siap

Komponen "MySQL" di XAMPP sebenarnya MariaDB. phpMyAdmin adalah aplikasi web bawaan XAMPP untuk membukanya.

1. XAMPP Control Panel → **Apache** dan **MySQL** keduanya **Start** (hijau). phpMyAdmin butuh Apache.
2. Browser → buka `http://localhost/phpmyadmin`.
3. Panel kiri → klik database `elp_replanting`.
4. Tab **SQL** → ketik `SELECT VERSION();` → klik **Go**.

**Cek berhasil:** hasil berisi `10.4` atau lebih tinggi (contoh `10.4.32-MariaDB`). Fitur CHECK, kolom otomatis, dan window function butuh minimal 10.4.

---

## Langkah 3 · Jalankan 5 migrasi berurutan

File migrasi dijalankan lewat menu **Import**, bukan ditempel ke tab SQL, karena file 0103–0105 berisi trigger dan fungsi yang memakai `DELIMITER`.

Untuk **setiap** file di bawah, urut dari atas:

1. Panel kiri → klik database `elp_replanting` (pastikan namanya tercetak tebal di atas halaman).
2. Tab **Import** → **Choose File / Pilih File** → pilih file dari `C:\xampp\htdocs\elp-replanting\database\migrations\`.
3. Biarkan pengaturan lain apa adanya (Format: **SQL**) → gulir ke bawah → klik **Import**.
4. Tunggu pesan hijau *"Import has been successfully finished, N queries executed"*.
5. Tekan **F5** di browser agar panel kiri menampilkan tabel baru.

| Urutan | File | Cek berhasil (panel kiri) |
|---|---|---|
| 1 | `0101_sys_user_role.sql` | Tabel `sys_role` (7 baris), `sys_user` (1 baris: admin), `sys_user_role` |
| 2 | `0102_mst_kebun_afdeling.sql` | Tabel `mst_kebun`, `mst_afdeling`, `sys_user_kebun` muncul (kosong) |
| 3 | `0103_mst_stasiun_iot.sql` | Tabel `mst_stasiun_iot` muncul |
| 4 | `0104_mst_blok.sql` | Tabel `mst_blok`, dan di bagian **Views**: `v_blok_lengkap` |
| 5 | `0105_mst_parameter.sql` | `mst_parameter` (16 baris), `mst_parameter_nilai` (16 baris), view `v_parameter_berlaku`, di bagian **Functions**: `fn_param`, di **Procedures**: `sp_validasi_param_nilai` |

> Semua file **aman dijalankan ulang**. Bila satu file error di tengah, perbaiki penyebabnya lalu jalankan file yang sama sekali lagi.

**Kalau muncul error:**

| Pesan | Penyebab | Perbaikan |
|---|---|---|
| `Unknown database 'elp_replanting'` | M00 belum jalan | Jalankan `database/01_schema.sql` dulu |
| `Table 'elp_replanting.sys_migration' doesn't exist` | `01_schema.sql` belum jalan | Jalankan `database/01_schema.sql`, lalu ulangi file yang error |
| `Cannot add foreign key constraint` / errno 150 | Urutan file terlompati | Jalankan file dengan nomor lebih kecil dulu |
| `You have an error in your SQL syntax ... CHECK` atau `OVER` | MariaDB di bawah 10.4 | Perbarui XAMPP |
| `#1064 ... near 'DELIMITER'` | Isi file ditempel ke tab **SQL** | Pakai menu **Import**, bukan tab SQL |
| `No database selected` | Import dilakukan dari halaman depan phpMyAdmin | Klik `elp_replanting` di panel kiri dulu, baru tab Import |
| Pesan error tapi sebagian query sudah jalan | phpMyAdmin berhenti di query yang error | Perbaiki penyebab, lalu Import file yang sama sekali lagi (aman diulang) |
| `This function has none of DETERMINISTIC ... binary logging is enabled` | Binary log MariaDB aktif (bukan bawaan XAMPP) | Jalankan sekali `SET GLOBAL log_bin_trust_function_creators = 1;` lalu ulangi 0105 |

---

## Langkah 4 · Isi data contoh

1. Database `elp_replanting` → tab **Import** → pilih `database\seeds\0101_seed_contoh_master.sql` → **Import**.

Data yang masuk (semuanya fiktif):
- 2 kebun: **KBN01 Bukit Harapan** (Riau) dan **KBN02 Tanjung Sari** (Sumatera Utara)
- 4 afdeling, 4 stasiun IoT (ST-K1-02 berstatus RUSAK untuk uji alert nanti)
- 24 blok, total 770,14 ha: 9 TM, 8 RENCANA_RP, 7 PROSES_RP, 3 blok gambut. Blok KBN01-AFD01-A01 punya contoh batas peta GeoJSON
- 6 user demo, satu per peran: `mgmt.demo`, `planner.demo`, `agronomi.demo`, `bibit.demo`, `proc.demo`, `kebun.demo` (hanya boleh lihat KBN01)
- 2 contoh usulan parameter per kebun berstatus DRAFT, berlaku mulai 2027 (tidak memengaruhi angka sekarang)

> Password awal `admin` dan semua user demo: **`ElpLokal#2026`**. Semua akun ditandai *wajib ganti password*; layar ganti password dibuat di M02. Seed ini **jangan** dijalankan di server produksi.

**Cek berhasil:** klik tabel `mst_blok` di panel kiri → tab **Browse**: *Showing rows 0 - 23 (24 total)*.

---

## Langkah 5 · Jalankan cek otomatis

1. Buka `database\checks\M01_cek.sql` di VS Code → `Ctrl+A` → `Ctrl+C`.
2. phpMyAdmin → database `elp_replanting` → tab **SQL** → tempel (`Ctrl+V`) → klik **Go**.
3. Muncul **satu tabel hasil** berisi 18 baris. Lihat kolom **hasil**.

**Cek berhasil:**
- A01–A10: 10 tabel, semua **OK**
- B1–B7: objek pendukung & data seed, semua **OK**
- C1: nilai **196.27**, hasil **OK** (contoh rumus M05: 143 × 1,05 ÷ (0,90 × 0,85))

Bila ada **GAGAL**, bandingkan kolom `nilai` dan `harapan` di baris itu: biasanya ada file migrasi atau seed yang terlewat.

**Melihat data (opsional):** panel kiri → `elp_replanting` → **Views** → `v_blok_lengkap` (24 blok lengkap dengan umur) dan `v_parameter_berlaku` (16 parameter berlaku, cakupan `GLOBAL`).

**Opsional, uji penjaga data:** di bagian E file cek ada 3 perintah yang diberi tanda `--`. Salin satu ke tab **SQL**, hapus `-- ` di depannya, klik **Go**. Hasilnya **harus** pesan error merah: `#4025 CONSTRAINT ... failed` untuk E1, `#1644` dengan pesan berbahasa Indonesia untuk E2 dan E3. Itu bukti database menolak data yang salah.

---

## Langkah 6 · Lihat diagram relasi (opsional)

- **phpMyAdmin Designer:** database `elp_replanting` → menu atas **More / Lainnya** → **Designer**. Kotak = tabel, garis = foreign key. Kotak bisa digeser agar rapi.
- **VS Code:** buka file dokumen ini lalu `Ctrl+Shift+V` (preview Markdown). Diagram Mermaid tampil bila ekstensi *Markdown Preview Mermaid Support* terpasang.

---

## Langkah 7 · Commit di Git lokal

Pilih salah satu cara.

**Cara A · VS Code (tanpa mengetik perintah)**
1. Panel Source Control (`Ctrl+Shift+G`).
2. Arahkan kursor ke judul **Changes** → klik **+** (Stage All Changes).
3. Kotak pesan di atas: isi
   ```
   M01: database inti & master
   ```
4. Klik **Commit**.

**Cara B · Terminal VS Code** (`Ctrl+` `` ` ``)
```bash
git add database docs
git commit -m "M01: database inti & master" -m "- migrasi 0101-0105: user & role, kebun/afdeling, stasiun IoT, blok, parameter berversi" -m "- view v_blok_lengkap, v_parameter_berlaku, fungsi fn_param, trigger penjaga data" -m "- seed contoh 2 kebun / 24 blok / 6 user demo" -m "- file cek M01_cek.sql"
git log --oneline -3
```

**Cek berhasil:** `git log --oneline` menampilkan `M01: database inti & master` di baris paling atas, dan `git status` menulis *nothing to commit, working tree clean*.

> Bila nanti repo dipublikasikan ke GitHub, cukup `git remote add origin ...` lalu `git push`; semua riwayat commit ikut terkirim.

---

## Keputusan desain & alternatifnya

| Topik | Dipakai sekarang | Alternatif | Kapan pindah ke alternatif |
|---|---|---|---|
| Hierarki lokasi | Tabel terpisah kebun → afdeling → blok | Satu tabel blok dengan kolom teks kebun/afdeling | Tidak disarankan: salah ketik nama membuat data terpecah di dashboard |
| Pilihan isian (status, jenis tanah, topografi) | Daftar tetap dijaga `CHECK` | Tabel referensi yang bisa diedit admin | Bila daftar sering berubah. Bisa dibuat di M13 tanpa mengubah data |
| Nilai parameter | Berversi + status persetujuan, nilai lama tidak pernah ditimpa | Satu nilai per parameter yang langsung diubah | Hanya untuk prototipe. Tanpa versi, angka dashboard lama tidak bisa dijelaskan saat audit |
| Override per kebun | Diizinkan per parameter (`boleh_per_kebun`) | Override per afdeling/blok | Bila pola hujan/tanah sangat berbeda di dalam satu kebun |
| Pemisahan pembuat & penyetuju | Belum dipaksa di database (seed awal dibuat & disetujui admin) | Trigger menolak `disetujui_oleh = dibuat_oleh` | Diaktifkan di M13 bersama menu persetujuan |
| Umur tanaman | Dihitung di view saat dibaca | Disimpan di tabel | Tidak perlu: kolom tersimpan akan basi setiap pergantian tahun |
| Batas blok peta | GeoJSON di kolom teks | Tipe spasial `GEOMETRY` MariaDB | Bila perlu query spasial, mis. "blok dalam radius 5 km dari stasiun" |
| Klien database | phpMyAdmin bawaan XAMPP (browser) | HeidiSQL atau DBeaver (aplikasi desktop, gratis) | Bila sering menjalankan banyak query dan ingin beberapa hasil tampil sekaligus |
| Cara menjalankan migrasi | Manual satu per satu lewat Import phpMyAdmin | Skrip PHP `migrate.php` yang menjalankan semua file baru otomatis | Saat file migrasi sudah lebih dari ±15. Bisa ditambahkan di M10 |

---

## Nilai parameter awal (contoh, wajib divalidasi)

| Kode | Nilai | Satuan | Pemilik | Boleh per kebun |
|---|---|---|---|---|
| SPH_STANDAR_MINERAL | 143 | pokok/ha | Agronomi | Ya |
| SPH_STANDAR_GAMBUT | 160 | pokok/ha | Agronomi | Ya |
| PCT_CADANGAN_SISIP | 5 | % | Pembibitan | Tidak |
| PCT_AFKIR_PN | 10 | % | Pembibitan | Ya |
| PCT_AFKIR_MN | 15 | % | Pembibitan | Ya |
| UMUR_BIBIT_SIAP_TANAM | 12 | bulan | Pembibitan | Tidak |
| LEAD_TIME_PO_KECAMBAH | 45 | hari | Pengadaan | Tidak |
| UMUR_MIN_REPLANTING | 25 | tahun | Perencana | Tidak |
| SPH_MIN_PRODUKTIF | 100 | pokok/ha | Perencana | Tidak |
| PCT_DEVIASI_KUNING / MERAH | 10 / 20 | % | Manajemen | Tidak |
| CH_BULAN_KERING / BASAH | 60 / 100 | mm/bulan | Agronomi | Ya |
| CH_MIN_TANAM | 150 | mm/bulan | Agronomi | Ya |
| HARI_KERING_BERTURUT | 14 | hari | Agronomi | Ya |
| JAM_SENSOR_DIAM | 24 | jam | Admin | Tidak |

Angka di atas adalah titik awal yang umum dipakai, bukan standar perusahaan. Sebelum go-live, pemilik tiap parameter mengonfirmasi atau mengusulkan versi baru lewat menu Pengaturan Rumus (M13).

---

## Checklist selesai M01

- [ ] 5 migrasi jalan tanpa error
- [ ] Seed contoh masuk (24 blok)
- [ ] `M01_cek.sql`: semua baris **OK**, kecambah per ha = 196.27
- [ ] Uji penjaga data (opsional) menghasilkan error sesuai harapan
- [ ] Commit `M01: database inti & master` tersimpan di Git lokal

## Catatan untuk modul berikutnya

- **M02:** pakai `sys_user`, `sys_role`, `sys_user_role`, `sys_user_kebun`. Login dengan PHP `password_verify()` (hash di seed sudah format bcrypt `$2y$`). Kolom `wajib_ganti_pw` dan `gagal_login` sudah tersedia. Tambahkan tabel menu & matriks akses lewat migrasi `0201_...`.
- **M03 dst.:** endpoint API membaca `v_blok_lengkap`, bukan menggabungkan tabel sendiri.
- **M05/M10/M11:** ambil angka rumus lewat `fn_param()`, jangan menulis angka langsung di kode.
- **M13:** menu persetujuan parameter memakai alur status di atas; pertimbangkan aturan pembuat ≠ penyetuju.
