// Log aktivitas (M02, tampilan diperbarui): siapa melakukan apa, kapan, dari IP mana.
// Menambah kode aksi baru: tambahkan labelnya di LABEL (lihat CLAUDE.md).
(async function () {
  'use strict';
  const h = ELP.h;
  const me = await ELP.boot({ menu: 'ADM_LOG', judul: 'Log aktivitas', eyebrow: 'Admin · Keamanan' });
  if (!me) return;

  const LABEL = {
    LOGIN_OK: ['Login', 'ok'],
    LOGIN_GAGAL: ['Login gagal', 'warn'],
    LOGIN_TERKUNCI: ['Akun terkunci', 'bad'],
    LOGOUT: ['Logout', ''],
    GANTI_PW: ['Ganti password', 'ok'],
    GANTI_PW_GAGAL: ['Ganti password gagal', 'warn'],
    USER_BUAT: ['User dibuat', ''],
    USER_UBAH: ['User diubah', ''],
    USER_RESET_PW: ['Reset password', 'warn'],
    USER_BUKA_KUNCI: ['Buka kunci', ''],
    AKSES_UBAH: ['Hak akses diubah', 'warn'],
    RESET_PW_CLI: ['Reset password (terminal)', 'warn'],
    TANAH_ANALISA_BARU: ['Analisa tanah baru', 'ok'],
    TANAH_ANALISA_UBAH: ['Analisa tanah diubah', ''],
    TANAH_ANALISA_BATAL: ['Analisa tanah dibatalkan', 'warn'],
    TANAH_BLOK_UBAH: ['Lahan blok diubah', 'warn'],
    RENCANA_BUAT: ['Master plan dibuat', ''],
    RENCANA_UBAH: ['Catatan master plan diubah', ''],
    RENCANA_BLOK_TAMBAH: ['Blok masuk master plan', ''],
    RENCANA_BLOK_UBAH: ['Jadwal blok master plan diubah', ''],
    RENCANA_BLOK_HAPUS: ['Blok keluar dari master plan', 'warn'],
    RENCANA_AJUKAN: ['Master plan diajukan', ''],
    RENCANA_TARIK: ['Master plan ditarik', ''],
    RENCANA_SETUJUI: ['Master plan disetujui', 'ok'],
    RENCANA_TOLAK: ['Master plan dikembalikan', 'warn'],
    RENCANA_REVISI: ['Revisi master plan dibuat', ''],
    RENCANA_BATAL: ['Master plan dibatalkan', 'warn'],
    KECAMBAH_BUAT: ['Kebutuhan kecambah dihitung (baru)', ''],
    KECAMBAH_HITUNG: ['Kebutuhan kecambah dihitung ulang', ''],
    KECAMBAH_SESUAI: ['Penyesuaian kecambah per blok', 'warn'],
    KECAMBAH_UBAH: ['Catatan kebutuhan kecambah diubah', ''],
    KECAMBAH_AJUKAN: ['Kebutuhan kecambah diajukan', ''],
    KECAMBAH_TARIK: ['Kebutuhan kecambah ditarik', ''],
    KECAMBAH_SETUJUI: ['Kebutuhan kecambah disetujui', 'ok'],
    KECAMBAH_TOLAK: ['Kebutuhan kecambah dikembalikan', 'warn'],
    KECAMBAH_BATAL: ['Kebutuhan kecambah dibatalkan', 'warn']
  };

  const I = ELP.IKON;
  const fHari = h('select', { class: 'input', 'aria-label': 'Rentang waktu' },
    [[1, '24 jam terakhir'], [7, '7 hari terakhir'], [30, '30 hari terakhir'], [90, '90 hari terakhir']].map(([v, t]) => h('option', { value: v, selected: v === 7 }, t)));
  const fAksi = h('select', { class: 'input', 'aria-label': 'Jenis aktivitas' }, h('option', { value: '' }, 'Semua aktivitas'));
  const fQ = h('input', { class: 'input', type: 'search', placeholder: 'Username, objek, IP', 'aria-label': 'Cari di log' });
  const unduh = ELP.boleh('ADM_LOG', 'ekspor') ? h('button', { class: 'btn', type: 'button' }, ELP.ikon(I.unduh, 16), 'Unduh CSV') : null;
  const info = h('div', { class: 'sub', 'aria-live': 'polite' });
  const wadah = h('div', { class: 'tabel-wrap tinggi' }, ELP.kerangka(8, true));

  document.getElementById('konten').replaceChildren(
    h('section', { class: 'halaman-kepala' },
      h('p', { text: 'Catatan login, ganti password, perubahan pengguna, hak akses, dan data modul. Log hanya bisa dibaca, tidak bisa diubah dari aplikasi.' }),
      h('div', { class: 'aksi-kepala' }, ELP.boleh('ADM_USER') ? h('a', { class: 'btn', href: 'admin-user.html' }, ELP.ikon(I.pengguna, 16), 'Pengguna & hak akses') : null, unduh)
    ),
    h('section', { class: 'kartu' },
      h('div', { class: 'kartu-head' },
        h('div', null, h('h2', { text: 'Aktivitas' }), info),
        h('div', { class: 'filter' }, fHari, fAksi, h('span', { class: 'cari-wrap' }, ELP.ikon(I.cari, 16), fQ))),
      wadah
    )
  );

  function query() {
    const p = new URLSearchParams({ hari: fHari.value });
    if (fAksi.value) p.set('aksi', fAksi.value);
    if (fQ.value.trim()) p.set('q', fQ.value.trim());
    return p;
  }
  const adaSaringan = () => !!(fAksi.value || fQ.value.trim());

  let isiAksi = false;
  let nomor = 0;   // abaikan jawaban lama bila pengguna mengetik cepat
  async function muat() {
    const ini = ++nomor;
    wadah.setAttribute('aria-busy', 'true');
    try {
      const r = await ELP.api('admin-log.php?' + query().toString());
      if (ini !== nomor) return;
      if (!isiAksi) {
        r.daftar_aksi.forEach(a => fAksi.append(h('option', { value: a }, (LABEL[a] || [a])[0])));
        isiAksi = true;
      }
      info.textContent = ELP.angka(r.baris.length) + ' baris' + (r.baris.length >= r.batas ? ' · dibatasi ' + r.batas + ' terbaru, persempit saringan' : '');
      if (!r.baris.length) {
        const hapus = adaSaringan() ? h('button', { class: 'btn kecil', type: 'button', onclick: () => { fAksi.value = ''; fQ.value = ''; muat(); } }, 'Hapus saringan') : null;
        wadah.replaceChildren(adaSaringan()
          ? ELP.kosong('Tidak ada aktivitas yang cocok', 'Coba kata kunci lain atau perpanjang rentang waktu.', hapus, 'cari')
          : ELP.kosong('Belum ada aktivitas', 'Belum ada catatan pada rentang ' + fHari.options[fHari.selectedIndex].text.toLowerCase() + '.', null, 'log'));
        return;
      }
      wadah.replaceChildren(h('table', { class: 'tabel hp-kartu', style: 'min-width:820px' },
        h('thead', null, h('tr', null, ['Waktu', 'Pengguna', 'Aktivitas', 'Objek', 'Keterangan', 'IP'].map(t => h('th', { scope: 'col', text: t })))),
        h('tbody', null, r.baris.map(b => {
          const [lbl, jenis] = LABEL[b.aksi] || [b.aksi, ''];
          return h('tr', null,
            h('td', { class: 'num mono', 'data-label': 'Waktu', text: ELP.tgl(b.waktu) + ':' + b.waktu.slice(17, 19) }),
            h('td', { class: 'mono', 'data-label': 'Pengguna', text: b.username || '–' }),
            h('td', { 'data-label': 'Aktivitas' }, h('span', { class: 'pill ' + jenis, title: b.aksi }, h('span', { class: 'dot' }), lbl)),
            h('td', { class: 'log-aksi', 'data-label': 'Objek', text: b.objek || '–' }),
            h('td', { class: 'log-detail', 'data-label': 'Keterangan', text: b.detail || '–' }),
            h('td', { class: 'mono', 'data-label': 'IP', text: b.ip || '–' })
          );
        }))
      ));
    } catch (e) {
      if (ini === nomor) wadah.replaceChildren(ELP.gagalMuat(e.message, muat));
    } finally {
      if (ini === nomor) wadah.removeAttribute('aria-busy');
    }
  }

  let tunda;
  fHari.addEventListener('change', muat);
  fAksi.addEventListener('change', muat);
  fQ.addEventListener('input', () => { clearTimeout(tunda); tunda = setTimeout(muat, 300); });
  if (unduh) unduh.addEventListener('click', () => { location.href = '../api/admin-log.php?' + query().toString() + '&format=csv'; });
  muat();
})();
