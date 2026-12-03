<?php
/**
 * Contoh konfigurasi.
 * Salin file ini menjadi config.local.php lalu sesuaikan isinya.
 * config.local.php tidak ikut ke GitHub (lihat .gitignore).
 */
return [
    'db_host' => '127.0.0.1',
    'db_port' => 3306,
    'db_name' => 'elp_replanting',
    'db_user' => 'root',
    'db_pass' => '',          // XAMPP bawaan: kosong
    'app_env' => 'local',     // local | staging | production
    'timezone' => 'Asia/Jakarta',
];
