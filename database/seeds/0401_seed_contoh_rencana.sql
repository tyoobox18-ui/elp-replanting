-- =============================================================
-- ELP Replanting · Seed 0401 · M04
-- DATA CONTOH FIKTIF master plan replanting untuk uji lokal. JANGAN di produksi.
--   2026 KBN01 v1 DISETUJUI : A05, A06, B05            (3 blok,  97,05 ha)
--   2026 KBN02 v1 DISETUJUI : C05, C06, D05, D06       (4 blok, 123,54 ha)
--   2027 KBN01 v1 DIAJUKAN  : A03, A04, B03, B04       (4 blok, 138,20 ha) -> coba setujui sebagai mgmt.demo
--   2027 KBN02 v1 DRAFT     : C03, C04, D03            (3 blok,  98,30 ha) -> coba tambah D04 sebagai planner.demo
-- Dibuat & diajukan oleh planner.demo, disetujui oleh mgmt.demo.
-- Status blok di mst_blok TIDAK diubah oleh seed ini.
-- Butuh: migrasi 0401 + seed 0101 + seed 0301.
-- Aman dijalankan ulang: rencana yang sudah ada tidak ditambah / diubah lagi.
-- =============================================================

SET NAMES utf8mb4;
USE elp_replanting;

SET @planner = (SELECT id FROM sys_user WHERE username = 'planner.demo');
SET @mgmt    = (SELECT id FROM sys_user WHERE username = 'mgmt.demo');

-- -------------------------------------------------------------
-- 1. Kepala rencana (DRAFT dulu, status dinaikkan di langkah 3)
-- -------------------------------------------------------------
INSERT INTO ds02_rencana (tahun_rp, kebun_id, versi, status, catatan, dibuat_oleh)
SELECT x.tahun, k.id, 1, 'DRAFT', x.catatan, @planner
FROM (
            SELECT 2026 AS tahun, 'KBN01' AS kebun, 'CONTOH: blok tua SPH rendah Afd I-II, lanjutan program 2025' AS catatan
  UNION ALL SELECT 2026, 'KBN02', 'CONTOH: blok tahun tanam 1996-1997'
  UNION ALL SELECT 2027, 'KBN01', 'CONTOH: semua blok umur >= 25 tahun di KBN01'
  UNION ALL SELECT 2027, 'KBN02', 'CONTOH: draf awal, D04 belum dimasukkan'
) x
JOIN mst_kebun k ON k.kode = x.kebun
WHERE NOT EXISTS (SELECT 1 FROM ds02_rencana r WHERE r.tahun_rp = x.tahun AND r.kebun_id = k.id);

-- -------------------------------------------------------------
-- 2. Blok di dalam rencana (hanya selama rencana contoh masih DRAFT)
--    Salinan luas / umur / SPH / kriteria / tanah diambil dari data sekarang.
-- -------------------------------------------------------------
INSERT INTO ds02_rencana_blok
  (rencana_id, blok_id, target_tumbang, target_tanam,
   luas_ha, tahun_tanam, sph_aktual, kriteria, status_tanah, kelas_kesesuaian, dibuat_oleh)
SELECT r.id, b.blok_id, x.tumbang, x.tanam,
       b.luas_ha, b.tahun_tanam, b.sph_aktual, fn_ds02_kriteria(b.blok_id, r.tahun_rp),
       t.status_data, t.kelas_kesesuaian, @planner
FROM (
            SELECT 2026 AS tahun, 'KBN01-AFD01-A05' AS blok, DATE '2026-03-01' AS tumbang, DATE '2026-07-01' AS tanam
  UNION ALL SELECT 2026, 'KBN01-AFD01-A06', DATE '2026-04-01', DATE '2026-08-01'
  UNION ALL SELECT 2026, 'KBN01-AFD02-B05', DATE '2026-05-01', DATE '2026-10-01'
  UNION ALL SELECT 2026, 'KBN02-AFD01-C05', DATE '2026-02-01', DATE '2026-06-01'
  UNION ALL SELECT 2026, 'KBN02-AFD01-C06', DATE '2026-03-01', DATE '2026-07-01'
  UNION ALL SELECT 2026, 'KBN02-AFD02-D05', DATE '2026-06-01', DATE '2026-10-01'
  UNION ALL SELECT 2026, 'KBN02-AFD02-D06', DATE '2026-07-01', DATE '2026-11-01'
  UNION ALL SELECT 2027, 'KBN01-AFD01-A03', DATE '2027-02-01', DATE '2027-06-01'
  UNION ALL SELECT 2027, 'KBN01-AFD01-A04', DATE '2027-03-01', DATE '2027-07-01'
  UNION ALL SELECT 2027, 'KBN01-AFD02-B03', DATE '2027-06-01', DATE '2027-10-01'
  UNION ALL SELECT 2027, 'KBN01-AFD02-B04', DATE '2027-07-01', DATE '2027-12-01'
  UNION ALL SELECT 2027, 'KBN02-AFD01-C03', DATE '2027-04-01', DATE '2027-08-01'
  UNION ALL SELECT 2027, 'KBN02-AFD01-C04', DATE '2027-05-01', DATE '2027-09-01'
  UNION ALL SELECT 2027, 'KBN02-AFD02-D03', DATE '2027-08-01', DATE '2027-12-01'
) x
JOIN v_blok_lengkap b ON b.kode_lengkap = x.blok
JOIN v_ds01_tanah t   ON t.blok_id = b.blok_id
JOIN ds02_rencana r   ON r.tahun_rp = x.tahun AND r.kebun_id = b.kebun_id
                     AND r.catatan LIKE 'CONTOH:%' AND r.status = 'DRAFT'
WHERE NOT EXISTS (SELECT 1 FROM ds02_rencana_blok rb WHERE rb.rencana_id = r.id AND rb.blok_id = b.blok_id);

-- -------------------------------------------------------------
-- 3. Naikkan status lewat alur yang sama dengan aplikasi
--    (trigger ikut memeriksa: ada blok, pembuat <> penyetuju)
-- -------------------------------------------------------------
-- Ajukan: semua contoh kecuali 2027 KBN02 (dibiarkan DRAFT)
UPDATE ds02_rencana r
JOIN mst_kebun k ON k.id = r.kebun_id
SET r.status = 'DIAJUKAN', r.diajukan_oleh = @planner
WHERE r.catatan LIKE 'CONTOH:%' AND r.status = 'DRAFT'
  AND NOT (r.tahun_rp = 2027 AND k.kode = 'KBN02');

-- Setujui: contoh 2026
UPDATE ds02_rencana
SET status = 'DISETUJUI', diputuskan_oleh = @mgmt,
    catatan_review = 'CONTOH: disetujui rapat manajemen'
WHERE catatan LIKE 'CONTOH:%' AND status = 'DIAJUKAN' AND tahun_rp = 2026;

-- -------------------------------------------------------------
-- 4. Jejak alur contoh
-- -------------------------------------------------------------
INSERT INTO ds02_rencana_log (rencana_id, aksi, catatan, oleh)
SELECT r.id, 'BUAT', 'Rencana dibuat (data contoh)', @planner
FROM ds02_rencana r
WHERE r.catatan LIKE 'CONTOH:%'
  AND NOT EXISTS (SELECT 1 FROM ds02_rencana_log l WHERE l.rencana_id = r.id AND l.aksi = 'BUAT');

INSERT INTO ds02_rencana_log (rencana_id, aksi, catatan, oleh)
SELECT r.id, 'AJUKAN', NULL, @planner
FROM ds02_rencana r
WHERE r.catatan LIKE 'CONTOH:%' AND r.status IN ('DIAJUKAN','DISETUJUI')
  AND NOT EXISTS (SELECT 1 FROM ds02_rencana_log l WHERE l.rencana_id = r.id AND l.aksi = 'AJUKAN');

INSERT INTO ds02_rencana_log (rencana_id, aksi, catatan, oleh)
SELECT r.id, 'SETUJUI', r.catatan_review, @mgmt
FROM ds02_rencana r
WHERE r.catatan LIKE 'CONTOH:%' AND r.status = 'DISETUJUI'
  AND NOT EXISTS (SELECT 1 FROM ds02_rencana_log l WHERE l.rencana_id = r.id AND l.aksi = 'SETUJUI');

INSERT IGNORE INTO sys_migration (file_name, description)
VALUES ('0401_seed_contoh_rencana.sql', 'M04: SEED CONTOH lokal master plan (2026 x2 disetujui, 2027 diajukan + draft)');
