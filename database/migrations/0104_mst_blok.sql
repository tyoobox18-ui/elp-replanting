-- =============================================================
-- ELP Replanting · Migrasi 0104 · M01
-- Master blok (unit terkecil) + view v_blok_lengkap untuk API.
-- Butuh: 0102, 0103. Aman dijalankan ulang.
-- =============================================================

SET NAMES utf8mb4;
USE elp_replanting;

CREATE TABLE IF NOT EXISTS mst_blok (
  id              INT UNSIGNED NOT NULL AUTO_INCREMENT,
  afdeling_id     SMALLINT UNSIGNED NOT NULL,
  kode            VARCHAR(12)  NOT NULL COMMENT 'Kode blok, unik di dalam afdeling',
  luas_ha         DECIMAL(8,2) NOT NULL COMMENT 'Luas tanam (ha)',
  tahun_tanam     SMALLINT UNSIGNED NOT NULL COMMENT 'Tahun tanam tegakan yang sekarang berdiri',
  sph_aktual      SMALLINT UNSIGNED NULL COMMENT 'Pokok per ha hasil sensus terakhir',
  tgl_sensus      DATE         NULL,
  varietas        VARCHAR(60)  NULL,
  jenis_tanah     VARCHAR(12)  NOT NULL DEFAULT 'MINERAL',
  topografi       VARCHAR(14)  NOT NULL DEFAULT 'DATAR',
  status          VARCHAR(12)  NOT NULL DEFAULT 'TM',
  stasiun_iot_id  SMALLINT UNSIGNED NULL COMMENT 'Stasiun hujan acuan blok ini',
  lat             DECIMAL(9,6) NULL COMMENT 'Titik tengah blok',
  lon             DECIMAL(9,6) NULL,
  geojson         LONGTEXT     NULL COMMENT 'Batas blok (GeoJSON Polygon) untuk peta Leaflet',
  aktif           TINYINT(1)   NOT NULL DEFAULT 1,
  created_at      DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at      DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_mst_blok_kode (afdeling_id, kode),
  KEY ix_mst_blok_status (status),
  KEY ix_mst_blok_stasiun (stasiun_iot_id),
  CONSTRAINT fk_mst_blok_afdeling FOREIGN KEY (afdeling_id)    REFERENCES mst_afdeling (id),
  CONSTRAINT fk_mst_blok_stasiun  FOREIGN KEY (stasiun_iot_id) REFERENCES mst_stasiun_iot (id),
  CONSTRAINT ck_mst_blok_kode     CHECK (kode REGEXP '^[A-Z0-9-]{1,12}$'),
  CONSTRAINT ck_mst_blok_luas     CHECK (luas_ha > 0 AND luas_ha <= 200),
  CONSTRAINT ck_mst_blok_tahun    CHECK (tahun_tanam BETWEEN 1960 AND 2100),
  CONSTRAINT ck_mst_blok_sph      CHECK (sph_aktual IS NULL OR sph_aktual <= 250),
  CONSTRAINT ck_mst_blok_tanah    CHECK (jenis_tanah IN ('MINERAL','GAMBUT','PASIR','LAINNYA')),
  CONSTRAINT ck_mst_blok_topo     CHECK (topografi IN ('DATAR','BERGELOMBANG','BERBUKIT','TERAS')),
  CONSTRAINT ck_mst_blok_status   CHECK (status IN ('TBM','TM','RENCANA_RP','PROSES_RP','NONAKTIF')),
  CONSTRAINT ck_mst_blok_lat      CHECK (lat IS NULL OR lat BETWEEN -11 AND 6),
  CONSTRAINT ck_mst_blok_lon      CHECK (lon IS NULL OR lon BETWEEN 95 AND 141),
  CONSTRAINT ck_mst_blok_geojson  CHECK (geojson IS NULL OR JSON_VALID(geojson))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  COMMENT='Master blok kebun';

-- Arti status blok:
--   TBM        = tanaman belum menghasilkan (hasil replanting baru)
--   TM         = tanaman menghasilkan
--   RENCANA_RP = masuk master plan replanting, belum dikerjakan
--   PROSES_RP  = sedang tumbang/chipping/persiapan lahan/tanam
--   NONAKTIF   = tidak dipakai (dilepas, digabung, dsb.)

-- -------------------------------------------------------------
-- Penjaga: stasiun acuan harus milik kebun yang sama dengan blok.
-- -------------------------------------------------------------
DELIMITER //

DROP TRIGGER IF EXISTS trg_blok_bi //
CREATE TRIGGER trg_blok_bi BEFORE INSERT ON mst_blok
FOR EACH ROW
BEGIN
  IF NEW.stasiun_iot_id IS NOT NULL
     AND NOT EXISTS (SELECT 1
                     FROM mst_stasiun_iot s
                     JOIN mst_afdeling a ON a.kebun_id = s.kebun_id
                     WHERE s.id = NEW.stasiun_iot_id AND a.id = NEW.afdeling_id) THEN
    SIGNAL SQLSTATE '45000'
      SET MESSAGE_TEXT = 'Blok: stasiun IoT acuan harus berada di kebun yang sama';
  END IF;
END //

DROP TRIGGER IF EXISTS trg_blok_bu //
CREATE TRIGGER trg_blok_bu BEFORE UPDATE ON mst_blok
FOR EACH ROW
BEGIN
  IF NEW.stasiun_iot_id IS NOT NULL
     AND NOT EXISTS (SELECT 1
                     FROM mst_stasiun_iot s
                     JOIN mst_afdeling a ON a.kebun_id = s.kebun_id
                     WHERE s.id = NEW.stasiun_iot_id AND a.id = NEW.afdeling_id) THEN
    SIGNAL SQLSTATE '45000'
      SET MESSAGE_TEXT = 'Blok: stasiun IoT acuan harus berada di kebun yang sama';
  END IF;
END //

DELIMITER ;

-- -------------------------------------------------------------
-- View siap pakai untuk API (M03 dst.). Umur dihitung saat dibaca,
-- jadi tidak pernah basi saat ganti tahun.
-- -------------------------------------------------------------
CREATE OR REPLACE VIEW v_blok_lengkap AS
SELECT
  b.id                                   AS blok_id,
  CONCAT(k.kode, '-', a.kode, '-', b.kode) AS kode_lengkap,
  b.kode                                 AS kode_blok,
  k.id                                   AS kebun_id,
  k.kode                                 AS kebun_kode,
  k.nama                                 AS kebun_nama,
  k.provinsi,
  a.id                                   AS afdeling_id,
  a.kode                                 AS afdeling_kode,
  a.nama                                 AS afdeling_nama,
  b.luas_ha,
  b.tahun_tanam,
  YEAR(CURDATE()) - b.tahun_tanam        AS umur_tahun,
  b.sph_aktual,
  ROUND(b.sph_aktual * b.luas_ha)        AS jumlah_pokok,
  b.tgl_sensus,
  b.varietas,
  b.jenis_tanah,
  b.topografi,
  b.status,
  s.id                                   AS stasiun_id,
  s.kode                                 AS stasiun_kode,
  s.status                               AS stasiun_status,
  b.lat,
  b.lon,
  (b.geojson IS NOT NULL)                AS ada_batas_peta,
  b.aktif,
  b.updated_at
FROM mst_blok b
JOIN mst_afdeling a      ON a.id = b.afdeling_id
JOIN mst_kebun k         ON k.id = a.kebun_id
LEFT JOIN mst_stasiun_iot s ON s.id = b.stasiun_iot_id;

INSERT IGNORE INTO sys_migration (file_name, description)
VALUES ('0104_mst_blok.sql', 'M01: mst_blok + trigger stasiun + view v_blok_lengkap');
