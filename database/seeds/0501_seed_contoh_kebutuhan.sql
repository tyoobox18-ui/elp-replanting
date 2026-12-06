-- =============================================================
-- ELP Replanting · Seed 0501 · M05
-- DATA CONTOH FIKTIF kebutuhan kecambah untuk uji lokal. JANGAN di produksi.
--   2026 KBN01 v1 DISETUJUI : 3 blok, 19.882 kecambah  (dihitung bibit.demo, disetujui agronomi.demo)
--   2026 KBN02 v1 DIAJUKAN  : 4 blok, 24.250 dihitung, penyesuaian D06 -300 -> 23.950
--                             -> coba setujui sebagai mgmt.demo / agronomi.demo
--   2027: belum ada (master plan 2027 belum disetujui di seed M04)
-- Butuh: migrasi 0501 + seed 0401 (master plan 2026 DISETUJUI).
-- Aman dijalankan ulang: kebutuhan yang sudah ada tidak ditambah / diubah lagi.
-- =============================================================

SET NAMES utf8mb4;
USE elp_replanting;

SET @bibit    = (SELECT id FROM sys_user WHERE username = 'bibit.demo');
SET @agronomi = (SELECT id FROM sys_user WHERE username = 'agronomi.demo');

-- 1. Kepala (DRAFT) dari master plan 2026 yang disetujui
INSERT INTO ds03_kebutuhan (tahun_rp, kebun_id, versi, rencana_id, status, catatan, dibuat_oleh)
SELECT r.tahun_rp, r.kebun_id, 1, r.id, 'DRAFT', x.catatan, @bibit
FROM (
            SELECT 'KBN01' AS kebun, 'CONTOH: hitungan awal program 2026' AS catatan
  UNION ALL SELECT 'KBN02', 'CONTOH: memakai sisa bibit 2025 untuk D06'
) x
JOIN mst_kebun k     ON k.kode = x.kebun
JOIN ds02_rencana r  ON r.kebun_id = k.id AND r.tahun_rp = 2026 AND r.status = 'DISETUJUI'
WHERE NOT EXISTS (SELECT 1 FROM ds03_kebutuhan d WHERE d.tahun_rp = 2026 AND d.kebun_id = k.id);

-- 2. Hitung lewat prosedur yang sama dengan aplikasi (hanya bila masih DRAFT)
SET @k1 = (SELECT d.id FROM ds03_kebutuhan d JOIN mst_kebun k ON k.id = d.kebun_id
           WHERE d.tahun_rp = 2026 AND k.kode = 'KBN01' AND d.catatan LIKE 'CONTOH:%' AND d.status = 'DRAFT');
SET @k2 = (SELECT d.id FROM ds03_kebutuhan d JOIN mst_kebun k ON k.id = d.kebun_id
           WHERE d.tahun_rp = 2026 AND k.kode = 'KBN02' AND d.catatan LIKE 'CONTOH:%' AND d.status = 'DRAFT');
CALL sp_ds03_hitung(@k1);
CALL sp_ds03_hitung(@k2);

-- 3. Penyesuaian contoh: D06 memakai 300 bibit sisa program 2025
UPDATE ds03_kebutuhan_blok kb
JOIN v_blok_lengkap b ON b.blok_id = kb.blok_id
SET kb.penyesuaian = -300,
    kb.alasan_penyesuaian = 'Memakai 300 bibit sisa program 2025 di main nursery KBN02',
    kb.diubah_oleh = @bibit
WHERE kb.kebutuhan_id = @k2 AND b.kode_lengkap = 'KBN02-AFD02-D06';

-- 4. Ajukan keduanya, setujui KBN01 (pembuat bibit.demo <> penyetuju agronomi.demo)
UPDATE ds03_kebutuhan SET status = 'DIAJUKAN', diajukan_oleh = @bibit
WHERE id IN (@k1, @k2) AND status = 'DRAFT';

UPDATE ds03_kebutuhan SET status = 'DISETUJUI', diputuskan_oleh = @agronomi,
       catatan_review = 'CONTOH: sesuai parameter berlaku'
WHERE id = @k1 AND status = 'DIAJUKAN';

-- 5. Jejak alur contoh
INSERT INTO ds03_kebutuhan_log (kebutuhan_id, aksi, catatan, oleh)
SELECT d.id, x.aksi, x.catatan, IF(x.aksi = 'SETUJUI', @agronomi, @bibit)
FROM ds03_kebutuhan d
JOIN (
            SELECT 'BUAT' AS aksi, 'Dibuat dari master plan berlaku (data contoh)' AS catatan, 1 AS urut
  UNION ALL SELECT 'HITUNG', NULL, 2
  UNION ALL SELECT 'AJUKAN', NULL, 3
  UNION ALL SELECT 'SETUJUI', 'CONTOH: sesuai parameter berlaku', 4
) x ON (x.aksi <> 'SETUJUI' OR d.status = 'DISETUJUI')
WHERE d.catatan LIKE 'CONTOH:%' AND d.status IN ('DIAJUKAN','DISETUJUI')
  AND NOT EXISTS (SELECT 1 FROM ds03_kebutuhan_log l WHERE l.kebutuhan_id = d.id AND l.aksi = x.aksi)
ORDER BY d.id, x.urut;

INSERT IGNORE INTO sys_migration (file_name, description)
VALUES ('0501_seed_contoh_kebutuhan.sql', 'M05: SEED CONTOH lokal kebutuhan kecambah (2026 KBN01 disetujui, KBN02 diajukan)');
