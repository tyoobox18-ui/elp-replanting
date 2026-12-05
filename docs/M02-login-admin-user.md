# M02 · Login & Admin User

**Target selesai:** login berjalan, setiap peran hanya melihat menunya, admin bisa mengelola pengguna dan matriks akses, `M02_cek.sql` menampilkan **OK** di semua baris, dan commit `M02: login & admin user` tersimpan di Git lokal.

**Perkiraan waktu:** 45–60 menit · **Butuh:** M01 selesai (5 migrasi + seed contoh jalan, `M01_cek.sql` OK)

---

## Isi paket M02

File sudah ditulis langsung ke `C:\xampp\htdocs\elp-replanting\`.

```
elp-replanting/
  database/
    .htaccess                       -> BARU: folder SQL tidak bisa dibuka dari browser
    migrations/0201_sys_menu_akses.sql  -> menu, matriks akses, log aktivitas, trigger
    checks/M02_cek.sql              -> uji otomatis hasil M02
  api/
    db.php                          -> DIUBAH: satu koneksi dipakai ulang per permintaan
    auth.php                        -> pustaka sesi, hak akses, password, log
    login.php  logout.php  me.php  ganti-password.php
    admin-user.php                  -> pengguna, peran, cakupan kebun, matriks akses
    admin-log.php                   -> log aktivitas (+ unduh CSV)
  public/
    index.html                      -> DIUBAH: sekarang Beranda (butuh login)
    cek-lingkungan.html             -> BARU: halaman "Hello ELP" lama dipindah ke sini
    login.html  ganti-password.html  admin-user.html  admin-log.html
    assets/css/elp.css  login.css  beranda.css  admin.css
    assets/js/core.js  login.js  ganti-password.js  beranda.js  admin-user.js  admin-log.js
  docs/M02-login-admin-user.md      -> dokumen ini
```

---

## Cara kerjanya (ringkas)

```mermaid
flowchart LR
  A[Buka halaman] --> B{core.js panggil api/me.php}
  B -- 401 belum login --> L[login.html]
  L -- password benar --> C{wajib ganti password?}
  C -- ya --> G[ganti-password.html] --> H
  C -- tidak --> H[Beranda: menu sesuai peran]
  H --> M[Halaman modul]
  M --> P[api/xxx.php: wajib_akses kode menu + hak]
  P -- tidak berhak --> X[403 TIDAK_BERHAK]
```

| Objek baru | Fungsi |
|---|---|
| `sys_menu` | 15 menu aplikasi. `hak_tersedia` = hak yang masuk akal per menu, `tersedia` = halaman sudah dibangun |
| `sys_role_menu` | Matriks peran × menu dengan 5 hak: **L**ihat, **I**nput, **U**bah, **S**etujui, **E**kspor |
| `v_akses_user` | Hak efektif tiap user (gabungan semua perannya). Dipakai `me.php` dan setiap endpoint |
| `sys_audit_log` | Log login, gagal login, ganti password, perubahan user dan hak akses |
| `sys_user.terkunci_sampai`, `pw_diganti_at` | Kunci akun 15 menit setelah 5x salah password; waktu ganti password |
| `sp_validasi_role_menu` + `trg_role_menu_bi/bu/bd` | Database menolak hak yang tidak berlaku untuk menu, dan menolak pencabutan akses ADMIN ke menu Pengguna |

**Matriks bawaan** (bisa diubah admin di aplikasi):

| Menu | ADMIN | MGMT | PLANNER | AGRONOMI | BIBIT | PROC | KEBUN |
|---|---|---|---|---|---|---|---|
| Dashboard & peta risiko | LE | LE | LE | LE | LE | LE | L |
| DS-01 Kondisi tanah | LIUE | LE | LE | **LIUE** | | | |
| DS-02 Master plan RP | LIUSE | **LSE** | **LIUE** | LE | LE | | L |
| DS-03 Kebutuhan kecambah | LIUSE | LSE | LE | LUSE | **LIUE** | LE | |
| DS-04 Produksi kecambah | LIUE | LE | LE | | **LIUE** | LE | |
| DS-05 PR · PO · GR | LIUE | LE | LE | | LE | **LIUE** | |
| DS-06 Eksekusi replanting | LIUE | LE | LE | LE | | | **LIU** |
| DS-07 Penanaman | LIUE | LE | LE | LE | | | **LIU** |
| DS-08 Curah hujan IoT | LIUE | LE | LE | **LUE** | | | L |
| Peringatan (alert) | LUE | LE | LUE | LUE | LUE | LUE | LU |
| Panduan data & SOP | LIUE | L | L | L | L | L | L |
| Pengaturan rumus & aturan | LIUSE | **LSE** | LIU | LIU | LIU | LIU | |
| Pengguna & hak akses | LIU | | | | | | |
| Log aktivitas | LE | | | | | | |
| Diagram relasi database | L | | | | | | |
| **Jumlah menu** | **15** | **12** | **12** | **10** | **8** | **7** | **7** |

Untuk Pengaturan rumus: peran pemilik parameter boleh **mengusulkan** (Input/Ubah), hanya Manajemen dan Admin yang **menyetujui**.

---

## Langkah 1 · Pastikan file sudah ada

1. VS Code → **File → Open Folder** → `C:\xampp\htdocs\elp-replanting`.
2. Panel Source Control (`Ctrl+Shift+G`).

**Cek berhasil:** ada file baru (U) di `api/`, `public/`, `database/` dan 2 file berubah (M): `api/db.php`, `public/index.html`.

---

## Langkah 2 · Jalankan migrasi 0201

1. XAMPP Control Panel → **Apache** dan **MySQL** Start.
2. `http://localhost/phpmyadmin` → klik `elp_replanting` di panel kiri.
3. Tab **Import** → pilih `database\migrations\0201_sys_menu_akses.sql` → **Import**.
4. Tekan **F5**.

**Cek berhasil:** pesan hijau *Import has been successfully finished*. Panel kiri menampilkan tabel `sys_menu` (15 baris), `sys_role_menu` (71 baris), `sys_audit_log` (kosong), view `v_akses_user`, dan di **Procedures** `sp_validasi_role_menu`.

> File ini **wajib lewat Import** (berisi `DELIMITER`) dan **aman dijalankan ulang**. Perubahan matriks yang nanti dibuat admin lewat aplikasi tidak ditimpa.

---

## Langkah 3 · Jalankan cek otomatis

1. Buka `database\checks\M02_cek.sql` di VS Code → `Ctrl+A` → `Ctrl+C`.
2. phpMyAdmin → `elp_replanting` → tab **SQL** → tempel → **Go**.

**Cek berhasil:** 13 baris, kolom **hasil** semua **OK**. Baris penting:
- **B2** `ADMIN 15 · MGMT 12 · PLANNER 12 · AGRONOMI 10 · BIBIT 8 · PROC 7 · KEBUN 7`
- **C2** menu `kebun.demo` = `DASHBOARD,DS02,DS06,DS07,DS08,ALERT,PANDUAN`
- **C3** user non-admin yang melihat menu Admin = `0`

> B2 dan C1–C3 membandingkan dengan matriks **bawaan**. Setelah Anda mengubah matriks di aplikasi (Langkah 7), baris itu wajar menjadi GAGAL.

---

## Langkah 4 · Pastikan mode lokal

Buka `api\config.local.php`. Pastikan ada baris `'app_env' => 'local',`. Mode ini menampilkan daftar akun demo di halaman login dan pesan error yang lebih jelas. Di server produksi nanti diganti `'production'`.

---

## Langkah 5 · Login pertama sebagai admin

1. Browser → `http://localhost/elp-replanting/`.
2. Halaman berpindah sendiri ke **login.html** (karena belum login).
3. Isi `admin` dan `ElpLokal#2026` → **Masuk**.
4. Muncul **Ganti password**. Isi password lama `ElpLokal#2026`, lalu password baru (min. 10 karakter, huruf besar, huruf kecil, angka, tidak memuat username). Lingkaran syarat berubah hijau saat terpenuhi. **Catat password baru Anda.**
5. Setelah tersimpan, Beranda tampil.

**Cek berhasil:** Beranda menampilkan *Menu untuk peran Anda: 15*, *Halaman siap dipakai: 2*. Menu samping berisi semua grup; menu yang belum dibangun bertanda **M03**, **M04**, dst. dan tidak bisa diklik.

---

## Langkah 6 · Uji "tiap peran hanya melihat menunya"

Login ulang satu per satu dengan akun demo. Login pertama setiap akun wajib ganti password.

> **Tips:** satu browser hanya bisa memegang satu login. Untuk membandingkan dua peran sekaligus, buka akun kedua di **jendela penyamaran** (`Ctrl+Shift+N` di Chrome/Edge).

| Akun | Jumlah menu di Beranda | Grup Admin terlihat? | Cakupan |
|---|---|---|---|
| `mgmt.demo` | 12 | Tidak | Semua kebun |
| `planner.demo` | 12 | Tidak | Semua kebun |
| `agronomi.demo` | 10 | Tidak | Semua kebun |
| `bibit.demo` | 8 | Tidak | Semua kebun |
| `proc.demo` | 7 | Tidak | Semua kebun |
| `kebun.demo` | 7 | Tidak | **Kebun: KBN01** |

**Cek berhasil (uji penjaga server):** saat login sebagai `kebun.demo`, ketik langsung di address bar:
- `http://localhost/elp-replanting/public/admin-user.html` → kartu **Akses ditolak**.
- `http://localhost/elp-replanting/api/admin-user.php` → JSON `"error": "TIDAK_BERHAK"`.
- `http://localhost/elp-replanting/database/seeds/0101_seed_contoh_master.sql` → **403 Forbidden**.

Ini bukti hak dijaga di server, bukan hanya disembunyikan di menu.

---

## Langkah 7 · Uji fitur admin

Login sebagai `admin`, buka **Pengguna & hak akses**.

| Uji | Cara | Hasil yang benar |
|---|---|---|
| Tambah user | **+ Tambah pengguna** → username `uji.agronomi`, nama, peran Agronomi, cakupan **Kebun tertentu** → KBN02 → **Buat pengguna** | Kotak hitam berisi **password sementara** (tampil sekali). Login dengan itu → wajib ganti password → Beranda menampilkan *Kebun: KBN02* |
| Ubah matriks | Pilih peran **Operasional Kebun** → klik kotak **Lihat** di baris *DS-01 Kondisi tanah* | Notifikasi hijau. Login `kebun.demo` → DS-01 muncul di menu. Klik kotak lagi untuk mengembalikan |
| Penjaga ADMIN | Pilih **Admin Sistem** → kotak Lihat/Ubah di *Pengguna & hak akses* | Kotak pucat dan tidak bisa diklik |
| Kunci akun | Logout → login `proc.demo` dengan password salah 5x | Pesan *Akun dikunci 15 menit*. Di admin, status **Terkunci** + tombol **Buka kunci** |
| Reset password | Tombol **Reset password** di baris user | Password sementara baru tampil; user wajib ganti saat login |
| Lindungi diri | Ubah akun Anda sendiri → hilangkan centang Admin Sistem atau Akun aktif → Simpan | Ditolak dengan pesan merah |
| Log | Tombol **Log aktivitas** | Semua uji di atas tercatat: LOGIN_OK, LOGIN_GAGAL, LOGIN_TERKUNCI, USER_BUAT, AKSES_UBAH, … Tombol **Unduh CSV** membuka di Excel |

**Opsional, uji penjaga database:** di bagian E `M02_cek.sql` ada 3 perintah bertanda `--`. Salin satu ke tab SQL, hapus `-- `, klik **Go**. Hasil **harus** error merah `#1644` berbahasa Indonesia.

---

## Kalau muncul masalah

| Gejala | Penyebab | Perbaikan |
|---|---|---|
| Login: *Kesalahan database: ... v_akses_user doesn't exist* | Migrasi 0201 belum jalan | Langkah 2 |
| Import 0201: `#1064 ... near 'IF NOT EXISTS'` di ALTER TABLE | MariaDB di bawah 10.4 | Perbarui XAMPP |
| Import 0201: `#1064 near 'DELIMITER'` | Ditempel ke tab SQL | Pakai tab **Import** |
| Halaman putih / *Jawaban server tidak terbaca* | Error PHP | Buka URL `api/me.php` langsung di browser untuk melihat pesannya |
| Selalu kembali ke login setelah Masuk | Cookie diblokir, atau dibuka lewat `127.0.0.1` dan `localhost` bergantian | Pakai satu alamat saja: `http://localhost/elp-replanting/` |
| Daftar akun demo tidak muncul di login | `app_env` bukan `local` | Langkah 4 |
| `database/...sql` masih bisa dibuka di browser | Apache mengabaikan `.htaccess` | `C:\xampp\apache\conf\httpd.conf`: pada `<Directory "C:/xampp/htdocs">` pastikan `AllowOverride All`, lalu restart Apache |
| Lupa password admin | – | phpMyAdmin → tab SQL: `UPDATE sys_user SET password_hash='$2y$10$6AIe3ly40HEyKPEOBW/gg.chnOa7sTVlTQOH.1/PZJzuBqJiPQVDS', wajib_ganti_pw=1, gagal_login=0, terkunci_sampai=NULL WHERE username='admin';` → password kembali `ElpLokal#2026` (khusus lokal) |
| Admin terkunci | 5x salah | Tunggu 15 menit, atau SQL di atas |

---

## Langkah 8 · Commit di Git lokal

**Cara A · VS Code:** Source Control → **+** (Stage All Changes) → pesan `M02: login & admin user` → **Commit**.

**Cara B · Terminal:**
```bash
git add -A
git commit -m "M02: login & admin user" -m "- migrasi 0201: sys_menu, sys_role_menu (L/I/U/S/E), sys_audit_log, v_akses_user, trigger penjaga" -m "- API: auth.php, login, logout, me, ganti-password, admin-user, admin-log" -m "- halaman: login, ganti password, beranda, pengguna & hak akses, log aktivitas" -m "- index.html jadi beranda; halaman Hello ELP pindah ke cek-lingkungan.html" -m "- database/.htaccess menutup folder SQL dari browser"
git log --oneline -3
```

**Cek berhasil:** `git log --oneline` menampilkan `M02: login & admin user` paling atas. Pastikan `api/config.local.php` **tidak** ikut (sudah ada di `.gitignore`).

---

## Keputusan desain & alternatifnya

| Topik | Dipakai sekarang | Alternatif | Kapan pindah |
|---|---|---|---|
| Hak akses | Peran × menu dengan 5 hak, bisa diubah admin | Hak dikunci di kode PHP | Tidak disarankan: setiap perubahan butuh programmer |
| Peran per user | Boleh lebih dari satu, hak digabung (paling luas menang) | Satu peran per user (seperti artboard desain) | Bila audit menuntut pemisahan tugas ketat. Cukup batasi checkbox jadi radio |
| Halaman | HTML statis + cek hak di API; halaman memanggil `me.php` | Halaman `.php` yang menolak dari server sebelum HTML dikirim | Bila HTML itu sendiri memuat data rahasia. Sekarang semua data lewat API |
| Navigasi | Menu samping (15 menu, bisa dilipat di HP) | Header atas seperti canvas Main | Bila menu tinggal sedikit, misal untuk peran Manajemen saja |
| Password sementara | Dibuat sistem, tampil sekali ke admin | Undangan lewat email + tautan | Saat ada server email (SMTP). Kolom email sudah tersedia |
| Kunci akun | 5x salah → 15 menit, catat IP | Captcha / batas per IP | Bila aplikasi dibuka ke internet |
| Sesi | Cookie PHP, habis 60 menit tanpa aktivitas atau browser ditutup | Token JWT | Bila nanti ada aplikasi HP / integrasi luar |
| Hapus user | Tidak ada, hanya nonaktif | Hapus permanen | Tidak disarankan: log dan data input kehilangan pemilik |
| Login perusahaan | Username + password lokal | SSO (Microsoft 365 / Google Workspace) | Bila perusahaan memakai akun terpusat. `sys_user` tetap dipakai untuk peran |
| Pemisahan pembuat & penyetuju | Belum (dibahas di M13) | Trigger `disetujui_oleh ≠ dibuat_oleh` | M13 |

---

## Checklist selesai M02

- [ ] Migrasi 0201 jalan tanpa error
- [ ] `M02_cek.sql`: 13 baris **OK**
- [ ] Admin login, ganti password, Beranda 15 menu
- [ ] 6 akun demo menampilkan jumlah menu sesuai tabel Langkah 6; tidak ada yang melihat grup Admin
- [ ] `kebun.demo` ditolak saat membuka `admin-user.html` dan `api/admin-user.php`
- [ ] Tambah user, ubah matriks, kunci/buka akun, reset password tercatat di Log aktivitas
- [ ] Commit `M02: login & admin user`

## Catatan untuk modul berikutnya

**M03 dst. memakai pola ini:**

1. **Nyalakan menu** di migrasi modul, contoh `0301_...sql`:
   ```sql
   UPDATE sys_menu SET tersedia = 1 WHERE kode = 'DS01';
   ```
2. **Halaman** `public/ds01.html` memakai kerangka yang sama dengan `admin-user.html`, lalu:
   ```js
   const me = await ELP.boot({ menu: 'DS01', judul: 'DS-01 Kondisi tanah', eyebrow: 'Data replanting' });
   if (!me) return;
   if (ELP.boleh('DS01', 'input')) { /* tampilkan tombol Tambah */ }
   ```
3. **Endpoint** `api/ds01.php`:
   ```php
   require __DIR__ . '/auth.php';
   api_jalankan(function () {
       $u = wajib_akses('DS01', $_SERVER['REQUEST_METHOD'] === 'GET' ? 'lihat' : 'input');
       if ($_SERVER['REQUEST_METHOD'] !== 'GET') wajib_csrf();
       $kebun = cakupan_kebun($u['id']);   // null = semua, array = saring WHERE kebun_id IN (...)
       // ... baca v_blok_lengkap
   });
   ```
4. Catat perubahan data penting dengan `audit($u['id'], $u['username'], 'TANAH_SIMPAN', 'blok:KBN01-AFD01-A01', '...')`. Kode aksi hanya huruf A–Z dan garis bawah (tanpa angka), lihat CLAUDE.md.

- **M13:** halaman `diagram-db.html` (menu ADM_DIAGRAM) dan persetujuan rumus memakai hak **S** di menu RUMUS.
- **M14:** ganti `app_env` ke `production`, aktifkan HTTPS (cookie otomatis `secure`), dan nonaktifkan akun demo.
