-- =============================================================
-- ELP Replanting · Migrasi 0102 · M01
-- Hierarki organisasi: kebun -> afdeling, dan cakupan kebun per user.
-- Butuh: 0101. Aman dijalankan ulang.
-- =============================================================

SET NAMES utf8mb4;
USE elp_replanting;

-- -------------------------------------------------------------
-- 1. Kebun (estate)
-- -------------------------------------------------------------
CREATE TABLE IF NOT EXISTS mst_kebun (
  id          SMALLINT UNSIGNED NOT NULL AUTO_INCREMENT,
  kode        VARCHAR(10)  NOT NULL,
  nama        VARCHAR(100) NOT NULL,
  provinsi    VARCHAR(60)  NULL,
  kabupaten   VARCHAR(60)  NULL,
  lat         DECIMAL(9,6) NULL,
  lon         DECIMAL(9,6) NULL,
  aktif       TINYINT(1)   NOT NULL DEFAULT 1,
  created_at  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_mst_kebun_kode (kode),
  CONSTRAINT ck_mst_kebun_kode CHECK (kode REGEXP '^[A-Z0-9]{2,10}$'),
  CONSTRAINT ck_mst_kebun_lat  CHECK (lat IS NULL OR lat BETWEEN -11 AND 6),
  CONSTRAINT ck_mst_kebun_lon  CHECK (lon IS NULL OR lon BETWEEN 95 AND 141)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  COMMENT='Master kebun';

-- -------------------------------------------------------------
-- 2. Afdeling. Kode unik di dalam satu kebun (AFD01 boleh ada di tiap kebun).
-- -------------------------------------------------------------
CREATE TABLE IF NOT EXISTS mst_afdeling (
  id          SMALLINT UNSIGNED NOT NULL AUTO_INCREMENT,
  kebun_id    SMALLINT UNSIGNED NOT NULL,
  kode        VARCHAR(10)  NOT NULL,
  nama        VARCHAR(100) NOT NULL,
  asisten     VARCHAR(100) NULL,
  aktif       TINYINT(1)   NOT NULL DEFAULT 1,
  created_at  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_mst_afdeling_kode (kebun_id, kode),
  CONSTRAINT fk_mst_afdeling_kebun FOREIGN KEY (kebun_id) REFERENCES mst_kebun (id),
  CONSTRAINT ck_mst_afdeling_kode CHECK (kode REGEXP '^[A-Z0-9]{2,10}$')
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  COMMENT='Master afdeling per kebun';

-- -------------------------------------------------------------
-- 3. Cakupan kebun per user.
--    Tanpa baris untuk seorang user = user boleh melihat SEMUA kebun.
--    Ada baris = user hanya melihat kebun yang tercantum.
-- -------------------------------------------------------------
CREATE TABLE IF NOT EXISTS sys_user_kebun (
  user_id    INT UNSIGNED      NOT NULL,
  kebun_id   SMALLINT UNSIGNED NOT NULL,
  created_at DATETIME          NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id, kebun_id),
  KEY ix_sys_user_kebun_kebun (kebun_id),
  CONSTRAINT fk_sys_user_kebun_user  FOREIGN KEY (user_id)  REFERENCES sys_user (id) ON DELETE CASCADE,
  CONSTRAINT fk_sys_user_kebun_kebun FOREIGN KEY (kebun_id) REFERENCES mst_kebun (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  COMMENT='Pembatasan data per kebun untuk user tertentu';

INSERT IGNORE INTO sys_migration (file_name, description)
VALUES ('0102_mst_kebun_afdeling.sql', 'M01: mst_kebun, mst_afdeling, sys_user_kebun');
