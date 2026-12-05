<?php
/**
 * Pustaka login, sesi, hak akses, dan log aktivitas (M02).
 * Dipakai oleh semua endpoint yang butuh login:
 *
 *   require __DIR__ . '/auth.php';
 *   $user = wajib_akses('DS01', 'input');   // 401 / 403 otomatis bila tidak boleh
 *
 * Hak: lihat | input | ubah | setuju | ekspor
 */
require_once __DIR__ . '/db.php';

const SESI_IDLE_MENIT  = 60;  // keluar otomatis bila tidak ada aktivitas
const MAKS_GAGAL_LOGIN = 5;   // salah password berturut-turut sebelum dikunci
const KUNCI_MENIT      = 15;  // lama akun terkunci
const HAK_VALID        = ['lihat', 'input', 'ubah', 'setuju', 'ekspor'];

/* ------------------------------------------------------------------
 * Sesi
 * ------------------------------------------------------------------ */
function sesi_mulai(): void
{
    if (session_status() === PHP_SESSION_ACTIVE) {
        return;
    }
    $https = !empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off';
    ini_set('session.use_strict_mode', '1');
    ini_set('session.use_only_cookies', '1');
    session_name('ELPSESS');
    session_set_cookie_params([
        'lifetime' => 0,          // hilang saat browser ditutup
        'path'     => '/',
        'httponly' => true,       // tidak bisa dibaca JavaScript
        'samesite' => 'Strict',   // tidak dikirim dari situs lain
        'secure'   => $https,
    ]);
    session_start();
}

function sesi_hapus(): void
{
    sesi_mulai();
    $_SESSION = [];
    $p = session_get_cookie_params();
    setcookie(session_name(), '', [
        'expires' => time() - 3600, 'path' => $p['path'],
        'httponly' => true, 'samesite' => 'Strict', 'secure' => $p['secure'],
    ]);
    session_destroy();
}

function csrf_token(): string
{
    sesi_mulai();
    if (empty($_SESSION['csrf'])) {
        $_SESSION['csrf'] = bin2hex(random_bytes(32));
    }
    return $_SESSION['csrf'];
}

/** Semua permintaan POST dari halaman yang sudah login wajib membawa header X-CSRF-Token. */
function wajib_csrf(): void
{
    sesi_mulai();
    $kirim = $_SERVER['HTTP_X_CSRF_TOKEN'] ?? '';
    if (empty($_SESSION['csrf']) || !hash_equals($_SESSION['csrf'], $kirim)) {
        json_out(['ok' => false, 'error' => 'CSRF', 'pesan' => 'Sesi halaman kedaluwarsa. Muat ulang halaman.'], 403);
    }
}

/* ------------------------------------------------------------------
 * Permintaan & jawaban
 * ------------------------------------------------------------------ */
function wajib_metode(string ...$metode): string
{
    $m = $_SERVER['REQUEST_METHOD'] ?? 'GET';
    if (!in_array($m, $metode, true)) {
        header('Allow: ' . implode(', ', $metode));
        json_out(['ok' => false, 'error' => 'METODE', 'pesan' => 'Metode ' . $m . ' tidak didukung.'], 405);
    }
    return $m;
}

/** Isi body JSON sebagai array. */
function input_json(): array
{
    $data = json_decode((string) file_get_contents('php://input'), true);
    return is_array($data) ? $data : [];
}

function gagal(string $pesan, int $code = 422, string $error = 'VALIDASI'): void
{
    json_out(['ok' => false, 'error' => $error, 'pesan' => $pesan], $code);
}

function ip_klien(): string
{
    return substr((string) ($_SERVER['REMOTE_ADDR'] ?? ''), 0, 45);
}

/**
 * Jalankan isi endpoint. Error penjaga database (SIGNAL 45000 / CHECK)
 * diteruskan sebagai pesan 422; error lain disembunyikan di luar mode local.
 */
function api_jalankan(callable $fn): void
{
    try {
        $fn();
    } catch (PDOException $e) {
        $info = $e->errorInfo ?? [];
        $sqlstate = $info[0] ?? '';
        $kode = (int) ($info[1] ?? 0);
        if ($sqlstate === '45000' || $kode === 1644 || $kode === 4025) {
            gagal($info[2] ?? $e->getMessage(), 422, 'DITOLAK_DATABASE');
        }
        if ($kode === 1062) {
            gagal('Data sudah ada (duplikat): ' . ($info[2] ?? ''), 409, 'DUPLIKAT');
        }
        error_log('[ELP] ' . $e->getMessage());
        $lokal = (app_config()['app_env'] ?? '') === 'local';
        gagal($lokal ? 'Kesalahan database: ' . $e->getMessage() : 'Kesalahan database.', 500, 'SERVER');
    } catch (Throwable $e) {
        error_log('[ELP] ' . $e->getMessage());
        $lokal = (app_config()['app_env'] ?? '') === 'local';
        gagal($lokal ? 'Kesalahan server: ' . $e->getMessage() : 'Kesalahan server.', 500, 'SERVER');
    }
}

/* ------------------------------------------------------------------
 * User yang sedang login
 * ------------------------------------------------------------------ */

/**
 * Kembalikan user yang login. Berhenti dengan 401 bila belum login / sesi habis,
 * 403 WAJIB_GANTI_PW bila user masih memakai password awal
 * (kecuali $izinkanWajibGanti = true, untuk me.php dan ganti-password.php).
 */
function user_sekarang(bool $izinkanWajibGanti = false): array
{
    sesi_mulai();
    $uid = (int) ($_SESSION['uid'] ?? 0);
    if ($uid === 0) {
        gagal('Silakan login.', 401, 'BELUM_LOGIN');
    }
    if (time() - (int) ($_SESSION['aktif_at'] ?? 0) > SESI_IDLE_MENIT * 60) {
        sesi_hapus();
        gagal('Sesi berakhir karena tidak ada aktivitas. Silakan login lagi.', 401, 'SESI_HABIS');
    }
    $_SESSION['aktif_at'] = time();

    $st = db()->prepare(
        'SELECT id, username, nama_lengkap, email, wajib_ganti_pw, aktif, last_login_at
           FROM sys_user WHERE id = ?'
    );
    $st->execute([$uid]);
    $u = $st->fetch();
    if (!$u || (int) $u['aktif'] !== 1) {
        sesi_hapus();
        gagal('Akun tidak aktif. Hubungi admin.', 401, 'NONAKTIF');
    }
    $u['id'] = (int) $u['id'];
    $u['wajib_ganti_pw'] = (int) $u['wajib_ganti_pw'] === 1;
    unset($u['aktif']);

    if ($u['wajib_ganti_pw'] && !$izinkanWajibGanti) {
        gagal('Ganti password awal Anda terlebih dahulu.', 403, 'WAJIB_GANTI_PW');
    }
    return $u;
}

/** Peran user: [['kode' => 'ADMIN', 'nama' => 'Admin Sistem'], ...] */
function peran_user(int $uid): array
{
    $st = db()->prepare(
        'SELECT r.kode, r.nama FROM sys_user_role ur
           JOIN sys_role r ON r.id = ur.role_id AND r.aktif = 1
          WHERE ur.user_id = ? ORDER BY r.urutan'
    );
    $st->execute([$uid]);
    return $st->fetchAll();
}

/** Hak efektif user per menu, kunci = kode menu. */
function akses_user(int $uid): array
{
    $st = db()->prepare(
        "SELECT menu_kode, menu_nama, grup, url, modul, urutan, tersedia,
                lihat, input, ubah, setuju, ekspor
           FROM v_akses_user WHERE user_id = ?
          ORDER BY FIELD(grup, 'RINGKASAN','DATA','ANALISA','PANDUAN','ADMIN'), urutan"
    );
    $st->execute([$uid]);
    $hasil = [];
    foreach ($st->fetchAll() as $r) {
        foreach (array_merge(HAK_VALID, ['tersedia', 'urutan']) as $k) {
            $r[$k] = (int) $r[$k];
        }
        $hasil[$r['menu_kode']] = $r;
    }
    return $hasil;
}

/** Boleh $hak di $menu? */
function punya_akses(int $uid, string $menu, string $hak = 'lihat'): bool
{
    if (!in_array($hak, HAK_VALID, true)) {
        throw new InvalidArgumentException('Hak tidak dikenal: ' . $hak);
    }
    $st = db()->prepare("SELECT `$hak` AS ok FROM v_akses_user WHERE user_id = ? AND menu_kode = ?");
    $st->execute([$uid, $menu]);
    $r = $st->fetch();
    return $r && (int) $r['ok'] === 1;
}

/** Penjaga utama setiap endpoint modul. */
function wajib_akses(string $menu, string $hak = 'lihat'): array
{
    $u = user_sekarang();
    if (!punya_akses($u['id'], $menu, $hak)) {
        gagal('Anda tidak punya hak ' . $hak . ' di menu ini.', 403, 'TIDAK_BERHAK');
    }
    return $u;
}

/**
 * Kebun yang boleh dilihat user.
 * null  = semua kebun (tidak ada baris di sys_user_kebun)
 * array = daftar id kebun
 * Modul M03 dst. memakai ini untuk menyaring data.
 */
function cakupan_kebun(int $uid): ?array
{
    $st = db()->prepare('SELECT kebun_id FROM sys_user_kebun WHERE user_id = ?');
    $st->execute([$uid]);
    $ids = array_map('intval', $st->fetchAll(PDO::FETCH_COLUMN));
    return $ids ?: null;
}

/* ------------------------------------------------------------------
 * Password
 * ------------------------------------------------------------------ */

/** Kembalikan pesan kesalahan, atau null bila password memenuhi aturan. */
function cek_aturan_password(string $pw, string $username): ?string
{
    if (mb_strlen($pw) < 10)                   return 'Password minimal 10 karakter.';
    if (mb_strlen($pw) > 72)                   return 'Password maksimal 72 karakter.';
    if (!preg_match('/[a-z]/', $pw))           return 'Password harus berisi huruf kecil.';
    if (!preg_match('/[A-Z]/', $pw))           return 'Password harus berisi huruf besar.';
    if (!preg_match('/[0-9]/', $pw))           return 'Password harus berisi angka.';
    if (stripos($pw, $username) !== false)     return 'Password tidak boleh memuat username.';
    if (strcasecmp($pw, 'ElpLokal#2026') === 0) return 'Password awal tidak boleh dipakai lagi.';
    return null;
}

/** Password sementara 12 karakter untuk user baru / reset (ditampilkan sekali ke admin). */
function buat_password_sementara(): string
{
    $set = [
        'ABCDEFGHJKLMNPQRSTUVWXYZ',
        'abcdefghijkmnopqrstuvwxyz',
        '23456789',
        '#@%+=?',
    ];
    $pw = [];
    foreach ($set as $s) {
        $pw[] = $s[random_int(0, strlen($s) - 1)];
    }
    $semua = implode('', $set);
    while (count($pw) < 12) {
        $pw[] = $semua[random_int(0, strlen($semua) - 1)];
    }
    for ($i = count($pw) - 1; $i > 0; $i--) {
        $j = random_int(0, $i);
        [$pw[$i], $pw[$j]] = [$pw[$j], $pw[$i]];
    }
    return implode('', $pw);
}

/* ------------------------------------------------------------------
 * Log aktivitas
 * ------------------------------------------------------------------ */
function audit(?int $uid, ?string $username, string $aksi, ?string $objek = null, ?string $detail = null): void
{
    try {
        db()->prepare(
            'INSERT INTO sys_audit_log (user_id, username, aksi, objek, detail, ip) VALUES (?, ?, ?, ?, ?, ?)'
        )->execute([
            $uid,
            $username !== null ? mb_substr($username, 0, 50) : null,
            $aksi,
            $objek !== null ? mb_substr($objek, 0, 80) : null,
            $detail !== null ? mb_substr($detail, 0, 1000) : null,
            ip_klien(),
        ]);
    } catch (Throwable $e) {
        // Log gagal tidak boleh menggagalkan proses utama.
        error_log('[ELP audit] ' . $e->getMessage());
    }
}
