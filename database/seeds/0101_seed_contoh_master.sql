-- =============================================================
-- ELP Replanting · Seed 0101 · M01
-- DATA CONTOH FIKTIF untuk uji lokal. JANGAN dijalankan di produksi.
--   2 kebun, 4 afdeling, 4 stasiun IoT (1 RUSAK), 24 blok (770,14 ha),
--   6 user demo (satu per peran), 2 usulan parameter berstatus DRAFT.
-- Password awal semua user demo: ElpLokal#2026 (wajib ganti, M02).
-- Butuh: migrasi 0101-0105. Aman dijalankan ulang: data contoh
-- dikembalikan ke nilai awal, password yang sudah diganti tidak direset.
-- =============================================================

SET NAMES utf8mb4;
USE elp_replanting;

-- -------------------------------------------------------------
-- 1. Kebun & afdeling
-- -------------------------------------------------------------
INSERT INTO mst_kebun (kode, nama, provinsi, kabupaten, lat, lon) VALUES
  ('KBN01', 'Bukit Harapan', 'Riau',            'Kampar',     0.505000, 101.365000),
  ('KBN02', 'Tanjung Sari',  'Sumatera Utara',  'Simalungun', 3.010000,  99.110000)
ON DUPLICATE KEY UPDATE
  nama = VALUES(nama), provinsi = VALUES(provinsi), kabupaten = VALUES(kabupaten),
  lat = VALUES(lat), lon = VALUES(lon);

INSERT INTO mst_afdeling (kebun_id, kode, nama, asisten)
SELECT k.id, x.kode, x.nama, x.asisten
FROM (
            SELECT 'KBN01' AS kebun, 'AFD01' AS kode, 'Afdeling I'  AS nama, 'Asisten Contoh A' AS asisten
  UNION ALL SELECT 'KBN01', 'AFD02', 'Afdeling II', 'Asisten Contoh B'
  UNION ALL SELECT 'KBN02', 'AFD01', 'Afdeling I',  'Asisten Contoh C'
  UNION ALL SELECT 'KBN02', 'AFD02', 'Afdeling II', 'Asisten Contoh D'
) x
JOIN mst_kebun k ON k.kode = x.kebun
ON DUPLICATE KEY UPDATE mst_afdeling.nama = VALUES(nama), mst_afdeling.asisten = VALUES(asisten);

-- -------------------------------------------------------------
-- 2. Stasiun IoT. ST-K1-02 sengaja RUSAK untuk uji alert sensor (M11).
-- -------------------------------------------------------------
INSERT INTO mst_stasiun_iot
  (kode, device_id, nama, jenis, kebun_id, afdeling_id, lat, lon, elevasi_m, tgl_pasang, interval_menit, status, catatan)
SELECT x.kode, x.device_id, x.nama, x.jenis, k.id, a.id, x.lat, x.lon, x.elev, x.tgl, x.intv, x.status, x.catatan
FROM (
            SELECT 'ST-K1-01' AS kode, 'RG-KBN01-001' AS device_id, 'Penakar Hujan Afd I Bukit Harapan' AS nama,
                   'PENAKAR_HUJAN' AS jenis, 'KBN01' AS kebun, 'AFD01' AS afd, 0.520000 AS lat, 101.352000 AS lon,
                   38 AS elev, '2024-03-15' AS tgl, 60 AS intv, 'AKTIF' AS status, NULL AS catatan
  UNION ALL SELECT 'ST-K1-02', 'AWS-KBN01-001', 'AWS Afd II Bukit Harapan',
                   'AWS', 'KBN01', 'AFD02', 0.491000, 101.384000,
                   22, '2024-03-20', 15, 'RUSAK', 'Contoh: sensor hujan tersumbat, menunggu perbaikan'
  UNION ALL SELECT 'ST-K2-01', 'RG-KBN02-001', 'Penakar Hujan Afd I Tanjung Sari',
                   'PENAKAR_HUJAN', 'KBN02', 'AFD01', 2.990000, 99.094000,
                   412, '2024-06-02', 60, 'AKTIF', NULL
  UNION ALL SELECT 'ST-K2-02', 'AWS-KBN02-001', 'AWS Afd II Tanjung Sari',
                   'AWS', 'KBN02', 'AFD02', 3.029000, 99.133000,
                   365, '2024-06-05', 15, 'AKTIF', NULL
) x
JOIN mst_kebun k    ON k.kode = x.kebun
JOIN mst_afdeling a ON a.kebun_id = k.id AND a.kode = x.afd
ON DUPLICATE KEY UPDATE
  mst_stasiun_iot.nama = VALUES(nama), mst_stasiun_iot.jenis = VALUES(jenis), mst_stasiun_iot.kebun_id = VALUES(kebun_id),
  mst_stasiun_iot.afdeling_id = VALUES(afdeling_id), mst_stasiun_iot.lat = VALUES(lat), mst_stasiun_iot.lon = VALUES(lon),
  mst_stasiun_iot.elevasi_m = VALUES(elevasi_m), mst_stasiun_iot.tgl_pasang = VALUES(tgl_pasang),
  mst_stasiun_iot.interval_menit = VALUES(interval_menit), mst_stasiun_iot.status = VALUES(status), mst_stasiun_iot.catatan = VALUES(catatan);

-- -------------------------------------------------------------
-- 3. Blok: 24 blok, total 770,14 ha
--    9 TM, 8 RENCANA_RP, 7 PROSES_RP; 3 blok gambut (KBN01 Afd II)
-- -------------------------------------------------------------
INSERT INTO mst_blok
  (afdeling_id, kode, luas_ha, tahun_tanam, sph_aktual, tgl_sensus, varietas,
   jenis_tanah, topografi, status, stasiun_iot_id, lat, lon)
SELECT a.id, x.kode, x.luas_ha, x.tahun_tanam, x.sph, '2026-06-30', x.varietas,
       x.tanah, x.topo, x.status, s.id, x.lat, x.lon
FROM (
            SELECT 'KBN01' AS kebun, 'AFD01' AS afd, 'A01' AS kode, 30.25 AS luas_ha, 2008 AS tahun_tanam, 134 AS sph, 'DxP Marihat' AS varietas, 'MINERAL' AS tanah, 'DATAR' AS topo, 'TM' AS status, 'ST-K1-01' AS stasiun, 0.512000 AS lat, 101.341000 AS lon
  UNION ALL SELECT 'KBN01', 'AFD01', 'A02', 28.40, 2010, 137, 'DxP Marihat', 'MINERAL', 'BERGELOMBANG', 'TM', 'ST-K1-01', 0.515500, 101.346200
  UNION ALL SELECT 'KBN01', 'AFD01', 'A03', 35.10, 1999, 104, 'DxP PPKS', 'MINERAL', 'DATAR', 'RENCANA_RP', 'ST-K1-01', 0.518800, 101.350500
  UNION ALL SELECT 'KBN01', 'AFD01', 'A04', 32.75, 1998, 96, 'DxP PPKS', 'MINERAL', 'BERGELOMBANG', 'RENCANA_RP', 'ST-K1-01', 0.522100, 101.354800
  UNION ALL SELECT 'KBN01', 'AFD01', 'A05', 29.80, 1997, 88, 'DxP PPKS', 'MINERAL', 'DATAR', 'PROSES_RP', 'ST-K1-01', 0.525400, 101.359000
  UNION ALL SELECT 'KBN01', 'AFD01', 'A06', 31.60, 1997, 91, 'DxP PPKS', 'MINERAL', 'DATAR', 'PROSES_RP', 'ST-K1-01', 0.528700, 101.363300
  UNION ALL SELECT 'KBN01', 'AFD02', 'B01', 33.40, 2007, 131, 'DxP Simalungun', 'MINERAL', 'DATAR', 'TM', 'ST-K1-02', 0.483500, 101.372000
  UNION ALL SELECT 'KBN01', 'AFD02', 'B02', 30.90, 2009, 136, 'DxP Simalungun', 'MINERAL', 'DATAR', 'TM', 'ST-K1-02', 0.486800, 101.376500
  UNION ALL SELECT 'KBN01', 'AFD02', 'B03', 34.15, 2000, 102, 'DxP PPKS', 'MINERAL', 'DATAR', 'RENCANA_RP', 'ST-K1-02', 0.490100, 101.381000
  UNION ALL SELECT 'KBN01', 'AFD02', 'B04', 36.20, 1999, 98, 'DxP PPKS', 'GAMBUT', 'DATAR', 'RENCANA_RP', 'ST-K1-02', 0.493400, 101.385500
  UNION ALL SELECT 'KBN01', 'AFD02', 'B05', 35.65, 1998, 92, 'DxP PPKS', 'GAMBUT', 'DATAR', 'PROSES_RP', 'ST-K1-02', 0.496700, 101.390000
  UNION ALL SELECT 'KBN01', 'AFD02', 'B06', 34.80, 2011, 148, 'DxP Simalungun', 'GAMBUT', 'DATAR', 'TM', 'ST-K1-02', 0.500000, 101.394500
  UNION ALL SELECT 'KBN02', 'AFD01', 'C01', 29.35, 2006, 132, 'DxP Marihat', 'MINERAL', 'BERBUKIT', 'TM', 'ST-K2-01', 2.981000, 99.082000
  UNION ALL SELECT 'KBN02', 'AFD01', 'C02', 31.20, 2008, 135, 'DxP Marihat', 'MINERAL', 'BERGELOMBANG', 'TM', 'ST-K2-01', 2.984500, 99.086600
  UNION ALL SELECT 'KBN02', 'AFD01', 'C03', 30.05, 1998, 99, 'DxP PPKS', 'MINERAL', 'BERBUKIT', 'RENCANA_RP', 'ST-K2-01', 2.988000, 99.091200
  UNION ALL SELECT 'KBN02', 'AFD01', 'C04', 33.70, 2000, 107, 'DxP PPKS', 'MINERAL', 'TERAS', 'RENCANA_RP', 'ST-K2-01', 2.991500, 99.095800
  UNION ALL SELECT 'KBN02', 'AFD01', 'C05', 28.90, 1996, 86, 'DxP PPKS', 'MINERAL', 'BERBUKIT', 'PROSES_RP', 'ST-K2-01', 2.995000, 99.100400
  UNION ALL SELECT 'KBN02', 'AFD01', 'C06', 32.45, 1997, 90, 'DxP PPKS', 'MINERAL', 'TERAS', 'PROSES_RP', 'ST-K2-01', 2.998500, 99.105000
  UNION ALL SELECT 'KBN02', 'AFD02', 'D01', 31.85, 2012, 138, 'DxP Simalungun', 'MINERAL', 'DATAR', 'TM', 'ST-K2-02', 3.021000, 99.122000
  UNION ALL SELECT 'KBN02', 'AFD02', 'D02', 30.60, 2010, 133, 'DxP Simalungun', 'MINERAL', 'BERGELOMBANG', 'TM', 'ST-K2-02', 3.024500, 99.126600
  UNION ALL SELECT 'KBN02', 'AFD02', 'D03', 34.55, 1999, 101, 'DxP PPKS', 'MINERAL', 'DATAR', 'RENCANA_RP', 'ST-K2-02', 3.028000, 99.131200
  UNION ALL SELECT 'KBN02', 'AFD02', 'D04', 32.30, 2001, 109, 'DxP PPKS', 'MINERAL', 'BERGELOMBANG', 'RENCANA_RP', 'ST-K2-02', 3.031500, 99.135800
  UNION ALL SELECT 'KBN02', 'AFD02', 'D05', 30.75, 1996, 84, 'DxP PPKS', 'MINERAL', 'DATAR', 'PROSES_RP', 'ST-K2-02', 3.035000, 99.140400
  UNION ALL SELECT 'KBN02', 'AFD02', 'D06', 31.44, 1997, 89, 'DxP PPKS', 'MINERAL', 'DATAR', 'PROSES_RP', 'ST-K2-02', 3.038500, 99.145000
) x
JOIN mst_kebun k        ON k.kode = x.kebun
JOIN mst_afdeling a     ON a.kebun_id = k.id AND a.kode = x.afd
JOIN mst_stasiun_iot s  ON s.kode = x.stasiun
ON DUPLICATE KEY UPDATE
  mst_blok.luas_ha = VALUES(luas_ha), mst_blok.tahun_tanam = VALUES(tahun_tanam), mst_blok.sph_aktual = VALUES(sph_aktual),
  mst_blok.tgl_sensus = VALUES(tgl_sensus), mst_blok.varietas = VALUES(varietas), mst_blok.jenis_tanah = VALUES(jenis_tanah),
  mst_blok.topografi = VALUES(topografi), mst_blok.status = VALUES(status), mst_blok.stasiun_iot_id = VALUES(stasiun_iot_id),
  mst_blok.lat = VALUES(lat), mst_blok.lon = VALUES(lon), mst_blok.aktif = 1;

-- Contoh batas peta (GeoJSON) untuk satu blok, agar M12 bisa uji peta Leaflet.
UPDATE mst_blok b
JOIN mst_afdeling a ON a.id = b.afdeling_id
JOIN mst_kebun k    ON k.id = a.kebun_id
SET b.geojson = '{"type":"Polygon","coordinates":[[[101.3385,0.5095],[101.3435,0.5095],[101.3435,0.5145],[101.3385,0.5145],[101.3385,0.5095]]]}'
WHERE k.kode = 'KBN01' AND a.kode = 'AFD01' AND b.kode = 'A01';

-- -------------------------------------------------------------
-- 4. User demo, satu per peran. Password awal: ElpLokal#2026
-- -------------------------------------------------------------
INSERT IGNORE INTO sys_user (username, nama_lengkap, email, password_hash, wajib_ganti_pw) VALUES
  ('mgmt.demo',     'Demo Manajemen',         'mgmt.demo@contoh.local',     '$2y$10$6AIe3ly40HEyKPEOBW/gg.chnOa7sTVlTQOH.1/PZJzuBqJiPQVDS', 1),
  ('planner.demo',  'Demo Perencana RP',      'planner.demo@contoh.local',  '$2y$10$6AIe3ly40HEyKPEOBW/gg.chnOa7sTVlTQOH.1/PZJzuBqJiPQVDS', 1),
  ('agronomi.demo', 'Demo Agronomi',          'agronomi.demo@contoh.local', '$2y$10$6AIe3ly40HEyKPEOBW/gg.chnOa7sTVlTQOH.1/PZJzuBqJiPQVDS', 1),
  ('bibit.demo',    'Demo Pembibitan',        'bibit.demo@contoh.local',    '$2y$10$6AIe3ly40HEyKPEOBW/gg.chnOa7sTVlTQOH.1/PZJzuBqJiPQVDS', 1),
  ('proc.demo',     'Demo Pengadaan',         'proc.demo@contoh.local',     '$2y$10$6AIe3ly40HEyKPEOBW/gg.chnOa7sTVlTQOH.1/PZJzuBqJiPQVDS', 1),
  ('kebun.demo',    'Demo Operasional KBN01', 'kebun.demo@contoh.local',    '$2y$10$6AIe3ly40HEyKPEOBW/gg.chnOa7sTVlTQOH.1/PZJzuBqJiPQVDS', 1);

INSERT IGNORE INTO sys_user_role (user_id, role_id)
SELECT u.id, r.id
FROM (
            SELECT 'mgmt.demo' AS username, 'MGMT' AS role
  UNION ALL SELECT 'planner.demo',  'PLANNER'
  UNION ALL SELECT 'agronomi.demo', 'AGRONOMI'
  UNION ALL SELECT 'bibit.demo',    'BIBIT'
  UNION ALL SELECT 'proc.demo',     'PROC'
  UNION ALL SELECT 'kebun.demo',    'KEBUN'
) x
JOIN sys_user u ON u.username = x.username
JOIN sys_role r ON r.kode = x.role;

-- kebun.demo hanya boleh melihat KBN01. User lain tanpa baris = semua kebun.
INSERT IGNORE INTO sys_user_kebun (user_id, kebun_id)
SELECT u.id, k.id
FROM sys_user u
JOIN mst_kebun k ON k.kode = 'KBN01'
WHERE u.username = 'kebun.demo';

-- -------------------------------------------------------------
-- 5. Contoh usulan parameter per kebun (DRAFT, belum berlaku)
--    Dipakai untuk uji alur persetujuan di M13.
-- -------------------------------------------------------------
INSERT INTO mst_parameter_nilai
  (parameter_id, kebun_id, nilai, berlaku_mulai, status, alasan, dibuat_oleh)
SELECT p.id, k.id, x.nilai, '2027-01-01', 'DRAFT', x.alasan, u.id
FROM (
            SELECT 'KBN01' AS kebun, 'CH_MIN_TANAM' AS kode, 140 AS nilai,
                   'Contoh usulan: pola hujan Riau, jendela tanam lebih panjang' AS alasan
  UNION ALL SELECT 'KBN02', 'SPH_STANDAR_MINERAL', 136,
                   'Contoh usulan: areal berbukit dan teras, jarak tanam lebih lebar'
) x
JOIN mst_kebun k     ON k.kode = x.kebun
JOIN mst_parameter p ON p.kode = x.kode
JOIN sys_user u      ON u.username = 'agronomi.demo'
WHERE NOT EXISTS (
  SELECT 1 FROM mst_parameter_nilai n
  WHERE n.parameter_id = p.id AND n.kebun_id = k.id AND n.status = 'DRAFT'
);

INSERT IGNORE INTO sys_migration (file_name, description)
VALUES ('0101_seed_contoh_master.sql', 'M01: SEED CONTOH lokal (2 kebun, 24 blok, 6 user demo)');
