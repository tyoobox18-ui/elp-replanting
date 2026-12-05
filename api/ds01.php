<?php
/**
 * DS-01 Kondisi tanah (M03).
 *
 * GET  ?q=&kebun_id=&jenis_tanah=&status_data=&ph_status=  -> daftar blok + analisa terakhir (hak: lihat)
 * GET  ?...&format=csv                                       -> unduh CSV (hak: ekspor)
 * GET  ?blok_id=N                                            -> detail blok + riwayat analisa (hak: lihat)
 * POST {aksi:'simpan_analisa', id?, blok_id, ...}           -> tambah (input) / ubah (ubah) analisa
 * POST {aksi:'batal_analisa', id, alasan}                    -> batalkan analisa salah input (ubah)
 * POST {aksi:'ubah_blok', blok_id, jenis_tanah, topografi}   -> koreksi jenis tanah & topografi blok (ubah)
 *
 * Data selalu disaring sesuai cakupan kebun user. Semua perubahan tercatat di sys_audit_log.
 * Analisa tidak pernah dihapus (dijaga trigger), hanya dibatalkan.
 */
require __DIR__ . '/auth.php';

const MENU_INI = 'DS01';
const JENIS_TANAH = ['MINERAL', 'GAMBUT', 'PASIR', 'LAINNYA'];
const TOPOGRAFI = ['DATAR', 'BERGELOMBANG', 'BERBUKIT', 'TERAS'];
const DRAINASE = ['BAIK', 'SEDANG', 'TERHAMBAT', 'BURUK'];
const KELAS = ['S1', 'S2', 'S3', 'N'];

api_jalankan(function () {
    $metode = wajib_metode('GET', 'POST');

    if ($metode === 'GET') {
        if (isset($_GET['blok_id'])) {
            $u = wajib_akses(MENU_INI, 'lihat');
            json_out(['ok' => true] + detail_blok((int) $_GET['blok_id'], cakupan_kebun($u['id'])));
        }
        $csv = ($_GET['format'] ?? '') === 'csv';
        $u = wajib_akses(MENU_INI, $csv ? 'ekspor' : 'lihat');
        daftar(cakupan_kebun($u['id']), $csv);
    }

    wajib_csrf();
    $in = input_json();
    switch ((string) ($in['aksi'] ?? '')) {
        case 'simpan_analisa':
            simpan_analisa($in);
            break;
        case 'batal_analisa':
            batal_analisa($in);
            break;
        case 'ubah_blok':
            ubah_blok($in);
            break;
        default:
            gagal('Aksi tidak dikenal.', 400, 'AKSI');
    }
});

/* ------------------------------------------------------------------ */

/** Potongan WHERE cakupan kebun. $kebun null = semua kebun. */
function sql_cakupan(?array $kebun, array &$args): string
{
    if ($kebun === null) return '1=1';
    $args = array_merge($args, $kebun);
    return 'kebun_id IN (' . implode(',', array_fill(0, count($kebun), '?')) . ')';
}

function daftar(?array $kebun, bool $csv): void
{
    $pdo = db();
    $args = [];
    $where = [sql_cakupan($kebun, $args)];

    $q = trim((string) ($_GET['q'] ?? ''));
    if ($q !== '') {
        $where[] = '(kode_lengkap LIKE ? OR afdeling_nama LIKE ? OR kebun_nama LIKE ?)';
        array_push($args, "%$q%", "%$q%", "%$q%");
    }
    $filter = [
        'kebun_id'    => null,
        'jenis_tanah' => JENIS_TANAH,
        'status_data' => ['BELUM', 'KEDALUWARSA', 'TERKINI'],
        'ph_status'   => ['RENDAH', 'NORMAL', 'TINGGI'],
    ];
    foreach ($filter as $kolom => $boleh) {
        $v = (string) ($_GET[$kolom] ?? '');
        if ($v === '') continue;
        if ($boleh !== null && !in_array($v, $boleh, true)) gagal('Saringan ' . $kolom . ' tidak dikenal.');
        $where[] = "$kolom = ?";
        $args[] = $kolom === 'kebun_id' ? (int) $v : $v;
    }

    $batas = $csv ? 10000 : 500;
    $st = $pdo->prepare('SELECT * FROM v_ds01_tanah WHERE ' . implode(' AND ', $where)
        . " ORDER BY kode_lengkap LIMIT $batas");
    $st->execute($args);
    $baris = $st->fetchAll();

    if ($csv) {
        header('Content-Type: text/csv; charset=utf-8');
        header('Content-Disposition: attachment; filename="ds01-kondisi-tanah-' . date('Ymd-His') . '.csv"');
        $out = fopen('php://output', 'w');
        fwrite($out, "\xEF\xBB\xBF"); // BOM agar Excel membaca UTF-8
        $kolom = ['kode_lengkap', 'kebun_nama', 'afdeling_nama', 'luas_ha', 'status_blok', 'jenis_tanah', 'topografi',
            'tgl_sampling', 'umur_analisa_tahun', 'status_data', 'lab', 'no_laporan', 'ph_h2o', 'ph_status',
            'c_organik_pct', 'n_total_pct', 'p_tersedia_ppm', 'k_dd_cmol', 'ktk_cmol', 'pasir_pct', 'debu_pct',
            'liat_pct', 'kedalaman_gambut_cm', 'drainase', 'kelas_kesesuaian', 'faktor_pembatas', 'rekomendasi'];
        fputcsv($out, $kolom, ';');
        foreach ($baris as $b) {
            fputcsv($out, array_map(fn($k) => $b[$k], $kolom), ';');
        }
        exit;
    }

    // Ringkasan untuk kartu KPI: seluruh cakupan user, tidak ikut saringan
    $argsR = [];
    $r = $pdo->prepare(
        "SELECT COUNT(*) AS blok, COALESCE(SUM(luas_ha), 0) AS luas_ha,
                SUM(status_data <> 'BELUM') AS sudah,
                SUM(status_data = 'KEDALUWARSA') AS kedaluwarsa,
                SUM(status_data = 'BELUM') AS belum,
                SUM(ph_status IN ('RENDAH','TINGGI')) AS ph_luar
           FROM v_ds01_tanah WHERE " . sql_cakupan($kebun, $argsR)
    );
    $r->execute($argsR);

    $argsK = [];
    $k = $pdo->prepare('SELECT id, kode, nama FROM mst_kebun WHERE ' . str_replace('kebun_id', 'id', sql_cakupan($kebun, $argsK)) . ' ORDER BY kode');
    $k->execute($argsK);

    $ambang = $pdo->query(
        "SELECT fn_param('UMUR_MAKS_ANALISA_TANAH', NULL, CURDATE()) AS umur_maks_tahun,
                fn_param('PH_TANAH_MIN', NULL, CURDATE()) AS ph_min,
                fn_param('PH_TANAH_MAKS', NULL, CURDATE()) AS ph_maks"
    )->fetch();

    json_out([
        'ok'        => true,
        'baris'     => $baris,
        'batas'     => $batas,
        'ringkasan' => $r->fetch(),
        'kebun'     => $k->fetchAll(),
        'ambang'    => $ambang,
    ]);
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

function detail_blok(int $blokId, ?array $kebun): array
{
    ambil_blok($blokId, $kebun);
    $pdo = db();
    $st = $pdo->prepare('SELECT * FROM v_ds01_tanah WHERE blok_id = ?');
    $st->execute([$blokId]);
    $r = $pdo->prepare(
        'SELECT t.*, ub.username AS dibuat_username, uu.username AS diubah_username
           FROM ds01_analisa_tanah t
           JOIN sys_user ub ON ub.id = t.dibuat_oleh
           LEFT JOIN sys_user uu ON uu.id = t.diubah_oleh
          WHERE t.blok_id = ?
          ORDER BY t.tgl_sampling DESC, t.id DESC'
    );
    $r->execute([$blokId]);
    return ['blok' => $st->fetch(), 'riwayat' => $r->fetchAll()];
}

/* ------------------------------------------------------------------ */

/** Angka opsional dari input: null bila kosong, gagal bila di luar rentang. */
function angka_opsional(array $in, string $kunci, float $min, float $max, string $label): ?float
{
    $v = $in[$kunci] ?? null;
    if ($v === null || $v === '') return null;
    if (!is_numeric($v)) gagal("$label harus berupa angka.");
    $f = (float) $v;
    if ($f < $min || $f > $max) {
        gagal("$label harus antara " . rtrim(rtrim(number_format($min, 2, ',', '.'), '0'), ',')
            . ' dan ' . rtrim(rtrim(number_format($max, 2, ',', '.'), '0'), ',') . '.');
    }
    return $f;
}

function pilihan_opsional(array $in, string $kunci, array $boleh, string $label): ?string
{
    $v = strtoupper(trim((string) ($in[$kunci] ?? '')));
    if ($v === '') return null;
    if (!in_array($v, $boleh, true)) gagal("$label tidak dikenal.");
    return $v;
}

function teks_opsional(array $in, string $kunci, int $maks, string $label): ?string
{
    $v = trim((string) ($in[$kunci] ?? ''));
    if ($v === '') return null;
    if (mb_strlen($v) > $maks) gagal("$label maksimal $maks karakter.");
    return $v;
}

function simpan_analisa(array $in): void
{
    $id = (int) ($in['id'] ?? 0);
    $baru = $id === 0;
    $u = wajib_akses(MENU_INI, $baru ? 'input' : 'ubah');
    $kebun = cakupan_kebun($u['id']);
    $pdo = db();

    if ($baru) {
        $blok = ambil_blok((int) ($in['blok_id'] ?? 0), $kebun);
    } else {
        $st = $pdo->prepare('SELECT blok_id, status FROM ds01_analisa_tanah WHERE id = ?');
        $st->execute([$id]);
        $lama = $st->fetch();
        if (!$lama) gagal('Analisa tidak ditemukan.', 404, 'TIDAK_ADA');
        if ($lama['status'] === 'BATAL') gagal('Analisa yang sudah dibatalkan tidak bisa diubah. Input analisa baru.');
        $blok = ambil_blok((int) $lama['blok_id'], $kebun);
    }

    $tgl = (string) ($in['tgl_sampling'] ?? '');
    $d = DateTime::createFromFormat('!Y-m-d', $tgl);
    if (!$d || $d->format('Y-m-d') !== $tgl) gagal('Tanggal sampling wajib diisi (format tanggal).');
    if ($tgl > date('Y-m-d')) gagal('Tanggal sampling tidak boleh setelah hari ini.');
    if ($tgl < '1990-01-01') gagal('Tanggal sampling terlalu lama (sebelum 1990).');

    $data = [
        'tgl_sampling'        => $tgl,
        'lab'                 => teks_opsional($in, 'lab', 80, 'Nama lab'),
        'no_laporan'          => teks_opsional($in, 'no_laporan', 40, 'Nomor laporan'),
        'kedalaman_sampel_cm' => angka_opsional($in, 'kedalaman_sampel_cm', 1, 200, 'Kedalaman sampel'),
        'ph_h2o'              => angka_opsional($in, 'ph_h2o', 2, 9.5, 'pH'),
        'c_organik_pct'       => angka_opsional($in, 'c_organik_pct', 0, 60, 'C-organik'),
        'n_total_pct'         => angka_opsional($in, 'n_total_pct', 0, 5, 'N total'),
        'p_tersedia_ppm'      => angka_opsional($in, 'p_tersedia_ppm', 0, 2000, 'P tersedia'),
        'k_dd_cmol'           => angka_opsional($in, 'k_dd_cmol', 0, 20, 'K-dd'),
        'ktk_cmol'            => angka_opsional($in, 'ktk_cmol', 0, 300, 'KTK'),
        'pasir_pct'           => angka_opsional($in, 'pasir_pct', 0, 100, 'Pasir'),
        'debu_pct'            => angka_opsional($in, 'debu_pct', 0, 100, 'Debu'),
        'liat_pct'            => angka_opsional($in, 'liat_pct', 0, 100, 'Liat'),
        'kedalaman_gambut_cm' => angka_opsional($in, 'kedalaman_gambut_cm', 0, 2000, 'Kedalaman gambut'),
        'drainase'            => pilihan_opsional($in, 'drainase', DRAINASE, 'Drainase'),
        'kelas_kesesuaian'    => pilihan_opsional($in, 'kelas_kesesuaian', KELAS, 'Kelas kesesuaian'),
        'faktor_pembatas'     => teks_opsional($in, 'faktor_pembatas', 200, 'Faktor pembatas'),
        'rekomendasi'         => teks_opsional($in, 'rekomendasi', 500, 'Rekomendasi'),
    ];
    if ($data['ph_h2o'] === null) gagal('pH wajib diisi: nilai ini dipakai untuk tanda pH rendah/tinggi.');
    $tekstur = [$data['pasir_pct'], $data['debu_pct'], $data['liat_pct']];
    $terisi = count(array_filter($tekstur, fn($x) => $x !== null));
    if ($terisi > 0 && $terisi < 3) gagal('Tekstur: isi ketiganya (pasir, debu, liat) atau kosongkan semua.');
    if ($terisi === 3 && abs(array_sum($tekstur) - 100) > 2) {
        gagal('Tekstur: pasir + debu + liat harus 100% (sekarang ' . str_replace('.', ',', (string) array_sum($tekstur)) . '%).');
    }

    if ($baru) {
        $kol = array_keys($data);
        $pdo->prepare('INSERT INTO ds01_analisa_tanah (blok_id, ' . implode(', ', $kol) . ', dibuat_oleh)
                       VALUES (?, ' . implode(', ', array_fill(0, count($kol), '?')) . ', ?)')
            ->execute(array_merge([$blok['blok_id']], array_values($data), [$u['id']]));
        $id = (int) $pdo->lastInsertId();
        audit($u['id'], $u['username'], 'TANAH_ANALISA_BARU', 'blok:' . $blok['kode_lengkap'],
            'analisa #' . $id . ' tgl ' . $tgl . ', pH ' . $data['ph_h2o'] . ', kelas ' . ($data['kelas_kesesuaian'] ?? '-'));
    } else {
        $set = implode(', ', array_map(fn($k) => "$k = ?", array_keys($data)));
        $pdo->prepare("UPDATE ds01_analisa_tanah SET $set, diubah_oleh = ? WHERE id = ?")
            ->execute(array_merge(array_values($data), [$u['id'], $id]));
        audit($u['id'], $u['username'], 'TANAH_ANALISA_UBAH', 'blok:' . $blok['kode_lengkap'],
            'analisa #' . $id . ' tgl ' . $tgl . ', pH ' . $data['ph_h2o'] . ', kelas ' . ($data['kelas_kesesuaian'] ?? '-'));
    }
    json_out(['ok' => true, 'id' => $id]);
}

function batal_analisa(array $in): void
{
    $u = wajib_akses(MENU_INI, 'ubah');
    $id = (int) ($in['id'] ?? 0);
    $alasan = trim((string) ($in['alasan'] ?? ''));
    if (mb_strlen($alasan) < 5 || mb_strlen($alasan) > 200) gagal('Alasan pembatalan 5–200 karakter.');

    $pdo = db();
    $st = $pdo->prepare('SELECT blok_id, status, tgl_sampling FROM ds01_analisa_tanah WHERE id = ?');
    $st->execute([$id]);
    $a = $st->fetch();
    if (!$a) gagal('Analisa tidak ditemukan.', 404, 'TIDAK_ADA');
    if ($a['status'] === 'BATAL') gagal('Analisa ini sudah dibatalkan.');
    $blok = ambil_blok((int) $a['blok_id'], cakupan_kebun($u['id']));

    $pdo->prepare("UPDATE ds01_analisa_tanah SET status = 'BATAL', alasan_batal = ?, diubah_oleh = ? WHERE id = ?")
        ->execute([$alasan, $u['id'], $id]);
    audit($u['id'], $u['username'], 'TANAH_ANALISA_BATAL', 'blok:' . $blok['kode_lengkap'],
        'analisa #' . $id . ' tgl ' . $a['tgl_sampling'] . ': ' . $alasan);
    json_out(['ok' => true]);
}

function ubah_blok(array $in): void
{
    $u = wajib_akses(MENU_INI, 'ubah');
    $blok = ambil_blok((int) ($in['blok_id'] ?? 0), cakupan_kebun($u['id']));
    $jenis = pilihan_opsional($in, 'jenis_tanah', JENIS_TANAH, 'Jenis tanah');
    $topo = pilihan_opsional($in, 'topografi', TOPOGRAFI, 'Topografi');
    if ($jenis === null || $topo === null) gagal('Jenis tanah dan topografi wajib dipilih.');
    if ($jenis === $blok['jenis_tanah'] && $topo === $blok['topografi']) {
        json_out(['ok' => true, 'berubah' => false]);
    }

    db()->prepare('UPDATE mst_blok SET jenis_tanah = ?, topografi = ? WHERE id = ?')
        ->execute([$jenis, $topo, $blok['blok_id']]);
    audit($u['id'], $u['username'], 'TANAH_BLOK_UBAH', 'blok:' . $blok['kode_lengkap'],
        'jenis tanah ' . $blok['jenis_tanah'] . ' -> ' . $jenis . ', topografi ' . $blok['topografi'] . ' -> ' . $topo);
    json_out(['ok' => true, 'berubah' => true]);
}
