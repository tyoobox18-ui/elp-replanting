-- =============================================================
-- ELP Replanting · Seed 0301 · M03
-- DATA CONTOH FIKTIF analisa tanah untuk uji lokal. JANGAN di produksi.
--   17 analisa di 16 blok (1 di antaranya BATAL), 8 blok belum dianalisa.
--   Sengaja berisi: 4 blok kedaluwarsa (> 3 tahun), 2 blok gambut pH rendah,
--   1 blok pH tinggi, supaya semua tanda di halaman DS-01 bisa dicoba.
-- Butuh: migrasi 0301 + seed 0101.
-- Aman dijalankan ulang: bila data contoh sudah ada, tidak ditambah lagi.
-- =============================================================

SET NAMES utf8mb4;
USE elp_replanting;

INSERT INTO ds01_analisa_tanah
  (blok_id, tgl_sampling, lab, no_laporan, kedalaman_sampel_cm,
   ph_h2o, c_organik_pct, n_total_pct, p_tersedia_ppm, k_dd_cmol, ktk_cmol,
   pasir_pct, debu_pct, liat_pct, kedalaman_gambut_cm, drainase,
   kelas_kesesuaian, faktor_pembatas, rekomendasi, dibuat_oleh)
SELECT v.blok_id, x.tgl, x.lab, x.no_lap, 20,
       x.ph, x.c, x.n, x.p, x.k, x.ktk,
       x.pasir, x.debu, x.liat, x.gambut, x.drainase,
       x.kelas, x.pembatas, x.rekom, u.id
FROM (
            SELECT 'KBN01-AFD01-A01' AS blok, DATE '2022-03-14' AS tgl, 'Lab Tanah Contoh A' AS lab, 'CONTOH-2203-01' AS no_lap, 4.6 AS ph, 1.85 AS c, 0.16 AS n, 12.0 AS p, 0.21 AS k, 14.5 AS ktk, 42.0 AS pasir, 23.0 AS debu, 35.0 AS liat, NULL AS gambut, 'BAIK' AS drainase, 'S2' AS kelas, 'Hara P rendah' AS pembatas, 'Pupuk P dasar saat tanam ulang' AS rekom
  UNION ALL SELECT 'KBN01-AFD01-A02', DATE '2022-03-14', 'Lab Tanah Contoh A', 'CONTOH-2203-02', 4.8, 1.92, 0.17, 14.0, 0.24, 15.1, 40.0, 25.0, 35.0, NULL, 'BAIK',      'S2', 'Lereng bergelombang', 'Tanam mengikuti kontur'
  UNION ALL SELECT 'KBN01-AFD01-A03', DATE '2025-08-05', 'Lab Tanah Contoh A', 'CONTOH-2508-03', 4.9, 2.10, 0.19, 18.5, 0.28, 16.2, 38.0, 26.0, 36.0, NULL, 'BAIK',      'S1', NULL, NULL
  UNION ALL SELECT 'KBN01-AFD01-A04', DATE '2025-08-05', 'Lab Tanah Contoh A', 'CONTOH-2508-04', 4.7, 1.76, 0.15, 11.0, 0.19, 13.8, 45.0, 22.0, 33.0, NULL, 'SEDANG',    'S2', 'Hara P dan K rendah', 'Pupuk P dan K dasar'
  UNION ALL SELECT 'KBN01-AFD01-A05', DATE '2025-02-20', 'Lab Tanah Contoh A', 'CONTOH-2502-05', 5.1, 2.30, 0.21, 20.0, 0.31, 17.0, 36.0, 27.0, 37.0, NULL, 'BAIK',      'S1', NULL, NULL
  UNION ALL SELECT 'KBN01-AFD01-A06', DATE '2025-02-20', 'Lab Tanah Contoh A', 'CONTOH-2502-06', 5.0, 2.05, 0.18, 16.0, 0.27, 16.4, 37.0, 26.0, 37.0, NULL, 'BAIK',      'S1', NULL, NULL
  UNION ALL SELECT 'KBN01-AFD02-B01', DATE '2022-06-02', 'Lab Tanah Contoh A', 'CONTOH-2206-07', 4.5, 1.60, 0.14,  9.5, 0.18, 12.9, 48.0, 20.0, 32.0, NULL, 'SEDANG',    'S2', 'Hara P rendah', 'Sampling ulang sebelum masuk master plan'
  UNION ALL SELECT 'KBN01-AFD02-B02', DATE '2024-11-18', 'Lab Tanah Contoh A', 'CONTOH-2411-08', 4.8, 1.95, 0.17, 13.5, 0.23, 14.8, 41.0, 24.0, 35.0, NULL, 'BAIK',      'S2', NULL, NULL
  UNION ALL SELECT 'KBN01-AFD02-B03', DATE '2025-09-10', 'Lab Tanah Contoh A', 'CONTOH-2509-09', 4.9, 2.00, 0.18, 15.0, 0.26, 15.5, 39.0, 25.0, 36.0, NULL, 'BAIK',      'S1', NULL, NULL
  UNION ALL SELECT 'KBN01-AFD02-B04', DATE '2025-09-10', 'Lab Tanah Contoh A', 'CONTOH-2509-10', 3.6, 48.50, 1.10,  8.0, 0.15, 95.0, NULL, NULL, NULL, 180, 'TERHAMBAT', 'S3', 'Gambut dalam, pH rendah, drainase terhambat', 'Tata air (kanal) dan pengapuran'
  UNION ALL SELECT 'KBN01-AFD02-B05', DATE '2025-09-10', 'Lab Tanah Contoh A', 'CONTOH-2509-11', 3.8, 45.20, 1.05,  9.0, 0.16, 90.0, NULL, NULL, NULL, 150, 'TERHAMBAT', 'S3', 'Gambut, pH rendah', 'Tata air dan pengapuran'
  UNION ALL SELECT 'KBN01-AFD02-B06', DATE '2024-04-22', 'Lab Tanah Contoh A', 'CONTOH-2404-12', 4.1, 40.10, 0.95, 10.0, 0.17, 85.0, NULL, NULL, NULL, 120, 'SEDANG',    'S3', 'Gambut sedang', 'Pantau muka air tanah'
  UNION ALL SELECT 'KBN02-AFD01-C01', DATE '2021-07-08', 'Lab Tanah Contoh B', 'CONTOH-2107-13', 5.2, 1.70, 0.15, 10.5, 0.20, 13.0, 35.0, 30.0, 35.0, NULL, 'BAIK',      'S3', 'Lereng berbukit, erosi', 'Teras individu dan penutup tanah'
  UNION ALL SELECT 'KBN02-AFD01-C02', DATE '2025-03-03', 'Lab Tanah Contoh B', 'CONTOH-2503-14', 5.4, 1.90, 0.17, 14.0, 0.25, 15.0, 34.0, 31.0, 35.0, NULL, 'BAIK',      'S2', 'Lereng bergelombang', NULL
  UNION ALL SELECT 'KBN02-AFD01-C03', DATE '2025-03-03', 'Lab Tanah Contoh B', 'CONTOH-2503-15', 5.3, 1.80, 0.16, 12.5, 0.22, 14.2, 36.0, 29.0, 35.0, NULL, 'BAIK',      'S3', 'Lereng berbukit', 'Teras sebelum tanam'
  UNION ALL SELECT 'KBN02-AFD01-C04', DATE '2025-03-03', 'Lab Tanah Contoh B', 'CONTOH-2503-16', 6.8, 1.40, 0.12, 22.0, 0.35, 18.0, 30.0, 32.0, 38.0, NULL, 'BAIK',      'S2', 'pH agak tinggi', 'Kurangi pupuk bersifat basa'
) x
JOIN v_blok_lengkap v ON v.kode_lengkap = x.blok
JOIN sys_user u       ON u.username = 'agronomi.demo'
WHERE NOT EXISTS (SELECT 1 FROM ds01_analisa_tanah WHERE no_laporan LIKE 'CONTOH-%');

-- Contoh analisa salah input yang dibatalkan (riwayat tetap terlihat)
INSERT INTO ds01_analisa_tanah
  (blok_id, tgl_sampling, lab, no_laporan, kedalaman_sampel_cm, ph_h2o, c_organik_pct,
   kelas_kesesuaian, status, alasan_batal, dibuat_oleh)
SELECT v.blok_id, DATE '2025-08-04', 'Lab Tanah Contoh A', 'CONTOH-2508-03X', 20, 8.9, 2.10,
       'S1', 'BATAL', 'Salah ketik pH (seharusnya 4,9). Diganti laporan CONTOH-2508-03', u.id
FROM v_blok_lengkap v
JOIN sys_user u ON u.username = 'agronomi.demo'
WHERE v.kode_lengkap = 'KBN01-AFD01-A03'
  AND NOT EXISTS (SELECT 1 FROM ds01_analisa_tanah WHERE no_laporan = 'CONTOH-2508-03X');

INSERT IGNORE INTO sys_migration (file_name, description)
VALUES ('0301_seed_contoh_tanah.sql', 'M03: SEED CONTOH lokal analisa tanah (17 baris, 1 BATAL)');
