-- =============================================================
-- ELP Replanting · Cek otomatis M04 (DS-02 Master plan RP)
-- Cara pakai di phpMyAdmin:
--   1. Klik database elp_replanting di panel kiri
--   2. Tab SQL > tempel SELURUH isi file ini > klik Go
--   3. Muncul SATU tabel hasil, 20 baris. Kolom "hasil" harus OK semua.
-- File ini hanya membaca data, aman dijalankan kapan saja.
--   A1-A8 : tabel, trigger, CHECK, fungsi, view, menu, migrasi, rumus kriteria
--   B1-B5 : seed contoh (berlaku sebelum ada input sungguhan)
--   C1-C3 : hak akses DS02 per peran (matriks bawaan M02)
--   D1-D4 : aturan yang harus SELALU benar, juga setelah dipakai
-- Catatan: baris B sengaja membandingkan dengan SEED CONTOH.
-- Setelah ada rencana sungguhan (atau Anda mencoba setujui/tambah blok), baris B boleh GAGAL.
-- =============================================================

USE elp_replanting;

SELECT cek, keterangan, nilai, harapan,
       IF(nilai = harapan, 'OK', 'GAGAL') AS hasil
FROM (
  -- ---------------- A. Objek database ----------------
  SELECT 'A1' AS cek,
         CONVERT('Tabel ds02_rencana, _blok, _log (InnoDB)' USING utf8mb4) AS keterangan,
         CONVERT((SELECT COUNT(*) FROM information_schema.TABLES
                  WHERE TABLE_SCHEMA = DATABASE() AND ENGINE = 'InnoDB'
                    AND TABLE_NAME IN ('ds02_rencana','ds02_rencana_blok','ds02_rencana_log')) USING utf8mb4) AS nilai,
         CONVERT('3' USING utf8mb4) AS harapan
  UNION ALL
  SELECT 'A2', 'Trigger penjaga (rencana 3, blok 3, log 2)',
         CONVERT((SELECT COUNT(*) FROM information_schema.TRIGGERS
                  WHERE TRIGGER_SCHEMA = DATABASE()
                    AND EVENT_OBJECT_TABLE IN ('ds02_rencana','ds02_rencana_blok','ds02_rencana_log')) USING utf8mb4), '8'
  UNION ALL
  SELECT 'A3', 'CHECK penjaga (status, pembuat <> penyetuju, bulan, kriteria, dll.)',
         CONVERT((SELECT COUNT(*) FROM information_schema.TABLE_CONSTRAINTS
                  WHERE CONSTRAINT_SCHEMA = DATABASE() AND CONSTRAINT_TYPE = 'CHECK'
                    AND TABLE_NAME IN ('ds02_rencana','ds02_rencana_blok','ds02_rencana_log')) USING utf8mb4), '13'
  UNION ALL
  SELECT 'A4', 'Fungsi fn_ds02_kriteria / prosedur sp_ds02_cek_baris',
         CONVERT(CONCAT(
           (SELECT COUNT(*) FROM information_schema.ROUTINES
             WHERE ROUTINE_SCHEMA = DATABASE() AND ROUTINE_TYPE = 'FUNCTION' AND ROUTINE_NAME = 'fn_ds02_kriteria'), ' / ',
           (SELECT COUNT(*) FROM information_schema.ROUTINES
             WHERE ROUTINE_SCHEMA = DATABASE() AND ROUTINE_TYPE = 'PROCEDURE' AND ROUTINE_NAME = 'sp_ds02_cek_baris')) USING utf8mb4),
         '1 / 1'
  UNION ALL
  SELECT 'A5', 'View v_ds02_rencana, v_ds02_baris, v_ds02_berlaku',
         CONVERT((SELECT COUNT(*) FROM information_schema.VIEWS
                  WHERE TABLE_SCHEMA = DATABASE()
                    AND TABLE_NAME IN ('v_ds02_rencana','v_ds02_baris','v_ds02_berlaku')) USING utf8mb4), '3'
  UNION ALL
  SELECT 'A6', 'Menu DS02 tersedia',
         CONVERT((SELECT tersedia FROM sys_menu WHERE kode = 'DS02') USING utf8mb4), '1'
  UNION ALL
  SELECT 'A7', 'Migrasi 0401 tercatat di sys_migration',
         CONVERT((SELECT COUNT(*) FROM sys_migration WHERE file_name = '0401_ds02_master_plan.sql') USING utf8mb4), '1'
  UNION ALL
  SELECT 'A8', 'Rumus kriteria 2027: A04 / A01 / D04 (umur >= 25 th, SPH < 100)',
         CONVERT(CONCAT(
           IFNULL(NULLIF(fn_ds02_kriteria((SELECT blok_id FROM v_blok_lengkap WHERE kode_lengkap = 'KBN01-AFD01-A04'), 2027), ''), '-'), ' / ',
           IFNULL(NULLIF(fn_ds02_kriteria((SELECT blok_id FROM v_blok_lengkap WHERE kode_lengkap = 'KBN01-AFD01-A01'), 2027), ''), '-'), ' / ',
           IFNULL(NULLIF(fn_ds02_kriteria((SELECT blok_id FROM v_blok_lengkap WHERE kode_lengkap = 'KBN02-AFD02-D04'), 2027), ''), '-')) USING utf8mb4),
         'UMUR,SPH / - / UMUR'

  -- ---------------- B. Seed contoh ----------------
  UNION ALL
  SELECT 'B1', 'Rencana contoh: DISETUJUI / DIAJUKAN / DRAFT',
         CONVERT(CONCAT(
           (SELECT COUNT(*) FROM ds02_rencana WHERE catatan LIKE 'CONTOH:%' AND status = 'DISETUJUI'), ' / ',
           (SELECT COUNT(*) FROM ds02_rencana WHERE catatan LIKE 'CONTOH:%' AND status = 'DIAJUKAN'), ' / ',
           (SELECT COUNT(*) FROM ds02_rencana WHERE catatan LIKE 'CONTOH:%' AND status = 'DRAFT')) USING utf8mb4),
         '2 / 1 / 1'
  UNION ALL
  SELECT 'B2', 'Berlaku 2026 (v_ds02_berlaku): blok / ha',
         CONVERT(CONCAT(
           (SELECT COUNT(*) FROM v_ds02_berlaku WHERE tahun_rp = 2026), ' / ',
           (SELECT IFNULL(SUM(luas_ha), 0) FROM v_ds02_berlaku WHERE tahun_rp = 2026)) USING utf8mb4),
         '7 / 220.59'
  UNION ALL
  SELECT 'B3', 'Menunggu persetujuan: rencana / blok / ha',
         CONVERT(CONCAT(
           (SELECT COUNT(*) FROM v_ds02_rencana WHERE status = 'DIAJUKAN'), ' / ',
           (SELECT IFNULL(SUM(jumlah_blok), 0) FROM v_ds02_rencana WHERE status = 'DIAJUKAN'), ' / ',
           (SELECT IFNULL(SUM(luas_ha), 0) FROM v_ds02_rencana WHERE status = 'DIAJUKAN')) USING utf8mb4),
         '1 / 4 / 138.20'
  UNION ALL
  SELECT 'B4', 'Kandidat 2027 yang belum masuk rencana mana pun',
         CONVERT((SELECT IFNULL(GROUP_CONCAT(b.kode_lengkap ORDER BY b.kode_lengkap), '-')
                  FROM v_blok_lengkap b
                  WHERE b.aktif = 1 AND b.status IN ('TM','RENCANA_RP')
                    AND CHAR_LENGTH(fn_ds02_kriteria(b.blok_id, 2027)) > 0
                    AND NOT EXISTS (SELECT 1 FROM ds02_rencana_blok rb JOIN ds02_rencana r ON r.id = rb.rencana_id
                                    WHERE rb.blok_id = b.blok_id AND r.status IN ('DRAFT','DIAJUKAN','DISETUJUI'))) USING utf8mb4),
         'KBN02-AFD02-D04'
  UNION ALL
  SELECT 'B5', 'Blok contoh yang data tanahnya belum terkini (saat disimpan)',
         CONVERT((SELECT COUNT(*) FROM ds02_rencana_blok rb JOIN ds02_rencana r ON r.id = rb.rencana_id
                  WHERE r.catatan LIKE 'CONTOH:%' AND rb.status_tanah <> 'TERKINI') USING utf8mb4), '5'

  -- ---------------- C. Hak akses DS02 ----------------
  UNION ALL
  SELECT 'C1', 'Peran yang bisa melihat DS02',
         CONVERT((SELECT GROUP_CONCAT(r.kode ORDER BY r.id)
                    FROM sys_role_menu rm JOIN sys_role r ON r.id = rm.role_id JOIN sys_menu m ON m.id = rm.menu_id
                   WHERE m.kode = 'DS02' AND rm.lihat = 1) USING utf8mb4),
         'ADMIN,MGMT,PLANNER,AGRONOMI,BIBIT,KEBUN'
  UNION ALL
  SELECT 'C2', 'Peran yang bisa menyusun rencana (hak I)',
         CONVERT((SELECT GROUP_CONCAT(r.kode ORDER BY r.id)
                    FROM sys_role_menu rm JOIN sys_role r ON r.id = rm.role_id JOIN sys_menu m ON m.id = rm.menu_id
                   WHERE m.kode = 'DS02' AND rm.input = 1) USING utf8mb4),
         'ADMIN,PLANNER'
  UNION ALL
  SELECT 'C3', 'Peran yang bisa menyetujui (hak S)',
         CONVERT((SELECT GROUP_CONCAT(r.kode ORDER BY r.id)
                    FROM sys_role_menu rm JOIN sys_role r ON r.id = rm.role_id JOIN sys_menu m ON m.id = rm.menu_id
                   WHERE m.kode = 'DS02' AND rm.setuju = 1) USING utf8mb4),
         'ADMIN,MGMT'

  -- ---------------- D. Aturan yang selalu berlaku ----------------
  UNION ALL
  SELECT 'D1', 'Tahun+kebun dengan > 1 rencana DISETUJUI (harus 0)',
         CONVERT((SELECT COUNT(*) FROM (SELECT tahun_rp, kebun_id FROM ds02_rencana WHERE status = 'DISETUJUI'
                                        GROUP BY tahun_rp, kebun_id HAVING COUNT(*) > 1) x) USING utf8mb4), '0'
  UNION ALL
  SELECT 'D2', 'Rencana disetujui oleh pengajunya sendiri (harus 0)',
         CONVERT((SELECT COUNT(*) FROM ds02_rencana
                  WHERE status IN ('DISETUJUI','DIGANTI') AND diputuskan_oleh = diajukan_oleh) USING utf8mb4), '0'
  UNION ALL
  SELECT 'D3', 'Blok yang ada di rencana aktif > 1 tahun (harus 0)',
         CONVERT((SELECT COUNT(*) FROM (SELECT rb.blok_id FROM ds02_rencana_blok rb JOIN ds02_rencana r ON r.id = rb.rencana_id
                                        WHERE r.status IN ('DRAFT','DIAJUKAN','DISETUJUI')
                                        GROUP BY rb.blok_id HAVING COUNT(DISTINCT r.tahun_rp) > 1) x) USING utf8mb4), '0'
  UNION ALL
  SELECT 'D4', 'Rencana tanpa jejak BUAT (harus 0)',
         CONVERT((SELECT COUNT(*) FROM ds02_rencana r
                  WHERE NOT EXISTS (SELECT 1 FROM ds02_rencana_log l WHERE l.rencana_id = r.id AND l.aksi IN ('BUAT','REVISI'))) USING utf8mb4), '0'
) hasil_cek
ORDER BY cek;
