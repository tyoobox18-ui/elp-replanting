-- =============================================================
-- ELP Replanting · 01_schema.sql
-- Membuat database dan tabel pencatat migrasi.
-- Jalankan sekali lewat HeidiSQL (File > Run SQL file) atau
-- phpMyAdmin (Import). Aman dijalankan ulang.
-- =============================================================

CREATE DATABASE IF NOT EXISTS elp_replanting
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE elp_replanting;

-- Mencatat setiap file SQL yang sudah dijalankan, agar urutan
-- perubahan database bisa dilacak.
CREATE TABLE IF NOT EXISTS sys_migration (
  id          INT UNSIGNED NOT NULL AUTO_INCREMENT,
  file_name   VARCHAR(150) NOT NULL,
  description VARCHAR(255) NULL,
  applied_at  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_sys_migration_file (file_name)
) ENGINE=InnoDB;

INSERT IGNORE INTO sys_migration (file_name, description)
VALUES ('01_schema.sql', 'Database awal dan tabel sys_migration');
