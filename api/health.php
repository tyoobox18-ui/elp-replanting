<?php
/**
 * Cek kesehatan lingkungan: PHP, driver PDO, server MariaDB, database ELP.
 * Buka: http://localhost/elp-replanting/api/health.php
 */
require __DIR__ . '/db.php';

$c = app_config();
$checks = [];

// 1. Versi PHP
$phpOk = version_compare(PHP_VERSION, '8.1.0', '>=');
$checks[] = [
    'key'    => 'php',
    'label'  => 'PHP',
    'ok'     => $phpOk,
    'detail' => 'Versi ' . PHP_VERSION . ($phpOk ? '' : ' (minimal 8.1)'),
];

// 2. Ekstensi pdo_mysql
$pdoOk = extension_loaded('pdo_mysql');
$checks[] = [
    'key'    => 'pdo_mysql',
    'label'  => 'Ekstensi pdo_mysql',
    'ok'     => $pdoOk,
    'detail' => $pdoOk ? 'Aktif' : 'Belum aktif di php.ini',
];

// 3. Server MariaDB
$serverOk = false;
$serverDetail = 'Tidak terhubung';
if ($pdoOk) {
    try {
        $version = db(false)->query('SELECT VERSION() AS v')->fetch()['v'];
        $serverOk = true;
        $serverDetail = $version;
    } catch (Throwable $e) {
        $serverDetail = 'Gagal: ' . $e->getMessage();
    }
}
$checks[] = ['key' => 'server', 'label' => 'Server MariaDB', 'ok' => $serverOk, 'detail' => $serverDetail];

// 4. Database elp_replanting
$dbOk = false;
$dbDetail = 'Belum dibuat. Jalankan database/01_schema.sql';
if ($serverOk) {
    try {
        $pdo = db(true);
        $n = (int) $pdo->query('SELECT COUNT(*) AS n FROM sys_migration')->fetch()['n'];
        $dbOk = true;
        $dbDetail = $c['db_name'] . ' · ' . $n . ' migrasi tercatat';
    } catch (Throwable $e) {
        $dbDetail = 'Belum siap: ' . $e->getMessage();
    }
}
$checks[] = ['key' => 'database', 'label' => 'Database ' . $c['db_name'], 'ok' => $dbOk, 'detail' => $dbDetail];

$allOk = !in_array(false, array_column($checks, 'ok'), true);

json_out([
    'status'      => $allOk ? 'ok' : 'error',
    'app'         => 'ELP Replanting',
    'config'      => $c['_source'],
    'environment' => $c['app_env'],
    'time'        => date('Y-m-d H:i:s'),
    'checks'      => $checks,
], $allOk ? 200 : 503);
