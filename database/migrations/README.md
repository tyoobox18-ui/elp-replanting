# Migrasi database

Setiap perubahan tabel dibuat sebagai file baru, tidak mengedit struktur tabel langsung di phpMyAdmin (tab Structure).

## Aturan nama file

`MMNN_keterangan.sql`

- `MM` = nomor modul (01 = M01, 02 = M02, ...)
- `NN` = urutan di dalam modul

Contoh: `0101_sys_user_role.sql`, `0104_mst_blok.sql`, nanti `0201_sys_menu_akses.sql`.
Dari nama file langsung terlihat modul asalnya. Nomor tidak pernah dipakai ulang.

File `database/01_schema.sql` (M00) tetap dijalankan paling awal.

## Isi wajib setiap file

1. Di awal: `SET NAMES utf8mb4;` dan `USE elp_replanting;`
2. Aman dijalankan ulang: `CREATE TABLE IF NOT EXISTS`, `CREATE OR REPLACE VIEW`,
   `DROP ... IF EXISTS` sebelum membuat trigger/fungsi, `INSERT IGNORE` / `ON DUPLICATE KEY UPDATE`.
3. Di akhir, catat ke `sys_migration`:

```sql
INSERT IGNORE INTO sys_migration (file_name, description)
VALUES ('0104_mst_blok.sql', 'M01: mst_blok + view v_blok_lengkap');
```

## Folder terkait

- `database/seeds/`  data contoh fiktif, hanya untuk lokal
- `database/checks/` file cek otomatis per modul (`M01_cek.sql`, `M02_cek.sql`, ...)

## Daftar migrasi

| File | Modul | Isi |
|---|---|---|
| 0101–0105 | M01 | user & peran, kebun/afdeling, stasiun IoT, blok, parameter |
| 0201_sys_menu_akses.sql | M02 | menu, matriks akses L/I/U/S/E, log aktivitas, kunci akun |
| 0301_ds01_tanah.sql | M03 | analisa tanah per blok + trigger, 3 parameter tanah, view v_ds01_tanah, menu DS01 |
| 0401_ds02_master_plan.sql | M04 | master plan RP berversi + blok + jejak alur, trigger pembuat ≠ penyetuju, fn_ds02_kriteria, view v_ds02_*, menu DS02 |
| 0501_ds03_kebutuhan_kecambah.sql | M05 | kebutuhan kecambah berversi + blok + jejak, prosedur rumus sp_ds03_hitung, view v_ds03_*, menu DS03 |

## Cara menjalankan (phpMyAdmin)

1. `http://localhost/phpmyadmin` → klik database `elp_replanting` di panel kiri.
2. Tab **Import** → pilih file → **Import**. Urut dari nomor terkecil.
   Jangan tempel ke tab SQL: file yang berisi trigger/fungsi memakai `DELIMITER`.
3. Cek tabel `sys_migration` → tab Browse: nama file harus muncul.
4. Commit file migrasi dengan pesan berawalan kode modul, contoh `M01: database inti & master`.
