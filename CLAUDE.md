# ELP Replanting Command Center

Aplikasi web internal replanting kelapa sawit. Kebutuhan produk: `docs/PRD.md`. Progres: `docs/ROADMAP.md`.
Pemilik proyek masih belajar Git/GitHub: jelaskan dalam **bahasa Indonesia** yang sederhana, sebutkan apa yang dilakukan setiap perintah.

## Stack
XAMPP (Apache + PHP 8.1+ + MariaDB) · HTML/CSS/JS tanpa framework · ECharts · Leaflet · PHP PDO → API JSON.
Lokal: http://localhost/elp-replanting/ · PHP CLI: `C:\xampp\php\php.exe` · MySQL CLI: `C:\xampp\mysql\bin\mysql.exe -u root elp_replanting`

## Struktur
```
api/        endpoint PHP (JSON). auth.php = sesi, hak, audit. db.php = koneksi
public/     halaman (*.html) + assets/css, assets/js (core.js = kerangka bersama)
database/   01_schema.sql, migrations/MMnn_*.sql, seeds/, checks/Mxx_cek.sql
docs/       PRD, ROADMAP, panduan per modul Mxx-*.md
tools/      alat terminal (bukan web)
```
Hanya `public/` dan `api/` yang boleh dibuka browser (dijaga `.htaccess`). Jangan pindahkan file sensitif ke sana.

## Aturan membangun modul (pola dari M02)
1. **Migrasi** `database/migrations/MMnn_nama.sql` (MM = nomor modul). Akhiri dengan `INSERT IGNORE INTO sys_migration (file_name, description)`. Nyalakan menu: `UPDATE sys_menu SET tersedia = 1 WHERE kode = 'DSxx';`
2. **Endpoint** `api/dsxx.php`: `require auth.php` → `api_jalankan()` → `wajib_akses('DSxx', hak)` → `wajib_csrf()` untuk selain GET → saring dengan `cakupan_kebun()` → catat perubahan dengan `audit()`.
   Kode aksi audit **hanya huruf A–Z dan `_`** (dijaga CHECK `^[A-Z_]{3,30}$`), mis. `TANAH_ANALISA_BARU`. Angka seperti `DS01_SIMPAN` membuat log **gagal tersimpan tanpa pesan**. Tambahkan labelnya di `LABEL` pada `public/assets/js/admin-log.js`.
3. **Data blok** dibaca dari view `v_blok_lengkap`, bukan gabung tabel sendiri.
4. **Angka rumus** lewat `fn_param(kode, kebun_id, tanggal)`. Jangan menulis angka seperti 143 atau 10% langsung di kode.
5. **Halaman** ikuti skill `elp-ui` (`.claude/skills/elp-ui/SKILL.md`).
6. **Cek otomatis** `database/checks/Mxx_cek.sql`: setiap baris punya kolom `hasil` = OK/GAGAL.
7. **Dokumen** `docs/Mxx-*.md` dengan checklist, lalu perbarui `docs/ROADMAP.md`.

## Keamanan (jangan dilanggar)
- Hak akses selalu dicek di PHP; menyembunyikan tombol hanya tampilan.
- Query selalu prepared statement. Teks ke halaman lewat `ELP.h()` / `textContent`, **jangan `innerHTML`** dengan data.
- `api/config.local.php` tidak pernah di-commit.

## Git
- Pesan commit: `Mxx: ringkasan` (contoh `M03: API dan halaman DS-01`). Dokumen umum: `Docs: ...`.
- Commit/push hanya bila pemilik meminta. Remote: `origin` → github.com/tyoobox18-ui/elp-replanting.
