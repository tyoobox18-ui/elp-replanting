-- =============================================================
-- ELP Replanting · Migrasi 0201 · M02
-- Menu aplikasi, matriks akses peran x menu, log aktivitas,
-- kolom kunci akun. Butuh: 0101-0105.
-- Jalankan lewat phpMyAdmin > Import (berisi DELIMITER).
-- Aman dijalankan ulang: perubahan matriks yang dibuat admin
-- lewat aplikasi TIDAK ditimpa.
-- =============================================================

SET NAMES utf8mb4;
USE elp_replanting;

-- -------------------------------------------------------------
-- 1. Kolom tambahan di sys_user
--    terkunci_sampai : diisi setelah 5x salah password (15 menit)
--    pw_diganti_at   : kapan password terakhir diganti
-- -------------------------------------------------------------
ALTER TABLE sys_user
  ADD COLUMN IF NOT EXISTS terkunci_sampai DATETIME NULL AFTER gagal_login,
  ADD COLUMN IF NOT EXISTS pw_diganti_at   DATETIME NULL AFTER terkunci_sampai;

-- -------------------------------------------------------------
-- 2. Menu aplikasi
--    hak_tersedia : hak yang masuk akal untuk menu ini
--      L = Lihat, I = Input (tambah), U = Ubah, S = Setujui, E = Ekspor
--    tersedia     : 1 bila halamannya sudah dibangun.
--                   Modul berikutnya menyalakan menunya sendiri.
-- -------------------------------------------------------------
CREATE TABLE IF NOT EXISTS sys_menu (
  id            SMALLINT UNSIGNED NOT NULL AUTO_INCREMENT,
  kode          VARCHAR(20)  NOT NULL,
  nama          VARCHAR(80)  NOT NULL,
  grup          VARCHAR(20)  NOT NULL,
  url           VARCHAR(120) NULL,
  modul         CHAR(3)      NOT NULL,
  urutan        SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  hak_tersedia  VARCHAR(5)   NOT NULL DEFAULT 'L',
  tersedia      TINYINT(1)   NOT NULL DEFAULT 0,
  aktif         TINYINT(1)   NOT NULL DEFAULT 1,
  created_at    DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_sys_menu_kode (kode),
  CONSTRAINT ck_sys_menu_kode  CHECK (kode REGEXP '^[A-Z0-9_]{2,20}$'),
  CONSTRAINT ck_sys_menu_grup  CHECK (grup IN ('RINGKASAN','DATA','ANALISA','PANDUAN','ADMIN')),
  CONSTRAINT ck_sys_menu_modul CHECK (modul REGEXP '^M[0-9]{2}$'),
  CONSTRAINT ck_sys_menu_hak   CHECK (hak_tersedia REGEXP '^L?I?U?S?E?$' AND hak_tersedia LIKE 'L%')
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  COMMENT='Daftar menu aplikasi';

INSERT INTO sys_menu (kode, nama, grup, url, modul, urutan, hak_tersedia, tersedia) VALUES
  ('DASHBOARD',   'Dashboard & peta risiko',     'RINGKASAN', 'dashboard.html',   'M12', 10, 'LE',    0),
  ('DS01',        'DS-01 Kondisi tanah',         'DATA',      'ds01.html',        'M03', 20, 'LIUE',  0),
  ('DS02',        'DS-02 Master plan RP',        'DATA',      'ds02.html',        'M04', 21, 'LIUSE', 0),
  ('DS03',        'DS-03 Kebutuhan kecambah',    'DATA',      'ds03.html',        'M05', 22, 'LIUSE', 0),
  ('DS04',        'DS-04 Produksi kecambah',     'DATA',      'ds04.html',        'M06', 23, 'LIUE',  0),
  ('DS05',        'DS-05 PR · PO · GR',          'DATA',      'ds05.html',        'M07', 24, 'LIUE',  0),
  ('DS06',        'DS-06 Eksekusi replanting',   'DATA',      'ds06.html',        'M08', 25, 'LIUE',  0),
  ('DS07',        'DS-07 Penanaman',             'DATA',      'ds07.html',        'M08', 26, 'LIUE',  0),
  ('DS08',        'DS-08 Curah hujan IoT',       'DATA',      'ds08.html',        'M09', 27, 'LIUE',  0),
  ('ALERT',       'Peringatan (alert)',          'ANALISA',   'alert.html',       'M11', 30, 'LUE',   0),
  ('PANDUAN',     'Panduan data & SOP',          'PANDUAN',   'panduan.html',     'M13', 40, 'LIUE',  0),
  ('RUMUS',       'Pengaturan rumus & aturan',   'PANDUAN',   'rumus.html',       'M13', 41, 'LIUSE', 0),
  ('ADM_USER',    'Pengguna & hak akses',        'ADMIN',     'admin-user.html',  'M02', 50, 'LIU',   1),
  ('ADM_LOG',     'Log aktivitas',               'ADMIN',     'admin-log.html',   'M02', 51, 'LE',    1),
  ('ADM_DIAGRAM', 'Diagram relasi database',     'ADMIN',     'diagram-db.html',  'M13', 52, 'L',     0)
ON DUPLICATE KEY UPDATE
  nama = VALUES(nama), grup = VALUES(grup), url = VALUES(url), modul = VALUES(modul),
  urutan = VALUES(urutan), hak_tersedia = VALUES(hak_tersedia);
-- Catatan: kolom "tersedia" sengaja tidak ditimpa saat dijalankan ulang,
-- agar menu yang sudah dinyalakan modul berikutnya tidak mati lagi.
UPDATE sys_menu SET tersedia = 1 WHERE kode IN ('ADM_USER','ADM_LOG');

-- -------------------------------------------------------------
-- 3. Matriks akses: peran x menu.
--    Ada baris = peran boleh melihat menu. Hak lain per kolom.
-- -------------------------------------------------------------
CREATE TABLE IF NOT EXISTS sys_role_menu (
  role_id     SMALLINT UNSIGNED NOT NULL,
  menu_id     SMALLINT UNSIGNED NOT NULL,
  lihat       TINYINT(1) NOT NULL DEFAULT 1,
  input       TINYINT(1) NOT NULL DEFAULT 0,
  ubah        TINYINT(1) NOT NULL DEFAULT 0,
  setuju      TINYINT(1) NOT NULL DEFAULT 0,
  ekspor      TINYINT(1) NOT NULL DEFAULT 0,
  updated_by  INT UNSIGNED NULL,
  updated_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (role_id, menu_id),
  KEY ix_sys_role_menu_menu (menu_id),
  CONSTRAINT fk_sys_role_menu_role FOREIGN KEY (role_id)    REFERENCES sys_role (id) ON DELETE CASCADE,
  CONSTRAINT fk_sys_role_menu_menu FOREIGN KEY (menu_id)    REFERENCES sys_menu (id) ON DELETE CASCADE,
  CONSTRAINT fk_sys_role_menu_user FOREIGN KEY (updated_by) REFERENCES sys_user (id) ON DELETE SET NULL,
  CONSTRAINT ck_sys_role_menu_lihat CHECK (lihat = 1)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  COMMENT='Hak akses peran per menu (L/I/U/S/E)';

-- -------------------------------------------------------------
-- 4. Log aktivitas (login, ganti password, perubahan user & akses)
-- -------------------------------------------------------------
CREATE TABLE IF NOT EXISTS sys_audit_log (
  id        BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  waktu     DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  user_id   INT UNSIGNED NULL,
  username  VARCHAR(50)  NULL,
  aksi      VARCHAR(30)  NOT NULL,
  objek     VARCHAR(80)  NULL,
  detail    VARCHAR(1000) NULL,
  ip        VARCHAR(45)  NULL,
  PRIMARY KEY (id),
  KEY ix_sys_audit_waktu (waktu),
  KEY ix_sys_audit_user (user_id),
  KEY ix_sys_audit_aksi (aksi),
  CONSTRAINT fk_sys_audit_user FOREIGN KEY (user_id) REFERENCES sys_user (id) ON DELETE SET NULL,
  CONSTRAINT ck_sys_audit_aksi CHECK (aksi REGEXP '^[A-Z_]{3,30}$')
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  COMMENT='Jejak aktivitas pengguna';

-- -------------------------------------------------------------
-- 5. Penjaga data matriks akses
--    a. hak yang diberikan harus ada di hak_tersedia menu
--    b. peran ADMIN wajib tetap punya Lihat + Ubah di ADM_USER
--       (agar admin tidak mengunci dirinya sendiri)
-- -------------------------------------------------------------
DROP PROCEDURE IF EXISTS sp_validasi_role_menu;
DROP TRIGGER IF EXISTS trg_role_menu_bi;
DROP TRIGGER IF EXISTS trg_role_menu_bu;
DROP TRIGGER IF EXISTS trg_role_menu_bd;

DELIMITER $$

CREATE PROCEDURE sp_validasi_role_menu(
  IN p_role_id SMALLINT UNSIGNED, IN p_menu_id SMALLINT UNSIGNED,
  IN p_input TINYINT, IN p_ubah TINYINT, IN p_setuju TINYINT, IN p_ekspor TINYINT)
BEGIN
  DECLARE v_hak  VARCHAR(5);
  DECLARE v_menu VARCHAR(20);
  DECLARE v_role VARCHAR(20);
  DECLARE v_msg  VARCHAR(255);

  SELECT hak_tersedia, kode INTO v_hak, v_menu FROM sys_menu WHERE id = p_menu_id;
  SELECT kode INTO v_role FROM sys_role WHERE id = p_role_id;

  IF (p_input = 1 AND INSTR(v_hak, 'I') = 0)
     OR (p_ubah = 1 AND INSTR(v_hak, 'U') = 0)
     OR (p_setuju = 1 AND INSTR(v_hak, 'S') = 0)
     OR (p_ekspor = 1 AND INSTR(v_hak, 'E') = 0) THEN
    SET v_msg = CONCAT('Menu ', v_menu, ' hanya mengenal hak ', v_hak, '. Hak lain tidak bisa diberikan.');
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = v_msg;
  END IF;

  IF v_role = 'ADMIN' AND v_menu = 'ADM_USER' AND p_ubah = 0 THEN
    SIGNAL SQLSTATE '45000'
      SET MESSAGE_TEXT = 'Peran ADMIN wajib tetap punya hak Lihat dan Ubah di menu Pengguna & hak akses.';
  END IF;
END$$

CREATE TRIGGER trg_role_menu_bi BEFORE INSERT ON sys_role_menu FOR EACH ROW
BEGIN
  CALL sp_validasi_role_menu(NEW.role_id, NEW.menu_id, NEW.input, NEW.ubah, NEW.setuju, NEW.ekspor);
END$$

CREATE TRIGGER trg_role_menu_bu BEFORE UPDATE ON sys_role_menu FOR EACH ROW
BEGIN
  CALL sp_validasi_role_menu(NEW.role_id, NEW.menu_id, NEW.input, NEW.ubah, NEW.setuju, NEW.ekspor);
END$$

CREATE TRIGGER trg_role_menu_bd BEFORE DELETE ON sys_role_menu FOR EACH ROW
BEGIN
  IF EXISTS (SELECT 1 FROM sys_role r JOIN sys_menu m ON m.id = OLD.menu_id
             WHERE r.id = OLD.role_id AND r.kode = 'ADMIN' AND m.kode = 'ADM_USER') THEN
    SIGNAL SQLSTATE '45000'
      SET MESSAGE_TEXT = 'Akses ADMIN ke menu Pengguna & hak akses tidak boleh dihapus.';
  END IF;
END$$

DELIMITER ;

-- -------------------------------------------------------------
-- 6. Matriks bawaan (INSERT IGNORE: perubahan admin tidak ditimpa)
--    Huruf = hak yang diberikan: L I U S E
-- -------------------------------------------------------------

-- ADMIN: semua menu, semua hak yang tersedia
INSERT IGNORE INTO sys_role_menu (role_id, menu_id, lihat, input, ubah, setuju, ekspor)
SELECT r.id, m.id, 1,
       INSTR(m.hak_tersedia, 'I') > 0, INSTR(m.hak_tersedia, 'U') > 0,
       INSTR(m.hak_tersedia, 'S') > 0, INSTR(m.hak_tersedia, 'E') > 0
FROM sys_role r CROSS JOIN sys_menu m
WHERE r.kode = 'ADMIN';

-- Peran lain
INSERT IGNORE INTO sys_role_menu (role_id, menu_id, lihat, input, ubah, setuju, ekspor)
SELECT r.id, m.id, 1,
       INSTR(x.hak, 'I') > 0, INSTR(x.hak, 'U') > 0,
       INSTR(x.hak, 'S') > 0, INSTR(x.hak, 'E') > 0
FROM (
            SELECT 'MGMT' AS peran, 'DASHBOARD' AS menu, 'LE' AS hak
  UNION ALL SELECT 'MGMT', 'DS01', 'LE'
  UNION ALL SELECT 'MGMT', 'DS02', 'LSE'
  UNION ALL SELECT 'MGMT', 'DS03', 'LSE'
  UNION ALL SELECT 'MGMT', 'DS04', 'LE'
  UNION ALL SELECT 'MGMT', 'DS05', 'LE'
  UNION ALL SELECT 'MGMT', 'DS06', 'LE'
  UNION ALL SELECT 'MGMT', 'DS07', 'LE'
  UNION ALL SELECT 'MGMT', 'DS08', 'LE'
  UNION ALL SELECT 'MGMT', 'ALERT', 'LE'
  UNION ALL SELECT 'MGMT', 'PANDUAN', 'L'
  UNION ALL SELECT 'MGMT', 'RUMUS', 'LSE'

  UNION ALL SELECT 'PLANNER', 'DASHBOARD', 'LE'
  UNION ALL SELECT 'PLANNER', 'DS01', 'LE'
  UNION ALL SELECT 'PLANNER', 'DS02', 'LIUE'
  UNION ALL SELECT 'PLANNER', 'DS03', 'LE'
  UNION ALL SELECT 'PLANNER', 'DS04', 'LE'
  UNION ALL SELECT 'PLANNER', 'DS05', 'LE'
  UNION ALL SELECT 'PLANNER', 'DS06', 'LE'
  UNION ALL SELECT 'PLANNER', 'DS07', 'LE'
  UNION ALL SELECT 'PLANNER', 'DS08', 'LE'
  UNION ALL SELECT 'PLANNER', 'ALERT', 'LUE'
  UNION ALL SELECT 'PLANNER', 'PANDUAN', 'L'
  UNION ALL SELECT 'PLANNER', 'RUMUS', 'LIU'

  UNION ALL SELECT 'AGRONOMI', 'DASHBOARD', 'LE'
  UNION ALL SELECT 'AGRONOMI', 'DS01', 'LIUE'
  UNION ALL SELECT 'AGRONOMI', 'DS02', 'LE'
  UNION ALL SELECT 'AGRONOMI', 'DS03', 'LUSE'
  UNION ALL SELECT 'AGRONOMI', 'DS06', 'LE'
  UNION ALL SELECT 'AGRONOMI', 'DS07', 'LE'
  UNION ALL SELECT 'AGRONOMI', 'DS08', 'LUE'
  UNION ALL SELECT 'AGRONOMI', 'ALERT', 'LUE'
  UNION ALL SELECT 'AGRONOMI', 'PANDUAN', 'L'
  UNION ALL SELECT 'AGRONOMI', 'RUMUS', 'LIU'

  UNION ALL SELECT 'BIBIT', 'DASHBOARD', 'LE'
  UNION ALL SELECT 'BIBIT', 'DS02', 'LE'
  UNION ALL SELECT 'BIBIT', 'DS03', 'LIUE'
  UNION ALL SELECT 'BIBIT', 'DS04', 'LIUE'
  UNION ALL SELECT 'BIBIT', 'DS05', 'LE'
  UNION ALL SELECT 'BIBIT', 'ALERT', 'LUE'
  UNION ALL SELECT 'BIBIT', 'PANDUAN', 'L'
  UNION ALL SELECT 'BIBIT', 'RUMUS', 'LIU'

  UNION ALL SELECT 'PROC', 'DASHBOARD', 'LE'
  UNION ALL SELECT 'PROC', 'DS03', 'LE'
  UNION ALL SELECT 'PROC', 'DS04', 'LE'
  UNION ALL SELECT 'PROC', 'DS05', 'LIUE'
  UNION ALL SELECT 'PROC', 'ALERT', 'LUE'
  UNION ALL SELECT 'PROC', 'PANDUAN', 'L'
  UNION ALL SELECT 'PROC', 'RUMUS', 'LIU'

  UNION ALL SELECT 'KEBUN', 'DASHBOARD', 'L'
  UNION ALL SELECT 'KEBUN', 'DS02', 'L'
  UNION ALL SELECT 'KEBUN', 'DS06', 'LIU'
  UNION ALL SELECT 'KEBUN', 'DS07', 'LIU'
  UNION ALL SELECT 'KEBUN', 'DS08', 'L'
  UNION ALL SELECT 'KEBUN', 'ALERT', 'LU'
  UNION ALL SELECT 'KEBUN', 'PANDUAN', 'L'
) x
JOIN sys_role r ON r.kode = x.peran
JOIN sys_menu m ON m.kode = x.menu;

-- -------------------------------------------------------------
-- 7. View hak efektif per user (gabungan semua perannya).
--    Dipakai API me.php dan pemeriksaan hak di setiap endpoint.
-- -------------------------------------------------------------
CREATE OR REPLACE VIEW v_akses_user AS
SELECT u.id            AS user_id,
       u.username,
       m.id            AS menu_id,
       m.kode          AS menu_kode,
       m.nama          AS menu_nama,
       m.grup,
       m.url,
       m.modul,
       m.urutan,
       m.tersedia,
       MAX(rm.lihat)   AS lihat,
       MAX(rm.input)   AS input,
       MAX(rm.ubah)    AS ubah,
       MAX(rm.setuju)  AS setuju,
       MAX(rm.ekspor)  AS ekspor
FROM sys_user u
JOIN sys_user_role ur ON ur.user_id = u.id
JOIN sys_role r       ON r.id = ur.role_id AND r.aktif = 1
JOIN sys_role_menu rm ON rm.role_id = r.id
JOIN sys_menu m       ON m.id = rm.menu_id AND m.aktif = 1
WHERE u.aktif = 1
GROUP BY u.id, u.username, m.id, m.kode, m.nama, m.grup, m.url, m.modul, m.urutan, m.tersedia;

-- -------------------------------------------------------------
-- Catat migrasi
-- -------------------------------------------------------------
INSERT IGNORE INTO sys_migration (file_name, description)
VALUES ('0201_sys_menu_akses.sql', 'M02: sys_menu (15), sys_role_menu L/I/U/S/E, sys_audit_log, v_akses_user, trigger penjaga');
