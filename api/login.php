<?php
/**
 * Login.
 *   GET  -> info halaman login (mode lokal atau bukan, sudah login atau belum)
 *   POST {username, password} -> buat sesi
 *
 * Aturan:
 * - pesan salah selalu sama ("username atau password salah") agar username tidak bisa ditebak
 * - 5x salah berturut-turut -> akun terkunci 15 menit
 * - setelah login, ID sesi diganti (mencegah session fixation)
 */
require __DIR__ . '/auth.php';

api_jalankan(function () {
    $metode = wajib_metode('GET', 'POST');
    sesi_mulai();

    if ($metode === 'GET') {
        json_out([
            'ok'          => true,
            'mode_lokal'  => (app_config()['app_env'] ?? '') === 'local',
            'sudah_login' => !empty($_SESSION['uid']),
        ]);
    }

    $in = input_json();
    $username = strtolower(trim((string) ($in['username'] ?? '')));
    $password = (string) ($in['password'] ?? '');
    if ($username === '' || $password === '') {
        gagal('Isi username dan password.');
    }

    $pdo = db();
    $st = $pdo->prepare(
        'SELECT id, username, password_hash, aktif, wajib_ganti_pw, gagal_login, terkunci_sampai,
                (terkunci_sampai IS NOT NULL AND terkunci_sampai > NOW()) AS terkunci
           FROM sys_user WHERE username = ?'
    );
    $st->execute([$username]);
    $u = $st->fetch();

    $salah = 'Username atau password salah.';

    if (!$u) {
        // Tetap jalankan verifikasi agar waktu jawab sama dengan user yang ada.
        password_verify($password, '$2y$10$6AIe3ly40HEyKPEOBW/gg.chnOa7sTVlTQOH.1/PZJzuBqJiPQVDS');
        audit(null, $username, 'LOGIN_GAGAL', 'sys_user', 'username tidak dikenal');
        gagal($salah, 401, 'LOGIN_GAGAL');
    }

    $uid = (int) $u['id'];

    if ((int) $u['terkunci'] === 1) {
        audit($uid, $username, 'LOGIN_TERKUNCI', 'sys_user', 'mencoba login saat terkunci');
        gagal('Akun terkunci sementara karena terlalu banyak salah password. Coba lagi setelah '
            . date('H:i', strtotime($u['terkunci_sampai'])) . ' atau hubungi admin.', 423, 'TERKUNCI');
    }

    if (!password_verify($password, $u['password_hash'])) {
        $gagalKe = (int) $u['gagal_login'] + 1;
        if ($gagalKe >= MAKS_GAGAL_LOGIN) {
            $pdo->prepare(
                'UPDATE sys_user SET gagal_login = 0,
                        terkunci_sampai = NOW() + INTERVAL ' . KUNCI_MENIT . ' MINUTE
                  WHERE id = ?'
            )->execute([$uid]);
            audit($uid, $username, 'LOGIN_TERKUNCI', 'sys_user', MAKS_GAGAL_LOGIN . 'x salah, dikunci ' . KUNCI_MENIT . ' menit');
            gagal('Password salah ' . MAKS_GAGAL_LOGIN . ' kali. Akun dikunci ' . KUNCI_MENIT . ' menit.', 423, 'TERKUNCI');
        }
        $pdo->prepare('UPDATE sys_user SET gagal_login = ? WHERE id = ?')->execute([$gagalKe, $uid]);
        audit($uid, $username, 'LOGIN_GAGAL', 'sys_user', 'password salah ke-' . $gagalKe);
        gagal($salah, 401, 'LOGIN_GAGAL');
    }

    if ((int) $u['aktif'] !== 1) {
        audit($uid, $username, 'LOGIN_GAGAL', 'sys_user', 'akun nonaktif');
        gagal('Akun Anda dinonaktifkan. Hubungi admin.', 403, 'NONAKTIF');
    }

    // Berhasil
    $hashBaru = password_needs_rehash($u['password_hash'], PASSWORD_DEFAULT)
        ? password_hash($password, PASSWORD_DEFAULT) : $u['password_hash'];
    $pdo->prepare(
        'UPDATE sys_user SET gagal_login = 0, terkunci_sampai = NULL, last_login_at = NOW(), password_hash = ?
          WHERE id = ?'
    )->execute([$hashBaru, $uid]);

    session_regenerate_id(true);
    $_SESSION = [
        'uid'      => $uid,
        'login_at' => time(),
        'aktif_at' => time(),
        'csrf'     => bin2hex(random_bytes(32)),
    ];
    audit($uid, $username, 'LOGIN_OK', 'sys_user', null);

    $wajibGanti = (int) $u['wajib_ganti_pw'] === 1;
    json_out([
        'ok'             => true,
        'wajib_ganti_pw' => $wajibGanti,
        'lanjut'         => $wajibGanti ? 'ganti-password.html' : 'index.html',
    ]);
});
