-- =============================================================
-- ELP Replanting · Migrasi 0301 · M03
-- DS-01 Kondisi tanah: hasil analisa tanah per blok (berriwayat),
-- 3 parameter ambang, view v_ds01_tanah, menu DS01 dinyalakan.
-- Butuh: 0101-0105, 0201.
-- Jalankan lewat phpMyAdmin > Import (berisi DELIMITER).
-- Aman dijalankan ulang.
-- =============================================================

SET NAMES utf8mb4;
USE elp_replanting;

-- -------------------------------------------------------------
-- 1. Hasil analisa tanah. Satu baris = satu kali sampling satu blok.
--    Tidak pernah dihapus: salah input dibatalkan (status BATAL),
--    supaya riwayat dan log tetap utuh.
-- -------------------------------------------------------------
CREATE TABLE IF NOT EXISTS ds01_analisa_tanah (
  id                   INT UNSIGNED NOT NULL AUTO_INCREMENT,
  blok_id              INT UNSIGNED NOT NULL,
  tgl_sampling         DATE         NOT NULL,
  lab                  VARCHAR(80)  NULL COMMENT 'Laboratorium penguji',
  no_laporan           VARCHAR(40)  NULL COMMENT 'Nomor laporan hasil uji lab',
  kedalaman_sampel_cm  SMALLINT UNSIGNED NULL COMMENT 'Kedalaman pengambilan sampel, mis. 20',
  ph_h2o               DECIMAL(3,1) NULL COMMENT 'pH H2O',
  c_organik_pct        DECIMAL(5,2) NULL COMMENT 'C-organik (%)',
  n_total_pct          DECIMAL(4,2) NULL COMMENT 'N total (%)',
  p_tersedia_ppm       DECIMAL(6,1) NULL COMMENT 'P tersedia (ppm)',
  k_dd_cmol            DECIMAL(5,2) NULL COMMENT 'K dapat ditukar (cmol/kg)',
  ktk_cmol             DECIMAL(5,1) NULL COMMENT 'Kapasitas tukar kation (cmol/kg)',
  pasir_pct            DECIMAL(4,1) NULL,
  debu_pct             DECIMAL(4,1) NULL,
  liat_pct             DECIMAL(4,1) NULL,
  kedalaman_gambut_cm  SMALLINT UNSIGNED NULL COMMENT 'Diisi untuk blok gambut',
  drainase             VARCHAR(10)  NULL,
  kelas_kesesuaian     VARCHAR(2)   NULL COMMENT 'Penilaian agronom: S1, S2, S3, N',
  faktor_pembatas      VARCHAR(200) NULL,
  rekomendasi          VARCHAR(500) NULL,
  status               VARCHAR(6)   NOT NULL DEFAULT 'AKTIF',
  alasan_batal         VARCHAR(200) NULL,
  dibuat_oleh          INT UNSIGNED NOT NULL,
  diubah_oleh          INT UNSIGNED NULL,
  created_at           DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at           DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY ix_ds01_blok_tgl (blok_id, status, tgl_sampling),
  CONSTRAINT fk_ds01_blok     FOREIGN KEY (blok_id)     REFERENCES mst_blok (id),
  CONSTRAINT fk_ds01_dibuat   FOREIGN KEY (dibuat_oleh) REFERENCES sys_user (id),
  CONSTRAINT fk_ds01_diubah   FOREIGN KEY (diubah_oleh) REFERENCES sys_user (id),
  CONSTRAINT ck_ds01_tgl      CHECK (tgl_sampling >= '1990-01-01'),
  CONSTRAINT ck_ds01_kedalaman CHECK (kedalaman_sampel_cm IS NULL OR kedalaman_sampel_cm BETWEEN 1 AND 200),
  CONSTRAINT ck_ds01_ph       CHECK (ph_h2o IS NULL OR ph_h2o BETWEEN 2.0 AND 9.5),
  CONSTRAINT ck_ds01_c        CHECK (c_organik_pct IS NULL OR c_organik_pct BETWEEN 0 AND 60),
  CONSTRAINT ck_ds01_n        CHECK (n_total_pct IS NULL OR n_total_pct BETWEEN 0 AND 5),
  CONSTRAINT ck_ds01_p        CHECK (p_tersedia_ppm IS NULL OR p_tersedia_ppm BETWEEN 0 AND 2000),
  CONSTRAINT ck_ds01_k        CHECK (k_dd_cmol IS NULL OR k_dd_cmol BETWEEN 0 AND 20),
  CONSTRAINT ck_ds01_ktk      CHECK (ktk_cmol IS NULL OR ktk_cmol BETWEEN 0 AND 300),
  CONSTRAINT ck_ds01_tekstur  CHECK (
    (pasir_pct IS NULL OR pasir_pct BETWEEN 0 AND 100) AND
    (debu_pct  IS NULL OR debu_pct  BETWEEN 0 AND 100) AND
    (liat_pct  IS NULL OR liat_pct  BETWEEN 0 AND 100) AND
    (pasir_pct IS NULL OR debu_pct IS NULL OR liat_pct IS NULL
       OR pasir_pct + debu_pct + liat_pct BETWEEN 98 AND 102)),
  CONSTRAINT ck_ds01_gambut   CHECK (kedalaman_gambut_cm IS NULL OR kedalaman_gambut_cm <= 2000),
  CONSTRAINT ck_ds01_drainase CHECK (drainase IS NULL OR drainase IN ('BAIK','SEDANG','TERHAMBAT','BURUK')),
  CONSTRAINT ck_ds01_kelas    CHECK (kelas_kesesuaian IS NULL OR kelas_kesesuaian IN ('S1','S2','S3','N')),
  CONSTRAINT ck_ds01_status   CHECK (status IN ('AKTIF','BATAL')),
  -- IFNULL wajib: CHECK yang bernilai NULL dianggap LULUS oleh MariaDB
  CONSTRAINT ck_ds01_batal    CHECK (status = 'AKTIF' OR IFNULL(CHAR_LENGTH(alasan_batal), 0) >= 5)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  COMMENT='DS-01 hasil analisa tanah per blok';

-- -------------------------------------------------------------
-- 2. Penjaga yang tidak bisa ditulis sebagai CHECK
--    - tanggal sampling tidak boleh di masa depan
--    - analisa yang sudah BATAL tidak boleh diubah lagi
-- -------------------------------------------------------------
DELIMITER //

DROP TRIGGER IF EXISTS trg_ds01_bi //
CREATE TRIGGER trg_ds01_bi BEFORE INSERT ON ds01_analisa_tanah
FOR EACH ROW
BEGIN
  IF NEW.tgl_sampling > CURDATE() THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Tanggal sampling tidak boleh setelah hari ini';
  END IF;
END //

DROP TRIGGER IF EXISTS trg_ds01_bu //
CREATE TRIGGER trg_ds01_bu BEFORE UPDATE ON ds01_analisa_tanah
FOR EACH ROW
BEGIN
  IF OLD.status = 'BATAL' THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Analisa yang sudah dibatalkan tidak boleh diubah. Input analisa baru.';
  END IF;
  IF NEW.tgl_sampling > CURDATE() THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Tanggal sampling tidak boleh setelah hari ini';
  END IF;
END //

DROP TRIGGER IF EXISTS trg_ds01_bd //
CREATE TRIGGER trg_ds01_bd BEFORE DELETE ON ds01_analisa_tanah
FOR EACH ROW
BEGIN
  SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Analisa tanah tidak boleh dihapus. Gunakan status BATAL.';
END //

DELIMITER ;

-- -------------------------------------------------------------
-- 3. Parameter ambang DS-01 (pemilik: Agronomi).
--    Nilai awal umum, WAJIB dikonfirmasi pemilik sebelum go-live (M13).
-- -------------------------------------------------------------
INSERT INTO mst_parameter
  (kode, nama, kategori, satuan, nilai_min, nilai_max, boleh_per_kebun, pemilik_role_id, dipakai_di, deskripsi)
VALUES
  ('UMUR_MAKS_ANALISA_TANAH', 'Umur maksimum hasil analisa tanah', 'AGRONOMI', 'tahun', 1, 10, 0,
     (SELECT id FROM sys_role WHERE kode='AGRONOMI'), 'M03 DS-01, M04',
     'Analisa yang lebih tua dari nilai ini dianggap kedaluwarsa dan perlu sampling ulang sebelum replanting'),
  ('PH_TANAH_MIN', 'pH tanah minimum', 'AGRONOMI', 'pH', 2, 7, 1,
     (SELECT id FROM sys_role WHERE kode='AGRONOMI'), 'M03 DS-01',
     'pH H2O di bawah nilai ini ditandai rendah (perlu pengapuran / perhatian)'),
  ('PH_TANAH_MAKS', 'pH tanah maksimum', 'AGRONOMI', 'pH', 5, 9, 1,
     (SELECT id FROM sys_role WHERE kode='AGRONOMI'), 'M03 DS-01',
     'pH H2O di atas nilai ini ditandai tinggi')
ON DUPLICATE KEY UPDATE
  nama = VALUES(nama), kategori = VALUES(kategori), satuan = VALUES(satuan),
  nilai_min = VALUES(nilai_min), nilai_max = VALUES(nilai_max),
  boleh_per_kebun = VALUES(boleh_per_kebun), pemilik_role_id = VALUES(pemilik_role_id),
  dipakai_di = VALUES(dipakai_di), deskripsi = VALUES(deskripsi);

INSERT INTO mst_parameter_nilai
  (parameter_id, kebun_id, nilai, berlaku_mulai, status, alasan, dibuat_oleh, disetujui_oleh)
SELECT p.id, NULL, x.nilai, '2026-01-01', 'DISETUJUI',
       'Nilai awal M03, wajib dikonfirmasi pemilik parameter', u.id, u.id
FROM (
            SELECT 'UMUR_MAKS_ANALISA_TANAH' AS kode, 3 AS nilai
  UNION ALL SELECT 'PH_TANAH_MIN',  4.0
  UNION ALL SELECT 'PH_TANAH_MAKS', 6.5
) x
JOIN mst_parameter p ON p.kode = x.kode
JOIN sys_user u      ON u.username = 'admin'
WHERE NOT EXISTS (
  SELECT 1 FROM mst_parameter_nilai n
  WHERE n.parameter_id = p.id AND n.kebun_id IS NULL
);

-- -------------------------------------------------------------
-- 4. View untuk API: satu baris per blok aktif + analisa AKTIF terakhir.
--    status_data : BELUM (belum pernah dianalisa) / KEDALUWARSA / TERKINI
--    ph_status   : RENDAH / NORMAL / TINGGI (ambang dari parameter)
-- -------------------------------------------------------------
CREATE OR REPLACE VIEW v_ds01_tanah AS
SELECT
  b.blok_id, b.kode_lengkap, b.kode_blok,
  b.kebun_id, b.kebun_kode, b.kebun_nama,
  b.afdeling_id, b.afdeling_kode, b.afdeling_nama,
  b.luas_ha, b.tahun_tanam, b.umur_tahun, b.status AS status_blok,
  b.jenis_tanah, b.topografi,
  t.id AS analisa_id, t.tgl_sampling, t.lab, t.no_laporan,
  t.ph_h2o, t.c_organik_pct, t.n_total_pct, t.p_tersedia_ppm, t.k_dd_cmol, t.ktk_cmol,
  t.pasir_pct, t.debu_pct, t.liat_pct, t.kedalaman_gambut_cm, t.drainase,
  t.kelas_kesesuaian, t.faktor_pembatas, t.rekomendasi,
  ROUND(DATEDIFF(CURDATE(), t.tgl_sampling) / 365.25, 1) AS umur_analisa_tahun,
  (SELECT COUNT(*) FROM ds01_analisa_tanah c WHERE c.blok_id = b.blok_id AND c.status = 'AKTIF') AS jumlah_analisa,
  CASE
    WHEN t.id IS NULL THEN 'BELUM'
    WHEN DATEDIFF(CURDATE(), t.tgl_sampling) / 365.25
         > fn_param('UMUR_MAKS_ANALISA_TANAH', b.kebun_id, CURDATE()) THEN 'KEDALUWARSA'
    ELSE 'TERKINI'
  END AS status_data,
  CASE
    WHEN t.ph_h2o IS NULL THEN NULL
    WHEN t.ph_h2o < fn_param('PH_TANAH_MIN',  b.kebun_id, CURDATE()) THEN 'RENDAH'
    WHEN t.ph_h2o > fn_param('PH_TANAH_MAKS', b.kebun_id, CURDATE()) THEN 'TINGGI'
    ELSE 'NORMAL'
  END AS ph_status
FROM v_blok_lengkap b
LEFT JOIN ds01_analisa_tanah t
  ON t.id = (SELECT x.id FROM ds01_analisa_tanah x
              WHERE x.blok_id = b.blok_id AND x.status = 'AKTIF'
              ORDER BY x.tgl_sampling DESC, x.id DESC LIMIT 1)
WHERE b.aktif = 1;

-- -------------------------------------------------------------
-- 5. Nyalakan menu DS-01
-- -------------------------------------------------------------
UPDATE sys_menu SET tersedia = 1 WHERE kode = 'DS01';

INSERT IGNORE INTO sys_migration (file_name, description)
VALUES ('0301_ds01_tanah.sql', 'M03: ds01_analisa_tanah + trigger, 3 parameter tanah, v_ds01_tanah, menu DS01 aktif');
