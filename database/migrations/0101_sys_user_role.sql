-- =============================================================
-- ELP Replanting · Migrasi 0101 · M01
-- Peran (role), akun user, dan relasi user-peran.
-- Aman dijalankan ulang.
-- =============================================================

SET NAMES utf8mb4;
USE elp_replanting;

-- -------------------------------------------------------------
-- 1. Peran. Kode dipakai di program (M02), nama untuk tampilan.
-- -------------------------------------------------------------
CREATE TABLE IF NOT EXISTS sys_role (
  id         SMALLINT UNSIGNED NOT NULL AUTO_INCREMENT,
  kode       VARCHAR(20)  NOT NULL,
  nama       VARCHAR(80)  NOT NULL,
  deskripsi  VARCHAR(255) NULL,
  urutan     TINYINT UNSIGNED NOT NULL DEFAULT 0,
  aktif      TINYINT(1)   NOT NULL DEFAULT 1,
  created_at DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_sys_role_kode (kode),
  CONSTRAINT ck_sys_role_kode CHECK (kode REGEXP '^[A-Z_]{3,20}$')
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  COMMENT='Peran pengguna dashboard';

INSERT INTO sys_role (kode, nama, deskripsi, urutan) VALUES
  ('ADMIN',    'Admin Sistem',          'Kelola user, peran, master data, dan persetujuan teknis', 1),
  ('MGMT',     'Manajemen',             'Melihat ringkasan, KPI, alert; menyetujui ambang KPI',    2),
  ('PLANNER',  'Perencana Replanting',  'Menyusun master plan RP dan kriteria pemilihan blok',     3),
  ('AGRONOMI', 'Agronomi',              'Data tanah, SPH standar, curah hujan dan jendela tanam',  4),
  ('BIBIT',    'Pembibitan',            'Kebutuhan dan produksi kecambah/bibit, persen afkir',     5),
  ('PROC',     'Pengadaan',             'PR/PO/GR kecambah dan material, lead time',               6),
  ('KEBUN',    'Operasional Kebun',     'Input eksekusi replanting dan penanaman harian afdeling', 7)
ON DUPLICATE KEY UPDATE
  nama = VALUES(nama), deskripsi = VALUES(deskripsi), urutan = VALUES(urutan);

-- -------------------------------------------------------------
-- 2. User. Password disimpan sebagai hash bcrypt (PHP password_hash),
--    tidak pernah sebagai teks biasa.
-- -------------------------------------------------------------
CREATE TABLE IF NOT EXISTS sys_user (
  id              INT UNSIGNED NOT NULL AUTO_INCREMENT,
  username        VARCHAR(50)  NOT NULL,
  nama_lengkap    VARCHAR(100) NOT NULL,
  email           VARCHAR(120) NULL,
  password_hash   VARCHAR(255) NOT NULL,
  wajib_ganti_pw  TINYINT(1)   NOT NULL DEFAULT 1,
  aktif           TINYINT(1)   NOT NULL DEFAULT 1,
  gagal_login     TINYINT UNSIGNED NOT NULL DEFAULT 0,
  last_login_at   DATETIME     NULL,
  created_at      DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at      DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_sys_user_username (username),
  UNIQUE KEY uq_sys_user_email (email),
  CONSTRAINT ck_sys_user_username CHECK (username REGEXP '^[a-z0-9._]{3,50}$'),
  CONSTRAINT ck_sys_user_email    CHECK (email IS NULL OR email LIKE '%_@_%._%')
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  COMMENT='Akun pengguna';

-- -------------------------------------------------------------
-- 3. Relasi user <-> peran (satu user boleh punya lebih dari satu peran)
-- -------------------------------------------------------------
CREATE TABLE IF NOT EXISTS sys_user_role (
  user_id    INT UNSIGNED      NOT NULL,
  role_id    SMALLINT UNSIGNED NOT NULL,
  created_at DATETIME          NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id, role_id),
  KEY ix_sys_user_role_role (role_id),
  CONSTRAINT fk_sys_user_role_user FOREIGN KEY (user_id) REFERENCES sys_user (id) ON DELETE CASCADE,
  CONSTRAINT fk_sys_user_role_role FOREIGN KEY (role_id) REFERENCES sys_role (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  COMMENT='Peran yang dimiliki tiap user';

-- -------------------------------------------------------------
-- 4. Akun admin awal. Password awal: ElpLokal#2026 (wajib diganti, M02).
--    INSERT IGNORE: bila admin sudah ada, password tidak direset.
-- -------------------------------------------------------------
INSERT IGNORE INTO sys_user (username, nama_lengkap, email, password_hash, wajib_ganti_pw)
VALUES ('admin', 'Administrator ELP', NULL,
        '$2y$10$6AIe3ly40HEyKPEOBW/gg.chnOa7sTVlTQOH.1/PZJzuBqJiPQVDS', 1);

INSERT IGNORE INTO sys_user_role (user_id, role_id)
SELECT u.id, r.id
FROM sys_user u
JOIN sys_role r ON r.kode = 'ADMIN'
WHERE u.username = 'admin';

-- -------------------------------------------------------------
-- Catat migrasi
-- -------------------------------------------------------------
INSERT IGNORE INTO sys_migration (file_name, description)
VALUES ('0101_sys_user_role.sql', 'M01: sys_role (7 peran), sys_user, sys_user_role, akun admin');
