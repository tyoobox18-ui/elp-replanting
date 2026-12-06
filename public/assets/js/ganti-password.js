// Ganti password: dipakai saat login pertama dan dari menu akun.
// Syarat dicek langsung saat mengetik; galat tampil di bawah isian.
(function () {
  'use strict';
  const h = ELP.h;
  const $ = id => document.getElementById(id);
  const pesan = $('pesan');
  const lama = $('lama'), baru = $('baru'), ulang = $('ulang');
  let username = '';

  function tampil(teks, jenis) {
    pesan.replaceChildren();
    pesan.hidden = !teks;
    if (!teks) return;
    pesan.className = 'pesan ' + (jenis || 'bad');
    pesan.append(ELP.ikon(jenis === 'ok' ? ELP.IKON.cek : ELP.IKON.galat, 18), h('span', { text: teks }));
  }

  // tombol Lihat di setiap isian password
  [lama, baru, ulang].forEach(inp => {
    const b = h('button', { class: 'pw-lihat', type: 'button', 'aria-pressed': 'false' });
    const atur = buka => {
      inp.type = buka ? 'text' : 'password';
      b.replaceChildren(ELP.ikon(buka ? ELP.IKON.mataTutup : ELP.IKON.mata, 16), buka ? 'Tutup' : 'Lihat');
      b.setAttribute('aria-pressed', String(buka));
      b.setAttribute('aria-label', (buka ? 'Sembunyikan ' : 'Tampilkan ') + inp.labels[0].textContent.toLowerCase());
    };
    atur(false);
    b.addEventListener('click', () => { atur(inp.type === 'password'); inp.focus(); });
    inp.parentNode.append(b);
    inp.addEventListener('input', () => ELP.galat(inp, null));
  });

  const LEVEL = ['Belum diisi', 'Lemah', 'Cukup', 'Kuat', 'Sangat kuat'];
  function cekAturan() {
    const v = baru.value;
    const r = {
      len: v.length >= 10,
      low: /[a-z]/.test(v),
      up: /[A-Z]/.test(v),
      dig: /[0-9]/.test(v),
      usr: v.length > 0 && !(username && v.toLowerCase().includes(username.toLowerCase()))
    };
    document.querySelectorAll('#aturan li').forEach(li => li.classList.toggle('ok', r[li.dataset.r]));
    const lulus = Object.values(r).filter(Boolean).length;
    let n = v ? Math.min(3, Math.max(1, lulus - 2)) : 0;
    if (lulus === 5 && (v.length >= 14 || /[^A-Za-z0-9]/.test(v))) n = 4;
    $('kekuatan').dataset.n = n;
    $('kekuatan-teks').textContent = LEVEL[n];
    return Object.values(r).every(Boolean);
  }
  baru.addEventListener('input', cekAturan);
  ulang.addEventListener('blur', () => {
    if (ulang.value && ulang.value !== baru.value) ELP.galat(ulang, 'Belum sama dengan password baru. Ketik ulang dengan teliti.');
  });
  $('keluar').addEventListener('click', ELP.logout);

  ELP.api('me.php').then(me => {
    ELP.setCsrf(me.csrf);
    username = me.user.username;
    $('siapa').textContent = me.user.nama_lengkap + ' · ' + me.user.username;
    if (me.user.wajib_ganti_pw) {
      $('alasan').textContent = 'Anda masih memakai password awal atau sementara. Ganti dulu sebelum membuka dashboard.';
      $('kembali').hidden = true;
    }
    lama.focus();
  }).catch(e => tampil(e.message));

  $('form').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    tampil('');
    ELP.bersihkanGalat($('form'));
    const salah = [];
    if (!lama.value) { ELP.galat(lama, 'Isi password yang Anda pakai untuk login tadi.'); salah.push(lama); }
    if (!cekAturan()) { ELP.galat(baru, 'Penuhi semua syarat di bawah (yang belum tercentang).'); salah.push(baru); }
    else if (baru.value === lama.value) { ELP.galat(baru, 'Harus berbeda dari password lama.'); salah.push(baru); }
    if (baru.value !== ulang.value) { ELP.galat(ulang, 'Belum sama dengan password baru.'); salah.push(ulang); }
    if (salah.length) { salah[0].focus(); return; }

    const selesai = ELP.sibuk($('simpan'), 'Menyimpan…');
    try {
      const r = await ELP.api('ganti-password.php', { body: { pw_lama: lama.value, pw_baru: baru.value } });
      tampil(r.pesan + ' Membuka beranda…', 'ok');
      setTimeout(() => location.replace(r.lanjut), 900);
    } catch (e) {
      selesai();
      if (/lama salah/i.test(e.message)) { ELP.galat(lama, e.message); lama.focus(); }
      else { tampil(e.message); pesan.focus(); }
    }
  });
})();
