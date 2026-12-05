<?php
/**
 * Koneksi database bersama untuk semua endpoint API.
 * Pemakaian:  $pdo = db();
 */

function app_config(): array
{
    static $config = null;
    if ($config === null) {
        $local = __DIR__ . '/config.local.php';
        $config = file_exists($local)
            ? require $local
            : require __DIR__ . '/config.example.php';
        $config['_source'] = file_exists($local) ? 'config.local.php' : 'config.example.php';
        date_default_timezone_set($config['timezone'] ?? 'Asia/Jakarta');
    }
    return $config;
}

function db(bool $withDatabase = true): PDO
{
    // Satu koneksi per permintaan (dipakai ulang), agar transaksi konsisten.
    static $pool = [];
    $key = $withDatabase ? 'db' : 'server';
    if (isset($pool[$key])) {
        return $pool[$key];
    }
    $c = app_config();
    $dsn = sprintf(
        'mysql:host=%s;port=%d;charset=utf8mb4%s',
        $c['db_host'],
        $c['db_port'],
        $withDatabase ? ';dbname=' . $c['db_name'] : ''
    );
    return $pool[$key] = new PDO($dsn, $c['db_user'], $c['db_pass'], [
        PDO::ATTR_ERRMODE            => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        PDO::ATTR_EMULATE_PREPARES   => false,
    ]);
}

function json_out(array $data, int $code = 200): void
{
    http_response_code($code);
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode($data, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}
