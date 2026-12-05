<?php
/**
 * Log aktivitas.
 * GET ?aksi=LOGIN_GAGAL&q=teks&hari=7            -> 300 baris terbaru (hak: ADM_LOG lihat)
 * GET ?...&format=csv                            -> unduh CSV (hak: ADM_LOG ekspor)
 */
require __DIR__ . '/auth.php';

api_jalankan(function () {
    wajib_metode('GET');
    $csv = ($_GET['format'] ?? '') === 'csv';
    wajib_akses('ADM_LOG', $csv ? 'ekspor' : 'lihat');

    $aksi = strtoupper(trim((string) ($_GET['aksi'] ?? '')));
    $q    = trim((string) ($_GET['q'] ?? ''));
    $hari = max(1, min(365, (int) ($_GET['hari'] ?? 7)));

    $where = ['waktu >= NOW() - INTERVAL ? DAY'];
    $param = [$hari];
    if ($aksi !== '' && preg_match('/^[A-Z_]{3,30}$/', $aksi)) {
        $where[] = 'aksi = ?';
        $param[] = $aksi;
    }
    if ($q !== '') {
        $where[] = '(username LIKE ? OR objek LIKE ? OR detail LIKE ? OR ip LIKE ?)';
        $like = '%' . addcslashes($q, '%_\\') . '%';
        array_push($param, $like, $like, $like, $like);
    }
    $limit = $csv ? 10000 : 300;

    $st = db()->prepare(
        'SELECT id, waktu, username, aksi, objek, detail, ip FROM sys_audit_log
          WHERE ' . implode(' AND ', $where) . ' ORDER BY id DESC LIMIT ' . $limit
    );
    $st->execute($param);
    $rows = $st->fetchAll();

    if ($csv) {
        header('Content-Type: text/csv; charset=utf-8');
        header('Content-Disposition: attachment; filename="log-aktivitas-' . date('Ymd-His') . '.csv"');
        $out = fopen('php://output', 'w');
        fwrite($out, "\xEF\xBB\xBF"); // agar Excel membaca UTF-8
        fputcsv($out, ['id', 'waktu', 'username', 'aksi', 'objek', 'detail', 'ip'], ';');
        foreach ($rows as $r) {
            // cegah formula injection saat dibuka di Excel
            $r = array_map(fn($v) => is_string($v) && preg_match('/^[=+\-@]/', $v) ? "'" . $v : $v, $r);
            fputcsv($out, $r, ';');
        }
        fclose($out);
        exit;
    }

    $daftarAksi = db()->query('SELECT DISTINCT aksi FROM sys_audit_log ORDER BY aksi')->fetchAll(PDO::FETCH_COLUMN);
    json_out(['ok' => true, 'baris' => $rows, 'daftar_aksi' => $daftarAksi, 'batas' => $limit]);
});
