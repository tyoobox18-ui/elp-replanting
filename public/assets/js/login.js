// Halaman login (M02)
(function () {
  'use strict';
  const h = ELP.h;
  const form = document.getElementById('form');
  const pesan = document.getElementById('pesan');
  const tombol = document.getElementById('masuk');
  const pw = document.getElementById('password');
  const params = new URLSearchParams(location.search);

  // Hanya izinkan kembali ke halaman di folder ini (cegah open redirect)
  const next = params.get('next');
  const tujuanAman = next && /^[a-z0-9-]+\.html$/.test(next) && next !== 'login.html' ? next : 'index.html';

  function tampil(teks, jenis) {
    pesan.textContent = teks;
    pesan.className = 'pesan ' + (jenis || 'bad');
    pesan.hidden = !teks;
  }

  if (params.get('habis')) tampil('Sesi berakhir karena tidak ada aktivitas. Silakan masuk lagi.', 'info');

  // Peta blok dekoratif (60 kotak, pola tetap)
  const pola = '1111211110111131121011213111110211113111112210111131111211113111122111110131111211';
  const peta = document.getElementById('blokmap');
  for (let i = 0; i < 60; i++) peta.append(h('span', { class: 'c' + pola[i] }));

  document.getElementById('lihat').addEventListener('click', function () {
    const buka = pw.type === 'password';
    pw.type = buka ? 'text' : 'password';
    this.textContent = buka ? 'Tutup' : 'Lihat';
    this.setAttribute('aria-pressed', String(buka));
    pw.focus();
  });

  // Info awal: sudah login? mode lokal?
  ELP.api('login.php', { tanpaAlih: true }).then(info => {
    if (info.sudah_login) { location.replace(tujuanAman); return; }
    if (info.mode_lokal) {
      const akun = [
        ['admin', 'Admin Sistem'], ['mgmt.demo', 'Manajemen'], ['planner.demo', 'Perencana RP'],
        ['agronomi.demo', 'Agronomi'], ['bibit.demo', 'Pembibitan'], ['proc.demo', 'Pengadaan'],
        ['kebun.demo', 'Operasional kebun · KBN01']
      ];
      const grid = document.getElementById('demo-grid');
      akun.forEach(([u, p]) => {
        const b = h('button', { type: 'button' }, h('b', { class: 'mono', text: u }), h('small', { text: p }));
        b.addEventListener('click', () => { document.getElementById('username').value = u; pw.focus(); });
        grid.append(b);
      });
      document.getElementById('demo').hidden = false;
    }
  }).catch(e => tampil(e.message));

  form.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const username = document.getElementById('username').value.trim();
    if (!username || !pw.value) { tampil('Isi username dan password.'); return; }
    tampil('');
    tombol.disabled = true;
    tombol.textContent = 'Memeriksa…';
    try {
      const r = await ELP.api('login.php', { body: { username, password: pw.value }, tanpaAlih: true });
      location.replace(r.wajib_ganti_pw ? 'ganti-password.html' : tujuanAman);
    } catch (e) {
      tampil(e.message);
      pw.value = '';
      pw.focus();
      tombol.disabled = false;
      tombol.textContent = 'Masuk';
    }
  });
})();
