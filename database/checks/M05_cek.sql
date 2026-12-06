-- =============================================================
-- ELP Replanting · Cek otomatis M05 (DS-03 Kebutuhan kecambah)
-- Cara pakai di phpMyAdmin:
--   1. Klik database elp_replanting di panel kiri
--   2. Tab SQL > tempel SELURUH isi file ini > klik Go
--   3. Muncul SATU tabel hasil, 20 baris. Kolom "hasil" harus OK semua.
-- File ini hanya membaca data, aman dijalankan kapan saja.
--   A1-A8 : tabel, trigger, CHECK, prosedur, view, menu, migrasi, parameter
--   B1-B5 : seed contoh (angka harapan dari rumus PRD, dihitung di luar database)
--   C1-C3 : hak akses DS03 per peran (matriks bawaan M02)
--   D1-D4 : aturan yang harus SELALU benar
-- Catatan: baris B membandingkan dengan SEED CONTOH dan nilai parameter awal.
-- Setelah ada hitungan sungguhan atau parameter diubah, baris B boleh GAGAL.
-- =============================================================

USE elp_replanting;

SELECT cek, keterangan, nilai, harapan,
       IF(nilai = harapan, 'OK', 'GAGAL') AS hasil
FROM (
  -- ---------------- A. Objek database ----------------
  SELECT 'A1' AS cek,
         CONVERT('Tabel ds03_kebutuhan, _blok, _log (InnoDB)' USING utf8mb4) AS keterangan,
         CONVERT((SELECT COUNT(*) FROM information_schema.TABLES
                  WHERE TABLE_SCHEMA = DATABASE() AND ENGINE = 'InnoDB'
                    AND TABLE_NAME IN ('ds03_kebutuhan','ds03_kebutuhan_blok','ds03_kebutuhan_log')) USING utf8mb4) AS nilai,
         CONVERT('3' USING utf8mb4) AS harapan
  UNION ALL
  SELECT 'A2', 'Trigger penjaga (kepala 3, blok 3, log 2)',
         CONVERT((SELECT COUNT(*) FROM information_schema.TRIGGERS
                  WHERE TRIGGER_SCHEMA = DATABASE()
                    AND EVENT_OBJECT_TABLE IN ('ds03_kebutuhan','ds03_kebutuhan_blok','ds03_kebutuhan_log')) USING utf8mb4), '8'
  UNION ALL
  SELECT 'A3', 'CHECK penjaga (pembuat <> penyetuju, penyesuaian beralasan, urutan tanggal, dll.)',
         CONVERT((SELECT COUNT(*) FROM information_schema.TABLE_CONSTRAINTS
                  WHERE CONSTRAINT_SCHEMA = DATABASE() AND CONSTRAINT_TYPE = 'CHECK'
                    AND TABLE_NAME IN ('ds03_kebutuhan','ds03_kebutuhan_blok','ds03_kebutuhan_log')) USING utf8mb4), '11'
  UNION ALL
  SELECT 'A4', 'Prosedur rumus sp_ds03_hitung',
         CONVERT((SELECT COUNT(*) FROM information_schema.ROUTINES
                  WHERE ROUTINE_SCHEMA = DATABASE() AND ROUTINE_TYPE = 'PROCEDURE' AND ROUTINE_NAME = 'sp_ds03_hitung') USING utf8mb4), '1'
  UNION ALL
  SELECT 'A5', 'View v_ds03_kebutuhan, v_ds03_baris, v_ds03_berlaku',
         CONVERT((SELECT COUNT(*) FROM information_schema.VIEWS
                  WHERE TABLE_SCHEMA = DATABASE()
                    AND TABLE_NAME IN ('v_ds03_kebutuhan','v_ds03_baris','v_ds03_berlaku')) USING utf8mb4), '3'
  UNION ALL
  SELECT 'A6', 'Menu DS03 tersedia',
         CONVERT((SELECT tersedia FROM sys_menu WHERE kode = 'DS03') USING utf8mb4), '1'
  UNION ALL
  SELECT 'A7', 'Migrasi 0501 tercatat di sys_migration',
         CONVERT((SELECT COUNT(*) FROM sys_migration WHERE file_name = '0501_ds03_kebutuhan_kecambah.sql') USING utf8mb4), '1'
  UNION ALL
  SELECT 'A8', '7 parameter rumus kecambah punya nilai global disetujui',
         CONVERT((SELECT COUNT(*) FROM v_parameter_berlaku
                  WHERE cakupan = 'GLOBAL'
                    AND kode IN ('SPH_STANDAR_MINERAL','SPH_STANDAR_GAMBUT','PCT_CADANGAN_SISIP','PCT_AFKIR_PN',
                                 'PCT_AFKIR_MN','UMUR_BIBIT_SIAP_TANAM','LEAD_TIME_PO_KECAMBAH')) USING utf8mb4), '7'

  -- ---------------- B. Seed contoh ----------------
  UNION ALL
  SELECT 'B1', 'Kebutuhan contoh: DISETUJUI / DIAJUKAN',
         CONVERT(CONCAT(
           (SELECT COUNT(*) FROM ds03_kebutuhan WHERE catatan LIKE 'CONTOH:%' AND status = 'DISETUJUI'), ' / ',
           (SELECT COUNT(*) FROM ds03_kebutuhan WHERE catatan LIKE 'CONTOH:%' AND status = 'DIAJUKAN')) USING utf8mb4),
         '1 / 1'
  UNION ALL
  SELECT 'B2', 'Berlaku 2026 KBN01: blok / pokok / bibit siap / kecambah',
         CONVERT((SELECT CONCAT(COUNT(*), ' / ', SUM(pokok_tanam), ' / ', SUM(bibit_siap_tanam), ' / ', SUM(kecambah_final))
                  FROM v_ds03_berlaku WHERE tahun_rp = 2026 AND kebun_kode = 'KBN01') USING utf8mb4),
         '3 / 14484 / 15210 / 19882'
  UNION ALL
  SELECT 'B3', '2026 KBN02 diajukan: kecambah hitung / penyesuaian / final',
         CONVERT((SELECT CONCAT(kecambah_hitung, ' / ', penyesuaian, ' / ', kecambah_final)
                  FROM v_ds03_kebutuhan WHERE tahun_rp = 2026 AND kebun_kode = 'KBN02' AND status = 'DIAJUKAN') USING utf8mb4),
         '24250 / -300 / 23950'
  UNION ALL
  SELECT 'B4', 'Blok gambut B05 memakai SPH gambut: SPH / kecambah',
         CONVERT((SELECT CONCAT(ROUND(sph_standar), ' / ', kecambah_final)
                  FROM v_ds03_berlaku WHERE kode_lengkap = 'KBN01-AFD02-B05') USING utf8mb4),
         '160 / 7830'
  UNION ALL
  SELECT 'B5', '2026 KBN01: semai paling awal / PO paling lambat',
         CONVERT((SELECT CONCAT(semai_awal, ' / ', po_awal)
                  FROM v_ds03_kebutuhan WHERE tahun_rp = 2026 AND kebun_kode = 'KBN01' AND status = 'DISETUJUI') USING utf8mb4),
         '2025-07-01 / 2025-05-17'

  -- ---------------- C. Hak akses DS03 ----------------
  UNION ALL
  SELECT 'C1', 'Peran yang bisa melihat DS03',
         CONVERT((SELECT GROUP_CONCAT(r.kode ORDER BY r.id)
                    FROM sys_role_menu rm JOIN sys_role r ON r.id = rm.role_id JOIN sys_menu m ON m.id = rm.menu_id
                   WHERE m.kode = 'DS03' AND rm.lihat = 1) USING utf8mb4),
         'ADMIN,MGMT,PLANNER,AGRONOMI,BIBIT,PROC'
  UNION ALL
  SELECT 'C2', 'Peran yang bisa membuat hitungan (hak I)',
         CONVERT((SELECT GROUP_CONCAT(r.kode ORDER BY r.id)
                    FROM sys_role_menu rm JOIN sys_role r ON r.id = rm.role_id JOIN sys_menu m ON m.id = rm.menu_id
                   WHERE m.kode = 'DS03' AND rm.input = 1) USING utf8mb4),
         'ADMIN,BIBIT'
  UNION ALL
  SELECT 'C3', 'Peran yang bisa menyetujui (hak S)',
         CONVERT((SELECT GROUP_CONCAT(r.kode ORDER BY r.id)
                    FROM sys_role_menu rm JOIN sys_role r ON r.id = rm.role_id JOIN sys_menu m ON m.id = rm.menu_id
                   WHERE m.kode = 'DS03' AND rm.setuju = 1) USING utf8mb4),
         'ADMIN,MGMT,AGRONOMI'

  -- ---------------- D. Aturan yang selalu berlaku ----------------
  UNION ALL
  SELECT 'D1', 'Tahun+kebun dengan > 1 kebutuhan DISETUJUI (harus 0)',
         CONVERT((SELECT COUNT(*) FROM (SELECT tahun_rp, kebun_id FROM ds03_kebutuhan WHERE status = 'DISETUJUI'
                                        GROUP BY tahun_rp, kebun_id HAVING COUNT(*) > 1) x) USING utf8mb4), '0'
  UNION ALL
  SELECT 'D2', 'Kebutuhan disetujui oleh pengajunya sendiri (harus 0)',
         CONVERT((SELECT COUNT(*) FROM ds03_kebutuhan
                  WHERE status IN ('DISETUJUI','DIGANTI') AND diputuskan_oleh = diajukan_oleh) USING utf8mb4), '0'
  UNION ALL
  SELECT 'D3', 'Kebutuhan diajukan / disetujui tanpa blok (harus 0)',
         CONVERT((SELECT COUNT(*) FROM v_ds03_kebutuhan
                  WHERE status IN ('DIAJUKAN','DISETUJUI') AND jumlah_blok = 0) USING utf8mb4), '0'
  UNION ALL
  SELECT 'D4', 'Kebutuhan tanpa jejak BUAT (harus 0)',
         CONVERT((SELECT COUNT(*) FROM ds03_kebutuhan k
                  WHERE NOT EXISTS (SELECT 1 FROM ds03_kebutuhan_log l WHERE l.kebutuhan_id = k.id AND l.aksi = 'BUAT')) USING utf8mb4), '0'
) hasil_cek
ORDER BY cek;
