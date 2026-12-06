<?php
/**
 * DS-02 Master plan replanting + persetujuan Manajemen (M04).
 *
 * GET  ?tahun=&kebun_id=&status=                      -> daftar rencana + ringkasan KPI (hak: lihat)
 * GET  ?tahun=&format=csv                             -> unduh blok rencana (hak: ekspor)
 * GET  ?rencana_id=N                                  -> detail: blok, jejak alur, versi lain, aksi yang boleh (lihat)
 * GET  ?kandidat=1&tahun=&kebun_id=&semua=0|1         -> blok kandidat untuk tahun RP (lihat)
 * POST {aksi:'buat_rencana', tahun_rp, kebun_id, catatan}             (input)
 * POST {aksi:'simpan_catatan', rencana_id, catatan}                   (ubah, DRAFT)
 * POST {aksi:'simpan_blok', rencana_id, baris_id?, blok_id, target_tumbang:'YYYY-MM', target_tanam:'YYYY-MM', alasan_khusus}
 *                                                                     (input = tambah, ubah = ubah baris; DRAFT)
 * POST {aksi:'hapus_blok', baris_id}                                  (ubah, DRAFT)
 * POST {aksi:'ajukan', rencana_id}                                    (input, DRAFT -> DIAJUKAN)
 * POST {aksi:'tarik', rencana_id}                                     (ubah, DIAJUKAN -> DRAFT)
 * POST {aksi:'setujui', rencana_id, catatan}                          (setuju, DIAJUKAN -> DISETUJUI; versi lama -> DIGANTI)
 * POST {aksi:'tolak', rencana_id, catatan}                            (setuju, DIAJUKAN -> DRAFT dengan catatan)
 * POST {aksi:'revisi', rencana_id}                                    (input, salin DISETUJUI -> versi baru DRAFT)
 * POST {aksi:'batal', rencana_id, alasan}                             (ubah, DRAFT -> DIBATALKAN)
 *
 * Aturan inti juga dijaga database (trigger & CHECK 0401): pembuat <> penyetuju,
 * satu rencana berlaku per tahun+kebun, rencana disetujui dikunci, tidak ada hapus.
 * Pengguna yang hanya punya hak Lihat hanya melihat rencana DISETUJUI / DIGANTI.
 */
require __DIR__ . '/auth.php';

const MENU_INI = 'DS02';
const STATUS_RENCANA = ['DRAFT', 'DIAJUKAN', 'DISETUJUI', 'DIGANTI', 'DIBATALKAN'];
const STATUS_AKTIF = ['DRAFT', 'DIAJUKAN', 'DISETUJUI'];
const STATUS_BLOK_BOLEH = ['TM', 'RENCANA_RP'];   // blok yang boleh dimasukkan ke rencana baru

api_jalankan(function () {
    $metode = wajib_metode('GET', 'POST');

    if ($metode === 'GET') {
        if (isset($_GET['rencana_id'])) {
            $u = wajib_akses(MENU_INI, 'lihat');
            json_out(['ok' => true] + detail((int) $_GET['rencana_id'], $u));
        }
        if (isset($_GET['kandidat'])) {
            $u = wajib_akses(MENU_INI, 'lihat');
            json_out(['ok' => true] + kandidat($u));
        }
        $csv = ($_GET['format'] ?? '') === 'csv';
        $u = wajib_akses(MENU_INI, $csv ? 'ekspor' : 'lihat');
        $csv ? unduh_csv($u) : daftar($u);
    }

    wajib_csrf();
    $in = input_json();
    $aksi = (string) ($in['aksi'] ?? '');
    $peta = [
        'buat_rencana'   => 'buat_rencana',
        'simpan_catatan' => 'simpan_catatan',
        'simpan_blok'    => 'simpan_blok',
        'hapus_blok'     => 'hapus_blok',
        'ajukan'         => 'ajukan',
        'tarik'          => 'tarik',
        'setujui'        => 'setujui',
        'tolak'          => 'tolak',
        'revisi'         => 'revisi',
        'batal'          => 'batal',
    ];
    if (!isset($peta[$aksi])) gagal('Aksi tidak dikenal.', 400, 'AKSI');
    ($peta[$aksi])($in);
});

/* ------------------------------------------------------------------
 * Bantuan umum
 * ------------------------------------------------------------------ */

/** Potongan WHERE cakupan kebun untuk kolom $kolom. $kebun null = semua kebun. */
function sql_cakupan(?array $kebun, array &$args, string $kolom = 'kebun_id'): string
{
    if ($kebun === null) return '1=1';
    $args = array_merge($args, $kebun);
    return $kolom . ' IN (' . implode(',', array_fill(0, count($kebun), '?')) . ')';
}

/** User boleh melihat rencana yang belum disetujui (DRAFT / DIAJUKAN / DIBATALKAN)? */
function lihat_konsep(int $uid): bool
{
    return punya_akses($uid, MENU_INI, 'input') || punya_akses($uid, MENU_INI, 'ubah')
        || punya_akses($uid, MENU_INI, 'setuju');
}

/** Status rencana yang boleh dilihat user. */
function status_terlihat(int $uid): array
{
    return lihat_konsep($uid) ? STATUS_RENCANA : ['DISETUJUI', 'DIGANTI'];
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

/** 'YYYY-MM' -> 'YYYY-MM-01', gagal bila format salah. */
function bulan_valid($v, string $label): string
{
    $v = trim((string) $v);
    if (!preg_match('/^(\d{4})-(0[1-9]|1[0-2])$/', $v)) gagal("$label wajib diisi (bulan dan tahun).");
    return $v . '-01';
}

function teks_opsional(array $in, string $kunci, int $maks, string $label): ?string
{
    $v = trim((string) ($in[$kunci] ?? ''));
    if ($v === '') return null;
    if (mb_strlen($v) > $maks) gagal("$label maksimal $maks karakter.");
    return $v;
}

/** Catat langkah alur rencana (tabel ds02_rencana_log). */
function log_alur(int $rencanaId, string $aksi, int $uid, ?string $catatan = null): void
{
    db()->prepare('INSERT INTO ds02_rencana_log (rencana_id, aksi, catatan, oleh) VALUES (?, ?, ?, ?)')
        ->execute([$rencanaId, $aksi, $catatan, $uid]);
}

/** Label singkat rencana untuk log: "2027 KBN01 v2". */
function label_rencana(array $r): string
{
    return $r['tahun_rp'] . ' ' . $r['kebun_kode'] . ' v' . $r['versi'];
}

/**
 * Rencana dari v_ds02_rencana, atau 404 bila tidak ada / di luar cakupan / tidak boleh dilihat.
 * $kunci = true: kunci baris (SELECT ... FOR UPDATE) di dalam transaksi.
 */
function ambil_rencana(int $id, array $u, bool $kunci = false): array
{
    $pdo = db();
    if ($kunci) {
        $pdo->prepare('SELECT id FROM ds02_rencana WHERE id = ? FOR UPDATE')->execute([$id]);
    }
    $st = $pdo->prepare('SELECT * FROM v_ds02_rencana WHERE rencana_id = ?');
    $st->execute([$id]);
    $r = $st->fetch();
    $kebun = cakupan_kebun($u['id']);
    if (!$r || ($kebun !== null && !in_array((int) $r['kebun_id'], $kebun, true))
        || !in_array($r['status'], status_terlihat($u['id']), true)) {
        gagal('Rencana tidak ditemukan atau di luar cakupan Anda.', 404, 'TIDAK_ADA');
    }
    return $r;
}

function wajib_status(array $r, string $status, string $pesan): void
{
    if ($r['status'] !== $status) gagal($pesan, 409, 'STATUS');
}

/** Blok dari v_blok_lengkap, atau 404 bila tidak ada / di luar cakupan. */
function ambil_blok(int $blokId, ?array $kebun): array
{
    $st = db()->prepare('SELECT * FROM v_blok_lengkap WHERE blok_id = ? AND aktif = 1');
    $st->execute([$blokId]);
    $b = $st->fetch();
    if (!$b || ($kebun !== null && !in_array((int) $b['kebun_id'], $kebun, true))) {
        gagal('Blok tidak ditemukan atau di luar cakupan kebun Anda.', 404, 'TIDAK_ADA');
    }
    return $b;
}

/**
 * Perbarui salinan data blok (luas, umur, SPH, kriteria, tanah) di rencana DRAFT
 * supaya peringatan selalu memakai data terbaru sampai rencana diajukan.
 */
function segarkan_salinan(int $rencanaId): void
{
    $pdo = db();
    $st = $pdo->prepare(
        'SELECT rb.id, b.luas_ha, b.tahun_tanam, b.sph_aktual,
                fn_ds02_kriteria(rb.blok_id, r.tahun_rp) AS kriteria,
                t.status_data, t.kelas_kesesuaian
           FROM ds02_rencana_blok rb
           JOIN ds02_rencana r   ON r.id = rb.rencana_id
           JOIN v_blok_lengkap b ON b.blok_id = rb.blok_id
           JOIN v_ds01_tanah t   ON t.blok_id = rb.blok_id
          WHERE rb.rencana_id = ? AND r.status = \'DRAFT\''
    );
    $st->execute([$rencanaId]);
    $upd = $pdo->prepare(
        'UPDATE ds02_rencana_blok
            SET luas_ha = ?, tahun_tanam = ?, sph_aktual = ?, kriteria = ?, status_tanah = ?, kelas_kesesuaian = ?
          WHERE id = ?'
    );
    foreach ($st->fetchAll() as $b) {
        $upd->execute([$b['luas_ha'], $b['tahun_tanam'], $b['sph_aktual'], (string) $b['kriteria'],
            $b['status_data'], $b['kelas_kesesuaian'], $b['id']]);
    }
}

/** Ambang kriteria (nilai global) untuk teks penjelasan di halaman. */
function ambang(): array
{
    return db()->query(
        "SELECT fn_param('UMUR_MIN_REPLANTING', NULL, CURDATE()) AS umur_min,
                fn_param('SPH_MIN_PRODUKTIF', NULL, CURDATE())   AS sph_min"
    )->fetch();
}

/* ------------------------------------------------------------------
 * GET
 * ------------------------------------------------------------------ */

function daftar(array $u): void
{
    $pdo = db();
    $kebun = cakupan_kebun($u['id']);
    $terlihat = status_terlihat($u['id']);
    $tahun = tahun_valid($_GET['tahun'] ?? null, false);

    $args = [];
    $where = [sql_cakupan($kebun, $args), 'status IN (' . implode(',', array_fill(0, count($terlihat), '?')) . ')'];
    $args = array_merge($args, $terlihat);
    if ($tahun !== null) { $where[] = 'tahun_rp = ?'; $args[] = $tahun; }
    $kebunId = (string) ($_GET['kebun_id'] ?? '');
    if ($kebunId !== '') { $where[] = 'kebun_id = ?'; $args[] = (int) $kebunId; }
    $status = (string) ($_GET['status'] ?? '');
    if ($status !== '') {
        if ($status === 'AKTIF') {
            $where[] = "status IN ('DRAFT','DIAJUKAN','DISETUJUI')";
        } elseif (in_array($status, $terlihat, true)) {
            $where[] = 'status = ?'; $args[] = $status;
        } else {
            gagal('Saringan status tidak dikenal.');
        }
    }
    $st = $pdo->prepare('SELECT * FROM v_ds02_rencana WHERE ' . implode(' AND ', $where)
        . ' ORDER BY tahun_rp DESC, kebun_kode, versi DESC LIMIT 500');
    $st->execute($args);

    // Ringkasan KPI untuk satu tahun (tahun terpilih, atau tahun depan)
    $tk = $tahun ?? ((int) date('Y') + 1);
    // Saringan kebun di halaman ikut membatasi kartu KPI
    $kebunKpi = $kebunId !== '' ? array_values(array_filter($kebun ?? [(int) $kebunId], fn($x) => $x === (int) $kebunId)) : $kebun;
    if ($kebunKpi === []) $kebunKpi = [0];
    $argsK = [$tk];
    $cak = sql_cakupan($kebunKpi, $argsK);
    $r = $pdo->prepare(
        "SELECT
           COALESCE(SUM(status = 'DISETUJUI' AND jumlah_blok > 0), 0)   AS rencana_berlaku,
           COALESCE(SUM(IF(status = 'DISETUJUI', jumlah_blok, 0)), 0)   AS berlaku_blok,
           COALESCE(SUM(IF(status = 'DISETUJUI', luas_ha, 0)), 0)       AS berlaku_ha,
           COALESCE(SUM(status = 'DIAJUKAN'), 0)                        AS menunggu,
           COALESCE(SUM(IF(status = 'DIAJUKAN', luas_ha, 0)), 0)        AS menunggu_ha,
           COALESCE(SUM(status = 'DRAFT'), 0)                           AS draft
         FROM v_ds02_rencana WHERE tahun_rp = ? AND $cak"
    );
    $r->execute($argsK);
    $ringkasan = $r->fetch();
    if (!lihat_konsep($u['id'])) { $ringkasan['menunggu'] = null; $ringkasan['menunggu_ha'] = null; $ringkasan['draft'] = null; }

    // Kandidat yang belum masuk rencana aktif mana pun
    $argsC = [$tk];
    $c = $pdo->prepare(
        "SELECT COUNT(*) AS blok, COALESCE(SUM(luas_ha), 0) AS ha FROM (
           SELECT b.blok_id, b.luas_ha, fn_ds02_kriteria(b.blok_id, ?) AS kriteria
             FROM v_blok_lengkap b
            WHERE b.aktif = 1 AND b.status IN ('TM','RENCANA_RP') AND " . sql_cakupan($kebunKpi, $argsC, 'b.kebun_id') . "
              AND NOT EXISTS (SELECT 1 FROM ds02_rencana_blok rb JOIN ds02_rencana r ON r.id = rb.rencana_id
                               WHERE rb.blok_id = b.blok_id AND r.status IN ('DRAFT','DIAJUKAN','DISETUJUI'))
         ) x WHERE CHAR_LENGTH(kriteria) > 0"
    );
    $c->execute($argsC);
    $kand = $c->fetch();
    $ringkasan['kandidat_blok'] = $kand['blok'];
    $ringkasan['kandidat_ha'] = $kand['ha'];

    // Blok di rencana aktif tahun itu yang data tanahnya (saat ini) belum terkini
    $argsT = [$tk];
    $statusT = lihat_konsep($u['id']) ? "('DRAFT','DIAJUKAN','DISETUJUI')" : "('DISETUJUI')";
    $t = $pdo->prepare(
        "SELECT COUNT(*) FROM v_ds02_baris x JOIN v_ds01_tanah t ON t.blok_id = x.blok_id
          WHERE x.tahun_rp = ? AND x.status_rencana IN $statusT AND t.status_data <> 'TERKINI'
            AND " . sql_cakupan($kebunKpi, $argsT, 'x.kebun_id')
    );
    $t->execute($argsT);
    $ringkasan['tanah_perlu'] = $t->fetchColumn();
    $ringkasan['tahun'] = $tk;

    // Pilihan tahun: tahun yang punya rencana + tahun ini s/d 3 tahun ke depan
    $argsY = [];
    $y = $pdo->prepare('SELECT DISTINCT tahun_rp FROM ds02_rencana WHERE ' . sql_cakupan($kebun, $argsY));
    $y->execute($argsY);
    $tahunList = array_map('intval', $y->fetchAll(PDO::FETCH_COLUMN));
    for ($i = 0; $i <= 3; $i++) $tahunList[] = (int) date('Y') + $i;
    $tahunList = array_values(array_unique($tahunList));
    rsort($tahunList);

    $argsKb = [];
    $k = $pdo->prepare('SELECT id, kode, nama FROM mst_kebun WHERE aktif = 1 AND ' . sql_cakupan($kebun, $argsKb, 'id') . ' ORDER BY kode');
    $k->execute($argsKb);

    json_out([
        'ok'        => true,
        'rencana'   => $st->fetchAll(),
        'ringkasan' => $ringkasan,
        'tahun'     => $tahunList,
        'kebun'     => $k->fetchAll(),
        'ambang'    => ambang(),
        'konsep'    => lihat_konsep($u['id']),
    ]);
}

function kandidat(array $u): array
{
    $tahun = tahun_valid($_GET['tahun'] ?? null);
    $kebun = cakupan_kebun($u['id']);
    $args = [$tahun, $tahun];
    $where = ['b.aktif = 1', "b.status IN ('TM','RENCANA_RP')", sql_cakupan($kebun, $args, 'b.kebun_id')];
    $kebunId = (string) ($_GET['kebun_id'] ?? '');
    if ($kebunId !== '') { $where[] = 'b.kebun_id = ?'; $args[] = (int) $kebunId; }
    $semua = ($_GET['semua'] ?? '0') === '1';
    $terlihat = lihat_konsep($u['id']) ? "('DRAFT','DIAJUKAN','DISETUJUI')" : "('DISETUJUI')";

    $st = db()->prepare(
        "SELECT * FROM (
           SELECT b.blok_id, b.kode_lengkap, b.kebun_id, b.kebun_kode, b.afdeling_nama, b.luas_ha,
                  b.tahun_tanam, CAST(? AS SIGNED) - CAST(b.tahun_tanam AS SIGNED) AS umur_saat_rp,
                  b.sph_aktual, b.status AS status_blok, b.jenis_tanah,
                  t.status_data, t.kelas_kesesuaian, t.ph_status, t.tgl_sampling,
                  fn_ds02_kriteria(b.blok_id, ?) AS kriteria,
                  (SELECT CONCAT(r.tahun_rp, '|', r.status, '|', r.id)
                     FROM ds02_rencana_blok rb JOIN ds02_rencana r ON r.id = rb.rencana_id
                    WHERE rb.blok_id = b.blok_id AND r.status IN $terlihat
                    ORDER BY FIELD(r.status, 'DRAFT', 'DIAJUKAN', 'DISETUJUI'), r.tahun_rp DESC LIMIT 1) AS rencana_ref
             FROM v_blok_lengkap b
             JOIN v_ds01_tanah t ON t.blok_id = b.blok_id
            WHERE " . implode(' AND ', $where) . "
         ) x" . ($semua ? '' : ' WHERE CHAR_LENGTH(kriteria) > 0') . '
         ORDER BY (rencana_ref IS NOT NULL), umur_saat_rp DESC, kode_lengkap
         LIMIT 500'
    );
    $st->execute($args);
    $baris = array_map(function ($b) {
        $b['rencana'] = null;
        if ($b['rencana_ref']) {
            [$th, $s, $id] = explode('|', $b['rencana_ref']);
            $b['rencana'] = ['tahun_rp' => (int) $th, 'status' => $s, 'rencana_id' => (int) $id];
        }
        unset($b['rencana_ref']);
        return $b;
    }, $st->fetchAll());
    return ['tahun' => $tahun, 'baris' => $baris, 'ambang' => ambang()];
}

/** Aksi yang boleh dilakukan user pada rencana ini (dipakai halaman untuk tombol). */
function aksi_boleh(array $r, array $u): array
{
    $uid = $u['id'];
    $s = $r['status'];
    $input = punya_akses($uid, MENU_INI, 'input');
    $ubah = punya_akses($uid, MENU_INI, 'ubah');
    $setuju = punya_akses($uid, MENU_INI, 'setuju');
    $sendiri = (int) $r['diajukan_oleh'] === $uid;
    return [
        'tambah_blok' => $s === 'DRAFT' && $input,
        'ubah_blok'   => $s === 'DRAFT' && $ubah,
        'catatan'     => $s === 'DRAFT' && $ubah,
        'ajukan'      => $s === 'DRAFT' && $input,
        'batal'       => $s === 'DRAFT' && $ubah,
        'tarik'       => $s === 'DIAJUKAN' && $ubah,
        'setujui'     => $s === 'DIAJUKAN' && $setuju && !$sendiri,
        'tolak'       => $s === 'DIAJUKAN' && $setuju,
        'revisi'      => $s === 'DISETUJUI' && $input,
        'pengaju_sendiri' => $s === 'DIAJUKAN' && $setuju && $sendiri,
    ];
}

function detail(int $id, array $u): array
{
    $r = ambil_rencana($id, $u);
    $pdo = db();
    $st = $pdo->prepare(
        'SELECT x.*, t.status_data AS tanah_kini, t.kelas_kesesuaian AS kelas_kini, t.ph_status, t.tgl_sampling
           FROM v_ds02_baris x
           JOIN v_ds01_tanah t ON t.blok_id = x.blok_id
          WHERE x.rencana_id = ?
          ORDER BY x.target_tumbang, x.kode_lengkap'
    );
    $st->execute([$id]);
    $l = $pdo->prepare(
        'SELECT l.aksi, l.catatan, l.waktu, u.nama_lengkap AS oleh_nama, u.username AS oleh_username
           FROM ds02_rencana_log l JOIN sys_user u ON u.id = l.oleh
          WHERE l.rencana_id = ? ORDER BY l.waktu DESC, l.id DESC'
    );
    $l->execute([$id]);
    $terlihat = status_terlihat($u['id']);
    $v = $pdo->prepare(
        'SELECT rencana_id, versi, status, jumlah_blok, luas_ha, diputuskan_at
           FROM v_ds02_rencana
          WHERE tahun_rp = ? AND kebun_id = ? AND rencana_id <> ?
            AND status IN (' . implode(',', array_fill(0, count($terlihat), '?')) . ')
          ORDER BY versi DESC'
    );
    $v->execute(array_merge([$r['tahun_rp'], $r['kebun_id'], $id], $terlihat));
    return [
        'rencana'    => $r,
        'baris'      => $st->fetchAll(),
        'jejak'      => $l->fetchAll(),
        'versi_lain' => $v->fetchAll(),
        'boleh'      => aksi_boleh($r, $u),
        'ambang'     => ambang(),
    ];
}

function unduh_csv(array $u): void
{
    $kebun = cakupan_kebun($u['id']);
    $terlihat = array_values(array_intersect(status_terlihat($u['id']), STATUS_AKTIF));
    $args = [];
    $where = [sql_cakupan($kebun, $args), 'status_rencana IN (' . implode(',', array_fill(0, count($terlihat), '?')) . ')'];
    $args = array_merge($args, $terlihat);
    $tahun = tahun_valid($_GET['tahun'] ?? null, false);
    if ($tahun !== null) { $where[] = 'tahun_rp = ?'; $args[] = $tahun; }
    $kebunId = (string) ($_GET['kebun_id'] ?? '');
    if ($kebunId !== '') { $where[] = 'kebun_id = ?'; $args[] = (int) $kebunId; }

    $st = db()->prepare('SELECT * FROM v_ds02_baris WHERE ' . implode(' AND ', $where)
        . ' ORDER BY tahun_rp, kebun_kode, target_tumbang, kode_lengkap LIMIT 10000');
    $st->execute($args);

    header('Content-Type: text/csv; charset=utf-8');
    header('Content-Disposition: attachment; filename="ds02-master-plan-' . ($tahun ?? 'semua') . '-' . date('Ymd-His') . '.csv"');
    $out = fopen('php://output', 'w');
    fwrite($out, "\xEF\xBB\xBF"); // BOM agar Excel membaca UTF-8
    $kolom = ['tahun_rp', 'kebun_kode', 'versi', 'status_rencana', 'kode_lengkap', 'afdeling_nama', 'luas_ha',
        'tahun_tanam', 'umur_saat_rp', 'sph_aktual', 'kriteria', 'status_tanah', 'kelas_kesesuaian', 'jenis_tanah',
        'target_tumbang', 'target_tanam', 'alasan_khusus'];
    fputcsv($out, $kolom, ';');
    foreach ($st->fetchAll() as $b) {
        $b['target_tumbang'] = substr((string) $b['target_tumbang'], 0, 7);
        $b['target_tanam'] = substr((string) $b['target_tanam'], 0, 7);
        fputcsv($out, array_map(fn($k) => $b[$k], $kolom), ';');
    }
    exit;
}

/* ------------------------------------------------------------------
 * POST: menyusun rencana (Perencana)
 * ------------------------------------------------------------------ */

function buat_rencana(array $in): void
{
    $u = wajib_akses(MENU_INI, 'input');
    $tahun = tahun_valid($in['tahun_rp'] ?? null);
    if ($tahun < (int) date('Y')) gagal('Tahun RP tidak boleh sebelum tahun ini (' . date('Y') . ').');
    $kebunId = (int) ($in['kebun_id'] ?? 0);
    $kebun = cakupan_kebun($u['id']);
    if ($kebun !== null && !in_array($kebunId, $kebun, true)) gagal('Kebun di luar cakupan Anda.', 403, 'TIDAK_BERHAK');
    $catatan = teks_opsional($in, 'catatan', 500, 'Catatan');

    $pdo = db();
    $k = $pdo->prepare('SELECT id, kode FROM mst_kebun WHERE id = ? AND aktif = 1');
    $k->execute([$kebunId]);
    $kb = $k->fetch();
    if (!$kb) gagal('Pilih kebun.');

    $ada = $pdo->prepare('SELECT id, versi, status FROM ds02_rencana WHERE tahun_rp = ? AND kebun_id = ? AND status IN (\'DRAFT\',\'DIAJUKAN\',\'DISETUJUI\')');
    $ada->execute([$tahun, $kebunId]);
    foreach ($ada->fetchAll() as $a) {
        if ($a['status'] === 'DISETUJUI') {
            gagal("Master plan $tahun {$kb['kode']} sudah disetujui (v{$a['versi']}). Buka rencana itu lalu pilih Buat revisi.", 409, 'SUDAH_ADA');
        }
        gagal("Sudah ada rencana $tahun {$kb['kode']} berstatus " . strtolower($a['status']) . '. Lanjutkan rencana itu.', 409, 'SUDAH_ADA');
    }

    $v = $pdo->prepare('SELECT COALESCE(MAX(versi), 0) + 1 FROM ds02_rencana WHERE tahun_rp = ? AND kebun_id = ?');
    $v->execute([$tahun, $kebunId]);
    $versi = (int) $v->fetchColumn();

    $pdo->beginTransaction();
    $pdo->prepare('INSERT INTO ds02_rencana (tahun_rp, kebun_id, versi, catatan, dibuat_oleh) VALUES (?, ?, ?, ?, ?)')
        ->execute([$tahun, $kebunId, $versi, $catatan, $u['id']]);
    $id = (int) $pdo->lastInsertId();
    log_alur($id, 'BUAT', $u['id'], $catatan);
    $pdo->commit();
    audit($u['id'], $u['username'], 'RENCANA_BUAT', "rencana:$tahun {$kb['kode']} v$versi", 'rencana #' . $id);
    json_out(['ok' => true, 'id' => $id]);
}

function simpan_catatan(array $in): void
{
    $u = wajib_akses(MENU_INI, 'ubah');
    $r = ambil_rencana((int) ($in['rencana_id'] ?? 0), $u);
    wajib_status($r, 'DRAFT', 'Catatan hanya bisa diubah saat rencana berstatus DRAFT.');
    $catatan = teks_opsional($in, 'catatan', 500, 'Catatan');
    db()->prepare('UPDATE ds02_rencana SET catatan = ? WHERE id = ?')->execute([$catatan, $r['rencana_id']]);
    audit($u['id'], $u['username'], 'RENCANA_UBAH', 'rencana:' . label_rencana($r), 'catatan diubah');
    json_out(['ok' => true]);
}

function simpan_blok(array $in): void
{
    $barisId = (int) ($in['baris_id'] ?? 0);
    $baru = $barisId === 0;
    $u = wajib_akses(MENU_INI, $baru ? 'input' : 'ubah');
    $r = ambil_rencana((int) ($in['rencana_id'] ?? 0), $u);
    wajib_status($r, 'DRAFT', 'Blok hanya bisa diubah saat rencana berstatus DRAFT. Rencana yang diajukan bisa ditarik dulu.');
    $pdo = db();

    if ($baru) {
        $blok = ambil_blok((int) ($in['blok_id'] ?? 0), cakupan_kebun($u['id']));
        if ((int) $blok['kebun_id'] !== (int) $r['kebun_id']) gagal('Blok harus dari kebun ' . $r['kebun_kode'] . '.');
        if (!in_array($blok['status'], STATUS_BLOK_BOLEH, true)) {
            gagal('Blok berstatus ' . $blok['status'] . ' tidak bisa dimasukkan. Hanya blok TM atau Rencana RP.');
        }
        $dup = $pdo->prepare('SELECT 1 FROM ds02_rencana_blok WHERE rencana_id = ? AND blok_id = ?');
        $dup->execute([$r['rencana_id'], $blok['blok_id']]);
        if ($dup->fetch()) gagal('Blok ' . $blok['kode_lengkap'] . ' sudah ada di rencana ini.', 409, 'DUPLIKAT');
    } else {
        $st = $pdo->prepare('SELECT blok_id FROM ds02_rencana_blok WHERE id = ? AND rencana_id = ?');
        $st->execute([$barisId, $r['rencana_id']]);
        $lama = $st->fetch();
        if (!$lama) gagal('Baris blok tidak ditemukan.', 404, 'TIDAK_ADA');
        $blok = ambil_blok((int) $lama['blok_id'], cakupan_kebun($u['id']));
    }

    $tumbang = bulan_valid($in['target_tumbang'] ?? '', 'Bulan tumbang');
    $tanam = bulan_valid($in['target_tanam'] ?? '', 'Bulan tanam');
    if ((int) substr($tumbang, 0, 4) !== (int) $r['tahun_rp']) gagal('Bulan tumbang harus di tahun ' . $r['tahun_rp'] . '.');
    if ($tanam < $tumbang) gagal('Bulan tanam tidak boleh sebelum bulan tumbang.');
    $jarak = (int) (new DateTime($tumbang))->diff(new DateTime($tanam))->format('%y') * 12
        + (int) (new DateTime($tumbang))->diff(new DateTime($tanam))->format('%m');
    if ($jarak > 18) gagal('Jarak tumbang ke tanam paling lama 18 bulan (sekarang ' . $jarak . ' bulan).');
    $alasan = teks_opsional($in, 'alasan_khusus', 300, 'Alasan khusus');

    $s = $pdo->prepare('SELECT fn_ds02_kriteria(?, ?) AS kriteria, status_data, kelas_kesesuaian FROM v_ds01_tanah WHERE blok_id = ?');
    $s->execute([$blok['blok_id'], $r['tahun_rp'], $blok['blok_id']]);
    $snap = $s->fetch();
    $kriteria = (string) $snap['kriteria'];
    $perluAlasan = $kriteria === '' || $snap['kelas_kesesuaian'] === 'N';

    $detail = $blok['kode_lengkap'] . ' tumbang ' . substr($tumbang, 0, 7) . ', tanam ' . substr($tanam, 0, 7)
        . ', kriteria ' . ($kriteria === '' ? 'TIDAK' : $kriteria);
    if ($baru) {
        $pdo->prepare(
            'INSERT INTO ds02_rencana_blok
               (rencana_id, blok_id, target_tumbang, target_tanam, alasan_khusus,
                luas_ha, tahun_tanam, sph_aktual, kriteria, status_tanah, kelas_kesesuaian, dibuat_oleh)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
        )->execute([$r['rencana_id'], $blok['blok_id'], $tumbang, $tanam, $alasan,
            $blok['luas_ha'], $blok['tahun_tanam'], $blok['sph_aktual'], $kriteria,
            $snap['status_data'], $snap['kelas_kesesuaian'], $u['id']]);
        $barisId = (int) $pdo->lastInsertId();
        audit($u['id'], $u['username'], 'RENCANA_BLOK_TAMBAH', 'rencana:' . label_rencana($r), $detail);
    } else {
        $pdo->prepare('UPDATE ds02_rencana_blok SET target_tumbang = ?, target_tanam = ?, alasan_khusus = ?, diubah_oleh = ? WHERE id = ?')
            ->execute([$tumbang, $tanam, $alasan, $u['id'], $barisId]);
        audit($u['id'], $u['username'], 'RENCANA_BLOK_UBAH', 'rencana:' . label_rencana($r), $detail);
    }
    segarkan_salinan((int) $r['rencana_id']);
    json_out(['ok' => true, 'baris_id' => $barisId, 'perlu_alasan' => $perluAlasan && $alasan === null]);
}

function hapus_blok(array $in): void
{
    $u = wajib_akses(MENU_INI, 'ubah');
    $pdo = db();
    $st = $pdo->prepare('SELECT rencana_id, kode_lengkap FROM v_ds02_baris WHERE baris_id = ?');
    $st->execute([(int) ($in['baris_id'] ?? 0)]);
    $b = $st->fetch();
    if (!$b) gagal('Baris blok tidak ditemukan.', 404, 'TIDAK_ADA');
    $r = ambil_rencana((int) $b['rencana_id'], $u);
    wajib_status($r, 'DRAFT', 'Blok hanya bisa dikeluarkan saat rencana berstatus DRAFT.');
    $pdo->prepare('DELETE FROM ds02_rencana_blok WHERE id = ?')->execute([(int) $in['baris_id']]);
    audit($u['id'], $u['username'], 'RENCANA_BLOK_HAPUS', 'rencana:' . label_rencana($r), $b['kode_lengkap'] . ' dikeluarkan dari rencana');
    json_out(['ok' => true]);
}

function ajukan(array $in): void
{
    $u = wajib_akses(MENU_INI, 'input');
    $pdo = db();
    $pdo->beginTransaction();
    $r = ambil_rencana((int) ($in['rencana_id'] ?? 0), $u, true);
    wajib_status($r, 'DRAFT', 'Hanya rencana DRAFT yang bisa diajukan.');
    segarkan_salinan((int) $r['rencana_id']);

    $st = $pdo->prepare('SELECT kode_lengkap, kriteria, kelas_kesesuaian, alasan_khusus FROM v_ds02_baris WHERE rencana_id = ?');
    $st->execute([$r['rencana_id']]);
    $baris = $st->fetchAll();
    if (!$baris) { $pdo->rollBack(); gagal('Tambahkan minimal satu blok sebelum mengajukan.'); }
    $kurang = [];
    foreach ($baris as $b) {
        if (($b['kriteria'] === '' || $b['kelas_kesesuaian'] === 'N') && mb_strlen(trim((string) $b['alasan_khusus'])) < 10) {
            $kurang[] = $b['kode_lengkap'];
        }
    }
    if ($kurang) {
        $pdo->rollBack();
        gagal('Isi alasan khusus (min. 10 karakter) untuk blok di luar kriteria / kelas tanah N: ' . implode(', ', $kurang) . '.');
    }

    $pdo->prepare("UPDATE ds02_rencana SET status = 'DIAJUKAN', diajukan_oleh = ? WHERE id = ?")->execute([$u['id'], $r['rencana_id']]);
    log_alur((int) $r['rencana_id'], 'AJUKAN', $u['id']);
    $pdo->commit();
    audit($u['id'], $u['username'], 'RENCANA_AJUKAN', 'rencana:' . label_rencana($r),
        count($baris) . ' blok, ' . number_format((float) $r['luas_ha'], 2, ',', '.') . ' ha');
    json_out(['ok' => true]);
}

function tarik(array $in): void
{
    $u = wajib_akses(MENU_INI, 'ubah');
    $pdo = db();
    $pdo->beginTransaction();
    $r = ambil_rencana((int) ($in['rencana_id'] ?? 0), $u, true);
    wajib_status($r, 'DIAJUKAN', 'Hanya rencana yang sedang diajukan yang bisa ditarik.');
    $pdo->prepare("UPDATE ds02_rencana SET status = 'DRAFT' WHERE id = ?")->execute([$r['rencana_id']]);
    log_alur((int) $r['rencana_id'], 'TARIK', $u['id'], 'Ditarik kembali untuk diperbaiki');
    $pdo->commit();
    audit($u['id'], $u['username'], 'RENCANA_TARIK', 'rencana:' . label_rencana($r), 'ditarik kembali ke DRAFT');
    json_out(['ok' => true]);
}

/* ------------------------------------------------------------------
 * POST: keputusan (Manajemen)
 * ------------------------------------------------------------------ */

function setujui(array $in): void
{
    $u = wajib_akses(MENU_INI, 'setuju');
    $catatan = teks_opsional($in, 'catatan', 500, 'Catatan persetujuan');
    $pdo = db();
    $pdo->beginTransaction();
    $r = ambil_rencana((int) ($in['rencana_id'] ?? 0), $u, true);
    wajib_status($r, 'DIAJUKAN', 'Hanya rencana yang sedang diajukan yang bisa disetujui.');
    if ((int) $r['diajukan_oleh'] === $u['id']) {
        $pdo->rollBack();
        gagal('Anda yang mengajukan rencana ini. Persetujuan harus oleh orang lain (pembuat ≠ penyetuju).', 403, 'PEMBUAT_SAMA');
    }
    $id = (int) $r['rencana_id'];

    // Versi lama yang masih berlaku -> DIGANTI (harus lebih dulu, karena hanya boleh 1 DISETUJUI)
    $lama = $pdo->prepare("SELECT id, versi FROM ds02_rencana WHERE tahun_rp = ? AND kebun_id = ? AND status = 'DISETUJUI' FOR UPDATE");
    $lama->execute([$r['tahun_rp'], $r['kebun_id']]);
    $lama = $lama->fetch();
    if ($lama) {
        $pdo->prepare("UPDATE ds02_rencana SET status = 'DIGANTI', diganti_oleh_id = ? WHERE id = ?")->execute([$id, $lama['id']]);
        log_alur((int) $lama['id'], 'DIGANTI', $u['id'], 'Diganti oleh versi ' . $r['versi']);
    }

    $pdo->prepare("UPDATE ds02_rencana SET status = 'DISETUJUI', diputuskan_oleh = ?, catatan_review = ? WHERE id = ?")
        ->execute([$u['id'], $catatan, $id]);
    log_alur($id, 'SETUJUI', $u['id'], $catatan);

    // Sinkron status master blok: TM yang masuk rencana -> RENCANA_RP;
    // RENCANA_RP yang dikeluarkan pada revisi ini -> kembali TM.
    $naik = $pdo->prepare(
        "UPDATE mst_blok b JOIN ds02_rencana_blok rb ON rb.blok_id = b.id
            SET b.status = 'RENCANA_RP' WHERE rb.rencana_id = ? AND b.status = 'TM'"
    );
    $naik->execute([$id]);
    $nTurun = 0;
    if ($lama) {
        $turun = $pdo->prepare(
            "UPDATE mst_blok b JOIN ds02_rencana_blok rb ON rb.blok_id = b.id
                SET b.status = 'TM'
              WHERE rb.rencana_id = ? AND b.status = 'RENCANA_RP'
                AND NOT EXISTS (SELECT 1 FROM ds02_rencana_blok x WHERE x.rencana_id = ? AND x.blok_id = b.id)"
        );
        $turun->execute([$lama['id'], $id]);
        $nTurun = $turun->rowCount();
    }
    $pdo->commit();

    audit($u['id'], $u['username'], 'RENCANA_SETUJUI', 'rencana:' . label_rencana($r),
        $r['jumlah_blok'] . ' blok, ' . number_format((float) $r['luas_ha'], 2, ',', '.') . ' ha'
        . ($lama ? '; mengganti v' . $lama['versi'] : '')
        . '; status blok: ' . $naik->rowCount() . ' jadi Rencana RP' . ($nTurun ? ', ' . $nTurun . ' kembali TM' : ''));
    json_out(['ok' => true, 'blok_naik' => $naik->rowCount(), 'blok_turun' => $nTurun]);
}

function tolak(array $in): void
{
    $u = wajib_akses(MENU_INI, 'setuju');
    $catatan = trim((string) ($in['catatan'] ?? ''));
    if (mb_strlen($catatan) < 10 || mb_strlen($catatan) > 500) gagal('Tulis apa yang perlu diperbaiki (10–500 karakter).');
    $pdo = db();
    $pdo->beginTransaction();
    $r = ambil_rencana((int) ($in['rencana_id'] ?? 0), $u, true);
    wajib_status($r, 'DIAJUKAN', 'Hanya rencana yang sedang diajukan yang bisa dikembalikan.');
    $pdo->prepare("UPDATE ds02_rencana SET status = 'DRAFT', diputuskan_oleh = ?, diputuskan_at = NOW(), catatan_review = ? WHERE id = ?")
        ->execute([$u['id'], $catatan, $r['rencana_id']]);
    log_alur((int) $r['rencana_id'], 'TOLAK', $u['id'], $catatan);
    $pdo->commit();
    audit($u['id'], $u['username'], 'RENCANA_TOLAK', 'rencana:' . label_rencana($r), $catatan);
    json_out(['ok' => true]);
}

/* ------------------------------------------------------------------
 * POST: revisi & batal
 * ------------------------------------------------------------------ */

function revisi(array $in): void
{
    $u = wajib_akses(MENU_INI, 'input');
    $pdo = db();
    $pdo->beginTransaction();
    $r = ambil_rencana((int) ($in['rencana_id'] ?? 0), $u, true);
    wajib_status($r, 'DISETUJUI', 'Revisi hanya dibuat dari rencana yang sedang berlaku (disetujui).');
    $ada = $pdo->prepare("SELECT versi, status FROM ds02_rencana WHERE tahun_rp = ? AND kebun_id = ? AND status IN ('DRAFT','DIAJUKAN')");
    $ada->execute([$r['tahun_rp'], $r['kebun_id']]);
    if ($a = $ada->fetch()) {
        $pdo->rollBack();
        gagal('Sudah ada revisi v' . $a['versi'] . ' berstatus ' . strtolower($a['status']) . '. Lanjutkan revisi itu.', 409, 'SUDAH_ADA');
    }
    $v = $pdo->prepare('SELECT MAX(versi) + 1 FROM ds02_rencana WHERE tahun_rp = ? AND kebun_id = ?');
    $v->execute([$r['tahun_rp'], $r['kebun_id']]);
    $versi = (int) $v->fetchColumn();

    $pdo->prepare('INSERT INTO ds02_rencana (tahun_rp, kebun_id, versi, catatan, dibuat_oleh) VALUES (?, ?, ?, ?, ?)')
        ->execute([$r['tahun_rp'], $r['kebun_id'], $versi, $r['catatan'], $u['id']]);
    $baru = (int) $pdo->lastInsertId();
    $pdo->prepare(
        'INSERT INTO ds02_rencana_blok
           (rencana_id, blok_id, target_tumbang, target_tanam, alasan_khusus,
            luas_ha, tahun_tanam, sph_aktual, kriteria, status_tanah, kelas_kesesuaian, dibuat_oleh)
         SELECT ?, blok_id, target_tumbang, target_tanam, alasan_khusus,
                luas_ha, tahun_tanam, sph_aktual, kriteria, status_tanah, kelas_kesesuaian, ?
           FROM ds02_rencana_blok WHERE rencana_id = ?'
    )->execute([$baru, $u['id'], $r['rencana_id']]);
    log_alur($baru, 'REVISI', $u['id'], 'Revisi dari versi ' . $r['versi'] . ' yang sedang berlaku');
    segarkan_salinan($baru);
    $pdo->commit();
    audit($u['id'], $u['username'], 'RENCANA_REVISI', 'rencana:' . $r['tahun_rp'] . ' ' . $r['kebun_kode'] . ' v' . $versi,
        'disalin dari v' . $r['versi'] . ' (' . $r['jumlah_blok'] . ' blok)');
    json_out(['ok' => true, 'id' => $baru]);
}

function batal(array $in): void
{
    $u = wajib_akses(MENU_INI, 'ubah');
    $alasan = trim((string) ($in['alasan'] ?? ''));
    if (mb_strlen($alasan) < 5 || mb_strlen($alasan) > 200) gagal('Alasan pembatalan 5–200 karakter.');
    $pdo = db();
    $pdo->beginTransaction();
    $r = ambil_rencana((int) ($in['rencana_id'] ?? 0), $u, true);
    wajib_status($r, 'DRAFT', 'Hanya rencana DRAFT yang bisa dibatalkan. Rencana yang diajukan bisa ditarik dulu.');
    $pdo->prepare("UPDATE ds02_rencana SET status = 'DIBATALKAN', alasan_batal = ? WHERE id = ?")->execute([$alasan, $r['rencana_id']]);
    log_alur((int) $r['rencana_id'], 'BATAL', $u['id'], $alasan);
    $pdo->commit();
    audit($u['id'], $u['username'], 'RENCANA_BATAL', 'rencana:' . label_rencana($r), $alasan);
    json_out(['ok' => true]);
}
