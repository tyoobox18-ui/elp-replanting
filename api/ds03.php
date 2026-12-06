<?php
/**
 * DS-03 Kebutuhan kecambah (M05).
 *
 * GET  ?tahun=&kebun_id=&status=          -> daftar hitungan + ringkasan KPI + master plan berlaku yang belum dihitung (lihat)
 * GET  ?tahun=&format=csv                 -> unduh per blok (ekspor)
 * GET  ?kebutuhan_id=N                    -> detail: blok, parameter dipakai vs sekarang, jejak, versi lain, aksi boleh (lihat)
 * POST {aksi:'buat', tahun_rp, kebun_id, catatan}           (input)  buat + hitung dari master plan berlaku
 * POST {aksi:'hitung', kebutuhan_id}                         (ubah)   hitung ulang DRAFT (master plan & parameter terbaru)
 * POST {aksi:'ubah_baris', baris_id, penyesuaian, alasan}    (ubah)   penyesuaian +/- butir per blok, DRAFT
 * POST {aksi:'simpan_catatan', kebutuhan_id, catatan}        (ubah)
 * POST {aksi:'ajukan' | 'tarik' | 'batal', kebutuhan_id, alasan?}
 * POST {aksi:'setujui' | 'tolak', kebutuhan_id, catatan}    (setuju) pembuat <> penyetuju
 *
 * Rumus hanya ada di prosedur database sp_ds03_hitung (migrasi 0501). API ini tidak menghitung.
 * Pengguna yang hanya punya hak Lihat hanya melihat hitungan DISETUJUI / DIGANTI.
 */
require __DIR__ . '/auth.php';

const MENU_INI = 'DS03';
const STATUS_K = ['DRAFT', 'DIAJUKAN', 'DISETUJUI', 'DIGANTI', 'DIBATALKAN'];
const STATUS_K_AKTIF = ['DRAFT', 'DIAJUKAN', 'DISETUJUI'];
const KODE_PARAM = [
    'sph_mineral'      => 'SPH_STANDAR_MINERAL',
    'sph_gambut'       => 'SPH_STANDAR_GAMBUT',
    'pct_sisip'        => 'PCT_CADANGAN_SISIP',
    'pct_afkir_pn'     => 'PCT_AFKIR_PN',
    'pct_afkir_mn'     => 'PCT_AFKIR_MN',
    'umur_bibit_bulan' => 'UMUR_BIBIT_SIAP_TANAM',
    'lead_time_hari'   => 'LEAD_TIME_PO_KECAMBAH',
];

api_jalankan(function () {
    $metode = wajib_metode('GET', 'POST');

    if ($metode === 'GET') {
        if (isset($_GET['kebutuhan_id'])) {
            $u = wajib_akses(MENU_INI, 'lihat');
            json_out(['ok' => true] + detail((int) $_GET['kebutuhan_id'], $u));
        }
        $csv = ($_GET['format'] ?? '') === 'csv';
        $u = wajib_akses(MENU_INI, $csv ? 'ekspor' : 'lihat');
        $csv ? unduh_csv($u) : daftar($u);
    }

    wajib_csrf();
    $in = input_json();
    $peta = [
        'buat' => 'buat', 'hitung' => 'hitung', 'ubah_baris' => 'ubah_baris', 'simpan_catatan' => 'simpan_catatan',
        'ajukan' => 'ajukan', 'tarik' => 'tarik', 'setujui' => 'setujui', 'tolak' => 'tolak', 'batal' => 'batal',
    ];
    $aksi = (string) ($in['aksi'] ?? '');
    if (!isset($peta[$aksi])) gagal('Aksi tidak dikenal.', 400, 'AKSI');
    ($peta[$aksi])($in);
});

/* ------------------------------------------------------------------
 * Bantuan umum
 * ------------------------------------------------------------------ */

function sql_cakupan(?array $kebun, array &$args, string $kolom = 'kebun_id'): string
{
    if ($kebun === null) return '1=1';
    $args = array_merge($args, $kebun);
    return $kolom . ' IN (' . implode(',', array_fill(0, count($kebun), '?')) . ')';
}

function lihat_konsep(int $uid): bool
{
    return punya_akses($uid, MENU_INI, 'input') || punya_akses($uid, MENU_INI, 'ubah')
        || punya_akses($uid, MENU_INI, 'setuju');
}

function status_terlihat(int $uid): array
{
    return lihat_konsep($uid) ? STATUS_K : ['DISETUJUI', 'DIGANTI'];
}

function tahun_valid($v, bool $wajib = true): ?int
{
    if ($v === null || $v === '') {
        if ($wajib) gagal('Tahun RP wajib diisi.');
        return null;
    }
    if (!preg_match('/^\d{4}$/', (string) $v)) gagal('Tahun RP harus 4 angka.');
    $t = (int) $v;
    if ($t < 2020 || $t > 2100) gagal('Tahun RP di luar rentang 2020–2100.');
    return $t;
}

function teks_opsional(array $in, string $kunci, int $maks, string $label): ?string
{
    $v = trim((string) ($in[$kunci] ?? ''));
    if ($v === '') return null;
    if (mb_strlen($v) > $maks) gagal("$label maksimal $maks karakter.");
    return $v;
}

function angka_id(float $n): string
{
    return number_format($n, 0, ',', '.');
}

function log_alur(int $id, string $aksi, int $uid, ?string $catatan = null): void
{
    db()->prepare('INSERT INTO ds03_kebutuhan_log (kebutuhan_id, aksi, catatan, oleh) VALUES (?, ?, ?, ?)')
        ->execute([$id, $aksi, $catatan, $uid]);
}

function label_k(array $k): string
{
    return $k['tahun_rp'] . ' ' . $k['kebun_kode'] . ' v' . $k['versi'];
}

/** Kebutuhan dari v_ds03_kebutuhan, atau 404 bila tidak ada / di luar cakupan / tidak boleh dilihat. */
function ambil_k(int $id, array $u, bool $kunci = false): array
{
    $pdo = db();
    if ($kunci) $pdo->prepare('SELECT id FROM ds03_kebutuhan WHERE id = ? FOR UPDATE')->execute([$id]);
    $st = $pdo->prepare('SELECT * FROM v_ds03_kebutuhan WHERE kebutuhan_id = ?');
    $st->execute([$id]);
    $k = $st->fetch();
    $kebun = cakupan_kebun($u['id']);
    if (!$k || ($kebun !== null && !in_array((int) $k['kebun_id'], $kebun, true))
        || !in_array($k['status'], status_terlihat($u['id']), true)) {
        gagal('Data kebutuhan tidak ditemukan atau di luar cakupan Anda.', 404, 'TIDAK_ADA');
    }
    return $k;
}

function wajib_status(array $k, string $status, string $pesan): void
{
    if ($k['status'] !== $status) gagal($pesan, 409, 'STATUS');
}

/** Master plan DS-02 yang berlaku (DISETUJUI) untuk tahun + kebun, atau null. */
function rencana_berlaku(int $tahun, int $kebunId): ?array
{
    $st = db()->prepare("SELECT rencana_id, versi, jumlah_blok, luas_ha FROM v_ds02_rencana WHERE tahun_rp = ? AND kebun_id = ? AND status = 'DISETUJUI'");
    $st->execute([$tahun, $kebunId]);
    return $st->fetch() ?: null;
}

/** Nilai parameter rumus yang berlaku hari ini untuk kebun. */
function parameter_kini(int $kebunId): array
{
    $sel = [];
    foreach (KODE_PARAM as $kolom => $kode) $sel[] = "fn_param('$kode', ?, CURDATE()) AS $kolom";
    $st = db()->prepare('SELECT ' . implode(', ', $sel));
    $st->execute(array_fill(0, count(KODE_PARAM), $kebunId));
    return $st->fetch();
}

/* ------------------------------------------------------------------
 * GET
 * ------------------------------------------------------------------ */

function daftar(array $u): void
{
    $pdo = db();
    $kebun = cakupan_kebun($u['id']);
    $konsep = lihat_konsep($u['id']);
    $terlihat = status_terlihat($u['id']);
    $tahun = tahun_valid($_GET['tahun'] ?? null, false);
    $kebunId = (string) ($_GET['kebun_id'] ?? '');

    $args = [];
    $where = [sql_cakupan($kebun, $args), 'status IN (' . implode(',', array_fill(0, count($terlihat), '?')) . ')'];
    $args = array_merge($args, $terlihat);
    if ($tahun !== null) { $where[] = 'tahun_rp = ?'; $args[] = $tahun; }
    if ($kebunId !== '') { $where[] = 'kebun_id = ?'; $args[] = (int) $kebunId; }
    $status = (string) ($_GET['status'] ?? '');
    if ($status === 'AKTIF') {
        $where[] = "status IN ('DRAFT','DIAJUKAN','DISETUJUI')";
    } elseif ($status !== '') {
        if (!in_array($status, $terlihat, true)) gagal('Saringan status tidak dikenal.');
        $where[] = 'status = ?'; $args[] = $status;
    }
    $st = $pdo->prepare('SELECT * FROM v_ds03_kebutuhan WHERE ' . implode(' AND ', $where)
        . ' ORDER BY tahun_rp DESC, kebun_kode, versi DESC LIMIT 500');
    $st->execute($args);

    // Ringkasan untuk satu tahun (terpilih, atau tahun ini) mengikuti saringan kebun
    $tk = $tahun ?? (int) date('Y');
    $kebunKpi = $kebunId !== '' ? array_values(array_filter($kebun ?? [(int) $kebunId], fn($x) => $x === (int) $kebunId)) : $kebun;
    if ($kebunKpi === []) $kebunKpi = [0];
    $a = [$tk];
    $r = $pdo->prepare(
        "SELECT
           COALESCE(SUM(IF(status = 'DISETUJUI', kecambah_final, 0)), 0) AS kecambah_berlaku,
           COALESCE(SUM(IF(status = 'DISETUJUI', jumlah_blok, 0)), 0)    AS blok_berlaku,
           COALESCE(SUM(IF(status = 'DISETUJUI', luas_ha, 0)), 0)        AS ha_berlaku,
           MIN(IF(status = 'DISETUJUI', semai_awal, NULL))                AS semai_awal,
           MIN(IF(status = 'DISETUJUI', po_awal, NULL))                   AS po_awal,
           COALESCE(SUM(status = 'DIAJUKAN'), 0)                         AS menunggu,
           COALESCE(SUM(IF(status = 'DIAJUKAN', kecambah_final, 0)), 0)  AS kecambah_menunggu,
           COALESCE(SUM(status = 'DISETUJUI' AND (rencana_berubah = 1 OR parameter_berubah = 1)), 0) AS perlu_ulang
         FROM v_ds03_kebutuhan WHERE tahun_rp = ? AND " . sql_cakupan($kebunKpi, $a)
    );
    $r->execute($a);
    $ringkasan = $r->fetch();
    if (!$konsep) { $ringkasan['menunggu'] = null; $ringkasan['kecambah_menunggu'] = null; }
    $ringkasan['tahun'] = $tk;

    // Master plan berlaku (semua tahun dalam saringan) yang belum punya hitungan aktif dari versi itu
    $b = [];
    $wb = [sql_cakupan($kebunKpi, $b, 'r.kebun_id'), "r.status = 'DISETUJUI'"];
    if ($tahun !== null) { $wb[] = 'r.tahun_rp = ?'; $b[] = $tahun; }
    $belum = $pdo->prepare(
        "SELECT r.rencana_id, r.tahun_rp, r.kebun_id, r.kebun_kode, r.kebun_nama, r.versi, r.jumlah_blok, r.luas_ha,
                (SELECT k.id FROM ds03_kebutuhan k WHERE k.tahun_rp = r.tahun_rp AND k.kebun_id = r.kebun_id
                   AND k.status = 'DISETUJUI') AS kebutuhan_lama
           FROM v_ds02_rencana r
          WHERE " . implode(' AND ', $wb) . "
            AND NOT EXISTS (SELECT 1 FROM ds03_kebutuhan k WHERE k.rencana_id = r.rencana_id
                             AND k.status IN ('DRAFT','DIAJUKAN','DISETUJUI'))
            AND NOT EXISTS (SELECT 1 FROM ds03_kebutuhan k WHERE k.tahun_rp = r.tahun_rp AND k.kebun_id = r.kebun_id
                             AND k.status IN ('DRAFT','DIAJUKAN'))
          ORDER BY r.tahun_rp DESC, r.kebun_kode"
    );
    $belum->execute($b);

    $y = [];
    $ty = $pdo->prepare("SELECT DISTINCT tahun_rp FROM ds02_rencana WHERE status = 'DISETUJUI' AND " . sql_cakupan($kebun, $y)
        . ' UNION SELECT DISTINCT tahun_rp FROM ds03_kebutuhan WHERE ' . sql_cakupan($kebun, $y));
    $ty->execute($y);
    $tahunList = array_map('intval', $ty->fetchAll(PDO::FETCH_COLUMN));
    $tahunList[] = (int) date('Y');
    $tahunList = array_values(array_unique($tahunList));
    rsort($tahunList);

    $kb = [];
    $k = $pdo->prepare('SELECT id, kode, nama FROM mst_kebun WHERE aktif = 1 AND ' . sql_cakupan($kebun, $kb, 'id') . ' ORDER BY kode');
    $k->execute($kb);

    json_out([
        'ok'        => true,
        'kebutuhan' => $st->fetchAll(),
        'belum'     => $konsep ? $belum->fetchAll() : [],
        'ringkasan' => $ringkasan,
        'tahun'     => $tahunList,
        'kebun'     => $k->fetchAll(),
        'parameter' => parameter_kini(0),
        'konsep'    => $konsep,
    ]);
}

function aksi_boleh(array $k, array $u): array
{
    $uid = $u['id'];
    $s = $k['status'];
    $input = punya_akses($uid, MENU_INI, 'input');
    $ubah = punya_akses($uid, MENU_INI, 'ubah');
    $setuju = punya_akses($uid, MENU_INI, 'setuju');
    $sendiri = (int) $k['diajukan_oleh'] === $uid;
    return [
        'hitung'          => $s === 'DRAFT' && $ubah,
        'ubah_baris'      => $s === 'DRAFT' && $ubah,
        'catatan'         => $s === 'DRAFT' && $ubah,
        'ajukan'          => $s === 'DRAFT' && $input,
        'batal'           => $s === 'DRAFT' && $ubah,
        'tarik'           => $s === 'DIAJUKAN' && $ubah,
        'setujui'         => $s === 'DIAJUKAN' && $setuju && !$sendiri,
        'tolak'           => $s === 'DIAJUKAN' && $setuju,
        'hitung_baru'     => $s === 'DISETUJUI' && $input,
        'pengaju_sendiri' => $s === 'DIAJUKAN' && $setuju && $sendiri,
    ];
}

function detail(int $id, array $u): array
{
    $k = ambil_k($id, $u);
    $pdo = db();
    $st = $pdo->prepare('SELECT * FROM v_ds03_baris WHERE kebutuhan_id = ? ORDER BY tgl_semai, kode_lengkap');
    $st->execute([$id]);
    $l = $pdo->prepare(
        'SELECT l.aksi, l.catatan, l.waktu, u.nama_lengkap AS oleh_nama
           FROM ds03_kebutuhan_log l JOIN sys_user u ON u.id = l.oleh
          WHERE l.kebutuhan_id = ? ORDER BY l.waktu DESC, l.id DESC'
    );
    $l->execute([$id]);
    $terlihat = status_terlihat($u['id']);
    $v = $pdo->prepare(
        'SELECT kebutuhan_id, versi, status, rencana_versi, kecambah_final, diputuskan_at
           FROM v_ds03_kebutuhan WHERE tahun_rp = ? AND kebun_id = ? AND kebutuhan_id <> ?
            AND status IN (' . implode(',', array_fill(0, count($terlihat), '?')) . ') ORDER BY versi DESC'
    );
    $v->execute(array_merge([$k['tahun_rp'], $k['kebun_id'], $id], $terlihat));
    $rb = rencana_berlaku((int) $k['tahun_rp'], (int) $k['kebun_id']);
    return [
        'kebutuhan'       => $k,
        'baris'           => $st->fetchAll(),
        'jejak'           => $l->fetchAll(),
        'versi_lain'      => $v->fetchAll(),
        'parameter_kini'  => parameter_kini((int) $k['kebun_id']),
        'rencana_berlaku' => $rb,
        'boleh'           => aksi_boleh($k, $u),
    ];
}

function unduh_csv(array $u): void
{
    $kebun = cakupan_kebun($u['id']);
    $terlihat = array_values(array_intersect(status_terlihat($u['id']), STATUS_K_AKTIF));
    $args = [];
    $where = [sql_cakupan($kebun, $args), 'status_kebutuhan IN (' . implode(',', array_fill(0, count($terlihat), '?')) . ')'];
    $args = array_merge($args, $terlihat);
    $tahun = tahun_valid($_GET['tahun'] ?? null, false);
    if ($tahun !== null) { $where[] = 'tahun_rp = ?'; $args[] = $tahun; }
    $kebunId = (string) ($_GET['kebun_id'] ?? '');
    if ($kebunId !== '') { $where[] = 'kebun_id = ?'; $args[] = (int) $kebunId; }
    $st = db()->prepare('SELECT * FROM v_ds03_baris WHERE ' . implode(' AND ', $where)
        . ' ORDER BY tahun_rp, kebun_kode, tgl_semai, kode_lengkap LIMIT 10000');
    $st->execute($args);

    header('Content-Type: text/csv; charset=utf-8');
    header('Content-Disposition: attachment; filename="ds03-kebutuhan-kecambah-' . ($tahun ?? 'semua') . '-' . date('Ymd-His') . '.csv"');
    $out = fopen('php://output', 'w');
    fwrite($out, "\xEF\xBB\xBF");
    $kolom = ['tahun_rp', 'kebun_kode', 'versi', 'status_kebutuhan', 'kode_lengkap', 'afdeling_nama', 'luas_ha', 'jenis_tanah',
        'sph_standar', 'pokok_tanam', 'bibit_siap_tanam', 'kecambah_hitung', 'penyesuaian', 'alasan_penyesuaian', 'kecambah_final',
        'target_tanam', 'tgl_semai', 'tgl_po_terakhir'];
    fputcsv($out, $kolom, ';');
    foreach ($st->fetchAll() as $b) fputcsv($out, array_map(fn($c) => $b[$c], $kolom), ';');
    exit;
}

/* ------------------------------------------------------------------
 * POST: menyusun (Pembibitan)
 * ------------------------------------------------------------------ */

function buat(array $in): void
{
    $u = wajib_akses(MENU_INI, 'input');
    $tahun = tahun_valid($in['tahun_rp'] ?? null);
    $kebunId = (int) ($in['kebun_id'] ?? 0);
    $kebun = cakupan_kebun($u['id']);
    if ($kebun !== null && !in_array($kebunId, $kebun, true)) gagal('Kebun di luar cakupan Anda.', 403, 'TIDAK_BERHAK');
    $catatan = teks_opsional($in, 'catatan', 500, 'Catatan');
    $pdo = db();

    $kb = $pdo->prepare('SELECT kode FROM mst_kebun WHERE id = ? AND aktif = 1');
    $kb->execute([$kebunId]);
    $kode = $kb->fetchColumn();
    if (!$kode) gagal('Pilih kebun.');
    $rb = rencana_berlaku($tahun, $kebunId);
    if (!$rb) gagal("Master plan $tahun $kode belum disetujui. Kebutuhan kecambah dihitung dari master plan yang berlaku (DS-02).", 409, 'BELUM_ADA_RENCANA');

    $ada = $pdo->prepare("SELECT versi, status FROM ds03_kebutuhan WHERE tahun_rp = ? AND kebun_id = ? AND status IN ('DRAFT','DIAJUKAN')");
    $ada->execute([$tahun, $kebunId]);
    if ($a = $ada->fetch()) gagal("Sudah ada hitungan $tahun $kode v{$a['versi']} berstatus " . strtolower($a['status']) . '. Lanjutkan yang itu.', 409, 'SUDAH_ADA');

    $lama = $pdo->prepare("SELECT kebutuhan_id AS id, versi, rencana_id, parameter_berubah FROM v_ds03_kebutuhan WHERE tahun_rp = ? AND kebun_id = ? AND status = 'DISETUJUI'");
    $lama->execute([$tahun, $kebunId]);
    $lama = $lama->fetch();
    if ($lama && (int) $lama['rencana_id'] === (int) $rb['rencana_id'] && (int) $lama['parameter_berubah'] !== 1) {
        gagal("Hitungan $tahun $kode v{$lama['versi']} yang berlaku masih sesuai master plan dan parameter terbaru. Versi baru tidak diperlukan.", 409, 'MASIH_SESUAI');
    }
    $v = $pdo->prepare('SELECT COALESCE(MAX(versi), 0) + 1 FROM ds03_kebutuhan WHERE tahun_rp = ? AND kebun_id = ?');
    $v->execute([$tahun, $kebunId]);
    $versi = (int) $v->fetchColumn();

    $pdo->beginTransaction();
    $pdo->prepare('INSERT INTO ds03_kebutuhan (tahun_rp, kebun_id, versi, rencana_id, catatan, dibuat_oleh) VALUES (?, ?, ?, ?, ?, ?)')
        ->execute([$tahun, $kebunId, $versi, $rb['rencana_id'], $catatan, $u['id']]);
    $id = (int) $pdo->lastInsertId();
    log_alur($id, 'BUAT', $u['id'], 'Dari master plan v' . $rb['versi'] . ($lama ? '; mengganti hitungan v' . $lama['versi'] . ' setelah disetujui' : ''));
    $pdo->prepare('CALL sp_ds03_hitung(?)')->execute([$id]);
    $disalin = 0;
    if ($lama) {
        // Penyesuaian manual versi berlaku dibawa ke versi baru untuk blok yang sama
        $c = $pdo->prepare(
            'UPDATE ds03_kebutuhan_blok n JOIN ds03_kebutuhan_blok o ON o.blok_id = n.blok_id AND o.kebutuhan_id = ?
                SET n.penyesuaian = o.penyesuaian, n.alasan_penyesuaian = o.alasan_penyesuaian, n.diubah_oleh = ?
              WHERE n.kebutuhan_id = ? AND o.penyesuaian <> 0 AND n.kecambah_hitung + o.penyesuaian >= 0'
        );
        $c->execute([$lama['id'], $u['id'], $id]);
        $disalin = $c->rowCount();
    }
    log_alur($id, 'HITUNG', $u['id'], $disalin ? $disalin . ' penyesuaian dibawa dari versi berlaku' : null);
    $pdo->commit();
    audit($u['id'], $u['username'], 'KECAMBAH_BUAT', "kebutuhan:$tahun $kode v$versi",
        'dari master plan v' . $rb['versi'] . ', ' . $rb['jumlah_blok'] . ' blok');
    json_out(['ok' => true, 'id' => $id]);
}

function hitung(array $in): void
{
    $u = wajib_akses(MENU_INI, 'ubah');
    $pdo = db();
    $pdo->beginTransaction();
    $k = ambil_k((int) ($in['kebutuhan_id'] ?? 0), $u, true);
    wajib_status($k, 'DRAFT', 'Hanya hitungan DRAFT yang bisa dihitung ulang.');
    $rb = rencana_berlaku((int) $k['tahun_rp'], (int) $k['kebun_id']);
    if (!$rb) { $pdo->rollBack(); gagal('Master plan ' . $k['tahun_rp'] . ' ' . $k['kebun_kode'] . ' sedang tidak punya versi berlaku.', 409, 'BELUM_ADA_RENCANA'); }
    $catatan = [];
    if ((int) $rb['rencana_id'] !== (int) $k['rencana_id']) {
        $pdo->prepare('UPDATE ds03_kebutuhan SET rencana_id = ? WHERE id = ?')->execute([$rb['rencana_id'], $k['kebutuhan_id']]);
        $catatan[] = 'master plan v' . $k['rencana_versi'] . ' -> v' . $rb['versi'];
    }
    if ((int) $k['parameter_berubah'] === 1) $catatan[] = 'parameter terbaru';
    $pdo->prepare('CALL sp_ds03_hitung(?)')->execute([$k['kebutuhan_id']]);
    log_alur((int) $k['kebutuhan_id'], 'HITUNG', $u['id'], $catatan ? 'Hitung ulang: ' . implode(', ', $catatan) : 'Hitung ulang');
    $pdo->commit();
    $b = ambil_k((int) $k['kebutuhan_id'], $u);
    audit($u['id'], $u['username'], 'KECAMBAH_HITUNG', 'kebutuhan:' . label_k($k),
        angka_id((float) $k['kecambah_final']) . ' -> ' . angka_id((float) $b['kecambah_final']) . ' butir' . ($catatan ? ' (' . implode(', ', $catatan) . ')' : ''));
    json_out(['ok' => true, 'sebelum' => (int) $k['kecambah_final'], 'sesudah' => (int) $b['kecambah_final']]);
}

function ubah_baris(array $in): void
{
    $u = wajib_akses(MENU_INI, 'ubah');
    $pdo = db();
    $st = $pdo->prepare('SELECT kebutuhan_id, kode_lengkap, kecambah_hitung, penyesuaian FROM v_ds03_baris WHERE baris_id = ?');
    $st->execute([(int) ($in['baris_id'] ?? 0)]);
    $b = $st->fetch();
    if (!$b) gagal('Baris blok tidak ditemukan.', 404, 'TIDAK_ADA');
    $k = ambil_k((int) $b['kebutuhan_id'], $u);
    wajib_status($k, 'DRAFT', 'Penyesuaian hanya bisa diubah saat DRAFT. Tarik dulu bila sudah diajukan.');

    $p = $in['penyesuaian'] ?? 0;
    if ($p === '' || $p === null) $p = 0;
    if (!is_numeric($p) || (float) $p != (int) $p) gagal('Penyesuaian harus bilangan bulat (butir), boleh negatif.');
    $p = (int) $p;
    if ($p < -1000000 || $p > 1000000) gagal('Penyesuaian terlalu besar.');
    if ((int) $b['kecambah_hitung'] + $p < 0) gagal('Kecambah akhir tidak boleh kurang dari 0 (hasil hitung ' . angka_id((float) $b['kecambah_hitung']) . ').');
    $alasan = teks_opsional($in, 'alasan', 300, 'Alasan');
    if ($p !== 0 && mb_strlen((string) $alasan) < 10) gagal('Tulis alasan penyesuaian minimal 10 karakter, mis. memakai sisa bibit program lalu.');
    if ($p === 0) $alasan = null;

    $pdo->prepare('UPDATE ds03_kebutuhan_blok SET penyesuaian = ?, alasan_penyesuaian = ?, diubah_oleh = ? WHERE id = ?')
        ->execute([$p, $alasan, $u['id'], (int) $in['baris_id']]);
    audit($u['id'], $u['username'], 'KECAMBAH_SESUAI', 'kebutuhan:' . label_k($k),
        $b['kode_lengkap'] . ' penyesuaian ' . $b['penyesuaian'] . ' -> ' . $p . ($alasan ? ': ' . $alasan : ''));
    json_out(['ok' => true]);
}

function simpan_catatan(array $in): void
{
    $u = wajib_akses(MENU_INI, 'ubah');
    $k = ambil_k((int) ($in['kebutuhan_id'] ?? 0), $u);
    wajib_status($k, 'DRAFT', 'Catatan hanya bisa diubah saat DRAFT.');
    db()->prepare('UPDATE ds03_kebutuhan SET catatan = ? WHERE id = ?')
        ->execute([teks_opsional($in, 'catatan', 500, 'Catatan'), $k['kebutuhan_id']]);
    audit($u['id'], $u['username'], 'KECAMBAH_UBAH', 'kebutuhan:' . label_k($k), 'catatan diubah');
    json_out(['ok' => true]);
}

function ajukan(array $in): void
{
    $u = wajib_akses(MENU_INI, 'input');
    $pdo = db();
    $pdo->beginTransaction();
    $k = ambil_k((int) ($in['kebutuhan_id'] ?? 0), $u, true);
    wajib_status($k, 'DRAFT', 'Hanya hitungan DRAFT yang bisa diajukan.');
    if ((int) $k['rencana_berubah'] === 1) { $pdo->rollBack(); gagal('Master plan sudah direvisi sejak dihitung. Klik Hitung ulang dulu.', 409, 'PERLU_HITUNG'); }
    if ((int) $k['parameter_berubah'] === 1) { $pdo->rollBack(); gagal('Nilai parameter berubah sejak dihitung. Klik Hitung ulang dulu.', 409, 'PERLU_HITUNG'); }
    if ((int) $k['jumlah_blok'] === 0) { $pdo->rollBack(); gagal('Belum ada blok yang dihitung.'); }
    $pdo->prepare("UPDATE ds03_kebutuhan SET status = 'DIAJUKAN', diajukan_oleh = ? WHERE id = ?")->execute([$u['id'], $k['kebutuhan_id']]);
    log_alur((int) $k['kebutuhan_id'], 'AJUKAN', $u['id']);
    $pdo->commit();
    audit($u['id'], $u['username'], 'KECAMBAH_AJUKAN', 'kebutuhan:' . label_k($k),
        angka_id((float) $k['kecambah_final']) . ' kecambah, ' . $k['jumlah_blok'] . ' blok');
    json_out(['ok' => true]);
}

function tarik(array $in): void
{
    $u = wajib_akses(MENU_INI, 'ubah');
    $pdo = db();
    $pdo->beginTransaction();
    $k = ambil_k((int) ($in['kebutuhan_id'] ?? 0), $u, true);
    wajib_status($k, 'DIAJUKAN', 'Hanya hitungan yang sedang diajukan yang bisa ditarik.');
    $pdo->prepare("UPDATE ds03_kebutuhan SET status = 'DRAFT' WHERE id = ?")->execute([$k['kebutuhan_id']]);
    log_alur((int) $k['kebutuhan_id'], 'TARIK', $u['id'], 'Ditarik kembali untuk diperbaiki');
    $pdo->commit();
    audit($u['id'], $u['username'], 'KECAMBAH_TARIK', 'kebutuhan:' . label_k($k), 'ditarik ke DRAFT');
    json_out(['ok' => true]);
}

function setujui(array $in): void
{
    $u = wajib_akses(MENU_INI, 'setuju');
    $catatan = teks_opsional($in, 'catatan', 500, 'Catatan persetujuan');
    $pdo = db();
    $pdo->beginTransaction();
    $k = ambil_k((int) ($in['kebutuhan_id'] ?? 0), $u, true);
    wajib_status($k, 'DIAJUKAN', 'Hanya hitungan yang sedang diajukan yang bisa disetujui.');
    if ((int) $k['diajukan_oleh'] === $u['id']) {
        $pdo->rollBack();
        gagal('Anda yang mengajukan hitungan ini. Persetujuan harus oleh orang lain (pembuat ≠ penyetuju).', 403, 'PEMBUAT_SAMA');
    }
    if ((int) $k['rencana_berubah'] === 1) {
        $pdo->rollBack();
        gagal('Master plan sudah direvisi sejak hitungan ini dibuat. Kembalikan agar dihitung ulang.', 409, 'PERLU_HITUNG');
    }
    $id = (int) $k['kebutuhan_id'];
    $lama = $pdo->prepare("SELECT id, versi, (SELECT SUM(kecambah_final) FROM ds03_kebutuhan_blok WHERE kebutuhan_id = k.id) AS total
                             FROM ds03_kebutuhan k WHERE tahun_rp = ? AND kebun_id = ? AND status = 'DISETUJUI' FOR UPDATE");
    $lama->execute([$k['tahun_rp'], $k['kebun_id']]);
    $lama = $lama->fetch();
    if ($lama) {
        $pdo->prepare("UPDATE ds03_kebutuhan SET status = 'DIGANTI', diganti_oleh_id = ? WHERE id = ?")->execute([$id, $lama['id']]);
        log_alur((int) $lama['id'], 'DIGANTI', $u['id'], 'Diganti oleh versi ' . $k['versi']);
    }
    $pdo->prepare("UPDATE ds03_kebutuhan SET status = 'DISETUJUI', diputuskan_oleh = ?, catatan_review = ? WHERE id = ?")
        ->execute([$u['id'], $catatan, $id]);
    log_alur($id, 'SETUJUI', $u['id'], $catatan);
    $pdo->commit();
    audit($u['id'], $u['username'], 'KECAMBAH_SETUJUI', 'kebutuhan:' . label_k($k),
        angka_id((float) $k['kecambah_final']) . ' kecambah, ' . $k['jumlah_blok'] . ' blok'
        . ($lama ? '; mengganti v' . $lama['versi'] . ' (' . angka_id((float) $lama['total']) . ')' : ''));
    json_out(['ok' => true]);
}

function tolak(array $in): void
{
    $u = wajib_akses(MENU_INI, 'setuju');
    $catatan = trim((string) ($in['catatan'] ?? ''));
    if (mb_strlen($catatan) < 10 || mb_strlen($catatan) > 500) gagal('Tulis apa yang perlu diperbaiki (10–500 karakter).');
    $pdo = db();
    $pdo->beginTransaction();
    $k = ambil_k((int) ($in['kebutuhan_id'] ?? 0), $u, true);
    wajib_status($k, 'DIAJUKAN', 'Hanya hitungan yang sedang diajukan yang bisa dikembalikan.');
    $pdo->prepare("UPDATE ds03_kebutuhan SET status = 'DRAFT', diputuskan_oleh = ?, diputuskan_at = NOW(), catatan_review = ? WHERE id = ?")
        ->execute([$u['id'], $catatan, $k['kebutuhan_id']]);
    log_alur((int) $k['kebutuhan_id'], 'TOLAK', $u['id'], $catatan);
    $pdo->commit();
    audit($u['id'], $u['username'], 'KECAMBAH_TOLAK', 'kebutuhan:' . label_k($k), $catatan);
    json_out(['ok' => true]);
}

function batal(array $in): void
{
    $u = wajib_akses(MENU_INI, 'ubah');
    $alasan = trim((string) ($in['alasan'] ?? ''));
    if (mb_strlen($alasan) < 5 || mb_strlen($alasan) > 200) gagal('Alasan pembatalan 5–200 karakter.');
    $pdo = db();
    $pdo->beginTransaction();
    $k = ambil_k((int) ($in['kebutuhan_id'] ?? 0), $u, true);
    wajib_status($k, 'DRAFT', 'Hanya hitungan DRAFT yang bisa dibatalkan. Tarik dulu bila sudah diajukan.');
    $pdo->prepare("UPDATE ds03_kebutuhan SET status = 'DIBATALKAN', alasan_batal = ? WHERE id = ?")->execute([$alasan, $k['kebutuhan_id']]);
    log_alur((int) $k['kebutuhan_id'], 'BATAL', $u['id'], $alasan);
    $pdo->commit();
    audit($u['id'], $u['username'], 'KECAMBAH_BATAL', 'kebutuhan:' . label_k($k), $alasan);
    json_out(['ok' => true]);
}
