<?php
/**
 * Logout. POST dengan header X-CSRF-Token.
 */
require __DIR__ . '/auth.php';

api_jalankan(function () {
    wajib_metode('POST');
    sesi_mulai();
    if (!empty($_SESSION['uid'])) {
        wajib_csrf();
        $uid = (int) $_SESSION['uid'];
        $st = db()->prepare('SELECT username FROM sys_user WHERE id = ?');
        $st->execute([$uid]);
        audit($uid, $st->fetchColumn() ?: null, 'LOGOUT', 'sys_user', null);
    }
    sesi_hapus();
    json_out(['ok' => true, 'lanjut' => 'login.html']);
});
