-- =============================================================
-- ELP Replanting · Migrasi 0103 · M01
-- Stasiun IoT: penakar hujan otomatis dan AWS (Automatic Weather Station).
-- device_id = kunci saat impor data sensor (M09).
-- Butuh: 0102. Aman dijalankan ulang.
-- =============================================================

SET NAMES utf8mb4;
USE elp_replanting;

CREATE TABLE IF NOT EXISTS mst_stasiun_iot (
  id              SMALLINT UNSIGNED NOT NULL AUTO_INCREMENT,
  kode            VARCHAR(20)  NOT NULL,
  device_id       VARCHAR(60)  NOT NULL COMMENT 'ID perangkat persis seperti di file/API sensor',
  nama            VARCHAR(100) NOT NULL,
  jenis           VARCHAR(20)  NOT NULL DEFAULT 'PENAKAR_HUJAN',
  kebun_id        SMALLINT UNSIGNED NOT NULL,
  afdeling_id     SMALLINT UNSIGNED NULL COMMENT 'Lokasi pasang, boleh kosong',
  lat             DECIMAL(9,6) NULL,
  lon             DECIMAL(9,6) NULL,
  elevasi_m       SMALLINT     NULL,
  tgl_pasang      DATE         NULL,
  interval_menit  SMALLINT UNSIGNED NOT NULL DEFAULT 60 COMMENT 'Interval kirim data normal',
  status          VARCHAR(12)  NOT NULL DEFAULT 'AKTIF',
  catatan         VARCHAR(255) NULL,
  created_at      DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at      DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_mst_stasiun_kode (kode),
  UNIQUE KEY uq_mst_stasiun_device (device_id),
  KEY ix_mst_stasiun_kebun (kebun_id),
  KEY ix_mst_stasiun_afdeling (afdeling_id),
  CONSTRAINT fk_mst_stasiun_kebun    FOREIGN KEY (kebun_id)    REFERENCES mst_kebun (id),
  CONSTRAINT fk_mst_stasiun_afdeling FOREIGN KEY (afdeling_id) REFERENCES mst_afdeling (id),
  CONSTRAINT ck_mst_stasiun_jenis    CHECK (jenis IN ('PENAKAR_HUJAN','AWS')),
  CONSTRAINT ck_mst_stasiun_status   CHECK (status IN ('AKTIF','RUSAK','NONAKTIF')),
  CONSTRAINT ck_mst_stasiun_interval CHECK (interval_menit BETWEEN 1 AND 1440),
  CONSTRAINT ck_mst_stasiun_lat      CHECK (lat IS NULL OR lat BETWEEN -11 AND 6),
  CONSTRAINT ck_mst_stasiun_lon      CHECK (lon IS NULL OR lon BETWEEN 95 AND 141)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  COMMENT='Master stasiun penakar hujan / AWS';

-- -------------------------------------------------------------
-- Penjaga: afdeling lokasi pasang harus berada di kebun yang sama.
-- -------------------------------------------------------------
DELIMITER //

DROP TRIGGER IF EXISTS trg_stasiun_bi //
CREATE TRIGGER trg_stasiun_bi BEFORE INSERT ON mst_stasiun_iot
FOR EACH ROW
BEGIN
  IF NEW.afdeling_id IS NOT NULL
     AND NOT EXISTS (SELECT 1 FROM mst_afdeling a
                     WHERE a.id = NEW.afdeling_id AND a.kebun_id = NEW.kebun_id) THEN
    SIGNAL SQLSTATE '45000'
      SET MESSAGE_TEXT = 'Stasiun: afdeling tidak berada di kebun yang dipilih';
  END IF;
END //

DROP TRIGGER IF EXISTS trg_stasiun_bu //
CREATE TRIGGER trg_stasiun_bu BEFORE UPDATE ON mst_stasiun_iot
FOR EACH ROW
BEGIN
  IF NEW.afdeling_id IS NOT NULL
     AND NOT EXISTS (SELECT 1 FROM mst_afdeling a
                     WHERE a.id = NEW.afdeling_id AND a.kebun_id = NEW.kebun_id) THEN
    SIGNAL SQLSTATE '45000'
      SET MESSAGE_TEXT = 'Stasiun: afdeling tidak berada di kebun yang dipilih';
  END IF;
END //

DELIMITER ;

INSERT IGNORE INTO sys_migration (file_name, description)
VALUES ('0103_mst_stasiun_iot.sql', 'M01: mst_stasiun_iot + trigger konsistensi kebun/afdeling');
