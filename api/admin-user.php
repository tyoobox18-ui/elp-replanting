<?php
/**
 * Admin: pengguna, peran, cakupan kebun, dan matriks akses.
 *
 * GET                                   -> data halaman (hak: ADM_USER lihat)
 * POST {aksi:'simpan_user', ...}        -> tambah (input) / ubah (ubah) user
 * POST {aksi:'reset_pw', id}            -> password sementara baru (ubah)
 * POST {aksi:'buka_kunci', id}          -> buka akun terkunci (ubah)
 * POST {aksi:'simpan_akses', peran, menu, hak:'LIUSE'} -> ubah satu sel matriks (ubah)
 *
 * Semua POST wajib header X-CSRF-Token. Semua perubahan tercatat di sys_audit_log.
 * User tidak pernah dihapus, hanya dinonaktifkan, agar jejak log tetap utuh.
 */
require __DIR__ . '/auth.php';

const MENU_INI = 'ADM_USER';

api_jalankan(function () {
    $metode = wajib_metode('GET', 'POST');

    if ($metode === 'GET') {
        $admin = wajib_akses(MENU_INI, 'lihat');
        json_out(['ok' => true] + data_halaman($admin['id']));
    }

    wajib_csrf();
    $in = input_json();
    $aksi = (string) ($in['aksi'] ?? '');

    switch ($aksi) {
        case 'simpan_user':
            simpan_user($in);
            break;
        case 'reset_pw':
            reset_password((int) ($in['id'] ?? 0));
            break;
        case 'buka_kunci':
            buka_kunci((int) ($in['id'] ?? 0));
            break;
        case 'simpan_akses':
            simpan_akses((string) ($in['peran'] ?? ''), (string) ($in['menu'] ?? ''), (string) ($in['hak'] ?? ''));
            break;
        default:
            gagal('Aksi tidak dikenal.', 400, 'AKSI');
    }
});

/* ------------------------------------------------------------------ */

function data_halaman(int $adminId): array
{
    $pdo = db();

    $users = $pdo->query(
        "SELECT u.id, u.username, u.nama_lengkap, u.email, u.aktif, u.wajib_ganti_pw,
                u.last_login_at, u.created_at,
                (u.terkunci_sampai IS NOT NULL AND u.terkunci_sampai > NOW()) AS terkunci,
                (SELECT GROUP_CONCAT(r.kode ORDER BY r.urutan)
                   FROM sys_user_role ur JOIN sys_role r ON r.id = ur.role_id
                  WHERE ur.user_id = u.id) AS peran,
                (SELECT GROUP_CONCAT(uk.kebun_id ORDER BY uk.kebun_id)
                   FROM sys_user_kebun uk WHERE uk.user_id = u.id) AS kebun
           FROM sys_user u
          ORDER BY u.aktif DESC, u.nama_lengkap"
    )->fetchAll();
    foreach ($users as &$u) {
        $u['id'] = (int) $u['id'];
        $u['aktif'] = (int) $u['aktif'] === 1;
        $u['wajib_ganti_pw'] = (int) $u['wajib_ganti_pw'] === 1;
        $u['terkunci'] = (int) $u['terkunci'] === 1;
        $u['peran'] = $u['peran'] ? explode(',', $u['peran']) : [];
        $u['kebun'] = $u['kebun'] ? array_map('intval', explode(',', $u['kebun'])) : [];
    }
    unset($u);

    $peran = $pdo->query(
        "SELECT r.kode, r.nama, r.deskripsi,
                (SELECT COUNT(*) FROM sys_user_role ur JOIN sys_user u ON u.id = ur.user_id AND u.aktif = 1
                  WHERE ur.role_id = r.id) AS jumlah_user
           FROM sys_role r WHERE r.aktif = 1 ORDER BY r.urutan"
    )->fetchAll();
    foreach ($peran as &$p) {
        $p['jumlah_user'] = (int) $p['jumlah_user'];
    }
    unset($p);

    $menu = $pdo->query(
        "SELECT kode, nama, grup, modul, hak_tersedia, tersedia FROM sys_menu WHERE aktif = 1
          ORDER BY FIELD(grup, 'RINGKASAN','DATA','ANALISA','PANDUAN','ADMIN'), urutan"
    )->fetchAll();

    $matriks = [];
    $rows = $pdo->query(
        'SELECT r.kode AS peran, m.kode AS menu, rm.lihat, rm.input, rm.ubah, rm.setuju, rm.ekspor
           FROM sys_role_menu rm
           JOIN sys_role r ON r.id = rm.role_id
           JOIN sys_menu m ON m.id = rm.menu_id'
    )->fetchAll();
    foreach ($rows as $r) {
        $matriks[$r['peran']][$r['menu']] = hak_ke_huruf($r);
    }

    $kebun = $pdo->query('SELECT id, kode, nama FROM mst_kebun WHERE aktif = 1 ORDER BY kode')->fetchAll();
    foreach ($kebun as &$k) {
        $k['id'] = (int) $k['id'];
    }
    unset($k);

    $stat = $pdo->query(
        "SELECT (SELECT COUNT(*) FROM sys_user WHERE aktif = 1) AS aktif,
                (SELECT COUNT(*) FROM sys_role WHERE aktif = 1) AS peran,
                (SELECT COUNT(*) FROM sys_user WHERE aktif = 1 AND wajib_ganti_pw = 1) AS belum_ganti_pw,
                (SELECT COUNT(*) FROM sys_audit_log
                  WHERE aksi IN ('LOGIN_GAGAL','LOGIN_TERKUNCI') AND waktu >= NOW() - INTERVAL 24 HOUR) AS gagal_24jam"
    )->fetch();

    return [
        'users'   => $users,
        'peran'   => $peran,
        'menu'    => $menu,
        'matriks' => $matriks,
        'kebun'   => $kebun,
        'statistik' => array_map('intval', $stat),
        'boleh'   => [
            'input' => punya_akses($adminId, MENU_INI, 'input'),
            'ubah'  => punya_akses($adminId, MENU_INI, 'ubah'),
        ],
        'saya'    => $adminId,
    ];
}

function hak_ke_huruf(array $r): string
{
    return ((int) $r['lihat'] ? 'L' : '') . ((int) $r['input'] ? 'I' : '') . ((int) $r['ubah'] ? 'U' : '')
         . ((int) $r['setuju'] ? 'S' : '') . ((int) $r['ekspor'] ? 'E' : '');
}

/** Jumlah user aktif yang memegang peran ADMIN. */
function jumlah_admin_aktif(PDO $pdo): int
{
    return (int) $pdo->query(
        "SELECT COUNT(DISTINCT u.id) FROM sys_user u
           JOIN sys_user_role ur ON ur.user_id = u.id
           JOIN sys_role r ON r.id = ur.role_id AND r.kode = 'ADMIN'
          WHERE u.aktif = 1"
    )->fetchColumn();
}

/* ------------------------------------------------------------------ */

function simpan_user(array $in): void
{
    $id = (int) ($in['id'] ?? 0);
    $baru = $id === 0;
    $admin = wajib_akses(MENU_INI, $baru ? 'input' : 'ubah');
    $pdo = db();

    $username = strtolower(trim((string) ($in['username'] ?? '')));
    $nama     = trim((string) ($in['nama_lengkap'] ?? ''));
    $email    = trim((string) ($in['email'] ?? ''));
    $aktif    = !empty($in['aktif']);
    $peran    = array_values(array_unique(array_map('strval', (array) ($in['peran'] ?? []))));
    $kebun    = array_values(array_unique(array_map('intval', (array) ($in['kebun'] ?? []))));

    // --- validasi isian ---
    if ($baru && !preg_match('/^[a-z0-9._]{3,50}$/', $username)) {
        gagal('Username 3–50 karakter: huruf kecil, angka, titik, atau garis bawah.');
    }
    if (mb_strlen($nama) < 3 || mb_strlen($nama) > 100) {
        gagal('Nama lengkap 3–100 karakter.');
    }
    if ($email !== '' && !filter_var($email, FILTER_VALIDATE_EMAIL)) {
        gagal('Format email tidak valid.');
    }
    if (!$peran) {
        gagal('Pilih minimal satu peran.');
    }

    $in_ = implode(',', array_fill(0, count($peran), '?'));
    $st = $pdo->prepare("SELECT id, kode FROM sys_role WHERE aktif = 1 AND kode IN ($in_)");
    $st->execute($peran);
    $peranId = $st->fetchAll(PDO::FETCH_KEY_PAIR);
    if (count($peranId) !== count($peran)) {
        gagal('Ada peran yang tidak dikenal.');
    }

    if ($kebun) {
        $in_ = implode(',', array_fill(0, count($kebun), '?'));
        $st = $pdo->prepare("SELECT COUNT(*) FROM mst_kebun WHERE id IN ($in_)");
        $st->execute($kebun);
        if ((int) $st->fetchColumn() !== count($kebun)) {
            gagal('Ada kebun yang tidak dikenal.');
        }
    }

    // --- perlindungan diri sendiri ---
    if (!$baru && $id === $admin['id']) {
        if (!$aktif) {
            gagal('Anda tidak bisa menonaktifkan akun Anda sendiri.');
        }
        if (!in_array('ADMIN', $peran, true) && in_array('ADMIN', array_column(peran_user($id), 'kode'), true)) {
            gagal('Anda tidak bisa melepas peran ADMIN dari akun Anda sendiri.');
        }
    }

    $sebelum = null;
    if (!$baru) {
        $st = $pdo->prepare('SELECT id, username, nama_lengkap, email, aktif FROM sys_user WHERE id = ?');
        $st->execute([$id]);
        $sebelum = $st->fetch();
        if (!$sebelum) {
            gagal('User tidak ditemukan.', 404, 'TIDAK_ADA');
        }
        $sebelum['peran'] = array_column(peran_user($id), 'kode');
        $username = $sebelum['username'];
    }

    $pwSementara = null;
    $pdo->beginTransaction();
    try {
        if ($baru) {
            $pwSementara = buat_password_sementara();
            $pdo->prepare(
                'INSERT INTO sys_user (username, nama_lengkap, email, password_hash, wajib_ganti_pw, aktif)
                 VALUES (?, ?, ?, ?, 1, ?)'
            )->execute([$username, $nama, $email ?: null, password_hash($pwSementara, PASSWORD_DEFAULT), (int) $aktif]);
            $id = (int) $pdo->lastInsertId();
        } else {
            $pdo->prepare('UPDATE sys_user SET nama_lengkap = ?, email = ?, aktif = ? WHERE id = ?')
                ->execute([$nama, $email ?: null, (int) $aktif, $id]);
        }

        $pdo->prepare('DELETE FROM sys_user_role WHERE user_id = ?')->execute([$id]);
        $ins = $pdo->prepare('INSERT INTO sys_user_role (user_id, role_id) VALUES (?, ?)');
        foreach (array_keys($peranId) as $rid) {
            $ins->execute([$id, $rid]);
        }

        $pdo->prepare('DELETE FROM sys_user_kebun WHERE user_id = ?')->execute([$id]);
        $ins = $pdo->prepare('INSERT INTO sys_user_kebun (user_id, kebun_id) VALUES (?, ?)');
        foreach ($kebun as $kid) {
            $ins->execute([$id, $kid]);
        }

        if (jumlah_admin_aktif($pdo) < 1) {
            $pdo->rollBack();
            gagal('Minimal harus ada satu user aktif dengan peran ADMIN.');
        }

        $detail = $baru
            ? 'peran=' . implode(',', $peran) . '; kebun=' . ($kebun ? implode(',', $kebun) : 'semua') . '; aktif=' . (int) $aktif
            : 'sebelum: peran=' . implode(',', $sebelum['peran']) . ', aktif=' . $sebelum['aktif']
              . ' | sesudah: peran=' . implode(',', $peran) . ', kebun=' . ($kebun ? implode(',', $kebun) : 'semua')
              . ', aktif=' . (int) $aktif;
        audit($admin['id'], $admin['username'], $baru ? 'USER_BUAT' : 'USER_UBAH', 'user:' . $username, $detail);
        $pdo->commit();
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        throw $e;
    }

    json_out([
        'ok'            => true,
        'id'            => $id,
        'pesan'         => $baru ? 'User dibuat.' : 'Perubahan disimpan.',
        'pw_sementara'  => $pwSementara,   // hanya terisi untuk user baru; tampil sekali
    ]);
}

function reset_password(int $id): void
{
    $admin = wajib_akses(MENU_INI, 'ubah');
    $pdo = db();
    $st = $pdo->prepare('SELECT username FROM sys_user WHERE id = ?');
    $st->execute([$id]);
    $username = $st->fetchColumn();
    if (!$username) {
        gagal('User tidak ditemukan.', 404, 'TIDAK_ADA');
    }
    if ($id === $admin['id']) {
        gagal('Untuk akun sendiri, pakai menu Ganti password.');
    }
    $pw = buat_password_sementara();
    $pdo->prepare(
        'UPDATE sys_user SET password_hash = ?, wajib_ganti_pw = 1, gagal_login = 0, terkunci_sampai = NULL WHERE id = ?'
    )->execute([password_hash($pw, PASSWORD_DEFAULT), $id]);
    audit($admin['id'], $admin['username'], 'USER_RESET_PW', 'user:' . $username, null);
    json_out(['ok' => true, 'pesan' => 'Password direset.', 'pw_sementara' => $pw]);
}

function buka_kunci(int $id): void
{
    $admin = wajib_akses(MENU_INI, 'ubah');
    $pdo = db();
    $st = $pdo->prepare('SELECT username FROM sys_user WHERE id = ?');
    $st->execute([$id]);
    $username = $st->fetchColumn();
    if (!$username) {
        gagal('User tidak ditemukan.', 404, 'TIDAK_ADA');
    }
    $pdo->prepare('UPDATE sys_user SET gagal_login = 0, terkunci_sampai = NULL WHERE id = ?')->execute([$id]);
    audit($admin['id'], $admin['username'], 'USER_BUKA_KUNCI', 'user:' . $username, null);
    json_out(['ok' => true, 'pesan' => 'Akun dibuka.']);
}

function simpan_akses(string $peran, string $menu, string $hak): void
{
    $admin = wajib_akses(MENU_INI, 'ubah');
    $pdo = db();

    $hak = strtoupper($hak);
    if ($hak !== '' && !preg_match('/^L?I?U?S?E?$/', $hak)) {
        gagal('Format hak harus urut L I U S E, contoh "LIUE".');
    }
    if ($hak !== '' && $hak[0] !== 'L') {
        gagal('Hak Input/Ubah/Setujui/Ekspor butuh hak Lihat.');
    }

    $st = $pdo->prepare('SELECT id FROM sys_role WHERE kode = ?');
    $st->execute([$peran]);
    $roleId = (int) $st->fetchColumn();
    $st = $pdo->prepare('SELECT id FROM sys_menu WHERE kode = ?');
    $st->execute([$menu]);
    $menuId = (int) $st->fetchColumn();
    if (!$roleId || !$menuId) {
        gagal('Peran atau menu tidak dikenal.');
    }

    $st = $pdo->prepare('SELECT lihat, input, ubah, setuju, ekspor FROM sys_role_menu WHERE role_id = ? AND menu_id = ?');
    $st->execute([$roleId, $menuId]);
    $lama = $st->fetch();
    $hakLama = $lama ? hak_ke_huruf($lama) : '';

    if ($hak === '') {
        $pdo->prepare('DELETE FROM sys_role_menu WHERE role_id = ? AND menu_id = ?')->execute([$roleId, $menuId]);
    } else {
        $f = fn(string $h) => (int) (strpos($hak, $h) !== false);
        $pdo->prepare(
            'INSERT INTO sys_role_menu (role_id, menu_id, lihat, input, ubah, setuju, ekspor, updated_by)
             VALUES (?, ?, 1, ?, ?, ?, ?, ?)
             ON DUPLICATE KEY UPDATE input = VALUES(input), ubah = VALUES(ubah), setuju = VALUES(setuju),
                                     ekspor = VALUES(ekspor), updated_by = VALUES(updated_by)'
        )->execute([$roleId, $menuId, $f('I'), $f('U'), $f('S'), $f('E'), $admin['id']]);
    }

    audit($admin['id'], $admin['username'], 'AKSES_UBAH', $peran . ':' . $menu,
        ($hakLama ?: '-') . ' -> ' . ($hak ?: '-'));
    json_out(['ok' => true, 'peran' => $peran, 'menu' => $menu, 'hak' => $hak]);
}
