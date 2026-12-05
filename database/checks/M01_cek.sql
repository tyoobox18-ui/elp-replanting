-- =============================================================
-- ELP Replanting · Cek otomatis M01
-- Cara pakai di phpMyAdmin:
--   1. Klik database elp_replanting di panel kiri
--   2. Tab SQL > tempel SELURUH isi file ini > klik Go
--   3. Muncul SATU tabel hasil, 18 baris. Kolom "hasil" harus OK semua.
-- File ini hanya membaca data, aman dijalankan kapan saja.
--   A1-A10 : 10 tabel M01 ada dan memakai InnoDB
--   B1-B7  : view, fungsi, trigger, migrasi tercatat, data seed
--   C1     : uji fn_param dengan contoh rumus M05 (harapan 196.27)
--            143 x (1 + 5%) / ((1 - 10%) x (1 - 15%))
-- =============================================================

USE elp_replanting;

SELECT cek, keterangan, nilai, harapan,
       IF(nilai = harapan, 'OK', 'GAGAL') AS hasil
FROM (
  -- ---------------- A. Tabel ----------------
  SELECT CONCAT('A', LPAD(t.no, 2, '0')) AS cek,
         CONVERT(CONCAT('Tabel ', t.nama) USING utf8mb4) AS keterangan,
         CONVERT(IFNULL(it.ENGINE, 'TIDAK ADA') USING utf8mb4) AS nilai,
         CONVERT('InnoDB' USING utf8mb4) AS harapan
  FROM (
              SELECT 1 AS no, 'sys_role' AS nama
    UNION ALL SELECT 2,  'sys_user'
    UNION ALL SELECT 3,  'sys_user_role'
    UNION ALL SELECT 4,  'sys_user_kebun'
    UNION ALL SELECT 5,  'mst_kebun'
    UNION ALL SELECT 6,  'mst_afdeling'
    UNION ALL SELECT 7,  'mst_stasiun_iot'
    UNION ALL SELECT 8,  'mst_blok'
    UNION ALL SELECT 9,  'mst_parameter'
    UNION ALL SELECT 10, 'mst_parameter_nilai'
  ) t
  LEFT JOIN information_schema.TABLES it
         ON it.TABLE_SCHEMA = DATABASE()
        AND it.TABLE_NAME   = t.nama
        AND it.TABLE_TYPE   = 'BASE TABLE'

  -- ---------------- B. Objek & data ----------------
  UNION ALL
  SELECT 'B1', 'Jumlah peran aktif',
         CONVERT((SELECT COUNT(*) FROM sys_role WHERE aktif = 1) USING utf8mb4), '7'
  UNION ALL
  SELECT 'B2', 'Parameter aktif (milik M01)',
         CONVERT((SELECT COUNT(*) FROM mst_parameter WHERE aktif = 1 AND dipakai_di NOT LIKE 'M03%') USING utf8mb4), '16'
  UNION ALL
  SELECT 'B3', 'Parameter M01 dengan nilai global DISETUJUI',
         CONVERT((SELECT COUNT(DISTINCT parameter_id) FROM mst_parameter_nilai
                  WHERE kebun_id IS NULL AND status = 'DISETUJUI' AND parameter_id IN (SELECT id FROM mst_parameter WHERE dipakai_di NOT LIKE 'M03%')) USING utf8mb4), '16'
  UNION ALL
  SELECT 'B4', 'View / fungsi / prosedur / trigger',
         CONVERT(CONCAT(
           (SELECT COUNT(*) FROM information_schema.VIEWS
             WHERE TABLE_SCHEMA = DATABASE()
               AND TABLE_NAME IN ('v_blok_lengkap','v_parameter_berlaku')), ' / ',
           (SELECT COUNT(*) FROM information_schema.ROUTINES
             WHERE ROUTINE_SCHEMA = DATABASE() AND ROUTINE_TYPE = 'FUNCTION'
               AND ROUTINE_NAME = 'fn_param'), ' / ',
           (SELECT COUNT(*) FROM information_schema.ROUTINES
             WHERE ROUTINE_SCHEMA = DATABASE() AND ROUTINE_TYPE = 'PROCEDURE'
               AND ROUTINE_NAME = 'sp_validasi_param_nilai'), ' / ',
           (SELECT COUNT(*) FROM information_schema.TRIGGERS
             WHERE TRIGGER_SCHEMA = DATABASE()
               AND TRIGGER_NAME IN ('trg_stasiun_bi','trg_stasiun_bu','trg_blok_bi','trg_blok_bu',
                                    'trg_param_nilai_bi','trg_param_nilai_bu','trg_param_nilai_bd'))
         ) USING utf8mb4), '2 / 1 / 1 / 7'
  UNION ALL
  SELECT 'B5', 'Migrasi M01 tercatat di sys_migration',
         CONVERT((SELECT COUNT(*) FROM sys_migration
                  WHERE file_name IN ('0101_sys_user_role.sql','0102_mst_kebun_afdeling.sql',
                                      '0103_mst_stasiun_iot.sql','0104_mst_blok.sql',
                                      '0105_mst_parameter.sql')) USING utf8mb4), '5'
  UNION ALL
  SELECT 'B6', 'Seed: blok / total ha / TM-RENCANA-PROSES / gambut',
         CONVERT(CONCAT(
           (SELECT COUNT(*) FROM mst_blok), ' / ',
           (SELECT IFNULL(SUM(luas_ha), 0) FROM mst_blok), ' / ',
           (SELECT COUNT(*) FROM mst_blok WHERE status = 'TM'), '-',
           (SELECT COUNT(*) FROM mst_blok WHERE status = 'RENCANA_RP'), '-',
           (SELECT COUNT(*) FROM mst_blok WHERE status = 'PROSES_RP'), ' / ',
           (SELECT COUNT(*) FROM mst_blok WHERE jenis_tanah = 'GAMBUT')
         ) USING utf8mb4), '24 / 770.14 / 9-8-7 / 3'
  UNION ALL
  SELECT 'B7', 'Seed: user / user tanpa peran / cakupan kebun.demo',
         CONVERT(CONCAT(
           (SELECT COUNT(*) FROM sys_user), ' / ',
           (SELECT COUNT(*) FROM sys_user u
             WHERE NOT EXISTS (SELECT 1 FROM sys_user_role ur WHERE ur.user_id = u.id)), ' / ',
           (SELECT IFNULL(GROUP_CONCAT(k.kode ORDER BY k.kode), '-')
              FROM sys_user_kebun uk
              JOIN sys_user u  ON u.id = uk.user_id
              JOIN mst_kebun k ON k.id = uk.kebun_id
             WHERE u.username = 'kebun.demo')
         ) USING utf8mb4), '7 / 0 / KBN01'

  -- ---------------- C. Rumus contoh M05 ----------------
  UNION ALL
  SELECT 'C1', 'fn_param: kecambah per ha (SPH x sisip / afkir PN x MN)',
         CONVERT(IFNULL(ROUND(
             fn_param('SPH_STANDAR_MINERAL', NULL, NULL)
           * (1 + fn_param('PCT_CADANGAN_SISIP', NULL, NULL) / 100)
           / ((1 - fn_param('PCT_AFKIR_PN', NULL, NULL) / 100)
            * (1 - fn_param('PCT_AFKIR_MN', NULL, NULL) / 100))
         , 2), 'KOSONG') USING utf8mb4), '196.27'
) hasil_cek
ORDER BY cek;

-- -------------------------------------------------------------
-- D. Melihat data (opsional, tidak perlu dijalankan dari file ini)
--    Panel kiri phpMyAdmin > elp_replanting > Views >
--      v_blok_lengkap       : 24 blok lengkap dengan umur
--      v_parameter_berlaku  : 16 parameter yang berlaku hari ini
-- -------------------------------------------------------------

-- -------------------------------------------------------------
-- E. OPSIONAL: uji penjaga data. Salin SATU perintah ke tab SQL phpMyAdmin,
--    hapus tanda "-- " di depan, klik Go. Hasil HARUS pesan error merah.
-- -------------------------------------------------------------

-- E1. Luas blok negatif -> ditolak CHECK ck_mst_blok_luas
-- INSERT INTO mst_blok (afdeling_id, kode, luas_ha, tahun_tanam) VALUES ((SELECT MIN(id) FROM mst_afdeling), 'UJI01', -5, 2010);

-- E2. Mengubah nilai yang sudah DISETUJUI -> ditolak trigger, harus buat versi baru
-- UPDATE mst_parameter_nilai SET nilai = 150 WHERE status = 'DISETUJUI' AND kebun_id IS NULL AND parameter_id = (SELECT id FROM mst_parameter WHERE kode = 'SPH_STANDAR_MINERAL');

-- E3. Nilai per kebun untuk parameter yang tidak boleh per kebun -> ditolak trigger
-- INSERT INTO mst_parameter_nilai (parameter_id, kebun_id, nilai, berlaku_mulai, status, dibuat_oleh) VALUES ((SELECT id FROM mst_parameter WHERE kode = 'LEAD_TIME_PO_KECAMBAH'), (SELECT id FROM mst_kebun WHERE kode = 'KBN01'), 30, CURDATE(), 'DRAFT', (SELECT id FROM sys_user WHERE username = 'admin'));
