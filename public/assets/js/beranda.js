// Beranda (M02): sapaan, peran, cakupan kebun, dan daftar menu sesuai hak.
(async function () {
  'use strict';
  const h = ELP.h;
  const me = await ELP.boot({ judul: 'Beranda', eyebrow: 'Replanting Command Center' });
  if (!me) return;

  const jam = new Date().getHours();
  const salam = jam < 11 ? 'Selamat pagi' : jam < 15 ? 'Selamat siang' : jam < 19 ? 'Selamat sore' : 'Selamat malam';
  const kebun = me.cakupan_kebun.semua
    ? 'semua kebun'
    : me.cakupan_kebun.kebun.map(k => k.kode + ' ' + k.nama).join(', ');

  const per = {};
  me.menu.forEach(m => { (per[m.grup] = per[m.grup] || []).push(m); });
  const siap = me.menu.filter(m => m.tersedia).length;

  function kartuMenu(m) {
    const isi = [
      h('div', { class: 'km-atas' },
        h('span', { class: 'km-nama', text: m.menu_nama }),
        m.tersedia
          ? h('span', { class: 'pill ok' }, h('span', { class: 'dot' }), 'Siap')
          : h('span', { class: 'pill', title: 'Halaman dibangun di modul ' + m.modul }, m.modul)
      ),
      h('div', { class: 'hak-baris', 'aria-label': 'Hak Anda' },
        ELP.HAK.map(([huruf, kolom, nama]) =>
          h('span', { class: 'hak ' + (m[kolom] ? 'on' : 'off'), title: nama + (m[kolom] ? ': ya' : ': tidak'), text: huruf })
        )
      )
    ];
    return m.tersedia
      ? h('a', { class: 'kartu-menu', href: m.url }, isi)
      : h('div', { class: 'kartu-menu belum' }, isi);
  }

  document.getElementById('konten').replaceChildren(
    h('section', { class: 'sapa' },
      h('div', null,
        h('h2', { text: salam + ', ' + me.user.nama_lengkap.split(' ')[0] }),
        h('p', null, 'Anda melihat data ', h('b', { text: kebun }), '.'),
        h('div', { class: 'peran-list' }, me.peran.map(p => h('span', { class: 'pill gelap', text: p.nama })))
      ),
      h('div', { class: 'sub' }, 'Login terakhir: ' + ELP.tgl(me.user.last_login_at))
    ),
    h('section', { class: 'stats' },
      [['Menu untuk peran Anda', me.menu.length], ['Halaman siap dipakai', siap], ['Menunggu modul berikutnya', me.menu.length - siap]]
        .map(([k, v]) => h('div', { class: 'stat' }, h('div', { class: 'stat-k', text: k }), h('div', { class: 'stat-v num', text: v })))
    ),
    h('section', { class: 'kartu' },
      h('div', { class: 'kartu-head' },
        h('div', null, h('h2', { text: 'Akses Anda' }), h('div', { class: 'sub', text: 'Hanya menu yang diizinkan untuk peran Anda yang tampil di sini dan di menu samping.' })),
        h('div', { class: 'legenda-hak' }, ELP.HAK.map(([huruf, , nama]) => h('span', null, h('b', { text: huruf }), ' ' + nama)))
      ),
      me.menu.length === 0
        ? h('div', { class: 'kosong', text: 'Akun Anda belum punya menu. Hubungi admin.' })
        : Object.keys(ELP.GRUP).filter(g => per[g]).map(g =>
            h('div', { class: 'grup-akses' },
              h('h3', { text: ELP.GRUP[g] }),
              h('div', { class: 'kartu-menu-grid' }, per[g].map(kartuMenu))
            ))
    )
  );
})();
