// Memanggil api/health.php dan menampilkan 4 kartu cek lingkungan.
(function () {
  const FIX = {
    php: 'Instal XAMPP dengan PHP 8.1 atau lebih baru.',
    pdo_mysql: 'XAMPP > Apache Config > php.ini: hapus ; di depan extension=pdo_mysql, lalu restart Apache.',
    server: 'Start MySQL di XAMPP Control Panel. Cek password di api/config.local.php.',
    database: 'Jalankan database/01_schema.sql lewat HeidiSQL atau phpMyAdmin.'
  };

  const grid = document.getElementById('checks');
  const summary = document.getElementById('summary');
  const meta = document.getElementById('meta');

  function card(c) {
    const el = document.createElement('article');
    el.className = 'check';

    const head = document.createElement('div');
    head.className = 'check-head';
    const label = document.createElement('span');
    label.className = 'check-label';
    label.textContent = c.label;
    const badge = document.createElement('span');
    badge.className = 'badge ' + (c.ok ? 'ok' : 'bad');
    badge.textContent = c.ok ? 'Siap' : 'Perlu tindakan';
    head.append(label, badge);

    const detail = document.createElement('div');
    detail.className = 'check-detail';
    detail.textContent = c.detail;

    el.append(head, detail);
    if (!c.ok && FIX[c.key]) {
      const fix = document.createElement('div');
      fix.className = 'check-fix';
      fix.textContent = FIX[c.key];
      el.append(fix);
    }
    return el;
  }

  async function run() {
    summary.className = 'summary';
    summary.textContent = 'Memeriksa lingkungan lokal…';
    grid.replaceChildren();

    if (location.protocol === 'file:') {
      summary.className = 'summary bad';
      summary.textContent = 'Buka lewat http://localhost/elp-replanting/, bukan klik dua kali file.';
      return;
    }

    try {
      const res = await fetch('../api/health.php', { cache: 'no-store' });
      const data = await res.json();
      data.checks.forEach(c => grid.append(card(c)));
      const ok = data.status === 'ok';
      summary.className = 'summary ' + (ok ? 'ok' : 'bad');
      summary.textContent = ok ? 'Semua siap' : 'Ada yang perlu diperbaiki';
      meta.textContent = 'Konfigurasi: ' + data.config + ' · ' + data.time;
    } catch (e) {
      summary.className = 'summary bad';
      summary.textContent = 'API tidak merespons. Pastikan Apache sudah Start.';
    }
  }

  document.getElementById('recheck').addEventListener('click', run);
  run();
})();
