-- =============================================================
-- ELP Replanting · Cek otomatis M03 (DS-01 Kondisi tanah)
-- Cara pakai di phpMyAdmin:
--   1. Klik database elp_replanting di panel kiri
--   2. Tab SQL > tempel SELURUH isi file ini > klik Go
--   3. Muncul SATU tabel hasil, 14 baris. Kolom "hasil" harus OK semua.
-- File ini hanya membaca data, aman dijalankan kapan saja.
--   A1-A7 : tabel, trigger, view, parameter, menu, migrasi M03
--   B1-B4 : seed contoh (berlaku sebelum ada input sungguhan)
--   C1-C3 : hak akses DS01 per peran (matriks bawaan M02)
-- Catatan: baris B sengaja membandingkan dengan SEED CONTOH.
-- Setelah ada input analisa sungguhan, baris B boleh GAGAL.
-- =============================================================

USE elp_replanting;

SELECT cek, keterangan, nilai, harapan,
       IF(nilai = harapan, 'OK', 'GAGAL') AS hasil
FROM (
  -- ---------------- A. Objek database ----------------
  SELECT 'A1' AS cek,
         CONVERT('Tabel ds01_analisa_tanah (InnoDB)' USING utf8mb4) AS keterangan,
         CONVERT((SELECT COUNT(*) FROM information_schema.TABLES
                  WHERE TABLE_SCHEMA = DATABASE() AND ENGINE = 'InnoDB'
                    AND TABLE_NAME = 'ds01_analisa_tanah') USING utf8mb4) AS nilai,
         CONVERT('1' USING utf8mb4) AS harapan
  UNION ALL
  SELECT 'A2', 'Trigger penjaga (bi/bu/bd)',
         CONVERT((SELECT COUNT(*) FROM information_schema.TRIGGERS
                  WHERE TRIGGER_SCHEMA = DATABASE() AND EVENT_OBJECT_TABLE = 'ds01_analisa_tanah') USING utf8mb4), '3'
  UNION ALL
  SELECT 'A3', 'CHECK penjaga data (pH, tekstur, batal wajib alasan, dll.)',
         CONVERT((SELECT COUNT(*) FROM information_schema.TABLE_CONSTRAINTS
                  WHERE CONSTRAINT_SCHEMA = DATABASE() AND TABLE_NAME = 'ds01_analisa_tanah'
                    AND CONSTRAINT_TYPE = 'CHECK') USING utf8mb4), '14'
  UNION ALL
  SELECT 'A4', 'View v_ds01_tanah: 1 baris per blok aktif',
         CONVERT(CONCAT((SELECT COUNT(*) FROM v_ds01_tanah), ' = ',
                        (SELECT COUNT(*) FROM v_blok_lengkap WHERE aktif = 1)) USING utf8mb4),
         CONVERT(CONCAT((SELECT COUNT(*) FROM v_blok_lengkap WHERE aktif = 1), ' = ',
                        (SELECT COUNT(*) FROM v_blok_lengkap WHERE aktif = 1)) USING utf8mb4)
  UNION ALL
  SELECT 'A5', 'Parameter tanah: umur maks / pH min / pH maks',
         CONVERT(CONCAT(
           ROUND(fn_param('UMUR_MAKS_ANALISA_TANAH', NULL, CURDATE()), 1), ' / ',
           ROUND(fn_param('PH_TANAH_MIN', NULL, CURDATE()), 1), ' / ',
           ROUND(fn_param('PH_TANAH_MAKS', NULL, CURDATE()), 1)) USING utf8mb4),
         '3.0 / 4.0 / 6.5'
  UNION ALL
  SELECT 'A6', 'Menu DS01 tersedia',
         CONVERT((SELECT tersedia FROM sys_menu WHERE kode = 'DS01') USING utf8mb4), '1'
  UNION ALL
  SELECT 'A7', 'Migrasi 0301 tercatat di sys_migration',
         CONVERT((SELECT COUNT(*) FROM sys_migration WHERE file_name = '0301_ds01_tanah.sql') USING utf8mb4), '1'

  -- ---------------- B. Seed contoh ----------------
  UNION ALL
  SELECT 'B1', 'Analisa contoh: AKTIF / BATAL',
         CONVERT(CONCAT(
           (SELECT COUNT(*) FROM ds01_analisa_tanah WHERE no_laporan LIKE 'CONTOH-%' AND status = 'AKTIF'), ' / ',
           (SELECT COUNT(*) FROM ds01_analisa_tanah WHERE no_laporan LIKE 'CONTOH-%' AND status = 'BATAL')) USING utf8mb4),
         '16 / 1'
  UNION ALL
  SELECT 'B2', 'Status data: TERKINI / KEDALUWARSA / BELUM',
         CONVERT(CONCAT(
           (SELECT COUNT(*) FROM v_ds01_tanah WHERE status_data = 'TERKINI'), ' / ',
           (SELECT COUNT(*) FROM v_ds01_tanah WHERE status_data = 'KEDALUWARSA'), ' / ',
           (SELECT COUNT(*) FROM v_ds01_tanah WHERE status_data = 'BELUM')) USING utf8mb4),
         '12 / 4 / 8'
  UNION ALL
  SELECT 'B3', 'pH: RENDAH / NORMAL / TINGGI',
         CONVERT(CONCAT(
           (SELECT COUNT(*) FROM v_ds01_tanah WHERE ph_status = 'RENDAH'), ' / ',
           (SELECT COUNT(*) FROM v_ds01_tanah WHERE ph_status = 'NORMAL'), ' / ',
           (SELECT COUNT(*) FROM v_ds01_tanah WHERE ph_status = 'TINGGI')) USING utf8mb4),
         '2 / 13 / 1'
  UNION ALL
  SELECT 'B4', 'Analisa BATAL tidak dipakai (A03 memakai pH 4.9)',
         CONVERT((SELECT ph_h2o FROM v_ds01_tanah WHERE kode_lengkap = 'KBN01-AFD01-A03') USING utf8mb4), '4.9'

  -- ---------------- C. Hak akses DS01 ----------------
  UNION ALL
  SELECT 'C1', 'Peran yang bisa melihat DS01',
         CONVERT((SELECT GROUP_CONCAT(r.kode ORDER BY r.id)
                    FROM sys_role_menu rm JOIN sys_role r ON r.id = rm.role_id JOIN sys_menu m ON m.id = rm.menu_id
                   WHERE m.kode = 'DS01' AND rm.lihat = 1) USING utf8mb4),
         'ADMIN,MGMT,PLANNER,AGRONOMI'
  UNION ALL
  SELECT 'C2', 'Peran yang bisa input analisa (hak I)',
         CONVERT((SELECT GROUP_CONCAT(r.kode ORDER BY r.id)
                    FROM sys_role_menu rm JOIN sys_role r ON r.id = rm.role_id JOIN sys_menu m ON m.id = rm.menu_id
                   WHERE m.kode = 'DS01' AND rm.input = 1) USING utf8mb4),
         'ADMIN,AGRONOMI'
  UNION ALL
  SELECT 'C3', 'kebun.demo TIDAK bisa melihat DS01',
         CONVERT((SELECT COUNT(*) FROM v_akses_user v JOIN sys_user u ON u.id = v.user_id
                   WHERE u.username = 'kebun.demo' AND v.menu_kode = 'DS01' AND v.lihat = 1) USING utf8mb4), '0'
) hasil_cek;
