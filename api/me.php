<?php
/**
 * Data user yang sedang login: profil, peran, cakupan kebun, menu + hak, token CSRF.
 * Dipanggil setiap halaman saat dibuka (public/assets/js/core.js).
 * GET -> 401 bila belum login.
 */
require __DIR__ . '/auth.php';

api_jalankan(function () {
    wajib_metode('GET');
    $u = user_sekarang(true);

    $kebunIds = cakupan_kebun($u['id']);
    $kebun = [];
    if ($kebunIds !== null) {
        $in = implode(',', array_fill(0, count($kebunIds), '?'));
        $st = db()->prepare("SELECT id, kode, nama FROM mst_kebun WHERE id IN ($in) ORDER BY kode");
        $st->execute($kebunIds);
        $kebun = $st->fetchAll();
    }

    json_out([
        'ok'    => true,
        'user'  => $u,
        'peran' => peran_user($u['id']),
        'cakupan_kebun' => [
            'semua' => $kebunIds === null,
            'kebun' => $kebun,
        ],
        'menu'  => array_values(akses_user($u['id'])),
        'csrf'  => csrf_token(),
        'sesi'  => ['idle_menit' => SESI_IDLE_MENIT],
    ]);
});
