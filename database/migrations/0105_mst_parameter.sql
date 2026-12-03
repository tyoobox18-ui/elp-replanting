-- =============================================================
-- ELP Replanting · Migrasi 0105 · M01
-- Parameter rumus & ambang yang BERVERSI dan butuh persetujuan.
--   mst_parameter        = daftar parameter (kode, satuan, batas wajar, pemilik)
--   mst_parameter_nilai  = riwayat nilai; nilai disetujui tidak pernah ditimpa
--   v_parameter_berlaku  = nilai yang berlaku hari ini (global & per kebun)
--   fn_param(kode, kebun_id, tanggal) = ambil nilai di dalam SQL
-- Butuh: 0101, 0102. Aman dijalankan ulang.
-- =============================================================

SET NAMES utf8mb4;
USE elp_replanting;

-- -------------------------------------------------------------
-- 1. Daftar parameter
-- -------------------------------------------------------------
CREATE TABLE IF NOT EXISTS mst_parameter (
  id               SMALLINT UNSIGNED NOT NULL AUTO_INCREMENT,
  kode             VARCHAR(40)  NOT NULL,
  nama             VARCHAR(120) NOT NULL,
  kategori         VARCHAR(20)  NOT NULL,
  satuan           VARCHAR(20)  NOT NULL,
  nilai_min        DECIMAL(14,4) NULL COMMENT 'Batas bawah wajar, nilai di luar batas ditolak',
  nilai_max        DECIMAL(14,4) NULL COMMENT 'Batas atas wajar',
  boleh_per_kebun  TINYINT(1)   NOT NULL DEFAULT 0 COMMENT '1 = kebun boleh punya nilai sendiri',
  pemilik_role_id  SMALLINT UNSIGNED NOT NULL COMMENT 'Accountable (RACI-A) yang menyetujui',
  dipakai_di       VARCHAR(120) NULL COMMENT 'Modul/rumus pemakai, contoh M05 kebutuhan kecambah',
  deskripsi        VARCHAR(500) NULL,
  aktif            TINYINT(1)   NOT NULL DEFAULT 1,
  created_at       DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at       DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_mst_parameter_kode (kode),
  KEY ix_mst_parameter_pemilik (pemilik_role_id),
  CONSTRAINT fk_mst_parameter_pemilik FOREIGN KEY (pemilik_role_id) REFERENCES sys_role (id),
  CONSTRAINT ck_mst_parameter_kode     CHECK (kode REGEXP '^[A-Z0-9_]{3,40}$'),
  CONSTRAINT ck_mst_parameter_kategori CHECK (kategori IN ('AGRONOMI','PEMBIBITAN','PENGADAAN','PERENCANAAN','KPI','IOT')),
  CONSTRAINT ck_mst_parameter_rentang  CHECK (nilai_min IS NULL OR nilai_max IS NULL OR nilai_min <= nilai_max)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  COMMENT='Daftar parameter rumus & ambang';

-- -------------------------------------------------------------
-- 2. Riwayat nilai parameter
--    kebun_id NULL = nilai global (berlaku untuk semua kebun)
--    Status: DRAFT -> DIAJUKAN -> DISETUJUI / DITOLAK
--            DISETUJUI -> DIBATALKAN (satu-satunya perubahan yang boleh)
--    kunci_berlaku (kolom otomatis): mencegah dua nilai DISETUJUI
--    untuk parameter + kebun + tanggal mulai yang sama.
-- -------------------------------------------------------------
CREATE TABLE IF NOT EXISTS mst_parameter_nilai (
  id              INT UNSIGNED NOT NULL AUTO_INCREMENT,
  parameter_id    SMALLINT UNSIGNED NOT NULL,
  kebun_id        SMALLINT UNSIGNED NULL,
  nilai           DECIMAL(14,4) NOT NULL,
  berlaku_mulai   DATE          NOT NULL,
  status          VARCHAR(12)   NOT NULL DEFAULT 'DRAFT',
  alasan          VARCHAR(500)  NULL COMMENT 'Dasar perubahan: kajian, SOP, hasil uji',
  dibuat_oleh     INT UNSIGNED  NOT NULL,
  disetujui_oleh  INT UNSIGNED  NULL,
  disetujui_at    DATETIME      NULL,
  catatan_review  VARCHAR(500)  NULL,
  created_at      DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at      DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  kunci_berlaku   VARCHAR(40) AS (
                    IF(status = 'DISETUJUI',
                       CONCAT(parameter_id, '|', IFNULL(kebun_id, 0), '|', TO_DAYS(berlaku_mulai)),
                       NULL)
                  ) STORED,
  PRIMARY KEY (id),
  UNIQUE KEY uq_param_nilai_berlaku (kunci_berlaku),
  KEY ix_param_nilai_cari (parameter_id, status, berlaku_mulai),
  KEY ix_param_nilai_kebun (kebun_id),
  KEY ix_param_nilai_dibuat (dibuat_oleh),
  KEY ix_param_nilai_disetujui (disetujui_oleh),
  CONSTRAINT fk_param_nilai_parameter FOREIGN KEY (parameter_id)   REFERENCES mst_parameter (id),
  CONSTRAINT fk_param_nilai_kebun     FOREIGN KEY (kebun_id)       REFERENCES mst_kebun (id),
  CONSTRAINT fk_param_nilai_dibuat    FOREIGN KEY (dibuat_oleh)    REFERENCES sys_user (id),
  CONSTRAINT fk_param_nilai_disetujui FOREIGN KEY (disetujui_oleh) REFERENCES sys_user (id),
  CONSTRAINT ck_param_nilai_status    CHECK (status IN ('DRAFT','DIAJUKAN','DISETUJUI','DITOLAK','DIBATALKAN'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  COMMENT='Riwayat nilai parameter (berversi, dengan persetujuan)';

-- -------------------------------------------------------------
-- 3. Penjaga data (trigger) dan fungsi
-- -------------------------------------------------------------
DELIMITER //

-- Validasi bersama untuk INSERT dan UPDATE
DROP PROCEDURE IF EXISTS sp_validasi_param_nilai //
CREATE PROCEDURE sp_validasi_param_nilai (
  IN p_parameter_id   SMALLINT UNSIGNED,
  IN p_kebun_id       SMALLINT UNSIGNED,
  IN p_nilai          DECIMAL(14,4),
  IN p_status         VARCHAR(12),
  IN p_disetujui_oleh INT UNSIGNED
)
BEGIN
  DECLARE v_min   DECIMAL(14,4);
  DECLARE v_max   DECIMAL(14,4);
  DECLARE v_boleh TINYINT;

  SELECT nilai_min, nilai_max, boleh_per_kebun
    INTO v_min, v_max, v_boleh
  FROM mst_parameter WHERE id = p_parameter_id;

  IF p_kebun_id IS NOT NULL AND v_boleh = 0 THEN
    SIGNAL SQLSTATE '45000'
      SET MESSAGE_TEXT = 'Parameter ini tidak boleh punya nilai per kebun (boleh_per_kebun = 0)';
  END IF;

  IF (v_min IS NOT NULL AND p_nilai < v_min) OR (v_max IS NOT NULL AND p_nilai > v_max) THEN
    SIGNAL SQLSTATE '45000'
      SET MESSAGE_TEXT = 'Nilai parameter di luar batas wajar (nilai_min / nilai_max)';
  END IF;

  IF p_status = 'DISETUJUI' AND p_disetujui_oleh IS NULL THEN
    SIGNAL SQLSTATE '45000'
      SET MESSAGE_TEXT = 'Nilai berstatus DISETUJUI wajib mengisi disetujui_oleh';
  END IF;
END //

DROP TRIGGER IF EXISTS trg_param_nilai_bi //
CREATE TRIGGER trg_param_nilai_bi BEFORE INSERT ON mst_parameter_nilai
FOR EACH ROW
BEGIN
  CALL sp_validasi_param_nilai(NEW.parameter_id, NEW.kebun_id, NEW.nilai,
                               NEW.status, NEW.disetujui_oleh);
  IF NEW.status = 'DISETUJUI' AND NEW.disetujui_at IS NULL THEN
    SET NEW.disetujui_at = NOW();
  END IF;
END //

DROP TRIGGER IF EXISTS trg_param_nilai_bu //
CREATE TRIGGER trg_param_nilai_bu BEFORE UPDATE ON mst_parameter_nilai
FOR EACH ROW
BEGIN
  -- Nilai yang sudah disetujui/dibatalkan adalah catatan audit: isinya dikunci.
  IF OLD.status IN ('DISETUJUI','DIBATALKAN') THEN
    IF NEW.nilai <> OLD.nilai
       OR NEW.berlaku_mulai <> OLD.berlaku_mulai
       OR NEW.parameter_id <> OLD.parameter_id
       OR NOT (NEW.kebun_id <=> OLD.kebun_id) THEN
      SIGNAL SQLSTATE '45000'
        SET MESSAGE_TEXT = 'Nilai yang sudah disetujui tidak boleh diubah. Buat versi baru.';
    END IF;
    IF OLD.status = 'DIBATALKAN' AND NEW.status <> 'DIBATALKAN' THEN
      SIGNAL SQLSTATE '45000'
        SET MESSAGE_TEXT = 'Nilai yang sudah dibatalkan tidak bisa diaktifkan lagi. Buat versi baru.';
    END IF;
    IF OLD.status = 'DISETUJUI' AND NEW.status NOT IN ('DISETUJUI','DIBATALKAN') THEN
      SIGNAL SQLSTATE '45000'
        SET MESSAGE_TEXT = 'Nilai DISETUJUI hanya boleh diubah statusnya menjadi DIBATALKAN';
    END IF;
  END IF;

  CALL sp_validasi_param_nilai(NEW.parameter_id, NEW.kebun_id, NEW.nilai,
                               NEW.status, NEW.disetujui_oleh);

  IF NEW.status = 'DISETUJUI' AND OLD.status <> 'DISETUJUI' THEN
    SET NEW.disetujui_at = NOW();
  END IF;
END //

DROP TRIGGER IF EXISTS trg_param_nilai_bd //
CREATE TRIGGER trg_param_nilai_bd BEFORE DELETE ON mst_parameter_nilai
FOR EACH ROW
BEGIN
  IF OLD.status IN ('DISETUJUI','DIBATALKAN') THEN
    SIGNAL SQLSTATE '45000'
      SET MESSAGE_TEXT = 'Riwayat nilai yang sudah disetujui tidak boleh dihapus';
  END IF;
END //

-- Ambil nilai parameter yang berlaku pada tanggal tertentu.
--   p_kebun_id NULL  -> nilai global
--   p_tanggal  NULL  -> hari ini
-- Urutan pilih: nilai khusus kebun (bila ada) lebih diutamakan daripada global,
-- lalu versi dengan berlaku_mulai paling baru. Hasil NULL bila tidak ditemukan.
DROP FUNCTION IF EXISTS fn_param //
CREATE FUNCTION fn_param (
  p_kode     VARCHAR(40),
  p_kebun_id SMALLINT UNSIGNED,
  p_tanggal  DATE
) RETURNS DECIMAL(14,4)
NOT DETERMINISTIC
READS SQL DATA
BEGIN
  DECLARE v_nilai DECIMAL(14,4) DEFAULT NULL;

  SELECT n.nilai INTO v_nilai
  FROM mst_parameter_nilai n
  JOIN mst_parameter p ON p.id = n.parameter_id
  WHERE p.kode = p_kode
    AND p.aktif = 1
    AND n.status = 'DISETUJUI'
    AND n.berlaku_mulai <= IFNULL(p_tanggal, CURDATE())
    AND (n.kebun_id IS NULL OR n.kebun_id = p_kebun_id)
  ORDER BY (n.kebun_id IS NULL) ASC, n.berlaku_mulai DESC, n.id DESC
  LIMIT 1;

  RETURN v_nilai;
END //

DELIMITER ;

-- -------------------------------------------------------------
-- 4. View nilai yang berlaku hari ini (untuk panel Pengaturan Rumus)
--    Satu baris per parameter untuk nilai global, ditambah satu baris
--    per kebun yang punya nilai khusus.
-- -------------------------------------------------------------
CREATE OR REPLACE VIEW v_parameter_berlaku AS
SELECT
  p.kode,
  p.nama,
  p.kategori,
  p.satuan,
  IFNULL(k.kode, 'GLOBAL') AS cakupan,
  x.kebun_id,
  x.nilai,
  x.berlaku_mulai,
  r.nama                   AS pemilik,
  p.dipakai_di,
  x.id                     AS nilai_id
FROM (
  SELECT n.id, n.parameter_id, n.kebun_id, n.nilai, n.berlaku_mulai,
         ROW_NUMBER() OVER (PARTITION BY n.parameter_id, n.kebun_id
                            ORDER BY n.berlaku_mulai DESC, n.id DESC) AS urut
  FROM mst_parameter_nilai n
  WHERE n.status = 'DISETUJUI'
    AND n.berlaku_mulai <= CURDATE()
) x
JOIN mst_parameter p ON p.id = x.parameter_id
JOIN sys_role r      ON r.id = p.pemilik_role_id
LEFT JOIN mst_kebun k ON k.id = x.kebun_id
WHERE x.urut = 1
  AND p.aktif = 1;

-- -------------------------------------------------------------
-- 5. Daftar 16 parameter awal
-- -------------------------------------------------------------
INSERT INTO mst_parameter
  (kode, nama, kategori, satuan, nilai_min, nilai_max, boleh_per_kebun, pemilik_role_id, dipakai_di, deskripsi)
VALUES
  ('SPH_STANDAR_MINERAL',   'SPH standar tanah mineral',             'AGRONOMI',    'pokok/ha', 100, 200, 1, (SELECT id FROM sys_role WHERE kode='AGRONOMI'), 'M05 kebutuhan kecambah', 'Jumlah pokok per ha saat tanam ulang di tanah mineral'),
  ('SPH_STANDAR_GAMBUT',    'SPH standar tanah gambut',              'AGRONOMI',    'pokok/ha', 100, 200, 1, (SELECT id FROM sys_role WHERE kode='AGRONOMI'), 'M05 kebutuhan kecambah', 'Jumlah pokok per ha saat tanam ulang di tanah gambut'),
  ('PCT_CADANGAN_SISIP',    'Cadangan bibit untuk sisipan',          'PEMBIBITAN',  '%',          0,  30, 0, (SELECT id FROM sys_role WHERE kode='BIBIT'),    'M05 kebutuhan kecambah', 'Tambahan bibit untuk mengganti tanaman mati setelah tanam'),
  ('PCT_AFKIR_PN',          'Afkir pre-nursery',                     'PEMBIBITAN',  '%',          0,  50, 1, (SELECT id FROM sys_role WHERE kode='BIBIT'),    'M05, M06',               'Persentase kecambah/bibit yang dibuang di tahap pre-nursery'),
  ('PCT_AFKIR_MN',          'Afkir main-nursery',                    'PEMBIBITAN',  '%',          0,  50, 1, (SELECT id FROM sys_role WHERE kode='BIBIT'),    'M05, M06',               'Persentase bibit yang dibuang di tahap main-nursery'),
  ('UMUR_BIBIT_SIAP_TANAM', 'Umur bibit siap tanam',                 'PEMBIBITAN',  'bulan',      6,  24, 0, (SELECT id FROM sys_role WHERE kode='BIBIT'),    'M05 jadwal semai',       'Mundur dari tanggal tanam untuk menentukan tanggal semai'),
  ('LEAD_TIME_PO_KECAMBAH', 'Lead time PO sampai kecambah diterima', 'PENGADAAN',   'hari',       1, 365, 0, (SELECT id FROM sys_role WHERE kode='PROC'),     'M07, M11',               'Batas waktu normal dari PO terbit sampai GR'),
  ('UMUR_MIN_REPLANTING',   'Umur minimum layak replanting',         'PERENCANAAN', 'tahun',     15,  40, 0, (SELECT id FROM sys_role WHERE kode='PLANNER'),  'M04 kandidat blok RP',   'Blok dengan umur di atas nilai ini menjadi kandidat replanting'),
  ('SPH_MIN_PRODUKTIF',     'SPH minimum masih produktif',           'PERENCANAAN', 'pokok/ha',  50, 160, 0, (SELECT id FROM sys_role WHERE kode='PLANNER'),  'M04 kandidat blok RP',   'Blok dengan SPH di bawah nilai ini menjadi kandidat replanting'),
  ('PCT_DEVIASI_KUNING',    'Ambang deviasi status kuning',          'KPI',         '%',          1, 100, 0, (SELECT id FROM sys_role WHERE kode='MGMT'),     'M10, M11, M12',          'Realisasi menyimpang lebih dari nilai ini dari rencana = kuning'),
  ('PCT_DEVIASI_MERAH',     'Ambang deviasi status merah',           'KPI',         '%',          1, 100, 0, (SELECT id FROM sys_role WHERE kode='MGMT'),     'M10, M11, M12',          'Realisasi menyimpang lebih dari nilai ini dari rencana = merah'),
  ('CH_BULAN_KERING',       'Batas bulan kering',                    'AGRONOMI',    'mm/bulan',   0, 500, 1, (SELECT id FROM sys_role WHERE kode='AGRONOMI'), 'M09, M11',               'Curah hujan bulanan di bawah nilai ini = bulan kering'),
  ('CH_BULAN_BASAH',        'Batas bulan basah',                     'AGRONOMI',    'mm/bulan',   0, 1000, 1, (SELECT id FROM sys_role WHERE kode='AGRONOMI'), 'M09, M11',              'Curah hujan bulanan di atas nilai ini = bulan basah'),
  ('CH_MIN_TANAM',          'Curah hujan minimum untuk tanam',       'AGRONOMI',    'mm/bulan',   0, 500, 1, (SELECT id FROM sys_role WHERE kode='AGRONOMI'), 'M08, M11 jendela tanam', 'Tanam dianjurkan bila curah hujan bulan berjalan di atas nilai ini'),
  ('HARI_KERING_BERTURUT',  'Hari tanpa hujan berturut-turut',       'AGRONOMI',    'hari',       1,  60, 1, (SELECT id FROM sys_role WHERE kode='AGRONOMI'), 'M11 alert kekeringan',   'Alert kekeringan bila hari tanpa hujan mencapai nilai ini'),
  ('JAM_SENSOR_DIAM',       'Batas sensor tidak mengirim data',      'IOT',         'jam',        1, 168, 0, (SELECT id FROM sys_role WHERE kode='ADMIN'),    'M09, M11 alert sensor',  'Alert bila stasiun tidak mengirim data selama nilai ini')
ON DUPLICATE KEY UPDATE
  nama = VALUES(nama), kategori = VALUES(kategori), satuan = VALUES(satuan),
  nilai_min = VALUES(nilai_min), nilai_max = VALUES(nilai_max),
  boleh_per_kebun = VALUES(boleh_per_kebun), pemilik_role_id = VALUES(pemilik_role_id),
  dipakai_di = VALUES(dipakai_di), deskripsi = VALUES(deskripsi);

-- -------------------------------------------------------------
-- 6. Nilai awal (global, DISETUJUI admin, berlaku 1 Jan 2026).
--    Hanya diisi bila parameter belum punya nilai global sama sekali,
--    jadi menjalankan ulang tidak membuat versi ganda.
--    Angka ini titik awal umum, WAJIB dikonfirmasi pemilik (M13).
-- -------------------------------------------------------------
INSERT INTO mst_parameter_nilai
  (parameter_id, kebun_id, nilai, berlaku_mulai, status, alasan, dibuat_oleh, disetujui_oleh)
SELECT p.id, NULL, x.nilai, '2026-01-01', 'DISETUJUI',
       'Nilai awal M01, wajib dikonfirmasi pemilik parameter', u.id, u.id
FROM (
            SELECT 'SPH_STANDAR_MINERAL'   AS kode, 143 AS nilai
  UNION ALL SELECT 'SPH_STANDAR_GAMBUT',    160
  UNION ALL SELECT 'PCT_CADANGAN_SISIP',      5
  UNION ALL SELECT 'PCT_AFKIR_PN',           10
  UNION ALL SELECT 'PCT_AFKIR_MN',           15
  UNION ALL SELECT 'UMUR_BIBIT_SIAP_TANAM',  12
  UNION ALL SELECT 'LEAD_TIME_PO_KECAMBAH',  45
  UNION ALL SELECT 'UMUR_MIN_REPLANTING',    25
  UNION ALL SELECT 'SPH_MIN_PRODUKTIF',     100
  UNION ALL SELECT 'PCT_DEVIASI_KUNING',     10
  UNION ALL SELECT 'PCT_DEVIASI_MERAH',      20
  UNION ALL SELECT 'CH_BULAN_KERING',        60
  UNION ALL SELECT 'CH_BULAN_BASAH',        100
  UNION ALL SELECT 'CH_MIN_TANAM',          150
  UNION ALL SELECT 'HARI_KERING_BERTURUT',   14
  UNION ALL SELECT 'JAM_SENSOR_DIAM',        24
) x
JOIN mst_parameter p ON p.kode = x.kode
JOIN sys_user u      ON u.username = 'admin'
WHERE NOT EXISTS (
  SELECT 1 FROM mst_parameter_nilai n
  WHERE n.parameter_id = p.id AND n.kebun_id IS NULL
);

INSERT IGNORE INTO sys_migration (file_name, description)
VALUES ('0105_mst_parameter.sql', 'M01: mst_parameter (16), mst_parameter_nilai berversi, trigger, v_parameter_berlaku, fn_param');
