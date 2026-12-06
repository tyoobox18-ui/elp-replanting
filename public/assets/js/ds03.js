// DS-03 Kebutuhan kecambah (M05): dihitung dari master plan berlaku + parameter, disesuaikan Pembibitan, disetujui Agronomi/Manajemen.
(async function () {
  'use strict';
  const h = ELP.h;
  const MENU = 'DS03';
  const API = 'ds03.php';

  const me = await ELP.boot({ menu: MENU, judul: 'DS-03 Kebutuhan kecambah', eyebrow: 'Data replanting' });
  if (!me) return;

  const BOLEH = { input: ELP.boleh(MENU, 'input'), ubah: ELP.boleh(MENU, 'ubah'), setuju: ELP.boleh(MENU, 'setuju'), ekspor: ELP.boleh(MENU, 'ekspor') };

  /* ---------- label (warna selalu bersama teks) ---------- */
  const STATUS = {
    DRAFT: ['Draf', ''], DIAJUKAN: ['Menunggu persetujuan', 'warn'], DISETUJUI: ['Berlaku', 'ok'],
    DIGANTI: ['Diganti versi baru', ''], DIBATALKAN: ['Dibatalkan', 'gelap']
  };
  const ALUR = {
    BUAT: ['Dibuat', ''], HITUNG: ['Dihitung', ''], AJUKAN: ['Diajukan', 'warn'], TARIK: ['Ditarik kembali', ''],
    TOLAK: ['Dikembalikan untuk diperbaiki', 'bad'], SETUJUI: ['Disetujui', 'ok'], DIGANTI: ['Diganti versi baru', ''], BATAL: ['Dibatalkan', 'bad']
  };
  const JENIS = { MINERAL: 'Mineral', GAMBUT: 'Gambut', PASIR: 'Pasir', LAINNYA: 'Lainnya' };
  const PARAM = [
    ['sph_mineral', 'SPH standar mineral', 0, 'pokok/ha'], ['sph_gambut', 'SPH standar gambut', 0, 'pokok/ha'],
    ['pct_sisip', 'Cadangan sisip', 1, '%'], ['pct_afkir_pn', 'Afkir pre-nursery', 1, '%'], ['pct_afkir_mn', 'Afkir main-nursery', 1, '%'],
    ['umur_bibit_bulan', 'Umur bibit siap tanam', 0, 'bulan'], ['lead_time_hari', 'Lead time PO kecambah', 0, 'hari']
  ];
  const BULAN = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

  const pill = (teks, jenis, tanpaDot) => h('span', { class: 'pill ' + (jenis || '') }, tanpaDot ? null : h('span', { class: 'dot' }), teks);
  const pillStatus = s => { const [t, j] = STATUS[s] || [s, '']; return pill(t, j); };
  const bulan = s => { const m = /^(\d{4})-(\d{2})/.exec(s || ''); return m ? BULAN[+m[2] - 1] + ' ' + m[1] : '–'; };
  const butir = n => ELP.angka(n) + ' butir';
  const tanda = n => (Number(n) > 0 ? '+' : '') + ELP.angka(n);
  const nama = k => k.tahun_rp + ' · ' + k.kebun_kode + ' v' + k.versi;
  const tahunIni = new Date().getFullYear();

  let data = { kebutuhan: [], belum: [], kebun: [] };

  /* ---------- elemen halaman ---------- */
  const fTahun = h('select', { class: 'input', 'aria-label': 'Tahun replanting' });
  const fKebun = h('select', { class: 'input', 'aria-label': 'Kebun', hidden: true }, h('option', { value: '' }, 'Semua kebun'));
  const fStatus = h('select', { class: 'input', 'aria-label': 'Status hitungan' },
    h('option', { value: 'AKTIF' }, 'Draf, diajukan & berlaku'), h('option', { value: '' }, 'Semua status'),
    Object.entries(STATUS).map(([v, [t]]) => h('option', { value: v }, t)));
  const tblEkspor = BOLEH.ekspor ? h('button', { class: 'btn', type: 'button', onclick: () => { location.href = '../api/' + API + '?' + query(true) + '&format=csv'; } }, ELP.ikon(ELP.IKON.unduh, 16), 'Unduh CSV') : null;
  const penjelasan = h('p', { text: 'Jumlah kecambah yang harus disemai per blok, dihitung dari master plan yang disetujui dan parameter rumus.' });
  const sorotan = h('div', { 'aria-live': 'polite' });
  const stats = h('div', { class: 'stats', 'aria-live': 'polite' });
  const kartuBelum = h('section', { class: 'kartu', hidden: true });
  const info = h('div', { class: 'sub' });
  const wadah = h('div', { class: 'tabel-wrap', 'aria-live': 'polite' }, ELP.kerangka(4, true));

  document.getElementById('konten').replaceChildren(
    h('section', { class: 'halaman-kepala' }, penjelasan, h('div', { class: 'aksi-kepala' }, tblEkspor)),
    sorotan, stats, kartuBelum,
    h('section', { class: 'kartu' },
      h('div', { class: 'kartu-head' },
        h('div', null, h('h2', { text: 'Kebutuhan per kebun' }), info),
        h('div', { class: 'filter' }, fTahun, fKebun, fStatus)),
      wadah)
  );

  function query(untukCsv) {
    const p = new URLSearchParams();
    if (fTahun.value) p.set('tahun', fTahun.value);
    if (fKebun.value) p.set('kebun_id', fKebun.value);
    if (!untukCsv && fStatus.value) p.set('status', fStatus.value);
    return p.toString();
  }

  /* ---------- muat: memuat · kosong · error · ada data ---------- */
  let pertama = true;
  async function muat() {
    wadah.replaceChildren(ELP.kerangka(4, true));
    try {
      const r = await ELP.api(API + '?' + query());
      data = r;
      if (pertama) {
        pertama = false;
        const pilih = r.tahun.includes(tahunIni + 1) ? tahunIni + 1 : r.tahun.includes(tahunIni) ? tahunIni : r.tahun[0];
        fTahun.replaceChildren(h('option', { value: '' }, 'Semua tahun'), ...r.tahun.map(t => h('option', { value: t, selected: t === pilih }, 'Tahun RP ' + t)));
        if (r.kebun.length > 1) { r.kebun.forEach(k => fKebun.append(h('option', { value: k.id }, k.kode + ' · ' + k.nama))); fKebun.hidden = false; }
        if (!r.konsep) fStatus.hidden = true;
        const p = r.parameter;
        if (p && p.sph_mineral !== null) {
          const perHa = p.sph_mineral * (1 + p.pct_sisip / 100) / ((1 - p.pct_afkir_pn / 100) * (1 - p.pct_afkir_mn / 100));
          penjelasan.textContent = 'Jumlah kecambah yang harus disemai per blok, dari master plan yang disetujui. Contoh 1 ha mineral: '
            + ELP.angka(p.sph_mineral) + ' pokok × (1 + ' + ELP.persen(p.pct_sisip, 0) + ' sisip) ÷ ((1 − ' + ELP.persen(p.pct_afkir_pn, 0)
            + ') × (1 − ' + ELP.persen(p.pct_afkir_mn, 0) + ')) = ' + ELP.angka(perHa, 2) + ' kecambah. Semai '
            + ELP.angka(p.umur_bibit_bulan) + ' bulan sebelum tanam.';
        }
        if (fTahun.value) { muat(); return; }
      }
      tampilStats(r.ringkasan, r.konsep);
      tampilBelum(r.belum);
      tampilSorotan(r);
      info.textContent = ELP.angka(r.kebutuhan.length) + ' hitungan' + (fTahun.value ? ' tahun ' + fTahun.value : ' semua tahun');
      if (!r.kebutuhan.length) {
        const disaring = fKebun.value || (fStatus.value && fStatus.value !== 'AKTIF');
        wadah.replaceChildren(ELP.kosong(
          disaring ? 'Tidak ada hitungan yang cocok' : 'Belum ada kebutuhan kecambah ' + (fTahun.value || ''),
          disaring ? 'Coba ganti saringan kebun atau status.'
            : r.belum.length && BOLEH.input ? 'Pilih Hitung kebutuhan pada master plan di atas.'
            : 'Kebutuhan dihitung setelah master plan tahun ini disetujui di DS-02.',
          null, disaring ? 'cari' : 'kecambah'));
        return;
      }
      wadah.replaceChildren(tabel(r.kebutuhan));
    } catch (e) {
      wadah.replaceChildren(ELP.gagalMuat(e.message, muat));
    }
  }

  function tampilStats(s, konsep) {
    const kartu = (k, v, sub, ikon, perhatian) => h('div', { class: 'stat' + (perhatian ? ' perhatian' : '') },
      h('div', { class: 'stat-k' }, ELP.ikon(ELP.IKON[ikon], 16), k), h('div', { class: 'stat-v num', text: v }), h('div', { class: 'sub', text: sub }));
    stats.replaceChildren(...[
      kartu('Kecambah disetujui ' + s.tahun, ELP.angka(s.kecambah_berlaku), ELP.angka(s.blok_berlaku) + ' blok · ' + ELP.angka(s.ha_berlaku, 2) + ' ha', 'kecambah'),
      kartu('Semai paling awal', s.semai_awal ? bulan(s.semai_awal) : '–', s.po_awal ? 'PO paling lambat ' + ELP.tgl(s.po_awal, false) : 'belum ada hitungan berlaku', 'jam'),
      konsep ? kartu('Menunggu persetujuan', ELP.angka(s.menunggu) + ' hitungan', butir(s.kecambah_menunggu), 'cek', Number(s.menunggu) > 0 && BOLEH.setuju) : null,
      kartu('Perlu dihitung ulang', ELP.angka(s.perlu_ulang), 'master plan / parameter berubah', 'ulang', Number(s.perlu_ulang) > 0)
    ].filter(Boolean));
  }

  function tampilSorotan(r) {
    const menunggu = r.kebutuhan.filter(k => k.status === 'DIAJUKAN');
    const kembali = r.kebutuhan.filter(k => k.status === 'DRAFT' && k.catatan_review);
    let p = null;
    if (BOLEH.setuju && menunggu.length) {
      p = h('div', { class: 'pesan info' }, ELP.ikon(ELP.IKON.jam, 18),
        h('span', { text: menunggu.length + ' hitungan kecambah menunggu persetujuan Anda: ' + menunggu.map(nama).join(', ') + '.' }),
        h('button', { class: 'btn kecil', type: 'button', onclick: () => bukaDetail(menunggu[0].kebutuhan_id) }, 'Buka'));
    } else if (BOLEH.ubah && kembali.length) {
      p = h('div', { class: 'pesan bad' }, ELP.ikon(ELP.IKON.galat, 18),
        h('span', { text: 'Dikembalikan untuk diperbaiki: ' + kembali.map(nama).join(', ') + '.' }),
        h('button', { class: 'btn kecil', type: 'button', onclick: () => bukaDetail(kembali[0].kebutuhan_id) }, 'Buka'));
    }
    sorotan.replaceChildren(...(p ? [p] : []));
  }

  /** Master plan berlaku yang belum punya hitungan dari versi itu. */
  function tampilBelum(belum) {
    kartuBelum.hidden = !belum.length;
    if (!belum.length) { kartuBelum.replaceChildren(); return; }
    kartuBelum.replaceChildren(
      h('div', { class: 'kartu-head' }, h('div', null,
        h('h2', { text: 'Master plan disetujui, kebutuhan belum dihitung' }),
        h('div', { class: 'sub', text: BOLEH.input ? 'Hitung agar Pembibitan dan Pengadaan punya angka resmi.' : 'Menunggu Pembibitan menghitung.' }))),
      h('div', { class: 'tabel-wrap' }, h('table', { class: 'tabel hp-kartu', style: 'min-width:720px' },
        h('thead', null, h('tr', null, ['Tahun RP', 'Kebun', 'Master plan', 'Blok', 'Luas (ha)', 'Keterangan', ''].map((t, i) =>
          h('th', { scope: 'col', class: i === 3 || i === 4 ? 'kanan' : null }, t || h('span', { class: 'sr', text: 'Aksi' }))))),
        h('tbody', null, belum.map(b => h('tr', null,
          h('td', { 'data-label': 'Tahun RP', class: 'num', text: String(b.tahun_rp) }),
          h('td', { 'data-label': 'Kebun' }, h('span', { class: 'mono', text: b.kebun_kode }), ' ', h('span', { class: 'sub', text: b.kebun_nama })),
          h('td', { 'data-label': 'Master plan', text: 'v' + b.versi + ' · berlaku' }),
          h('td', { 'data-label': 'Blok', class: 'kanan num', text: ELP.angka(b.jumlah_blok) }),
          h('td', { 'data-label': 'Luas (ha)', class: 'kanan num', text: ELP.angka(b.luas_ha, 2) }),
          h('td', { 'data-label': 'Keterangan' }, b.kebutuhan_lama ? pill('Master plan direvisi, hitungan lama perlu diganti', 'warn') : pill('Belum pernah dihitung', '')),
          h('td', { class: 'kanan' }, BOLEH.input
            ? h('button', { class: 'btn kecil primer', type: 'button', 'aria-label': 'Hitung kebutuhan ' + b.tahun_rp + ' ' + b.kebun_kode, onclick: () => formBuat(b) }, 'Hitung kebutuhan')
            : null)
        ))))));
  }

  function tabel(baris) {
    const kolom = [['Tahun RP'], ['Kebun'], ['Versi'], ['Dasar'], ['Status'], ['Blok', 1], ['Luas (ha)', 1], ['Kecambah (butir)', 1], ['Semai awal'], ['Perlu perhatian'], ['']];
    return h('table', { class: 'tabel hp-kartu', style: 'min-width:1040px' },
      h('thead', null, h('tr', null, kolom.map(([t, kanan]) => h('th', { scope: 'col', class: kanan ? 'kanan' : null }, t || h('span', { class: 'sr', text: 'Aksi' }))))),
      h('tbody', null, baris.map(k => h('tr', null,
        h('td', { 'data-label': 'Tahun RP', class: 'num', text: String(k.tahun_rp) }),
        h('td', { 'data-label': 'Kebun' }, h('span', { class: 'mono', text: k.kebun_kode }), ' ', h('span', { class: 'sub', text: k.kebun_nama })),
        h('td', { 'data-label': 'Versi', class: 'num', text: 'v' + k.versi }),
        h('td', { 'data-label': 'Dasar', text: 'Master plan v' + k.rencana_versi }),
        h('td', { 'data-label': 'Status' }, pillStatus(k.status)),
        h('td', { 'data-label': 'Blok', class: 'kanan num', text: ELP.angka(k.jumlah_blok) }),
        h('td', { 'data-label': 'Luas (ha)', class: 'kanan num', text: ELP.angka(k.luas_ha, 2) }),
        h('td', { 'data-label': 'Kecambah (butir)', class: 'kanan num', text: ELP.angka(k.kecambah_final) }),
        h('td', { 'data-label': 'Semai awal', text: bulan(k.semai_awal) }),
        h('td', { 'data-label': 'Perlu perhatian' }, perhatian(k)),
        h('td', { class: 'kanan' }, h('button', { class: 'btn kecil', type: 'button', 'aria-label': 'Buka kebutuhan ' + nama(k), onclick: () => bukaDetail(k.kebutuhan_id) }, 'Buka'))
      ))));
  }

  function perhatian(k) {
    const p = [];
    const aktif = ['DRAFT', 'DIAJUKAN', 'DISETUJUI'].includes(k.status);
    if (aktif && Number(k.rencana_berubah)) p.push(pill('Master plan direvisi', 'bad'));
    if (aktif && Number(k.parameter_berubah)) p.push(pill('Parameter berubah', 'warn'));
    if (Number(k.blok_disesuaikan)) p.push(pill(k.blok_disesuaikan + ' blok disesuaikan', ''));
    if (k.status === 'DRAFT' && k.catatan_review) p.push(pill('Dikembalikan', 'bad'));
    return p.length ? h('div', { class: 'pill-grup' }, p) : '–';
  }

  /* ---------- panel detail ---------- */
  async function bukaDetail(id) {
    const isi = h('div', null, ELP.kerangka(6));
    const tutup = h('button', { class: 'btn', type: 'button' }, 'Tutup');
    const d = ELP.dialog({ judul: 'Kebutuhan kecambah', sub: 'Memuat…', isi, kaki: [tutup], laci: true });
    tutup.addEventListener('click', () => d.close());
    let x;
    try { x = await ELP.api(API + '?kebutuhan_id=' + id); }
    catch (e) { isi.replaceChildren(ELP.gagalMuat(e.message, () => { d.close(); bukaDetail(id); })); return; }

    const k = x.kebutuhan;
    const bo = x.boleh;
    const aktif = ['DRAFT', 'DIAJUKAN', 'DISETUJUI'].includes(k.status);
    d.querySelector('.dlg-kepala h2').textContent = 'Kecambah ' + k.tahun_rp + ' · ' + k.kebun_kode;
    d.querySelector('.dlg-kepala .sub').textContent = k.kebun_nama + ' · versi ' + k.versi + ' · dasar master plan v' + k.rencana_versi + ' · ' + STATUS[k.status][0];
    const lanjut = fn => () => { d.close(); fn(); };
    const dd = (a, v, penuh) => h('div', { class: penuh ? 'penuh' : null }, h('dt', { text: a }), h('dd', null, v === null || v === undefined || v === '' ? '–' : v));

    const pesan = [];
    if (k.status === 'DRAFT' && k.catatan_review) pesan.push(h('div', { class: 'pesan bad' }, ELP.ikon(ELP.IKON.galat, 18), h('span', { text: 'Dikembalikan: ' + k.catatan_review })));
    if (aktif && Number(k.rencana_berubah)) {
      pesan.push(h('div', { class: 'pesan bad' }, ELP.ikon(ELP.IKON.galat, 18),
        h('span', { text: 'Master plan ' + k.tahun_rp + ' ' + k.kebun_kode + ' sudah direvisi' + (x.rencana_berlaku ? ' (berlaku v' + x.rencana_berlaku.versi + ')' : '') + '. Angka di sini memakai v' + k.rencana_versi + ' dan perlu dihitung ulang.' })));
    }
    if (aktif && Number(k.parameter_berubah)) {
      pesan.push(h('div', { class: 'pesan info' }, ELP.ikon(ELP.IKON.info, 18), h('span', { text: 'Nilai parameter rumus berubah sejak dihitung (lihat bagian Parameter).' + (k.status === 'DRAFT' ? ' Klik Hitung ulang sebelum mengajukan.' : '') })));
    }
    if (bo.pengaju_sendiri) pesan.push(h('div', { class: 'pesan info' }, ELP.ikon(ELP.IKON.info, 18), h('span', { text: 'Anda yang mengajukan hitungan ini, jadi persetujuannya harus oleh pengguna lain dengan hak Setujui.' })));
    if (k.status === 'DIGANTI' && k.diganti_oleh_id) {
      pesan.push(h('div', { class: 'pesan info' }, ELP.ikon(ELP.IKON.info, 18), h('span', { text: 'Versi ini sudah tidak berlaku.' }),
        h('button', { class: 'btn kecil', type: 'button', onclick: lanjut(() => bukaDetail(k.diganti_oleh_id)) }, 'Buka versi baru')));
    }
    if (k.status === 'DIBATALKAN') pesan.push(h('div', { class: 'pesan bad' }, ELP.ikon(ELP.IKON.galat, 18), h('span', { text: 'Dibatalkan: ' + k.alasan_batal })));

    const ringkas = h('section', { class: 'bagian' },
      h('div', { class: 'bagian-kepala' }, h('h3', { text: 'Ringkasan' }), pillStatus(k.status)),
      h('div', { class: 'ringkas-rencana' },
        h('div', null, h('b', { text: ELP.angka(k.kecambah_final) }), h('span', { text: 'kecambah disemai' })),
        h('div', null, h('b', { text: ELP.angka(k.bibit_siap_tanam) }), h('span', { text: 'bibit siap tanam' })),
        h('div', null, h('b', { text: ELP.angka(k.pokok_tanam) }), h('span', { text: 'pokok ditanam' }))),
      h('dl', { class: 'data-grid' },
        dd('Blok / luas', ELP.angka(k.jumlah_blok) + ' blok · ' + ELP.angka(k.luas_ha, 2) + ' ha'),
        dd('Penyesuaian', Number(k.penyesuaian) ? tanda(k.penyesuaian) + ' butir (' + k.blok_disesuaikan + ' blok)' : 'Tidak ada'),
        dd('Semai paling awal', bulan(k.semai_awal)),
        dd('PO paling lambat', ELP.tgl(k.po_awal, false)),
        dd('Disusun', k.dibuat_nama),
        dd('Diajukan', k.diajukan_at ? k.diajukan_nama + ', ' + ELP.tgl(k.diajukan_at) : null),
        dd(k.status === 'DRAFT' ? 'Dikembalikan' : 'Diputuskan', k.diputuskan_at ? k.diputuskan_nama + ', ' + ELP.tgl(k.diputuskan_at) : null),
        dd('Dihitung', ELP.tgl(k.dihitung_at)),
        dd('Catatan Pembibitan', k.catatan, true),
        k.status !== 'DRAFT' ? dd('Catatan persetujuan', k.catatan_review, true) : null),
      bo.catatan ? h('div', { class: 'aksi-baris' }, h('button', { class: 'btn kecil', type: 'button', onclick: lanjut(() => formCatatan(k)) }, 'Ubah catatan')) : null);

    const pk = x.parameter_kini || {};
    const parameter = h('section', { class: 'bagian' },
      h('h3', { text: 'Parameter yang dipakai' }),
      h('dl', { class: 'data-grid' }, PARAM.map(([kol, label, des, sat]) => {
        const beda = k[kol] !== null && pk[kol] !== null && Number(k[kol]) !== Number(pk[kol]);
        return dd(label, h('span', { class: 'pill-grup' }, ELP.angka(k[kol], des) + ' ' + sat,
          beda ? pill('sekarang ' + ELP.angka(pk[kol], des), 'warn', true) : null));
      })));

    const blok = h('section', { class: 'bagian' },
      h('h3', { text: 'Per blok (' + x.baris.length + ')' }),
      x.baris.length ? h('div', { class: 'riwayat' }, x.baris.map(b => h('div', { class: 'riwayat-item' },
        h('div', { class: 'riwayat-baris' },
          h('b', { class: 'mono', text: b.kode_lengkap }),
          h('b', { class: 'num', text: butir(b.kecambah_final) })),
        h('div', { class: 'sub', text: ELP.angka(b.luas_ha, 2) + ' ha · ' + (JENIS[b.jenis_tanah] || b.jenis_tanah) + ' · SPH ' + ELP.angka(b.sph_standar)
          + ' · pokok ' + ELP.angka(b.pokok_tanam) + ' · bibit ' + ELP.angka(b.bibit_siap_tanam) + ' · hitung ' + ELP.angka(b.kecambah_hitung) }),
        h('div', { class: 'sub jadwal', text: 'PO ≤ ' + ELP.tgl(b.tgl_po_terakhir, false) + ' → semai ' + bulan(b.tgl_semai) + ' → tanam ' + bulan(b.target_tanam) }),
        Number(b.penyesuaian) ? h('div', { class: 'pill-grup' }, pill('Penyesuaian ' + tanda(b.penyesuaian), 'warn'), h('span', { class: 'sub', text: b.alasan_penyesuaian })) : null,
        bo.ubah_baris ? h('div', { class: 'aksi-baris' },
          h('button', { class: 'btn kecil', type: 'button', 'aria-label': 'Penyesuaian ' + b.kode_lengkap, onclick: lanjut(() => formSesuai(k, b)) }, 'Penyesuaian')) : null
      ))) : ELP.kosong('Belum dihitung', bo.hitung ? 'Klik Hitung ulang.' : null, null, 'kecambah'));

    const versi = x.versi_lain.length ? h('section', { class: 'bagian' }, h('h3', { text: 'Versi lain' }),
      h('div', { class: 'riwayat' }, x.versi_lain.map(v => h('div', { class: 'riwayat-item' }, h('div', { class: 'riwayat-baris' },
        h('b', { class: 'num', text: 'v' + v.versi + ' · ' + butir(v.kecambah_final) + ' · master plan v' + v.rencana_versi }),
        h('div', { class: 'pill-grup' }, pillStatus(v.status),
          h('button', { class: 'btn kecil', type: 'button', 'aria-label': 'Buka versi ' + v.versi, onclick: lanjut(() => bukaDetail(v.kebutuhan_id)) }, 'Buka'))))))) : null;

    const jejak = h('section', { class: 'bagian' }, h('h3', { text: 'Jejak alur' }),
      h('ol', { class: 'alur' }, x.jejak.map(j => {
        const [t, c] = ALUR[j.aksi] || [j.aksi, ''];
        return h('li', { class: c }, h('div', null, h('b', { text: t }), h('div', { class: 'sub', text: j.oleh_nama + ' · ' + ELP.tgl(j.waktu) }),
          j.catatan ? h('div', { class: 'sub', text: j.catatan }) : null));
      })));

    isi.replaceChildren(...pesan, ...[ringkas, parameter, blok, versi, jejak].filter(Boolean));

    const kaki = [tutup];
    const tombol = (teks, kelas, fn) => h('button', { class: 'btn ' + (kelas || ''), type: 'button', onclick: lanjut(fn) }, teks);
    if (bo.batal) kaki.unshift(tombol('Batalkan', 'bahaya', () => formBatal(k)));
    if (bo.hitung) kaki.push(tombol('Hitung ulang', '', () => hitungUlang(k)));
    if (bo.tarik) kaki.push(tombol('Tarik kembali', '', () => konfirmTarik(k)));
    if (bo.tolak) kaki.push(tombol('Kembalikan', '', () => formTolak(k)));
    if (bo.hitung_baru && (Number(k.rencana_berubah) || Number(k.parameter_berubah))) {
      kaki.push(tombol('Hitung versi baru', 'primer', () => formBuat({ tahun_rp: k.tahun_rp, kebun_id: k.kebun_id, kebun_kode: k.kebun_kode, versi: x.rencana_berlaku ? x.rencana_berlaku.versi : k.rencana_versi, kebutuhan_lama: k.kebutuhan_id })));
    }
    if (bo.ajukan) kaki.push(tombol('Ajukan persetujuan', 'primer', () => konfirmAjukan(k)));
    if (bo.setujui) kaki.push(tombol('Setujui', 'primer', () => formSetujui(k)));
    d.querySelector('.dlg-kaki').replaceChildren(...kaki);
  }

  /* ---------- form bantu ---------- */
  let nomor = 0;
  function isian(label, input, opt) {
    opt = opt || {};
    input.id = input.id || 'f3-' + (++nomor);
    const galat = h('span', { class: 'galat', id: input.id + '-galat', hidden: true });
    input.setAttribute('aria-describedby', galat.id);
    return {
      input,
      el: h('label', { class: 'field' + (opt.penuh ? ' penuh' : '') },
        h('span', { text: label + (opt.wajib ? ' *' : '') }),
        opt.satuan ? h('div', { class: 'satuan' }, input, h('span', { text: opt.satuan })) : input,
        opt.bantuan ? h('span', { class: 'bantuan', text: opt.bantuan }) : null, galat),
      salah(p) { galat.textContent = p || ''; galat.hidden = !p; input.setAttribute('aria-invalid', p ? 'true' : 'false'); }
    };
  }
  async function kirim(tombol, umum, body) {
    const selesai = ELP.sibuk(tombol, 'Menyimpan…');
    umum.hidden = true;
    try { return await ELP.api(API, { body }); }
    catch (e) { umum.textContent = e.message; umum.hidden = false; umum.scrollIntoView({ block: 'nearest' }); return null; }
    finally { selesai(); }
  }
  function dialogForm({ judul, sub, isi, aksi, bahaya }) {
    const fid = 'form-' + Math.random().toString(36).slice(2, 8);
    const umum = h('div', { class: 'pesan bad penuh', hidden: true, role: 'alert' });
    const ya = h('button', { class: 'btn ' + (bahaya ? 'bahaya' : 'primer'), type: 'submit', form: fid }, aksi);
    const tidak = h('button', { class: 'btn', type: 'button' }, 'Batal');
    const form = h('form', { id: fid, class: 'form-grid', novalidate: true }, umum, isi);
    const d = ELP.dialog({ judul, sub, isi: form, kaki: [tidak, ya] });
    tidak.addEventListener('click', () => d.close());
    return { d, form, umum, ya };
  }

  /* ---------- buat (hitung dari master plan berlaku) ---------- */
  function formBuat(b) {
    const fC = isian('Catatan', h('textarea', { class: 'input', rows: 3, maxlength: 500, placeholder: 'Contoh: memakai sisa bibit 2025 untuk blok D06' }), { penuh: true, bantuan: 'Boleh dikosongkan.' });
    const { d, form, umum, ya } = dialogForm({
      judul: 'Hitung kebutuhan ' + b.tahun_rp + ' ' + b.kebun_kode + '?',
      isi: [h('div', { class: 'pesan info penuh' }, ELP.ikon(ELP.IKON.info, 18),
        h('span', { text: 'Dihitung dari master plan v' + b.versi + ' dan nilai parameter hari ini.' + (b.kebutuhan_lama ? ' Hitungan yang berlaku sekarang tetap dipakai sampai versi baru ini disetujui; penyesuaian per blok ikut dibawa.' : '') })), fC.el],
      aksi: 'Hitung'
    });
    form.addEventListener('submit', async ev => {
      ev.preventDefault();
      const r = await kirim(ya, umum, { aksi: 'buat', tahun_rp: b.tahun_rp, kebun_id: b.kebun_id, catatan: fC.input.value });
      if (!r) return;
      d.close(); ELP.toast('Kebutuhan dihitung. Periksa lalu ajukan.', 'ok'); await muat(); bukaDetail(r.id);
    });
  }

  async function hitungUlang(k) {
    try {
      const r = await ELP.api(API, { body: { aksi: 'hitung', kebutuhan_id: k.kebutuhan_id } });
      ELP.toast(r.sebelum === r.sesudah ? 'Dihitung ulang, angka tidak berubah (' + butir(r.sesudah) + ').' : 'Dihitung ulang: ' + ELP.angka(r.sebelum) + ' → ' + butir(r.sesudah) + '.', 'ok');
      await muat();
    } catch (e) { ELP.toast(e.message, 'bad'); }
    bukaDetail(k.kebutuhan_id);
  }

  function formSesuai(k, b) {
    const fP = isian('Penyesuaian', h('input', { class: 'input num', type: 'number', inputmode: 'numeric', step: '1', value: b.penyesuaian }),
      { satuan: 'butir', bantuan: 'Negatif bila memakai sisa bibit / kecambah; positif bila perlu cadangan tambahan. 0 = tanpa penyesuaian.' });
    const fA = isian('Alasan', h('textarea', { class: 'input', rows: 3, maxlength: 300 }, b.alasan_penyesuaian || ''), { penuh: true, bantuan: 'Wajib bila penyesuaian bukan 0.' });
    const hasil = h('div', { class: 'pesan ok penuh', 'aria-live': 'polite' });
    const segar = () => { const p = Math.trunc(Number(fP.input.value) || 0); hasil.textContent = 'Hasil hitung ' + butir(b.kecambah_hitung) + ' ' + (p < 0 ? '−' : '+') + ' ' + ELP.angka(Math.abs(p)) + ' = ' + butir(Number(b.kecambah_hitung) + p); };
    fP.input.addEventListener('input', segar); segar();
    const { d, form, umum, ya } = dialogForm({ judul: 'Penyesuaian ' + b.kode_lengkap, sub: nama(k), isi: [fP.el, hasil, fA.el], aksi: 'Simpan' });
    fP.input.focus();
    form.addEventListener('submit', async ev => {
      ev.preventDefault();
      fP.salah(''); fA.salah('');
      const raw = fP.input.value.trim();
      const p = raw === '' ? 0 : Number(raw);
      if (!Number.isInteger(p)) fP.salah('Isi bilangan bulat, mis. -300 atau 150.');
      else if (Number(b.kecambah_hitung) + p < 0) fP.salah('Kecambah akhir tidak boleh kurang dari 0.');
      if (p !== 0 && fA.input.value.trim().length < 10) fA.salah('Tulis alasan minimal 10 karakter.');
      const salah = form.querySelector('[aria-invalid="true"]');
      if (salah) { salah.focus(); return; }
      if (!await kirim(ya, umum, { aksi: 'ubah_baris', baris_id: b.baris_id, penyesuaian: p, alasan: fA.input.value })) return;
      d.close(); ELP.toast('Penyesuaian ' + b.kode_lengkap + ' tersimpan.', 'ok'); muat(); bukaDetail(k.kebutuhan_id);
    });
  }

  function formCatatan(k) {
    const fC = isian('Catatan', h('textarea', { class: 'input', rows: 4, maxlength: 500 }, k.catatan || ''), { penuh: true });
    const { d, form, umum, ya } = dialogForm({ judul: 'Ubah catatan', sub: nama(k), isi: [fC.el], aksi: 'Simpan' });
    form.addEventListener('submit', async ev => {
      ev.preventDefault();
      if (!await kirim(ya, umum, { aksi: 'simpan_catatan', kebutuhan_id: k.kebutuhan_id, catatan: fC.input.value })) return;
      d.close(); ELP.toast('Catatan tersimpan.', 'ok'); muat(); bukaDetail(k.kebutuhan_id);
    });
  }

  async function aksi(k, body, sukses) {
    try { await ELP.api(API, { body }); ELP.toast(sukses, 'ok'); await muat(); }
    catch (e) { ELP.toast(e.message, 'bad'); }
    bukaDetail(k.kebutuhan_id);
  }

  async function konfirmAjukan(k) {
    if (Number(k.rencana_berubah) || Number(k.parameter_berubah)) {
      ELP.toast('Master plan atau parameter berubah sejak dihitung. Klik Hitung ulang dulu.', 'bad');
      bukaDetail(k.kebutuhan_id); return;
    }
    const ok = await ELP.konfirmasi({
      judul: 'Ajukan ' + nama(k) + '?',
      pesan: ['Kebutuhan ' + butir(k.kecambah_final) + ' untuk ' + k.jumlah_blok + ' blok (' + ELP.angka(k.luas_ha, 2) + ' ha) diajukan ke Agronomi / Manajemen.',
        'Selama diajukan, angka dan penyesuaian tidak bisa diubah.'],
      aksi: 'Ajukan'
    });
    if (!ok) { bukaDetail(k.kebutuhan_id); return; }
    aksi(k, { aksi: 'ajukan', kebutuhan_id: k.kebutuhan_id }, 'Kebutuhan diajukan untuk persetujuan.');
  }

  async function konfirmTarik(k) {
    const ok = await ELP.konfirmasi({ judul: 'Tarik kembali ' + nama(k) + '?', pesan: 'Hitungan kembali menjadi draf agar bisa diperbaiki, lalu perlu diajukan ulang.', aksi: 'Tarik kembali' });
    if (!ok) { bukaDetail(k.kebutuhan_id); return; }
    aksi(k, { aksi: 'tarik', kebutuhan_id: k.kebutuhan_id }, 'Ditarik kembali ke draf.');
  }

  function formSetujui(k) {
    const fC = isian('Catatan persetujuan', h('textarea', { class: 'input', rows: 3, maxlength: 500 }), { penuh: true, bantuan: 'Boleh dikosongkan.' });
    const { d, form, umum, ya } = dialogForm({
      judul: 'Setujui ' + nama(k) + '?',
      isi: [h('div', { class: 'pesan ok penuh' }, ELP.ikon(ELP.IKON.cek, 18),
        h('span', { text: butir(k.kecambah_final) + ' untuk ' + k.jumlah_blok + ' blok menjadi angka resmi untuk produksi kecambah (DS-04) dan PR (DS-05). Semai paling awal ' + bulan(k.semai_awal) + ', PO paling lambat ' + ELP.tgl(k.po_awal, false) + '.' + (k.versi > 1 ? ' Versi sebelumnya otomatis diganti.' : '') })),
        Number(k.penyesuaian) ? h('div', { class: 'pesan info penuh' }, ELP.ikon(ELP.IKON.info, 18), h('span', { text: 'Ada penyesuaian manual ' + tanda(k.penyesuaian) + ' butir di ' + k.blok_disesuaikan + ' blok. Periksa alasannya di daftar blok.' })) : null,
        fC.el],
      aksi: 'Setujui'
    });
    form.addEventListener('submit', async ev => {
      ev.preventDefault();
      if (!await kirim(ya, umum, { aksi: 'setujui', kebutuhan_id: k.kebutuhan_id, catatan: fC.input.value })) return;
      d.close(); ELP.toast('Kebutuhan kecambah disetujui.', 'ok'); await muat(); bukaDetail(k.kebutuhan_id);
    });
  }

  function formTolak(k) {
    const fC = isian('Yang perlu diperbaiki', h('textarea', { class: 'input', rows: 4, maxlength: 500 }), { wajib: true, penuh: true, bantuan: 'Contoh: penyesuaian D06 perlu bukti stok bibit.' });
    const { d, form, umum, ya } = dialogForm({ judul: 'Kembalikan ' + nama(k) + '?', isi: [fC.el], aksi: 'Kembalikan', bahaya: true });
    fC.input.focus();
    form.addEventListener('submit', async ev => {
      ev.preventDefault();
      fC.salah('');
      if (fC.input.value.trim().length < 10) { fC.salah('Tulis minimal 10 karakter.'); fC.input.focus(); return; }
      if (!await kirim(ya, umum, { aksi: 'tolak', kebutuhan_id: k.kebutuhan_id, catatan: fC.input.value.trim() })) return;
      d.close(); ELP.toast('Dikembalikan ke Pembibitan.', 'ok'); await muat(); bukaDetail(k.kebutuhan_id);
    });
  }

  function formBatal(k) {
    const fC = isian('Alasan pembatalan', h('textarea', { class: 'input', rows: 3, maxlength: 200 }), { wajib: true, penuh: true });
    const { d, form, umum, ya } = dialogForm({
      judul: 'Batalkan ' + nama(k) + '?',
      isi: [h('div', { class: 'pesan info penuh', text: 'Draf ditandai DIBATALKAN. Riwayatnya tetap tersimpan.' }), fC.el],
      aksi: 'Batalkan', bahaya: true
    });
    fC.input.focus();
    form.addEventListener('submit', async ev => {
      ev.preventDefault();
      fC.salah('');
      if (fC.input.value.trim().length < 5) { fC.salah('Tulis alasan minimal 5 karakter.'); return; }
      if (!await kirim(ya, umum, { aksi: 'batal', kebutuhan_id: k.kebutuhan_id, alasan: fC.input.value.trim() })) return;
      d.close(); ELP.toast('Hitungan dibatalkan.', 'ok'); muat();
    });
  }

  fTahun.addEventListener('change', muat);
  fKebun.addEventListener('change', muat);
  fStatus.addEventListener('change', muat);
  muat();
})();
