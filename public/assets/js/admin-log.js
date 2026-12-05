// Log aktivitas (M02): siapa melakukan apa, kapan, dari IP mana.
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
    TANAH_BLOK_UBAH: ['Lahan blok diubah', 'warn']
  };

  const fHari = h('select', { class: 'input', 'aria-label': 'Rentang waktu' },
    [[1, '24 jam terakhir'], [7, '7 hari'], [30, '30 hari'], [90, '90 hari']].map(([v, t]) => h('option', { value: v, selected: v === 7 }, t)));
  const fAksi = h('select', { class: 'input', 'aria-label': 'Jenis aktivitas' }, h('option', { value: '' }, 'Semua aktivitas'));
  const fQ = h('input', { class: 'input', type: 'search', placeholder: 'username, objek, IP', 'aria-label': 'Cari' });
  const unduh = ELP.boleh('ADM_LOG', 'ekspor') ? h('button', { class: 'btn', type: 'button' }, 'Unduh CSV') : null;
  const info = h('div', { class: 'sub' });
  const wadah = h('div', { class: 'tabel-wrap' }, h('div', { class: 'kosong', text: 'Memuat…' }));

  document.getElementById('konten').replaceChildren(
    h('section', { class: 'halaman-kepala' },
      h('p', { text: 'Catatan login, ganti password, perubahan pengguna, dan perubahan hak akses. Log hanya bisa dibaca, tidak bisa diubah dari aplikasi.' }),
      h('div', { class: 'aksi-kepala' }, ELP.boleh('ADM_USER') ? h('a', { class: 'btn', href: 'admin-user.html' }, 'Pengguna & hak akses') : null, unduh)
    ),
    h('section', { class: 'kartu' },
      h('div', { class: 'kartu-head' }, h('div', null, h('h2', { text: 'Aktivitas' }), info), h('div', { class: 'filter' }, fHari, fAksi, fQ)),
      wadah
    )
  );

  function query() {
    const p = new URLSearchParams({ hari: fHari.value });
    if (fAksi.value) p.set('aksi', fAksi.value);
    if (fQ.value.trim()) p.set('q', fQ.value.trim());
    return p;
  }

  let isiAksi = false;
  async function muat() {
    try {
      const r = await ELP.api('admin-log.php?' + query().toString());
      if (!isiAksi) {
        r.daftar_aksi.forEach(a => fAksi.append(h('option', { value: a }, (LABEL[a] || [a])[0])));
        isiAksi = true;
      }
      info.textContent = r.baris.length + ' baris' + (r.baris.length >= r.batas ? ' (dibatasi ' + r.batas + ' terbaru, persempit saringan)' : '');
      wadah.replaceChildren(r.baris.length ? h('table', { class: 'tabel', style: 'min-width:820px' },
        h('thead', null, h('tr', null, ['Waktu', 'Pengguna', 'Aktivitas', 'Objek', 'Keterangan', 'IP'].map(t => h('th', { text: t })))),
        h('tbody', null, r.baris.map(b => {
          const [lbl, jenis] = LABEL[b.aksi] || [b.aksi, ''];
          return h('tr', null,
            h('td', { class: 'num', style: 'white-space:nowrap', text: ELP.tgl(b.waktu) + ':' + b.waktu.slice(17, 19) }),
            h('td', { class: 'mono', text: b.username || '–' }),
            h('td', null, h('span', { class: 'pill ' + jenis, title: b.aksi, text: lbl })),
            h('td', { class: 'log-aksi', text: b.objek || '' }),
            h('td', { class: 'log-detail', text: b.detail || '' }),
            h('td', { class: 'mono', style: 'font-size:12px', text: b.ip || '' })
          );
        }))
      ) : h('div', { class: 'kosong', text: 'Belum ada aktivitas pada rentang ini.' }));
    } catch (e) {
      wadah.replaceChildren(h('div', { class: 'pesan bad', text: e.message }));
    }
  }

  let tunda;
  fHari.addEventListener('change', muat);
  fAksi.addEventListener('change', muat);
  fQ.addEventListener('input', () => { clearTimeout(tunda); tunda = setTimeout(muat, 300); });
  if (unduh) unduh.addEventListener('click', () => { location.href = '../api/admin-log.php?' + query().toString() + '&format=csv'; });
  muat();
})();
