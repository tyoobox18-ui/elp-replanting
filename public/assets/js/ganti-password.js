// Halaman ganti password (M02). Dipakai saat login pertama dan dari menu akun.
(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const pesan = $('pesan');
  let username = '';

  function tampil(teks, jenis) {
    pesan.textContent = teks;
    pesan.className = 'pesan ' + (jenis || 'bad');
    pesan.hidden = !teks;
  }

  function cekAturan() {
    const v = $('baru').value;
    const r = {
      len: v.length >= 10,
      low: /[a-z]/.test(v),
      up: /[A-Z]/.test(v),
      dig: /[0-9]/.test(v),
      usr: v.length > 0 && !(username && v.toLowerCase().includes(username.toLowerCase()))
    };
    document.querySelectorAll('#aturan li').forEach(li => li.classList.toggle('ok', r[li.dataset.r]));
    return Object.values(r).every(Boolean);
  }
  $('baru').addEventListener('input', cekAturan);
  $('keluar').addEventListener('click', ELP.logout);

  ELP.api('me.php').then(me => {
    ELP.setCsrf(me.csrf);
    username = me.user.username;
    $('siapa').textContent = me.user.nama_lengkap + ' (' + me.user.username + ')';
    if (me.user.wajib_ganti_pw) {
      $('alasan').textContent = 'Anda masih memakai password awal atau sementara. Ganti dulu sebelum membuka dashboard.';
      $('kembali').hidden = true;
    }
  }).catch(e => tampil(e.message));

  $('form').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    tampil('');
    if (!$('lama').value) return tampil('Isi password lama.');
    if (!cekAturan()) return tampil('Password baru belum memenuhi semua syarat.');
    if ($('baru').value !== $('ulang').value) return tampil('Ulangan password tidak sama.');

    const b = $('simpan');
    b.disabled = true;
    try {
      const r = await ELP.api('ganti-password.php', { body: { pw_lama: $('lama').value, pw_baru: $('baru').value } });
      tampil(r.pesan + ' Mengalihkan…', 'ok');
      setTimeout(() => location.replace(r.lanjut), 900);
    } catch (e) {
      tampil(e.message);
      b.disabled = false;
    }
  });
})();
