<?php
/**
 * Ganti password user yang sedang login.
 * POST {pw_lama, pw_baru} + header X-CSRF-Token
 * Boleh dipanggil walau user masih "wajib ganti password".
 */
require __DIR__ . '/auth.php';

api_jalankan(function () {
    wajib_metode('POST');
    $u = user_sekarang(true);
    wajib_csrf();

    $in = input_json();
    $lama = (string) ($in['pw_lama'] ?? '');
    $baru = (string) ($in['pw_baru'] ?? '');

    $pdo = db();
    $st = $pdo->prepare('SELECT password_hash FROM sys_user WHERE id = ?');
    $st->execute([$u['id']]);
    $hash = (string) $st->fetchColumn();

    if (!password_verify($lama, $hash)) {
        audit($u['id'], $u['username'], 'GANTI_PW_GAGAL', 'sys_user', 'password lama salah');
        gagal('Password lama salah.');
    }
    if ($lama === $baru) {
        gagal('Password baru harus berbeda dari password lama.');
    }
    $salah = cek_aturan_password($baru, $u['username']);
    if ($salah !== null) {
        gagal($salah);
    }

    $pdo->prepare(
        'UPDATE sys_user SET password_hash = ?, wajib_ganti_pw = 0, pw_diganti_at = NOW() WHERE id = ?'
    )->execute([password_hash($baru, PASSWORD_DEFAULT), $u['id']]);

    session_regenerate_id(true);
    audit($u['id'], $u['username'], 'GANTI_PW', 'sys_user', null);
    json_out(['ok' => true, 'pesan' => 'Password berhasil diganti.', 'lanjut' => 'index.html']);
});
