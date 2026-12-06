// Beranda: sapaan, cakupan, menu siap pakai, progres modul, dan hak per menu.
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
  const siap = me.menu.filter(m => m.tersedia);
  const persen = me.menu.length ? Math.round(siap.length / me.menu.length * 100) : 0;

  // Hak tertinggi yang dimiliki di menu itu, sebagai keterangan singkat
  const ringkasHak = m => m.setuju ? 'Lihat · setujui' : (m.input || m.ubah) ? 'Lihat · input data' : 'Lihat saja';

  function kartuMenu(m) {
    const isi = [
      h('div', { class: 'km-atas' },
        ELP.ikonMenu(m.menu_kode, 20),
        h('span', { class: 'km-nama', text: m.menu_nama }),
        m.tersedia
          ? h('span', { class: 'pill ok' }, h('span', { class: 'dot' }), 'Siap')
          : h('span', { class: 'pill', title: 'Halaman dibangun di modul ' + m.modul }, m.modul)
      ),
      h('div', { class: 'hak-baris', role: 'list', 'aria-label': 'Hak Anda di ' + m.menu_nama },
        ELP.HAK.map(([huruf, kolom, nama]) =>
          h('span', { class: 'hak ' + (m[kolom] ? 'on' : 'off'), role: 'listitem', title: nama + (m[kolom] ? ': ya' : ': tidak'), 'aria-label': nama + (m[kolom] ? ' ya' : ' tidak'), text: huruf })
        )
      )
    ];
    return m.tersedia
      ? h('a', { class: 'kartu-menu', href: m.url }, isi)
      : h('div', { class: 'kartu-menu belum' }, isi);
  }

  document.getElementById('konten').replaceChildren(...[
    h('section', { class: 'sapa' },
      h('div', null,
        h('h2', { text: salam + ', ' + me.user.nama_lengkap.split(' ')[0] }),
        h('p', null, 'Anda melihat data ', h('b', { text: kebun }), '.'),
        h('div', { class: 'peran-list' }, me.peran.map(p => h('span', { class: 'pill gelap', text: p.nama })))
      ),
      h('div', { class: 'sapa-kanan' }, h('span', { class: 'num', text: 'Login terakhir: ' + ELP.tgl(me.user.last_login_at) }))
    ),

    siap.length ? h('section', { class: 'grup-akses', 'aria-label': 'Menu siap dipakai' },
      h('h3', { text: 'Siap dipakai' }),
      h('div', { class: 'pintasan' }, siap.map(m =>
        h('a', { class: 'pintas', href: m.url },
          h('span', { class: 'pintas-ikon' }, ELP.ikonMenu(m.menu_kode, 20)),
          h('span', null, h('b', { text: m.menu_nama }), h('small', { text: ringkasHak(m) })),
          ELP.ikon(['M9 6l6 6-6 6'], 18))
      ))
    ) : null,

    h('section', { class: 'stats' },
      h('div', { class: 'stat' },
        h('div', { class: 'stat-k' }, ELP.ikon(ELP.IKON.panduan, 16), 'Menu untuk peran Anda'),
        h('div', { class: 'stat-v num', text: me.menu.length })),
      h('div', { class: 'stat' },
        h('div', { class: 'stat-k' }, ELP.ikon(ELP.IKON.cek, 16), 'Halaman siap dipakai'),
        h('div', { class: 'stat-v num', text: siap.length }),
        h('div', { class: 'progres' },
          h('div', { class: 'progres-bar', role: 'progressbar', 'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-valuenow': String(persen), 'aria-label': 'Halaman siap' },
            h('i', { style: 'width:' + persen + '%' })),
          h('span', { class: 'sub num', text: persen + '% dari menu Anda' }))),
      h('div', { class: 'stat' },
        h('div', { class: 'stat-k' }, ELP.ikon(ELP.IKON.jam, 16), 'Menunggu modul berikutnya'),
        h('div', { class: 'stat-v num', text: me.menu.length - siap.length }))
    ),

    h('section', { class: 'kartu' },
      h('div', { class: 'kartu-head' },
        h('div', null, h('h2', { text: 'Akses Anda' }), h('div', { class: 'sub', text: 'Hanya menu yang diizinkan untuk peran Anda yang tampil di sini dan di menu samping.' })),
        h('div', { class: 'legenda-hak' }, ELP.HAK.map(([huruf, , nama]) => h('span', null, h('b', { text: huruf }), ' ' + nama)))
      ),
      me.menu.length === 0
        ? ELP.kosong('Akun Anda belum punya menu', 'Hubungi Admin Sistem untuk mendapatkan peran.', null, 'kunci')
        : Object.keys(ELP.GRUP).filter(g => per[g]).map(g =>
            h('div', { class: 'grup-akses' },
              h('h3', { text: ELP.GRUP[g] }),
              h('div', { class: 'kartu-menu-grid' }, per[g].map(kartuMenu))
            ))
    )
  ].filter(Boolean));
})();
