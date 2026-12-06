-- =============================================================
-- ELP Replanting · Migrasi 0501 · M05
-- DS-03 Kebutuhan kecambah: dihitung dari master plan yang DISETUJUI
-- (v_ds02_berlaku) dan parameter berversi (fn_param), lalu disetujui
-- Agronomi / Manajemen supaya angkanya terkunci untuk PR (M07) dan
-- produksi kecambah (M06).
--   ds03_kebutuhan       = satu versi hitungan per tahun RP per kebun
--   ds03_kebutuhan_blok  = hasil hitung per blok + penyesuaian manual
--   ds03_kebutuhan_log   = jejak alur
--   sp_ds03_hitung(id)   = SATU-SATUNYA tempat rumus kebutuhan kecambah
--   v_ds03_kebutuhan / v_ds03_baris / v_ds03_berlaku
-- Butuh: 0101-0105, 0201, 0301, 0401.
-- Jalankan lewat phpMyAdmin > Import (berisi DELIMITER).
-- Aman dijalankan ulang.
--
-- Rumus per blok (parameter dibaca per kebun, nilai hari ini):
--   SPH standar   = SPH_STANDAR_GAMBUT bila blok gambut, selain itu SPH_STANDAR_MINERAL
--   pokok tanam   = luas x SPH standar                                    (dibulatkan)
--   bibit siap    = luas x SPH x (1 + PCT_CADANGAN_SISIP)                (dibulatkan ke atas)
--   kecambah      = bibit siap mentah / ((1 - PCT_AFKIR_PN) x (1 - PCT_AFKIR_MN))   (ke atas)
--   tanggal semai = bulan target tanam (DS-02) - UMUR_BIBIT_SIAP_TANAM bulan
--   PO paling lambat = tanggal semai - LEAD_TIME_PO_KECAMBAH hari
-- Contoh 1 ha mineral: 143 x 1,05 / (0,90 x 0,85) = 196,27 kecambah
-- =============================================================

SET NAMES utf8mb4;
USE elp_replanting;

-- -------------------------------------------------------------
-- 1. Kepala hitungan. Satu baris = satu versi untuk satu tahun RP di satu kebun.
--    Alur sama dengan DS-02:
--      DRAFT --ajukan--> DIAJUKAN --setujui--> DISETUJUI --(versi baru disetujui)--> DIGANTI
--        |                  +--kembalikan / tarik--> DRAFT
--        +--batal--> DIBATALKAN
--    Nilai parameter yang dipakai DISALIN ke kepala saat dihitung,
--    jadi angka yang disetujui bisa ditelusuri walau parameter berubah.
-- -------------------------------------------------------------
CREATE TABLE IF NOT EXISTS ds03_kebutuhan (
  id               INT UNSIGNED      NOT NULL AUTO_INCREMENT,
  tahun_rp         SMALLINT UNSIGNED NOT NULL,
  kebun_id         SMALLINT UNSIGNED NOT NULL,
  versi            TINYINT UNSIGNED  NOT NULL DEFAULT 1,
  rencana_id       INT UNSIGNED      NOT NULL COMMENT 'Master plan DS-02 yang menjadi dasar hitungan',
  status           VARCHAR(10)       NOT NULL DEFAULT 'DRAFT',
  catatan          VARCHAR(500)      NULL,
  -- salinan parameter saat terakhir dihitung
  sph_mineral      DECIMAL(14,4)     NULL,
  sph_gambut       DECIMAL(14,4)     NULL,
  pct_sisip        DECIMAL(14,4)     NULL,
  pct_afkir_pn     DECIMAL(14,4)     NULL,
  pct_afkir_mn     DECIMAL(14,4)     NULL,
  umur_bibit_bulan DECIMAL(14,4)     NULL,
  lead_time_hari   DECIMAL(14,4)     NULL,
  dihitung_at      DATETIME          NULL,
  dibuat_oleh      INT UNSIGNED      NOT NULL,
  diajukan_oleh    INT UNSIGNED      NULL,
  diajukan_at      DATETIME          NULL,
  diputuskan_oleh  INT UNSIGNED      NULL,
  diputuskan_at    DATETIME          NULL,
  catatan_review   VARCHAR(500)      NULL,
  alasan_batal     VARCHAR(200)      NULL,
  diganti_oleh_id  INT UNSIGNED      NULL,
  created_at       DATETIME          NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at       DATETIME          NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  kunci_terbuka    VARCHAR(20) AS (
                     IF(status IN ('DRAFT','DIAJUKAN'), CONCAT(tahun_rp, '|', kebun_id), NULL)
                   ) STORED,
  kunci_berlaku    VARCHAR(20) AS (
                     IF(status = 'DISETUJUI', CONCAT(tahun_rp, '|', kebun_id), NULL)
                   ) STORED,
  PRIMARY KEY (id),
  UNIQUE KEY uq_ds03_versi   (tahun_rp, kebun_id, versi),
  UNIQUE KEY uq_ds03_terbuka (kunci_terbuka),
  UNIQUE KEY uq_ds03_berlaku (kunci_berlaku),
  KEY ix_ds03_rencana (rencana_id),
  KEY ix_ds03_status (status, tahun_rp),
  CONSTRAINT fk_ds03_kebun     FOREIGN KEY (kebun_id)        REFERENCES mst_kebun (id),
  CONSTRAINT fk_ds03_rencana   FOREIGN KEY (rencana_id)      REFERENCES ds02_rencana (id),
  CONSTRAINT fk_ds03_dibuat    FOREIGN KEY (dibuat_oleh)     REFERENCES sys_user (id),
  CONSTRAINT fk_ds03_diajukan  FOREIGN KEY (diajukan_oleh)   REFERENCES sys_user (id),
  CONSTRAINT fk_ds03_putus     FOREIGN KEY (diputuskan_oleh) REFERENCES sys_user (id),
  CONSTRAINT fk_ds03_pengganti FOREIGN KEY (diganti_oleh_id) REFERENCES ds03_kebutuhan (id),
  CONSTRAINT ck_ds03_versi     CHECK (versi BETWEEN 1 AND 99),
  CONSTRAINT ck_ds03_status    CHECK (status IN ('DRAFT','DIAJUKAN','DISETUJUI','DIGANTI','DIBATALKAN')),
  -- IFNULL wajib: CHECK yang bernilai NULL dianggap LULUS oleh MariaDB
  CONSTRAINT ck_ds03_batal     CHECK (status <> 'DIBATALKAN' OR IFNULL(CHAR_LENGTH(alasan_batal), 0) >= 5),
  CONSTRAINT ck_ds03_putus     CHECK (status NOT IN ('DISETUJUI','DIGANTI')
                                      OR (IFNULL(diajukan_oleh, 0) > 0
                                          AND IFNULL(diputuskan_oleh, 0) > 0
                                          AND diputuskan_oleh <> diajukan_oleh)),
  CONSTRAINT ck_ds03_dihitung  CHECK (status IN ('DRAFT','DIBATALKAN') OR dihitung_at IS NOT NULL)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  COMMENT='DS-03 kebutuhan kecambah per tahun RP per kebun (berversi)';

-- -------------------------------------------------------------
-- 2. Hasil hitung per blok. Kolom hasil diisi HANYA oleh sp_ds03_hitung.
--    Pengguna hanya boleh mengisi penyesuaian (+/- butir) dengan alasan,
--    mis. memakai sisa bibit program lalu.
-- -------------------------------------------------------------
CREATE TABLE IF NOT EXISTS ds03_kebutuhan_blok (
  id                   INT UNSIGNED      NOT NULL AUTO_INCREMENT,
  kebutuhan_id         INT UNSIGNED      NOT NULL,
  blok_id              INT UNSIGNED      NOT NULL,
  luas_ha              DECIMAL(8,2)      NOT NULL,
  jenis_tanah          VARCHAR(12)       NOT NULL,
  sph_standar          DECIMAL(14,4)     NOT NULL,
  pokok_tanam          INT UNSIGNED      NOT NULL,
  bibit_siap_tanam     INT UNSIGNED      NOT NULL,
  kecambah_hitung      INT UNSIGNED      NOT NULL,
  penyesuaian          INT               NOT NULL DEFAULT 0 COMMENT '+/- butir kecambah, wajib beralasan',
  alasan_penyesuaian   VARCHAR(300)      NULL,
  kecambah_final       INT AS (CAST(kecambah_hitung AS SIGNED) + penyesuaian) STORED,
  target_tanam         DATE              NOT NULL,
  tgl_semai            DATE              NOT NULL,
  tgl_po_terakhir      DATE              NOT NULL,
  diubah_oleh          INT UNSIGNED      NULL,
  created_at           DATETIME          NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at           DATETIME          NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_ds03b_blok (kebutuhan_id, blok_id),
  KEY ix_ds03b_blok (blok_id),
  CONSTRAINT fk_ds03b_kebutuhan FOREIGN KEY (kebutuhan_id) REFERENCES ds03_kebutuhan (id),
  CONSTRAINT fk_ds03b_blok      FOREIGN KEY (blok_id)      REFERENCES mst_blok (id),
  CONSTRAINT fk_ds03b_diubah    FOREIGN KEY (diubah_oleh)  REFERENCES sys_user (id),
  CONSTRAINT ck_ds03b_luas      CHECK (luas_ha > 0),
  CONSTRAINT ck_ds03b_urutan    CHECK (kecambah_hitung >= bibit_siap_tanam AND bibit_siap_tanam >= pokok_tanam),
  CONSTRAINT ck_ds03b_final     CHECK (kecambah_final >= 0),
  CONSTRAINT ck_ds03b_alasan    CHECK (penyesuaian = 0 OR IFNULL(CHAR_LENGTH(TRIM(alasan_penyesuaian)), 0) >= 10),
  CONSTRAINT ck_ds03b_tanggal   CHECK (tgl_po_terakhir <= tgl_semai AND tgl_semai <= target_tanam)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  COMMENT='DS-03 kebutuhan kecambah per blok';

-- -------------------------------------------------------------
-- 3. Jejak alur (hanya tambah)
-- -------------------------------------------------------------
CREATE TABLE IF NOT EXISTS ds03_kebutuhan_log (
  id            INT UNSIGNED NOT NULL AUTO_INCREMENT,
  kebutuhan_id  INT UNSIGNED NOT NULL,
  aksi          VARCHAR(10)  NOT NULL,
  catatan       VARCHAR(500) NULL,
  oleh          INT UNSIGNED NOT NULL,
  waktu         DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY ix_ds03log_kebutuhan (kebutuhan_id, waktu),
  CONSTRAINT fk_ds03log_kebutuhan FOREIGN KEY (kebutuhan_id) REFERENCES ds03_kebutuhan (id),
  CONSTRAINT fk_ds03log_oleh      FOREIGN KEY (oleh)         REFERENCES sys_user (id),
  CONSTRAINT ck_ds03log_aksi      CHECK (aksi IN ('BUAT','HITUNG','AJUKAN','TARIK','TOLAK','SETUJUI','DIGANTI','BATAL'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  COMMENT='DS-03 jejak alur persetujuan kebutuhan kecambah';

-- -------------------------------------------------------------
-- 4. Rumus & penjaga data
-- -------------------------------------------------------------
DELIMITER //

-- Hitung (ulang) satu kebutuhan DRAFT dari master plan + parameter hari ini.
-- Penyesuaian manual per blok tetap dipertahankan.
DROP PROCEDURE IF EXISTS sp_ds03_hitung //
CREATE PROCEDURE sp_ds03_hitung (IN p_id INT UNSIGNED)
proc: BEGIN
  DECLARE v_status   VARCHAR(10);
  DECLARE v_rencana  INT UNSIGNED;
  DECLARE v_kebun    SMALLINT UNSIGNED;
  DECLARE v_r_status VARCHAR(10);
  DECLARE v_min, v_gam, v_sis, v_pn, v_mn, v_umur, v_lead DECIMAL(14,4);
  DECLARE v_msg      VARCHAR(128);

  IF p_id IS NULL THEN
    LEAVE proc;
  END IF;

  SELECT k.status, k.rencana_id, k.kebun_id, r.status
    INTO v_status, v_rencana, v_kebun, v_r_status
  FROM ds03_kebutuhan k JOIN ds02_rencana r ON r.id = k.rencana_id
  WHERE k.id = p_id;

  IF v_status IS NULL OR v_status <> 'DRAFT' THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Hanya kebutuhan berstatus DRAFT yang bisa dihitung ulang';
  END IF;
  IF v_r_status <> 'DISETUJUI' THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Master plan dasar hitungan tidak berlaku lagi. Pilih versi master plan yang berlaku.';
  END IF;

  SET v_min  = fn_param('SPH_STANDAR_MINERAL',   v_kebun, CURDATE());
  SET v_gam  = fn_param('SPH_STANDAR_GAMBUT',    v_kebun, CURDATE());
  SET v_sis  = fn_param('PCT_CADANGAN_SISIP',    v_kebun, CURDATE());
  SET v_pn   = fn_param('PCT_AFKIR_PN',          v_kebun, CURDATE());
  SET v_mn   = fn_param('PCT_AFKIR_MN',          v_kebun, CURDATE());
  SET v_umur = fn_param('UMUR_BIBIT_SIAP_TANAM', v_kebun, CURDATE());
  SET v_lead = fn_param('LEAD_TIME_PO_KECAMBAH', v_kebun, CURDATE());
  IF v_min IS NULL OR v_gam IS NULL OR v_sis IS NULL OR v_pn IS NULL
     OR v_mn IS NULL OR v_umur IS NULL OR v_lead IS NULL THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Ada parameter kecambah yang belum punya nilai disetujui (cek menu Pengaturan rumus)';
  END IF;
  IF v_pn >= 100 OR v_mn >= 100 THEN
    SET v_msg = 'Persen afkir PN / MN harus di bawah 100%';
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = v_msg;
  END IF;

  UPDATE ds03_kebutuhan
     SET sph_mineral = v_min, sph_gambut = v_gam, pct_sisip = v_sis,
         pct_afkir_pn = v_pn, pct_afkir_mn = v_mn,
         umur_bibit_bulan = v_umur, lead_time_hari = v_lead, dihitung_at = NOW()
   WHERE id = p_id;

  -- Blok yang sudah tidak ada di master plan dikeluarkan
  DELETE FROM ds03_kebutuhan_blok
   WHERE kebutuhan_id = p_id
     AND blok_id NOT IN (SELECT blok_id FROM ds02_rencana_blok WHERE rencana_id = v_rencana);

  -- Tambah / perbarui hasil hitung (penyesuaian tidak disentuh)
  INSERT INTO ds03_kebutuhan_blok
    (kebutuhan_id, blok_id, luas_ha, jenis_tanah, sph_standar,
     pokok_tanam, bibit_siap_tanam, kecambah_hitung, target_tanam, tgl_semai, tgl_po_terakhir)
  SELECT p_id, x.blok_id, x.luas_ha, x.jenis_tanah, x.sph,
         ROUND(x.luas_ha * x.sph),
         CEIL(x.luas_ha * x.sph * (1 + v_sis / 100)),
         CEIL(x.luas_ha * x.sph * (1 + v_sis / 100) / ((1 - v_pn / 100) * (1 - v_mn / 100))),
         x.target_tanam,
         DATE_SUB(x.target_tanam, INTERVAL ROUND(v_umur) MONTH),
         DATE_SUB(DATE_SUB(x.target_tanam, INTERVAL ROUND(v_umur) MONTH), INTERVAL ROUND(v_lead) DAY)
  FROM (
    SELECT b.blok_id, b.luas_ha, b.jenis_tanah, b.target_tanam,
           IF(b.jenis_tanah = 'GAMBUT', v_gam, v_min) AS sph
    FROM v_ds02_baris b
    WHERE b.rencana_id = v_rencana
  ) x
  ON DUPLICATE KEY UPDATE
    luas_ha = VALUES(luas_ha), jenis_tanah = VALUES(jenis_tanah), sph_standar = VALUES(sph_standar),
    pokok_tanam = VALUES(pokok_tanam), bibit_siap_tanam = VALUES(bibit_siap_tanam),
    kecambah_hitung = VALUES(kecambah_hitung), target_tanam = VALUES(target_tanam),
    tgl_semai = VALUES(tgl_semai), tgl_po_terakhir = VALUES(tgl_po_terakhir);
END //

-- ---------- kepala ----------
DROP TRIGGER IF EXISTS trg_ds03_bi //
CREATE TRIGGER trg_ds03_bi BEFORE INSERT ON ds03_kebutuhan
FOR EACH ROW
BEGIN
  DECLARE v_tahun SMALLINT UNSIGNED;
  DECLARE v_kebun SMALLINT UNSIGNED;
  DECLARE v_stat  VARCHAR(10);
  IF NEW.status <> 'DRAFT' THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Kebutuhan baru harus berstatus DRAFT';
  END IF;
  SELECT tahun_rp, kebun_id, status INTO v_tahun, v_kebun, v_stat FROM ds02_rencana WHERE id = NEW.rencana_id;
  IF v_stat IS NULL OR v_stat <> 'DISETUJUI' THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Kebutuhan kecambah hanya dihitung dari master plan yang sudah disetujui';
  END IF;
  IF v_tahun <> NEW.tahun_rp OR v_kebun <> NEW.kebun_id THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Tahun dan kebun harus sama dengan master plan dasar';
  END IF;
END //

DROP TRIGGER IF EXISTS trg_ds03_bu //
CREATE TRIGGER trg_ds03_bu BEFORE UPDATE ON ds03_kebutuhan
FOR EACH ROW
BEGIN
  IF NEW.tahun_rp <> OLD.tahun_rp OR NEW.kebun_id <> OLD.kebun_id
     OR NEW.versi <> OLD.versi OR NEW.dibuat_oleh <> OLD.dibuat_oleh THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Tahun, kebun, versi, dan pembuat kebutuhan tidak boleh diubah';
  END IF;
  IF OLD.status IN ('DIGANTI','DIBATALKAN') THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Kebutuhan yang sudah diganti / dibatalkan tidak boleh diubah';
  END IF;
  IF OLD.status = 'DISETUJUI' AND NEW.status <> 'DIGANTI' THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Kebutuhan yang sudah disetujui dikunci. Buat hitungan versi baru.';
  END IF;
  IF OLD.status = 'DIAJUKAN' AND NEW.status NOT IN ('DRAFT','DISETUJUI') THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Kebutuhan yang diajukan hanya bisa disetujui, dikembalikan, atau ditarik';
  END IF;
  IF OLD.status = 'DRAFT' AND NEW.status NOT IN ('DRAFT','DIAJUKAN','DIBATALKAN') THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Kebutuhan DRAFT harus diajukan dulu sebelum disetujui';
  END IF;
  IF NEW.rencana_id <> OLD.rencana_id AND OLD.status <> 'DRAFT' THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Master plan dasar hanya bisa diganti saat DRAFT';
  END IF;

  -- Saat diajukan / disetujui: master plan dasar harus masih berlaku dan sudah dihitung
  IF (NEW.status = 'DIAJUKAN' AND OLD.status = 'DRAFT') OR (NEW.status = 'DISETUJUI' AND OLD.status = 'DIAJUKAN') THEN
    IF (SELECT status FROM ds02_rencana WHERE id = NEW.rencana_id) <> 'DISETUJUI' THEN
      SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Master plan dasar sudah direvisi. Tarik / hitung ulang dari versi yang berlaku.';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM ds03_kebutuhan_blok WHERE kebutuhan_id = NEW.id) THEN
      SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Kebutuhan tanpa blok tidak bisa diajukan. Hitung dulu.';
    END IF;
  END IF;
  IF NEW.status = 'DIAJUKAN' AND OLD.status = 'DRAFT' THEN
    IF NEW.diajukan_oleh IS NULL THEN
      SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Kebutuhan yang diajukan wajib mengisi diajukan_oleh';
    END IF;
    SET NEW.diajukan_at = NOW();
  END IF;
  IF NEW.status = 'DISETUJUI' AND OLD.status = 'DIAJUKAN' THEN
    SET NEW.diputuskan_at = NOW();
  END IF;
END //

DROP TRIGGER IF EXISTS trg_ds03_bd //
CREATE TRIGGER trg_ds03_bd BEFORE DELETE ON ds03_kebutuhan
FOR EACH ROW
BEGIN
  SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Kebutuhan tidak boleh dihapus. Gunakan status DIBATALKAN.';
END //

-- ---------- baris blok: hanya berubah saat kepala DRAFT ----------
DROP TRIGGER IF EXISTS trg_ds03b_bi //
CREATE TRIGGER trg_ds03b_bi BEFORE INSERT ON ds03_kebutuhan_blok
FOR EACH ROW
BEGIN
  IF IFNULL((SELECT status FROM ds03_kebutuhan WHERE id = NEW.kebutuhan_id), '') <> 'DRAFT' THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Blok kebutuhan hanya bisa diubah saat berstatus DRAFT';
  END IF;
END //

DROP TRIGGER IF EXISTS trg_ds03b_bu //
CREATE TRIGGER trg_ds03b_bu BEFORE UPDATE ON ds03_kebutuhan_blok
FOR EACH ROW
BEGIN
  IF NEW.kebutuhan_id <> OLD.kebutuhan_id OR NEW.blok_id <> OLD.blok_id THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Kebutuhan dan blok pada baris tidak boleh diganti';
  END IF;
  IF IFNULL((SELECT status FROM ds03_kebutuhan WHERE id = NEW.kebutuhan_id), '') <> 'DRAFT' THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Blok kebutuhan hanya bisa diubah saat berstatus DRAFT';
  END IF;
END //

DROP TRIGGER IF EXISTS trg_ds03b_bd //
CREATE TRIGGER trg_ds03b_bd BEFORE DELETE ON ds03_kebutuhan_blok
FOR EACH ROW
BEGIN
  IF IFNULL((SELECT status FROM ds03_kebutuhan WHERE id = OLD.kebutuhan_id), '') <> 'DRAFT' THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Blok kebutuhan hanya bisa dikeluarkan saat berstatus DRAFT';
  END IF;
END //

-- ---------- jejak alur: hanya tambah ----------
DROP TRIGGER IF EXISTS trg_ds03log_bu //
CREATE TRIGGER trg_ds03log_bu BEFORE UPDATE ON ds03_kebutuhan_log
FOR EACH ROW
BEGIN
  SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Jejak alur kebutuhan tidak boleh diubah';
END //

DROP TRIGGER IF EXISTS trg_ds03log_bd //
CREATE TRIGGER trg_ds03log_bd BEFORE DELETE ON ds03_kebutuhan_log
FOR EACH ROW
BEGIN
  SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Jejak alur kebutuhan tidak boleh dihapus';
END //

DELIMITER ;

-- -------------------------------------------------------------
-- 5. View
-- -------------------------------------------------------------

-- Kepala + total + tanda "perlu hitung ulang"
--   rencana_berubah  : master plan dasar sudah DIGANTI versi baru
--   parameter_berubah: nilai parameter hari ini berbeda dari salinan saat dihitung
CREATE OR REPLACE VIEW v_ds03_kebutuhan AS
SELECT
  k.id AS kebutuhan_id, k.tahun_rp, k.kebun_id, kb.kode AS kebun_kode, kb.nama AS kebun_nama,
  k.versi, k.status, k.rencana_id, r.versi AS rencana_versi, r.status AS rencana_status,
  k.catatan, k.catatan_review, k.alasan_batal, k.diganti_oleh_id,
  k.sph_mineral, k.sph_gambut, k.pct_sisip, k.pct_afkir_pn, k.pct_afkir_mn,
  k.umur_bibit_bulan, k.lead_time_hari, k.dihitung_at,
  k.dibuat_oleh,     ub.nama_lengkap AS dibuat_nama,
  k.diajukan_oleh,   ua.nama_lengkap AS diajukan_nama,   k.diajukan_at,
  k.diputuskan_oleh, up.nama_lengkap AS diputuskan_nama, k.diputuskan_at,
  k.created_at, k.updated_at,
  IFNULL(s.jumlah_blok, 0)      AS jumlah_blok,
  IFNULL(s.luas_ha, 0)          AS luas_ha,
  IFNULL(s.pokok_tanam, 0)      AS pokok_tanam,
  IFNULL(s.bibit_siap_tanam, 0) AS bibit_siap_tanam,
  IFNULL(s.kecambah_hitung, 0)  AS kecambah_hitung,
  IFNULL(s.penyesuaian, 0)      AS penyesuaian,
  IFNULL(s.kecambah_final, 0)   AS kecambah_final,
  IFNULL(s.disesuaikan, 0)      AS blok_disesuaikan,
  s.semai_awal, s.po_awal,
  (r.status <> 'DISETUJUI') AS rencana_berubah,
  (k.dihitung_at IS NOT NULL AND (
       k.sph_mineral  <> fn_param('SPH_STANDAR_MINERAL',   k.kebun_id, CURDATE())
    OR k.sph_gambut   <> fn_param('SPH_STANDAR_GAMBUT',    k.kebun_id, CURDATE())
    OR k.pct_sisip    <> fn_param('PCT_CADANGAN_SISIP',    k.kebun_id, CURDATE())
    OR k.pct_afkir_pn <> fn_param('PCT_AFKIR_PN',          k.kebun_id, CURDATE())
    OR k.pct_afkir_mn <> fn_param('PCT_AFKIR_MN',          k.kebun_id, CURDATE())
    OR k.umur_bibit_bulan <> fn_param('UMUR_BIBIT_SIAP_TANAM', k.kebun_id, CURDATE())
    OR k.lead_time_hari   <> fn_param('LEAD_TIME_PO_KECAMBAH', k.kebun_id, CURDATE()))) AS parameter_berubah
FROM ds03_kebutuhan k
JOIN mst_kebun kb      ON kb.id = k.kebun_id
JOIN ds02_rencana r    ON r.id = k.rencana_id
JOIN sys_user ub       ON ub.id = k.dibuat_oleh
LEFT JOIN sys_user ua  ON ua.id = k.diajukan_oleh
LEFT JOIN sys_user up  ON up.id = k.diputuskan_oleh
LEFT JOIN (
  SELECT kebutuhan_id,
         COUNT(*) AS jumlah_blok, SUM(luas_ha) AS luas_ha,
         SUM(pokok_tanam) AS pokok_tanam, SUM(bibit_siap_tanam) AS bibit_siap_tanam,
         SUM(kecambah_hitung) AS kecambah_hitung, SUM(penyesuaian) AS penyesuaian,
         SUM(kecambah_final) AS kecambah_final, SUM(penyesuaian <> 0) AS disesuaikan,
         MIN(tgl_semai) AS semai_awal, MIN(tgl_po_terakhir) AS po_awal
  FROM ds03_kebutuhan_blok
  GROUP BY kebutuhan_id
) s ON s.kebutuhan_id = k.id;

-- Satu baris per blok (semua status)
CREATE OR REPLACE VIEW v_ds03_baris AS
SELECT
  kb.id AS baris_id, kb.kebutuhan_id, k.tahun_rp, k.kebun_id, k.versi, k.status AS status_kebutuhan,
  kb.blok_id, b.kode_lengkap, b.kebun_kode, b.afdeling_id, b.afdeling_kode, b.afdeling_nama,
  kb.luas_ha, kb.jenis_tanah, kb.sph_standar, kb.pokok_tanam, kb.bibit_siap_tanam,
  kb.kecambah_hitung, kb.penyesuaian, kb.alasan_penyesuaian, kb.kecambah_final,
  kb.target_tanam, kb.tgl_semai, kb.tgl_po_terakhir, kb.updated_at
FROM ds03_kebutuhan_blok kb
JOIN ds03_kebutuhan k  ON k.id = kb.kebutuhan_id
JOIN v_blok_lengkap b  ON b.blok_id = kb.blok_id;

-- KONTRAK untuk M06 (produksi kecambah) dan M07 (PR/PO/GR):
-- hanya kebutuhan DISETUJUI (versi berlaku).
CREATE OR REPLACE VIEW v_ds03_berlaku AS
SELECT kebutuhan_id, tahun_rp, kebun_id, kebun_kode, versi,
       blok_id, kode_lengkap, afdeling_id, afdeling_kode, jenis_tanah, luas_ha, sph_standar,
       pokok_tanam, bibit_siap_tanam, kecambah_final, target_tanam, tgl_semai, tgl_po_terakhir
FROM v_ds03_baris
WHERE status_kebutuhan = 'DISETUJUI';

-- -------------------------------------------------------------
-- 6. Nyalakan menu DS-03
-- -------------------------------------------------------------
UPDATE sys_menu SET tersedia = 1 WHERE kode = 'DS03';

INSERT IGNORE INTO sys_migration (file_name, description)
VALUES ('0501_ds03_kebutuhan_kecambah.sql', 'M05: ds03_kebutuhan (berversi) + blok + log, sp_ds03_hitung, trigger, v_ds03_*, menu DS03 aktif');
