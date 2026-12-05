<?php
/**
 * Reset password satu akun ke password awal (khusus mode lokal).
 *
 * Jalankan dari terminal (bukan browser):
 *   C:\xampp\php\php.exe tools\reset-password.php            -> reset akun admin
 *   C:\xampp\php\php.exe tools\reset-password.php kebun.demo -> reset akun lain
 * Atau klik dua kali tools\reset-password.bat
 *
 * Yang dilakukan:
 * - password kembali ke password awal (lihat README.md)
 * - wajib ganti password saat login berikutnya
 * - hitungan salah login dinolkan, kunci akun dibuka, akun diaktifkan
 * - dicatat di sys_audit_log (aksi RESET_PW_CLI)
 */

if (PHP_SAPI !== 'cli') {
    http_response_code(403);
    exit('Hanya bisa dijalankan dari terminal.');
}

require __DIR__ . '/../api/db.php';

const PASSWORD_AWAL = 'ElpLokal#2026';

$c = app_config();
if (($c['app_env'] ?? '') !== 'local') {
    fwrite(STDERR, "Ditolak: app_env = '{$c['app_env']}'. Alat ini hanya untuk mode local.\n");
    exit(1);
}

$username = trim($argv[1] ?? 'admin');
$pdo = db(true);

$st = $pdo->prepare('SELECT id, username, aktif, wajib_ganti_pw, gagal_login, terkunci_sampai
                     FROM sys_user WHERE username = ?');
$st->execute([$username]);
$u = $st->fetch();
if (!$u) {
    fwrite(STDERR, "Akun '$username' tidak ditemukan.\n");
    exit(1);
}

echo "Akun      : {$u['username']}\n";
echo "Sebelum   : aktif={$u['aktif']} wajib_ganti_pw={$u['wajib_ganti_pw']} "
   . "gagal_login={$u['gagal_login']} terkunci_sampai=" . ($u['terkunci_sampai'] ?? '-') . "\n";

$pdo->prepare('UPDATE sys_user SET password_hash = ?, wajib_ganti_pw = 1, gagal_login = 0,
               terkunci_sampai = NULL, aktif = 1 WHERE id = ?')
    ->execute([password_hash(PASSWORD_AWAL, PASSWORD_DEFAULT), $u['id']]);

$pdo->prepare("INSERT INTO sys_audit_log (user_id, username, aksi, objek, detail, ip)
               VALUES (?, ?, 'RESET_PW_CLI', 'sys_user', 'reset ke password awal lewat tools/reset-password.php', 'cli')")
    ->execute([$u['id'], $u['username']]);

echo "Selesai   : password kembali ke password awal, wajib diganti saat login.\n";
