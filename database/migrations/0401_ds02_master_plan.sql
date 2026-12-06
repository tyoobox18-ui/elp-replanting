-- =============================================================
-- ELP Replanting · Migrasi 0401 · M04
-- DS-02 Master plan replanting (RP) + persetujuan Manajemen.
--   ds02_rencana        = satu rencana per tahun RP per kebun, berversi
--   ds02_rencana_blok   = blok di dalam rencana + target bulan tumbang & tanam
--   ds02_rencana_log    = jejak alur (buat, ajukan, tolak, setujui, revisi, ...)
--   fn_ds02_kriteria()  = rumus kandidat blok (umur & SPH dari parameter)
--   v_ds02_rencana / v_ds02_baris / v_ds02_berlaku = view untuk API & modul lain
-- Butuh: 0101-0105, 0201, 0301.
-- Jalankan lewat phpMyAdmin > Import (berisi DELIMITER).
-- Aman dijalankan ulang.
-- =============================================================

SET NAMES utf8mb4;
USE elp_replanting;

-- -------------------------------------------------------------
-- 1. Rencana (kepala). Satu baris = satu versi master plan
--    untuk satu tahun RP di satu kebun.
--
--    Alur status:
--      DRAFT --ajukan--> DIAJUKAN --setujui--> DISETUJUI --(revisi disetujui)--> DIGANTI
--        |                  |
--        |                  +--tolak / tarik--> DRAFT
--        +--batal--> DIBATALKAN
--
--    kunci_terbuka : hanya boleh ada SATU rencana DRAFT/DIAJUKAN per tahun + kebun
--    kunci_berlaku : hanya boleh ada SATU rencana DISETUJUI per tahun + kebun
-- -------------------------------------------------------------
CREATE TABLE IF NOT EXISTS ds02_rencana (
  id               INT UNSIGNED      NOT NULL AUTO_INCREMENT,
  tahun_rp         SMALLINT UNSIGNED NOT NULL COMMENT 'Tahun pelaksanaan replanting',
  kebun_id         SMALLINT UNSIGNED NOT NULL,
  versi            TINYINT UNSIGNED  NOT NULL DEFAULT 1 COMMENT 'Naik 1 setiap revisi rencana yang sudah disetujui',
  status           VARCHAR(10)       NOT NULL DEFAULT 'DRAFT',
  catatan          VARCHAR(500)      NULL COMMENT 'Catatan perencana: dasar pemilihan, asumsi',
  dibuat_oleh      INT UNSIGNED      NOT NULL,
  diajukan_oleh    INT UNSIGNED      NULL,
  diajukan_at      DATETIME          NULL,
  diputuskan_oleh  INT UNSIGNED      NULL COMMENT 'Manajemen yang menyetujui / mengembalikan terakhir',
  diputuskan_at    DATETIME          NULL,
  catatan_review   VARCHAR(500)      NULL COMMENT 'Catatan Manajemen saat menyetujui / mengembalikan',
  alasan_batal     VARCHAR(200)      NULL,
  diganti_oleh_id  INT UNSIGNED      NULL COMMENT 'Versi pengganti (diisi saat status DIGANTI)',
  created_at       DATETIME          NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at       DATETIME          NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  kunci_terbuka    VARCHAR(20) AS (
                     IF(status IN ('DRAFT','DIAJUKAN'), CONCAT(tahun_rp, '|', kebun_id), NULL)
                   ) STORED,
  kunci_berlaku    VARCHAR(20) AS (
                     IF(status = 'DISETUJUI', CONCAT(tahun_rp, '|', kebun_id), NULL)
                   ) STORED,
  PRIMARY KEY (id),
  UNIQUE KEY uq_ds02_versi    (tahun_rp, kebun_id, versi),
  UNIQUE KEY uq_ds02_terbuka  (kunci_terbuka),
  UNIQUE KEY uq_ds02_berlaku  (kunci_berlaku),
  KEY ix_ds02_status (status, tahun_rp),
  KEY ix_ds02_kebun (kebun_id),
  CONSTRAINT fk_ds02_kebun     FOREIGN KEY (kebun_id)        REFERENCES mst_kebun (id),
  CONSTRAINT fk_ds02_dibuat    FOREIGN KEY (dibuat_oleh)     REFERENCES sys_user (id),
  CONSTRAINT fk_ds02_diajukan  FOREIGN KEY (diajukan_oleh)   REFERENCES sys_user (id),
  CONSTRAINT fk_ds02_putus     FOREIGN KEY (diputuskan_oleh) REFERENCES sys_user (id),
  CONSTRAINT fk_ds02_pengganti FOREIGN KEY (diganti_oleh_id) REFERENCES ds02_rencana (id),
  CONSTRAINT ck_ds02_tahun     CHECK (tahun_rp BETWEEN 2020 AND 2100),
  CONSTRAINT ck_ds02_versi     CHECK (versi BETWEEN 1 AND 99),
  CONSTRAINT ck_ds02_status    CHECK (status IN ('DRAFT','DIAJUKAN','DISETUJUI','DIGANTI','DIBATALKAN')),
  -- IFNULL wajib: CHECK yang bernilai NULL dianggap LULUS oleh MariaDB
  CONSTRAINT ck_ds02_batal     CHECK (status <> 'DIBATALKAN' OR IFNULL(CHAR_LENGTH(alasan_batal), 0) >= 5),
  -- Pembuat (yang mengajukan) tidak boleh menyetujui rencananya sendiri
  CONSTRAINT ck_ds02_putus     CHECK (status NOT IN ('DISETUJUI','DIGANTI')
                                      OR (IFNULL(diajukan_oleh, 0) > 0
                                          AND IFNULL(diputuskan_oleh, 0) > 0
                                          AND diputuskan_oleh <> diajukan_oleh))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  COMMENT='DS-02 master plan replanting per tahun per kebun (berversi)';

-- -------------------------------------------------------------
-- 2. Blok di dalam rencana.
--    Kolom luas_ha s/d kelas_kesesuaian = SALINAN data blok saat
--    terakhir disimpan / diajukan. Setelah disetujui tidak berubah,
--    jadi angka rencana tetap sama walau master blok diubah kemudian.
--    kriteria: 'UMUR', 'SPH', 'UMUR,SPH', atau '' (di luar kriteria)
-- -------------------------------------------------------------
CREATE TABLE IF NOT EXISTS ds02_rencana_blok (
  id                INT UNSIGNED      NOT NULL AUTO_INCREMENT,
  rencana_id        INT UNSIGNED      NOT NULL,
  blok_id           INT UNSIGNED      NOT NULL,
  target_tumbang    DATE              NOT NULL COMMENT 'Bulan mulai tumbang/chipping (tanggal 1)',
  target_tanam      DATE              NOT NULL COMMENT 'Bulan target tanam (tanggal 1), dipakai M05 jadwal semai',
  alasan_khusus     VARCHAR(300)      NULL COMMENT 'Wajib bila blok di luar kriteria atau kelas tanah N',
  luas_ha           DECIMAL(8,2)      NOT NULL,
  tahun_tanam       SMALLINT UNSIGNED NOT NULL,
  sph_aktual        SMALLINT UNSIGNED NULL,
  kriteria          VARCHAR(10)       NOT NULL DEFAULT '',
  status_tanah      VARCHAR(11)       NOT NULL COMMENT 'Salinan v_ds01_tanah.status_data',
  kelas_kesesuaian  VARCHAR(2)        NULL,
  dibuat_oleh       INT UNSIGNED      NOT NULL,
  diubah_oleh       INT UNSIGNED      NULL,
  created_at        DATETIME          NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at        DATETIME          NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_ds02b_blok (rencana_id, blok_id),
  KEY ix_ds02b_blok (blok_id),
  CONSTRAINT fk_ds02b_rencana FOREIGN KEY (rencana_id)  REFERENCES ds02_rencana (id),
  CONSTRAINT fk_ds02b_blok    FOREIGN KEY (blok_id)     REFERENCES mst_blok (id),
  CONSTRAINT fk_ds02b_dibuat  FOREIGN KEY (dibuat_oleh) REFERENCES sys_user (id),
  CONSTRAINT fk_ds02b_diubah  FOREIGN KEY (diubah_oleh) REFERENCES sys_user (id),
  CONSTRAINT ck_ds02b_bulan   CHECK (DAYOFMONTH(target_tumbang) = 1 AND DAYOFMONTH(target_tanam) = 1),
  CONSTRAINT ck_ds02b_urutan  CHECK (target_tanam >= target_tumbang),
  CONSTRAINT ck_ds02b_jarak   CHECK (TIMESTAMPDIFF(MONTH, target_tumbang, target_tanam) <= 18),
  CONSTRAINT ck_ds02b_luas    CHECK (luas_ha > 0),
  CONSTRAINT ck_ds02b_krit    CHECK (kriteria IN ('', 'UMUR', 'SPH', 'UMUR,SPH')),
  CONSTRAINT ck_ds02b_tanah   CHECK (status_tanah IN ('BELUM','KEDALUWARSA','TERKINI')),
  CONSTRAINT ck_ds02b_kelas   CHECK (kelas_kesesuaian IS NULL OR kelas_kesesuaian IN ('S1','S2','S3','N'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  COMMENT='DS-02 blok dalam master plan replanting';

-- -------------------------------------------------------------
-- 3. Jejak alur rencana (tampil sebagai riwayat di halaman).
--    Hanya boleh ditambah, tidak bisa diubah atau dihapus.
-- -------------------------------------------------------------
CREATE TABLE IF NOT EXISTS ds02_rencana_log (
  id          INT UNSIGNED NOT NULL AUTO_INCREMENT,
  rencana_id  INT UNSIGNED NOT NULL,
  aksi        VARCHAR(10)  NOT NULL,
  catatan     VARCHAR(500) NULL,
  oleh        INT UNSIGNED NOT NULL,
  waktu       DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY ix_ds02log_rencana (rencana_id, waktu),
  CONSTRAINT fk_ds02log_rencana FOREIGN KEY (rencana_id) REFERENCES ds02_rencana (id),
  CONSTRAINT fk_ds02log_oleh    FOREIGN KEY (oleh)       REFERENCES sys_user (id),
  CONSTRAINT ck_ds02log_aksi    CHECK (aksi IN ('BUAT','AJUKAN','TARIK','TOLAK','SETUJUI','REVISI','DIGANTI','BATAL'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  COMMENT='DS-02 jejak alur persetujuan master plan';

-- -------------------------------------------------------------
-- 4. Rumus kandidat & penjaga data
-- -------------------------------------------------------------
DELIMITER //

-- Blok masuk kriteria replanting untuk tahun RP tertentu?
--   'UMUR'     : umur pada tahun RP >= UMUR_MIN_REPLANTING
--   'SPH'      : SPH aktual < SPH_MIN_PRODUKTIF
--   'UMUR,SPH' : keduanya
--   ''         : di luar kriteria (boleh direncanakan dengan alasan khusus)
--   NULL       : blok tidak ditemukan
DROP FUNCTION IF EXISTS fn_ds02_kriteria //
CREATE FUNCTION fn_ds02_kriteria (
  p_blok_id  INT UNSIGNED,
  p_tahun_rp SMALLINT
) RETURNS VARCHAR(10)
NOT DETERMINISTIC
READS SQL DATA
BEGIN
  DECLARE v_tahun_tanam SMALLINT DEFAULT NULL;
  DECLARE v_sph         SMALLINT DEFAULT NULL;
  DECLARE v_kebun       SMALLINT UNSIGNED DEFAULT NULL;
  DECLARE v_umur_min    DECIMAL(14,4);
  DECLARE v_sph_min     DECIMAL(14,4);

  SELECT b.tahun_tanam, b.sph_aktual, a.kebun_id
    INTO v_tahun_tanam, v_sph, v_kebun
  FROM mst_blok b
  JOIN mst_afdeling a ON a.id = b.afdeling_id
  WHERE b.id = p_blok_id;

  IF v_tahun_tanam IS NULL THEN
    RETURN NULL;
  END IF;

  SET v_umur_min = fn_param('UMUR_MIN_REPLANTING', v_kebun, CURDATE());
  SET v_sph_min  = fn_param('SPH_MIN_PRODUKTIF',   v_kebun, CURDATE());

  RETURN CONCAT_WS(',',
    IF(v_umur_min IS NOT NULL AND p_tahun_rp - v_tahun_tanam >= v_umur_min, 'UMUR', NULL),
    IF(v_sph_min IS NOT NULL AND v_sph IS NOT NULL AND v_sph < v_sph_min, 'SPH', NULL));
END //

-- ---------- kepala rencana ----------
DROP TRIGGER IF EXISTS trg_ds02_bi //
CREATE TRIGGER trg_ds02_bi BEFORE INSERT ON ds02_rencana
FOR EACH ROW
BEGIN
  IF NEW.status <> 'DRAFT' THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Rencana baru harus berstatus DRAFT';
  END IF;
END //

DROP TRIGGER IF EXISTS trg_ds02_bu //
CREATE TRIGGER trg_ds02_bu BEFORE UPDATE ON ds02_rencana
FOR EACH ROW
BEGIN
  IF NEW.tahun_rp <> OLD.tahun_rp OR NEW.kebun_id <> OLD.kebun_id
     OR NEW.versi <> OLD.versi OR NEW.dibuat_oleh <> OLD.dibuat_oleh THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Tahun, kebun, versi, dan pembuat rencana tidak boleh diubah';
  END IF;

  IF OLD.status IN ('DIGANTI','DIBATALKAN') THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Rencana yang sudah diganti / dibatalkan tidak boleh diubah';
  END IF;
  IF OLD.status = 'DISETUJUI' AND NEW.status <> 'DIGANTI' THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Rencana yang sudah disetujui dikunci. Buat revisi.';
  END IF;
  IF OLD.status = 'DIAJUKAN' AND NEW.status NOT IN ('DRAFT','DISETUJUI') THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Rencana yang diajukan hanya bisa disetujui, dikembalikan, atau ditarik';
  END IF;
  IF OLD.status = 'DRAFT' AND NEW.status NOT IN ('DRAFT','DIAJUKAN','DIBATALKAN') THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Rencana DRAFT harus diajukan dulu sebelum disetujui';
  END IF;

  -- Saat diajukan: minimal 1 blok, dan blok di luar kriteria / kelas N wajib beralasan
  IF NEW.status = 'DIAJUKAN' AND OLD.status = 'DRAFT' THEN
    IF NOT EXISTS (SELECT 1 FROM ds02_rencana_blok WHERE rencana_id = NEW.id) THEN
      SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Rencana tanpa blok tidak bisa diajukan';
    END IF;
    IF EXISTS (SELECT 1 FROM ds02_rencana_blok
               WHERE rencana_id = NEW.id
                 AND (kriteria = '' OR IFNULL(kelas_kesesuaian, '') = 'N')
                 AND IFNULL(CHAR_LENGTH(TRIM(alasan_khusus)), 0) < 10) THEN
      SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Blok di luar kriteria / kelas tanah N wajib punya alasan khusus (min. 10 karakter)';
    END IF;
    IF NEW.diajukan_oleh IS NULL THEN
      SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Rencana yang diajukan wajib mengisi diajukan_oleh';
    END IF;
    SET NEW.diajukan_at = NOW();
  END IF;

  IF NEW.status = 'DISETUJUI' AND OLD.status = 'DIAJUKAN' THEN
    SET NEW.diputuskan_at = NOW();
  END IF;
END //

DROP TRIGGER IF EXISTS trg_ds02_bd //
CREATE TRIGGER trg_ds02_bd BEFORE DELETE ON ds02_rencana
FOR EACH ROW
BEGIN
  SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Rencana tidak boleh dihapus. Gunakan status DIBATALKAN.';
END //

-- ---------- blok dalam rencana ----------
-- Validasi bersama INSERT dan UPDATE baris blok
DROP PROCEDURE IF EXISTS sp_ds02_cek_baris //
CREATE PROCEDURE sp_ds02_cek_baris (
  IN p_baris_id   INT UNSIGNED,
  IN p_rencana_id INT UNSIGNED,
  IN p_blok_id    INT UNSIGNED,
  IN p_tumbang    DATE
)
BEGIN
  DECLARE v_status   VARCHAR(10);
  DECLARE v_tahun    SMALLINT UNSIGNED;
  DECLARE v_kebun    SMALLINT UNSIGNED;
  DECLARE v_blok_kbn SMALLINT UNSIGNED;
  DECLARE v_aktif    TINYINT;
  DECLARE v_lain     SMALLINT UNSIGNED;
  DECLARE v_msg      VARCHAR(128);

  SELECT status, tahun_rp, kebun_id INTO v_status, v_tahun, v_kebun
  FROM ds02_rencana WHERE id = p_rencana_id;

  IF v_status IS NULL OR v_status <> 'DRAFT' THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Blok hanya bisa diubah saat rencana berstatus DRAFT';
  END IF;

  SELECT a.kebun_id, b.aktif INTO v_blok_kbn, v_aktif
  FROM mst_blok b JOIN mst_afdeling a ON a.id = b.afdeling_id
  WHERE b.id = p_blok_id;

  IF v_blok_kbn IS NULL OR v_blok_kbn <> v_kebun THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Blok harus berada di kebun yang sama dengan rencana';
  END IF;
  IF v_aktif <> 1 THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Blok nonaktif tidak bisa direncanakan';
  END IF;
  IF YEAR(p_tumbang) <> v_tahun THEN
    SET v_msg = CONCAT('Bulan tumbang harus di tahun ', v_tahun);
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = v_msg;
  END IF;

  -- Satu blok tidak boleh ada di rencana aktif tahun lain.
  -- (Versi lain dari rencana tahun yang sama boleh: itu revisi.)
  SELECT r.tahun_rp INTO v_lain
  FROM ds02_rencana_blok x
  JOIN ds02_rencana r ON r.id = x.rencana_id
  WHERE x.blok_id = p_blok_id
    AND x.id <> IFNULL(p_baris_id, 0)
    AND r.status IN ('DRAFT','DIAJUKAN','DISETUJUI')
    AND r.tahun_rp <> v_tahun
  LIMIT 1;
  IF v_lain IS NOT NULL THEN
    SET v_msg = CONCAT('Blok ini sudah ada di master plan tahun ', v_lain, '. Keluarkan dulu dari rencana itu.');
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = v_msg;
  END IF;
END //

DROP TRIGGER IF EXISTS trg_ds02b_bi //
CREATE TRIGGER trg_ds02b_bi BEFORE INSERT ON ds02_rencana_blok
FOR EACH ROW
BEGIN
  CALL sp_ds02_cek_baris(NULL, NEW.rencana_id, NEW.blok_id, NEW.target_tumbang);
END //

DROP TRIGGER IF EXISTS trg_ds02b_bu //
CREATE TRIGGER trg_ds02b_bu BEFORE UPDATE ON ds02_rencana_blok
FOR EACH ROW
BEGIN
  IF NEW.rencana_id <> OLD.rencana_id OR NEW.blok_id <> OLD.blok_id THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Rencana dan blok pada baris tidak boleh diganti. Hapus lalu tambah baru.';
  END IF;
  CALL sp_ds02_cek_baris(OLD.id, NEW.rencana_id, NEW.blok_id, NEW.target_tumbang);
END //

DROP TRIGGER IF EXISTS trg_ds02b_bd //
CREATE TRIGGER trg_ds02b_bd BEFORE DELETE ON ds02_rencana_blok
FOR EACH ROW
BEGIN
  IF (SELECT status FROM ds02_rencana WHERE id = OLD.rencana_id) <> 'DRAFT' THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Blok hanya bisa dikeluarkan saat rencana berstatus DRAFT';
  END IF;
END //

-- ---------- jejak alur: hanya tambah ----------
DROP TRIGGER IF EXISTS trg_ds02log_bu //
CREATE TRIGGER trg_ds02log_bu BEFORE UPDATE ON ds02_rencana_log
FOR EACH ROW
BEGIN
  SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Jejak alur rencana tidak boleh diubah';
END //

DROP TRIGGER IF EXISTS trg_ds02log_bd //
CREATE TRIGGER trg_ds02log_bd BEFORE DELETE ON ds02_rencana_log
FOR EACH ROW
BEGIN
  SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Jejak alur rencana tidak boleh dihapus';
END //

DELIMITER ;

-- -------------------------------------------------------------
-- 5. View untuk API dan modul berikutnya
-- -------------------------------------------------------------

-- Kepala rencana + ringkasan blok + nama pengguna
CREATE OR REPLACE VIEW v_ds02_rencana AS
SELECT
  r.id AS rencana_id, r.tahun_rp, r.kebun_id, k.kode AS kebun_kode, k.nama AS kebun_nama,
  r.versi, r.status, r.catatan, r.catatan_review, r.alasan_batal, r.diganti_oleh_id,
  r.dibuat_oleh,     ub.nama_lengkap AS dibuat_nama,
  r.diajukan_oleh,   ua.nama_lengkap AS diajukan_nama,   r.diajukan_at,
  r.diputuskan_oleh, up.nama_lengkap AS diputuskan_nama, r.diputuskan_at,
  r.created_at, r.updated_at,
  IFNULL(s.jumlah_blok, 0)   AS jumlah_blok,
  IFNULL(s.luas_ha, 0)       AS luas_ha,
  IFNULL(s.luar_kriteria, 0) AS luar_kriteria,
  IFNULL(s.tanah_perlu, 0)   AS tanah_perlu,
  IFNULL(s.kelas_n, 0)       AS kelas_n
FROM ds02_rencana r
JOIN mst_kebun k       ON k.id = r.kebun_id
JOIN sys_user ub       ON ub.id = r.dibuat_oleh
LEFT JOIN sys_user ua  ON ua.id = r.diajukan_oleh
LEFT JOIN sys_user up  ON up.id = r.diputuskan_oleh
LEFT JOIN (
  SELECT rencana_id,
         COUNT(*)                                     AS jumlah_blok,
         SUM(luas_ha)                                 AS luas_ha,
         SUM(kriteria = '')                           AS luar_kriteria,
         SUM(status_tanah <> 'TERKINI')               AS tanah_perlu,
         SUM(IFNULL(kelas_kesesuaian, '') = 'N')      AS kelas_n
  FROM ds02_rencana_blok
  GROUP BY rencana_id
) s ON s.rencana_id = r.id;

-- Satu baris per blok di dalam rencana (semua status)
CREATE OR REPLACE VIEW v_ds02_baris AS
SELECT
  rb.id AS baris_id, rb.rencana_id, r.tahun_rp, r.kebun_id, r.versi, r.status AS status_rencana,
  rb.blok_id, b.kode_lengkap, b.kode_blok, b.kebun_kode, b.afdeling_id, b.afdeling_kode, b.afdeling_nama,
  b.jenis_tanah, b.topografi, b.varietas, b.status AS status_blok,
  rb.luas_ha, rb.tahun_tanam, CAST(r.tahun_rp AS SIGNED) - rb.tahun_tanam AS umur_saat_rp,
  rb.sph_aktual, rb.kriteria, rb.status_tanah, rb.kelas_kesesuaian,
  rb.target_tumbang, rb.target_tanam, rb.alasan_khusus,
  rb.dibuat_oleh, rb.created_at, rb.updated_at
FROM ds02_rencana_blok rb
JOIN ds02_rencana r    ON r.id = rb.rencana_id
JOIN v_blok_lengkap b  ON b.blok_id = rb.blok_id;

-- KONTRAK untuk M05 (kebutuhan kecambah), M08 (eksekusi), M10-M12:
-- hanya blok dari rencana yang DISETUJUI (versi berlaku).
CREATE OR REPLACE VIEW v_ds02_berlaku AS
SELECT rencana_id, tahun_rp, kebun_id, kebun_kode, versi,
       blok_id, kode_lengkap, afdeling_id, afdeling_kode, jenis_tanah,
       luas_ha, target_tumbang, target_tanam
FROM v_ds02_baris
WHERE status_rencana = 'DISETUJUI';

-- -------------------------------------------------------------
-- 6. Nyalakan menu DS-02
-- -------------------------------------------------------------
UPDATE sys_menu SET tersedia = 1 WHERE kode = 'DS02';

INSERT IGNORE INTO sys_migration (file_name, description)
VALUES ('0401_ds02_master_plan.sql', 'M04: ds02_rencana (berversi) + blok + log, trigger, fn_ds02_kriteria, v_ds02_*, menu DS02 aktif');
