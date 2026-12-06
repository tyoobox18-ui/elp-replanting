// Halaman login: galat di dekat isian, peringatan Caps Lock, status memproses.
(function () {
  'use strict';
  const h = ELP.h;
  const $ = id => document.getElementById(id);
  const form = $('form');
  const pesan = $('pesan');
  const tombol = $('masuk');
  const user = $('username');
  const pw = $('password');
  const lihat = $('lihat');
  const params = new URLSearchParams(location.search);

  // Hanya izinkan kembali ke halaman di folder ini (cegah open redirect)
  const next = params.get('next');
  const tujuanAman = next && /^[a-z0-9-]+\.html$/.test(next) && next !== 'login.html' ? next : 'index.html';

  function tampil(teks, jenis) {
    pesan.replaceChildren();
    pesan.hidden = !teks;
    if (!teks) return;
    pesan.className = 'pesan ' + (jenis || 'bad');
    pesan.append(ELP.ikon(jenis === 'info' ? ELP.IKON.jam : ELP.IKON.galat, 18), h('span', { text: teks }));
  }

  if (params.get('habis')) tampil('Sesi berakhir karena tidak ada aktivitas. Silakan masuk lagi.', 'info');

  // Peta blok dekoratif (60 kotak, pola tetap, muncul bertahap)
  const pola = '111121111011113112101121311111021111311111221011113111121111';
  const peta = $('blokmap');
  for (let i = 0; i < 60; i++) {
    const s = h('span', { class: 'c' + pola[i] });
    s.style.animationDelay = (i % 10) * 25 + Math.floor(i / 10) * 40 + 'ms';
    peta.append(s);
  }

  // Tombol lihat/tutup password
  function aturLihat(buka) {
    pw.type = buka ? 'text' : 'password';
    lihat.replaceChildren(ELP.ikon(buka ? ELP.IKON.mataTutup : ELP.IKON.mata, 16), buka ? 'Tutup' : 'Lihat');
    lihat.setAttribute('aria-pressed', String(buka));
    lihat.setAttribute('aria-label', buka ? 'Sembunyikan password' : 'Tampilkan password');
  }
  aturLihat(false);
  lihat.addEventListener('click', () => { aturLihat(pw.type === 'password'); pw.focus(); });

  // Caps Lock
  const caps = $('capslock');
  ['keydown', 'keyup'].forEach(ev => pw.addEventListener(ev, e => {
    if (e.getModifierState) caps.hidden = !e.getModifierState('CapsLock');
  }));
  pw.addEventListener('blur', () => { caps.hidden = true; });

  // Galat hilang begitu diperbaiki
  [user, pw].forEach(i => i.addEventListener('input', () => ELP.galat(i, null)));

  // Info awal: sudah login? mode lokal?
  ELP.api('login.php', { tanpaAlih: true }).then(info => {
    if (info.sudah_login) { location.replace(tujuanAman); return; }
    if (info.mode_lokal) {
      const akun = [
        ['admin', 'Admin Sistem'], ['mgmt.demo', 'Manajemen'], ['planner.demo', 'Perencana RP'],
        ['agronomi.demo', 'Agronomi'], ['bibit.demo', 'Pembibitan'], ['proc.demo', 'Pengadaan'],
        ['kebun.demo', 'Operasional kebun · KBN01']
      ];
      const grid = $('demo-grid');
      akun.forEach(([u, p]) => {
        const b = h('button', { type: 'button' }, h('b', { class: 'mono', text: u }), h('small', { text: p }));
        b.addEventListener('click', () => { user.value = u; ELP.galat(user, null); pw.focus(); });
        grid.append(b);
      });
      $('demo').hidden = false;
    }
  }).catch(e => tampil(e.message));

  user.focus();

  form.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    tampil('');
    const username = user.value.trim();
    let salah = null;
    if (!pw.value) { ELP.galat(pw, 'Isi password.'); salah = pw; }
    if (!username) { ELP.galat(user, 'Isi username, contoh: rina.sitompul'); salah = user; }
    if (salah) { salah.focus(); return; }

    const selesai = ELP.sibuk(tombol, 'Memeriksa…');
    try {
      const r = await ELP.api('login.php', { body: { username, password: pw.value }, tanpaAlih: true });
      tombol.replaceChildren('Berhasil, membuka…');
      location.replace(r.wajib_ganti_pw ? 'ganti-password.html' : tujuanAman);
    } catch (e) {
      selesai();
      tampil(e.message);
      pw.value = '';
      pw.focus();
    }
  });
})();
