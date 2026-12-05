-- =============================================================
-- ELP Replanting · Cek otomatis M02
-- Cara pakai di phpMyAdmin:
--   1. Klik database elp_replanting di panel kiri
--   2. Tab SQL > tempel SELURUH isi file ini > klik Go
--   3. Muncul SATU tabel hasil, 13 baris. Kolom "hasil" harus OK semua.
-- File ini hanya membaca data, aman dijalankan kapan saja.
--   A1-A7 : tabel, view, kolom, trigger, migrasi M02
--   B1-B3 : menu dan matriks akses bawaan
--   C1-C3 : hak efektif user demo (bukti "tiap peran hanya melihat menunya")
-- Catatan: B2, C1-C3 sengaja membandingkan dengan matriks BAWAAN.
-- Setelah admin mengubah matriks lewat aplikasi, baris itu boleh GAGAL.
-- =============================================================

USE elp_replanting;

SELECT cek, keterangan, nilai, harapan,
       IF(nilai = harapan, 'OK', 'GAGAL') AS hasil
FROM (
  -- ---------------- A. Objek database ----------------
  SELECT 'A1' AS cek,
         CONVERT('Tabel sys_menu, sys_role_menu, sys_audit_log (InnoDB)' USING utf8mb4) AS keterangan,
         CONVERT((SELECT COUNT(*) FROM information_schema.TABLES
                  WHERE TABLE_SCHEMA = DATABASE() AND ENGINE = 'InnoDB'
                    AND TABLE_NAME IN ('sys_menu','sys_role_menu','sys_audit_log')) USING utf8mb4) AS nilai,
         CONVERT('3' USING utf8mb4) AS harapan
  UNION ALL
  SELECT 'A2', 'View v_akses_user',
         CONVERT((SELECT COUNT(*) FROM information_schema.VIEWS
                  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'v_akses_user') USING utf8mb4), '1'
  UNION ALL
  SELECT 'A3', 'Kolom baru sys_user: terkunci_sampai, pw_diganti_at',
         CONVERT((SELECT COUNT(*) FROM information_schema.COLUMNS
                  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'sys_user'
                    AND COLUMN_NAME IN ('terkunci_sampai','pw_diganti_at')) USING utf8mb4), '2'
  UNION ALL
  SELECT 'A4', 'Trigger penjaga matriks (bi/bu/bd)',
         CONVERT((SELECT COUNT(*) FROM information_schema.TRIGGERS
                  WHERE TRIGGER_SCHEMA = DATABASE()
                    AND TRIGGER_NAME IN ('trg_role_menu_bi','trg_role_menu_bu','trg_role_menu_bd')) USING utf8mb4), '3'
  UNION ALL
  SELECT 'A5', 'Prosedur sp_validasi_role_menu',
         CONVERT((SELECT COUNT(*) FROM information_schema.ROUTINES
                  WHERE ROUTINE_SCHEMA = DATABASE() AND ROUTINE_NAME = 'sp_validasi_role_menu') USING utf8mb4), '1'
  UNION ALL
  SELECT 'A6', 'Migrasi 0201 tercatat di sys_migration',
         CONVERT((SELECT COUNT(*) FROM sys_migration WHERE file_name = '0201_sys_menu_akses.sql') USING utf8mb4), '1'
  UNION ALL
  SELECT 'A7', 'Hash password admin berformat bcrypt ($2y$)',
         CONVERT((SELECT IF(password_hash LIKE '$2y$%', 'bcrypt', 'BUKAN') FROM sys_user WHERE username = 'admin') USING utf8mb4), 'bcrypt'

  -- ---------------- B. Menu & matriks bawaan ----------------
  UNION ALL
  SELECT 'B1', 'Jumlah menu / sudah tersedia (M02)',
         CONVERT(CONCAT((SELECT COUNT(*) FROM sys_menu), ' / ',
                        (SELECT IFNULL(GROUP_CONCAT(kode ORDER BY urutan), '-') FROM sys_menu WHERE tersedia = 1 AND modul = 'M02')) USING utf8mb4),
         '15 / ADM_USER,ADM_LOG'
  UNION ALL
  SELECT 'B2', 'Jumlah menu per peran (matriks bawaan)',
         CONVERT((SELECT GROUP_CONCAT(CONCAT(kode, ' ', n) ORDER BY urutan SEPARATOR ' · ')
                  FROM (SELECT r.kode, r.urutan, COUNT(rm.menu_id) AS n
                        FROM sys_role r LEFT JOIN sys_role_menu rm ON rm.role_id = r.id
                        GROUP BY r.id, r.kode, r.urutan) t) USING utf8mb4),
         'ADMIN 15 · MGMT 12 · PLANNER 12 · AGRONOMI 10 · BIBIT 8 · PROC 7 · KEBUN 7'
  UNION ALL
  SELECT 'B3', 'Hak di luar hak_tersedia menu (harus 0)',
         CONVERT((SELECT COUNT(*) FROM sys_role_menu rm JOIN sys_menu m ON m.id = rm.menu_id
                  WHERE (rm.input  = 1 AND INSTR(m.hak_tersedia, 'I') = 0)
                     OR (rm.ubah   = 1 AND INSTR(m.hak_tersedia, 'U') = 0)
                     OR (rm.setuju = 1 AND INSTR(m.hak_tersedia, 'S') = 0)
                     OR (rm.ekspor = 1 AND INSTR(m.hak_tersedia, 'E') = 0)) USING utf8mb4), '0'

  -- ---------------- C. Hak efektif user demo ----------------
  UNION ALL
  SELECT 'C1', 'Jumlah menu terlihat per user',
         CONVERT((SELECT GROUP_CONCAT(CONCAT(username, ' ', n) ORDER BY username SEPARATOR ' · ')
                  FROM (SELECT username, COUNT(*) AS n FROM v_akses_user GROUP BY username) t) USING utf8mb4),
         'admin 15 · agronomi.demo 10 · bibit.demo 8 · kebun.demo 7 · mgmt.demo 12 · planner.demo 12 · proc.demo 7'
  UNION ALL
  SELECT 'C2', 'Menu kebun.demo (urut tampil)',
         CONVERT((SELECT GROUP_CONCAT(menu_kode ORDER BY urutan) FROM v_akses_user WHERE username = 'kebun.demo') USING utf8mb4),
         'DASHBOARD,DS02,DS06,DS07,DS08,ALERT,PANDUAN'
  UNION ALL
  SELECT 'C3', 'User non-admin yang melihat menu ADMIN (harus 0)',
         CONVERT((SELECT COUNT(*) FROM v_akses_user a
                  WHERE a.grup = 'ADMIN'
                    AND NOT EXISTS (SELECT 1 FROM sys_user_role ur JOIN sys_role r ON r.id = ur.role_id
                                    WHERE ur.user_id = a.user_id AND r.kode = 'ADMIN')) USING utf8mb4), '0'
) hasil_cek
ORDER BY cek;

-- -------------------------------------------------------------
-- E. OPSIONAL: uji penjaga data. Salin SATU perintah ke tab SQL,
--    hapus tanda "-- " di depan, klik Go. Hasil HARUS pesan error #1644.
-- -------------------------------------------------------------

-- E1. Memberi hak Setujui di menu yang tidak mengenalnya (DS01 = LIUE)
-- UPDATE sys_role_menu SET setuju = 1 WHERE role_id = (SELECT id FROM sys_role WHERE kode = 'AGRONOMI') AND menu_id = (SELECT id FROM sys_menu WHERE kode = 'DS01');

-- E2. Mencabut hak Ubah ADMIN di menu Pengguna & hak akses
-- UPDATE sys_role_menu SET ubah = 0 WHERE role_id = (SELECT id FROM sys_role WHERE kode = 'ADMIN') AND menu_id = (SELECT id FROM sys_menu WHERE kode = 'ADM_USER');

-- E3. Menghapus akses ADMIN ke menu Pengguna & hak akses
-- DELETE FROM sys_role_menu WHERE role_id = (SELECT id FROM sys_role WHERE kode = 'ADMIN') AND menu_id = (SELECT id FROM sys_menu WHERE kode = 'ADM_USER');
