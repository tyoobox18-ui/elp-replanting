# Migrasi database

Setiap perubahan tabel dibuat sebagai file baru, tidak mengedit tabel langsung di HeidiSQL.

## Aturan nama file

`NNN_modul_keterangan.sql`, contoh:

- `002_M01_mst_blok.sql`
- `003_M01_mst_parameter.sql`
- `004_M02_user_role.sql`

Nomor selalu naik, tidak pernah dipakai ulang.

## Isi wajib di akhir setiap file

```sql
INSERT IGNORE INTO sys_migration (file_name, description)
VALUES ('002_M01_mst_blok.sql', 'Tabel master blok');
```

## Cara menjalankan

1. HeidiSQL → sesi `ELP Lokal` → **File → Run SQL file...** → pilih file.
2. Cek tabel `sys_migration`: nama file harus muncul.
3. Commit file migrasi ke GitHub dengan pesan berawalan kode modul.
