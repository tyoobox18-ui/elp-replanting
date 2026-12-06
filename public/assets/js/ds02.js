// DS-02 Master plan RP (M04): rencana replanting per tahun & kebun, kandidat blok, alur persetujuan Manajemen.
(async function () {
  'use strict';
  const h = ELP.h;
  const MENU = 'DS02';
  const API = 'ds02.php';

  const me = await ELP.boot({ menu: MENU, judul: 'DS-02 Master plan RP', eyebrow: 'Data replanting' });
  if (!me) return;

  const BOLEH = {
    input: ELP.boleh(MENU, 'input'), ubah: ELP.boleh(MENU, 'ubah'),
    setuju: ELP.boleh(MENU, 'setuju'), ekspor: ELP.boleh(MENU, 'ekspor')
  };

  /* ---------- label (warna selalu bersama teks) ---------- */
  const STATUS = {
    DRAFT: ['Draf', ''], DIAJUKAN: ['Menunggu persetujuan', 'warn'], DISETUJUI: ['Berlaku', 'ok'],
    DIGANTI: ['Diganti versi baru', ''], DIBATALKAN: ['Dibatalkan', 'gelap']
  };
  const TANAH = { TERKINI: ['Tanah terkini', 'ok'], KEDALUWARSA: ['Tanah kedaluwarsa', 'warn'], BELUM: ['Tanah belum dianalisa', 'warn'] };
  const KELAS = { S1: ['Kelas S1', 'ok'], S2: ['Kelas S2', ''], S3: ['Kelas S3', 'warn'], N: ['Kelas N · tidak sesuai', 'bad'] };
  const BLOK = { TBM: 'TBM', TM: 'TM', RENCANA_RP: 'Rencana RP', PROSES_RP: 'Proses RP', NONAKTIF: 'Nonaktif' };
  const ALUR = {
    BUAT: ['Dibuat', ''], AJUKAN: ['Diajukan ke Manajemen', 'warn'], TARIK: ['Ditarik kembali', ''],
    TOLAK: ['Dikembalikan untuk diperbaiki', 'bad'], SETUJUI: ['Disetujui', 'ok'], REVISI: ['Revisi dibuat', ''],
    DIGANTI: ['Diganti versi baru', ''], BATAL: ['Dibatalkan', 'bad']
  };
  const BULAN = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

  const pill = (teks, jenis, tanpaDot) => h('span', { class: 'pill ' + (jenis || '') }, tanpaDot ? null : h('span', { class: 'dot' }), teks);
  const pillStatus = s => { const [t, j] = STATUS[s] || [s, '']; return pill(t, j); };
  /** '2027-03-01' -> 'Mar 2027' */
  const bulan = s => { const m = /^(\d{4})-(\d{2})/.exec(s || ''); return m ? BULAN[+m[2] - 1] + ' ' + m[1] : '–'; };
  const kriteriaTeks = k => !k ? 'Di luar kriteria' : k.split(',').map(x => x === 'UMUR' ? 'Umur' : 'SPH rendah').join(' + ');
  const pillKriteria = k => pill(kriteriaTeks(k), k ? 'ok' : 'bad');
  const perluAlasan = (kriteria, kelas) => !kriteria || kelas === 'N';
  const namaRencana = r => r.tahun_rp + ' · ' + r.kebun_kode + ' v' + r.versi;

  let ambang = {};
  let data = { rencana: [], kebun: [] };
  const tahunIni = new Date().getFullYear();

  /* ---------- elemen halaman ---------- */
  const fTahun = h('select', { class: 'input', 'aria-label': 'Tahun replanting' });
  const fKebun = h('select', { class: 'input', 'aria-label': 'Kebun', hidden: true }, h('option', { value: '' }, 'Semua kebun'));
  const fStatus = h('select', { class: 'input', 'aria-label': 'Status rencana' },
    h('option', { value: 'AKTIF' }, 'Draf, diajukan & berlaku'),
    h('option', { value: '' }, 'Semua status'),
    Object.entries(STATUS).map(([v, [t]]) => h('option', { value: v }, t)));
  const fSemua = h('input', { type: 'checkbox' });

  const tblBuat = BOLEH.input ? h('button', { class: 'btn primer', type: 'button', onclick: () => formBuat() }, ELP.ikon(ELP.IKON.tambah, 16), 'Buat rencana') : null;
  const tblEkspor = BOLEH.ekspor ? h('button', { class: 'btn', type: 'button', onclick: () => { location.href = '../api/' + API + '?' + query(true) + '&format=csv'; } }, ELP.ikon(ELP.IKON.unduh, 16), 'Unduh CSV') : null;
  const penjelasan = h('p', { text: 'Blok yang akan direplanting per tahun dan kebun. Disusun Perencana, lalu disetujui Manajemen sebelum dipakai menghitung kebutuhan kecambah.' });
  const sorotan = h('div', { 'aria-live': 'polite' });
  const stats = h('div', { class: 'stats', 'aria-live': 'polite' });
  const info = h('div', { class: 'sub' });
  const wadah = h('div', { class: 'tabel-wrap', 'aria-live': 'polite' }, ELP.kerangka(4, true));
  const judulKandidat = h('h2', { text: 'Kandidat blok' });
  const infoKandidat = h('div', { class: 'sub' });
  const wadahKandidat = h('div', { class: 'tabel-wrap', 'aria-live': 'polite' });

  document.getElementById('konten').replaceChildren(
    h('section', { class: 'halaman-kepala' }, penjelasan, h('div', { class: 'aksi-kepala' }, tblEkspor, tblBuat)),
    sorotan,
    stats,
    h('section', { class: 'kartu' },
      h('div', { class: 'kartu-head' },
        h('div', null, h('h2', { text: 'Rencana per kebun' }), info),
        h('div', { class: 'filter' }, fTahun, fKebun, fStatus)),
      wadah),
    h('section', { class: 'kartu' },
      h('div', { class: 'kartu-head' },
        h('div', null, judulKandidat, infoKandidat),
        h('div', { class: 'filter' }, h('label', { class: 'cek-saring' }, fSemua, 'Tampilkan juga blok TM di luar kriteria'))),
      wadahKandidat)
  );

  function query(untukCsv) {
    const p = new URLSearchParams();
    if (fTahun.value) p.set('tahun', fTahun.value);
    if (fKebun.value) p.set('kebun_id', fKebun.value);
    if (!untukCsv && fStatus.value) p.set('status', fStatus.value);
    return p.toString();
  }
  const tahunKpi = () => Number(fTahun.value) || tahunIni + 1;

  /* ---------- daftar rencana: memuat · kosong · error · ada data ---------- */
  let pertama = true;
  async function muat() {
    wadah.replaceChildren(ELP.kerangka(4, true));
    try {
      const r = await ELP.api(API + '?' + query());
      data = r;
      ambang = r.ambang || {};
      if (pertama) {
        pertama = false;
        isiTahun(r.tahun);
        if (r.kebun.length > 1) {
          r.kebun.forEach(k => fKebun.append(h('option', { value: k.id }, k.kode + ' · ' + k.nama)));
          fKebun.hidden = false;
        }
        if (!r.konsep) fStatus.hidden = true;   // peran lihat saja: hanya rencana berlaku
        penjelasan.textContent = 'Blok yang akan direplanting per tahun dan kebun. Kandidat: umur ≥ '
          + ELP.angka(ambang.umur_min) + ' tahun pada tahun RP, atau SPH < ' + ELP.angka(ambang.sph_min)
          + ' pokok/ha. Disusun Perencana, berlaku setelah disetujui Manajemen.';
        if (fTahun.value) { muat(); return; }   // muat ulang dengan saringan tahun terpilih
      }
      tampilStats(r.ringkasan, r.konsep);
      tampilSorotan(r.rencana);
      info.textContent = ELP.angka(r.rencana.length) + ' rencana' + (fTahun.value ? ' tahun ' + fTahun.value : ' semua tahun');

      if (!r.rencana.length) {
        const disaring = fKebun.value || (fStatus.value && fStatus.value !== 'AKTIF');
        wadah.replaceChildren(ELP.kosong(
          disaring ? 'Tidak ada rencana yang cocok' : 'Belum ada master plan ' + (fTahun.value || ''),
          disaring ? 'Coba ganti saringan kebun atau status.'
            : r.konsep ? 'Mulai dengan membuat rencana per kebun, lalu masukkan blok kandidat.' : 'Rencana tampil di sini setelah disetujui Manajemen.',
          !disaring && tblBuat ? h('button', { class: 'btn primer', type: 'button', onclick: () => formBuat() }, ELP.ikon(ELP.IKON.tambah, 16), 'Buat rencana pertama') : null,
          disaring ? 'cari' : 'rencana'));
      } else {
        wadah.replaceChildren(tabelRencana(r.rencana));
      }
    } catch (e) {
      wadah.replaceChildren(ELP.gagalMuat(e.message, muat));
    }
    muatKandidat();
  }

  function isiTahun(daftar) {
    const pilih = daftar.includes(tahunIni + 1) ? tahunIni + 1 : daftar[0];
    fTahun.replaceChildren(h('option', { value: '' }, 'Semua tahun'),
      ...daftar.map(t => h('option', { value: t, selected: t === pilih }, 'Tahun RP ' + t)));
  }

  function tampilStats(s, konsep) {
    const kartu = (k, v, sub, ikon, perhatian) => h('div', { class: 'stat' + (perhatian ? ' perhatian' : '') },
      h('div', { class: 'stat-k' }, ELP.ikon(ELP.IKON[ikon], 16), k), h('div', { class: 'stat-v num', text: v }), h('div', { class: 'sub', text: sub }));
    const t = s.tahun;
    stats.replaceChildren(...[
      kartu('Berlaku ' + t, ELP.angka(s.berlaku_blok) + ' blok', ELP.angka(s.berlaku_ha, 2) + ' ha · ' + ELP.angka(s.rencana_berlaku) + ' kebun disetujui', 'cek'),
      konsep
        ? kartu('Menunggu persetujuan', ELP.angka(s.menunggu) + ' rencana', ELP.angka(s.menunggu_ha, 2) + ' ha · ' + ELP.angka(s.draft) + ' masih draf', 'jam', Number(s.menunggu) > 0 && BOLEH.setuju)
        : null,
      kartu('Kandidat belum direncanakan', ELP.angka(s.kandidat_blok) + ' blok', ELP.angka(s.kandidat_ha, 2) + ' ha memenuhi kriteria ' + t, 'cari', Number(s.kandidat_blok) > 0 && BOLEH.input),
      kartu('Data tanah belum terkini', ELP.angka(s.tanah_perlu) + ' blok', 'di rencana ' + t + ' · cek DS-01', 'tanah', Number(s.tanah_perlu) > 0)
    ].filter(Boolean));
  }

  /** Pesan di atas halaman untuk pekerjaan yang menunggu peran ini. */
  function tampilSorotan(rencana) {
    const menunggu = rencana.filter(r => r.status === 'DIAJUKAN');
    const kembali = rencana.filter(r => r.status === 'DRAFT' && r.catatan_review);
    let p = null;
    if (BOLEH.setuju && menunggu.length) {
      p = h('div', { class: 'pesan info' }, ELP.ikon(ELP.IKON.jam, 18),
        h('span', { text: menunggu.length + ' rencana menunggu persetujuan Anda: ' + menunggu.map(namaRencana).join(', ') + '.' }),
        h('button', { class: 'btn kecil', type: 'button', onclick: () => bukaDetail(menunggu[0].rencana_id) }, 'Buka'));
    } else if ((BOLEH.input || BOLEH.ubah) && kembali.length) {
      p = h('div', { class: 'pesan bad' }, ELP.ikon(ELP.IKON.galat, 18),
        h('span', { text: 'Dikembalikan Manajemen untuk diperbaiki: ' + kembali.map(namaRencana).join(', ') + '.' }),
        h('button', { class: 'btn kecil', type: 'button', onclick: () => bukaDetail(kembali[0].rencana_id) }, 'Buka'));
    }
    sorotan.replaceChildren(...(p ? [p] : []));
  }

  function tabelRencana(baris) {
    const kolom = [['Tahun RP'], ['Kebun'], ['Versi'], ['Status'], ['Blok', 1], ['Luas (ha)', 1], ['Perlu perhatian'], ['Diajukan'], ['Diputuskan'], ['']];
    return h('table', { class: 'tabel hp-kartu', style: 'min-width:1000px' },
      h('thead', null, h('tr', null, kolom.map(([t, kanan]) => h('th', { scope: 'col', class: kanan ? 'kanan' : null }, t || h('span', { class: 'sr', text: 'Aksi' }))))),
      h('tbody', null, baris.map(r => h('tr', null,
        h('td', { 'data-label': 'Tahun RP', class: 'num', text: String(r.tahun_rp) }),
        h('td', { 'data-label': 'Kebun' }, h('span', { class: 'mono', text: r.kebun_kode }), ' ', h('span', { class: 'sub', text: r.kebun_nama })),
        h('td', { 'data-label': 'Versi', class: 'num', text: 'v' + r.versi }),
        h('td', { 'data-label': 'Status' }, pillStatus(r.status)),
        h('td', { 'data-label': 'Blok', class: 'kanan num', text: ELP.angka(r.jumlah_blok) }),
        h('td', { 'data-label': 'Luas (ha)', class: 'kanan num', text: ELP.angka(r.luas_ha, 2) }),
        h('td', { 'data-label': 'Perlu perhatian' }, perhatian(r)),
        h('td', { 'data-label': 'Diajukan', text: r.diajukan_at ? ELP.tgl(r.diajukan_at, false) + ' · ' + r.diajukan_nama : '–' }),
        h('td', { 'data-label': 'Diputuskan', text: r.diputuskan_at && ['DISETUJUI', 'DIGANTI'].includes(r.status) ? ELP.tgl(r.diputuskan_at, false) + ' · ' + r.diputuskan_nama : '–' }),
        h('td', { class: 'kanan' }, h('button', { class: 'btn kecil', type: 'button', 'aria-label': 'Buka rencana ' + namaRencana(r), onclick: () => bukaDetail(r.rencana_id) }, 'Buka'))
      )))
    );
  }

  function perhatian(r) {
    const p = [];
    if (Number(r.luar_kriteria)) p.push(pill(r.luar_kriteria + ' di luar kriteria', 'bad'));
    if (Number(r.kelas_n)) p.push(pill(r.kelas_n + ' kelas N', 'bad'));
    if (Number(r.tanah_perlu)) p.push(pill(r.tanah_perlu + ' tanah belum terkini', 'warn'));
    if (r.status === 'DRAFT' && r.catatan_review) p.push(pill('Dikembalikan', 'bad'));
    return p.length ? h('div', { class: 'pill-grup' }, p) : '–';
  }

  /* ---------- kandidat blok untuk tahun terpilih ---------- */
  let kandidatCache = [];
  async function muatKandidat() {
    const t = tahunKpi();
    judulKandidat.textContent = 'Kandidat blok ' + t;
    wadahKandidat.replaceChildren(ELP.kerangka(4, true));
    try {
      const p = new URLSearchParams({ kandidat: '1', tahun: t, semua: fSemua.checked ? '1' : '0' });
      if (fKebun.value) p.set('kebun_id', fKebun.value);
      const r = await ELP.api(API + '?' + p);
      kandidatCache = r.baris;
      const belum = r.baris.filter(b => !b.rencana).length;
      infoKandidat.textContent = ELP.angka(r.baris.length) + ' blok TM / Rencana RP' + (fSemua.checked ? '' : ' yang memenuhi kriteria')
        + ' · ' + ELP.angka(belum) + ' belum masuk rencana';
      if (!r.baris.length) {
        wadahKandidat.replaceChildren(ELP.kosong('Tidak ada kandidat untuk ' + t,
          fSemua.checked ? 'Tidak ada blok TM atau Rencana RP di cakupan Anda.' : 'Belum ada blok dengan umur ≥ ' + ELP.angka(ambang.umur_min) + ' tahun atau SPH < ' + ELP.angka(ambang.sph_min) + '.',
          null, 'cari'));
        return;
      }
      wadahKandidat.replaceChildren(tabelKandidat(r.baris, t));
    } catch (e) {
      wadahKandidat.replaceChildren(ELP.gagalMuat(e.message, muatKandidat));
    }
  }

  /** Draf terbuka untuk tahun + kebun (tempat blok kandidat bisa dimasukkan). */
  const drafUntuk = (tahun, kebunId) => data.rencana.find(r => r.status === 'DRAFT' && Number(r.tahun_rp) === tahun && Number(r.kebun_id) === Number(kebunId));

  function tabelKandidat(baris, tahun) {
    const kolom = [['Blok'], ['Afdeling'], ['Luas (ha)', 1], ['Umur di ' + tahun + ' (th)', 1], ['SPH (pokok/ha)', 1], ['Kriteria'], ['Tanah (DS-01)'], ['Status blok'], ['Rencana'], ['']];
    return h('table', { class: 'tabel hp-kartu', style: 'min-width:1100px' },
      h('thead', null, h('tr', null, kolom.map(([t, kanan]) => h('th', { scope: 'col', class: kanan ? 'kanan' : null }, t || h('span', { class: 'sr', text: 'Aksi' }))))),
      h('tbody', null, baris.map(b => {
        const draf = !b.rencana && BOLEH.input ? drafUntuk(tahun, b.kebun_id) : null;
        const [tt, tj] = TANAH[b.status_data] || [b.status_data, ''];
        return h('tr', null,
          h('td', { 'data-label': 'Blok', class: 'mono', text: b.kode_lengkap }),
          h('td', { 'data-label': 'Afdeling', text: b.afdeling_nama }),
          h('td', { 'data-label': 'Luas (ha)', class: 'kanan num', text: ELP.angka(b.luas_ha, 2) }),
          h('td', { 'data-label': 'Umur di ' + tahun + ' (th)', class: 'kanan num', text: ELP.angka(b.umur_saat_rp) }),
          h('td', { 'data-label': 'SPH (pokok/ha)', class: 'kanan num', text: ELP.angka(b.sph_aktual) }),
          h('td', { 'data-label': 'Kriteria' }, pillKriteria(b.kriteria)),
          h('td', { 'data-label': 'Tanah (DS-01)' }, h('div', { class: 'pill-grup' }, pill(tt, tj), b.kelas_kesesuaian ? pill(KELAS[b.kelas_kesesuaian][0], KELAS[b.kelas_kesesuaian][1], true) : null)),
          h('td', { 'data-label': 'Status blok', text: BLOK[b.status_blok] || b.status_blok }),
          h('td', { 'data-label': 'Rencana' }, b.rencana
            ? h('button', { class: 'btn kecil', type: 'button', 'aria-label': 'Buka rencana ' + b.rencana.tahun_rp + ' yang memuat ' + b.kode_lengkap, onclick: () => bukaDetail(b.rencana.rencana_id) },
                b.rencana.tahun_rp + ' · ' + STATUS[b.rencana.status][0])
            : pill('Belum direncanakan', b.kriteria ? 'warn' : '')),
          h('td', { class: 'kanan' }, draf
            ? h('button', { class: 'btn kecil', type: 'button', 'aria-label': 'Masukkan ' + b.kode_lengkap + ' ke rencana ' + namaRencana(draf), onclick: () => formBlok(draf, null, b.blok_id) }, ELP.ikon(ELP.IKON.tambah, 14), 'Masukkan')
            : null)
        );
      }))
    );
  }

  /* ---------- panel detail rencana ---------- */
  async function bukaDetail(id) {
    const isi = h('div', null, ELP.kerangka(6));
    const tutup = h('button', { class: 'btn', type: 'button' }, 'Tutup');
    const d = ELP.dialog({ judul: 'Master plan', sub: 'Memuat…', isi, kaki: [tutup], laci: true });
    tutup.addEventListener('click', () => d.close());

    let x;
    try {
      x = await ELP.api(API + '?rencana_id=' + id);
    } catch (e) {
      isi.replaceChildren(ELP.gagalMuat(e.message, () => { d.close(); bukaDetail(id); }));
      return;
    }
    const r = x.rencana;
    const bo = x.boleh;
    d.querySelector('.dlg-kepala h2').textContent = 'Master plan ' + r.tahun_rp + ' · ' + r.kebun_kode;
    d.querySelector('.dlg-kepala .sub').textContent = r.kebun_nama + ' · versi ' + r.versi + ' · ' + STATUS[r.status][0];

    const lanjut = fn => () => { d.close(); fn(); };
    const dd = (k, v, penuh) => h('div', { class: penuh ? 'penuh' : null }, h('dt', { text: k }), h('dd', null, v === null || v === undefined || v === '' ? '–' : v));

    // Pesan keadaan
    const pesan = [];
    if (r.status === 'DRAFT' && r.catatan_review) {
      pesan.push(h('div', { class: 'pesan bad' }, ELP.ikon(ELP.IKON.galat, 18), h('span', { text: 'Dikembalikan Manajemen: ' + r.catatan_review })));
    }
    if (bo.pengaju_sendiri) {
      pesan.push(h('div', { class: 'pesan info' }, ELP.ikon(ELP.IKON.info, 18), h('span', { text: 'Anda yang mengajukan rencana ini, jadi persetujuannya harus oleh pengguna lain dengan hak Setujui.' })));
    }
    if (r.status === 'DIGANTI') {
      pesan.push(h('div', { class: 'pesan info' }, ELP.ikon(ELP.IKON.info, 18), h('span', { text: 'Versi ini sudah tidak berlaku, diganti versi yang lebih baru.' }),
        r.diganti_oleh_id ? h('button', { class: 'btn kecil', type: 'button', onclick: lanjut(() => bukaDetail(r.diganti_oleh_id)) }, 'Buka versi baru') : null));
    }
    if (r.status === 'DIBATALKAN') {
      pesan.push(h('div', { class: 'pesan bad' }, ELP.ikon(ELP.IKON.galat, 18), h('span', { text: 'Dibatalkan: ' + r.alasan_batal })));
    }

    const ringkas = h('section', { class: 'bagian' },
      h('div', { class: 'bagian-kepala' }, h('h3', { text: 'Ringkasan' }), pillStatus(r.status)),
      h('div', { class: 'ringkas-rencana' },
        h('div', null, h('b', { text: ELP.angka(r.jumlah_blok) }), h('span', { text: 'blok' })),
        h('div', null, h('b', { text: ELP.angka(r.luas_ha, 2) }), h('span', { text: 'hektar' })),
        h('div', null, h('b', { text: ELP.angka(Number(r.luar_kriteria) + Number(r.kelas_n) + Number(r.tanah_perlu)) }), h('span', { text: 'tanda perhatian' }))),
      h('dl', { class: 'data-grid' },
        dd('Disusun', r.dibuat_nama),
        dd('Diajukan', r.diajukan_at ? r.diajukan_nama + ', ' + ELP.tgl(r.diajukan_at) : null),
        dd(r.status === 'DRAFT' ? 'Dikembalikan' : 'Diputuskan', r.diputuskan_at ? r.diputuskan_nama + ', ' + ELP.tgl(r.diputuskan_at) : null),
        dd('Catatan perencana', r.catatan, true),
        r.status !== 'DRAFT' ? dd('Catatan Manajemen', r.catatan_review, true) : null),
      bo.catatan ? h('div', { class: 'aksi-baris' }, h('button', { class: 'btn kecil', type: 'button', onclick: lanjut(() => formCatatan(r)) }, 'Ubah catatan')) : null
    );

    const blok = h('section', { class: 'bagian' },
      h('div', { class: 'bagian-kepala' }, h('h3', { text: 'Blok dalam rencana (' + x.baris.length + ')' }),
        bo.tambah_blok ? h('button', { class: 'btn kecil', type: 'button', onclick: lanjut(() => formBlok(r, null)) }, ELP.ikon(ELP.IKON.tambah, 14), 'Tambah blok') : null),
      x.baris.length ? h('div', { class: 'riwayat' }, x.baris.map(b => itemBlok(r, b, bo, lanjut)))
        : ELP.kosong('Belum ada blok', bo.tambah_blok ? 'Tambahkan blok kandidat, lalu ajukan ke Manajemen.' : null,
          bo.tambah_blok ? h('button', { class: 'btn primer', type: 'button', onclick: lanjut(() => formBlok(r, null)) }, ELP.ikon(ELP.IKON.tambah, 16), 'Tambah blok pertama') : null, 'rencana')
    );

    const versi = x.versi_lain.length ? h('section', { class: 'bagian' },
      h('h3', { text: 'Versi lain' }),
      h('div', { class: 'riwayat' }, x.versi_lain.map(v => h('div', { class: 'riwayat-item' },
        h('div', { class: 'riwayat-baris' },
          h('b', { class: 'num', text: 'v' + v.versi + ' · ' + ELP.angka(v.jumlah_blok) + ' blok · ' + ELP.angka(v.luas_ha, 2) + ' ha' }),
          h('div', { class: 'pill-grup' }, pillStatus(v.status),
            h('button', { class: 'btn kecil', type: 'button', 'aria-label': 'Buka versi ' + v.versi, onclick: lanjut(() => bukaDetail(v.rencana_id)) }, 'Buka'))))))
    ) : null;

    const jejak = h('section', { class: 'bagian' },
      h('h3', { text: 'Jejak alur' }),
      h('ol', { class: 'alur' }, x.jejak.map(j => {
        const [t, k] = ALUR[j.aksi] || [j.aksi, ''];
        return h('li', { class: k }, h('div', null,
          h('b', { text: t }), h('div', { class: 'sub', text: j.oleh_nama + ' · ' + ELP.tgl(j.waktu) }),
          j.catatan ? h('div', { class: 'sub', text: j.catatan }) : null));
      }))
    );

    isi.replaceChildren(...pesan, ...[ringkas, blok, versi, jejak].filter(Boolean));

    // Tombol kaki: satu aksi utama per keadaan
    const kaki = [tutup];
    const tombol = (teks, kelas, fn) => h('button', { class: 'btn ' + (kelas || ''), type: 'button', onclick: lanjut(fn) }, teks);
    if (bo.batal) kaki.unshift(tombol('Batalkan rencana', 'bahaya', () => formBatal(r)));
    if (bo.tarik) kaki.push(tombol('Tarik kembali', '', () => konfirmTarik(r)));
    if (bo.revisi) kaki.push(tombol('Buat revisi', '', () => konfirmRevisi(r)));
    if (bo.tolak) kaki.push(tombol('Kembalikan', '', () => formTolak(r)));
    if (bo.ajukan) kaki.push(tombol('Ajukan ke Manajemen', 'primer', () => konfirmAjukan(r, x.baris)));
    if (bo.setujui) kaki.push(tombol('Setujui', 'primer', () => formSetujui(r, x.baris)));
    d.querySelector('.dlg-kaki').replaceChildren(...kaki);
  }

  function itemBlok(r, b, bo, lanjut) {
    // Draf: tanda dari data terkini; sesudah diajukan: dari salinan saat diajukan
    const draf = r.status === 'DRAFT';
    const tanah = draf ? b.tanah_kini : b.status_tanah;
    const kelas = draf ? b.kelas_kini : b.kelas_kesesuaian;
    const [tt, tj] = TANAH[tanah] || [tanah, ''];
    const butuh = perluAlasan(b.kriteria, kelas);
    return h('div', { class: 'riwayat-item' },
      h('div', { class: 'riwayat-baris' },
        h('b', { class: 'mono', text: b.kode_lengkap }),
        h('span', { class: 'jadwal', text: bulan(b.target_tumbang) + ' → ' + bulan(b.target_tanam) })),
      h('div', { class: 'sub', text: ELP.angka(b.luas_ha, 2) + ' ha · umur ' + ELP.angka(b.umur_saat_rp) + ' th di ' + r.tahun_rp + ' · SPH ' + ELP.angka(b.sph_aktual) + ' · ' + b.afdeling_nama }),
      h('div', { class: 'pill-grup' }, pillKriteria(b.kriteria), pill(tt, tj), kelas ? pill(KELAS[kelas][0], KELAS[kelas][1], true) : null),
      b.alasan_khusus ? h('div', { class: 'sub', text: 'Alasan khusus: ' + b.alasan_khusus })
        : butuh ? h('div', { class: 'pesan bad' }, ELP.ikon(ELP.IKON.galat, 16), h('span', { text: 'Wajib isi alasan khusus sebelum diajukan.' })) : null,
      bo.ubah_blok ? h('div', { class: 'aksi-baris' },
        h('button', { class: 'btn kecil', type: 'button', 'aria-label': 'Ubah jadwal ' + b.kode_lengkap, onclick: lanjut(() => formBlok(r, b)) }, 'Ubah'),
        h('button', { class: 'btn kecil bahaya', type: 'button', 'aria-label': 'Keluarkan ' + b.kode_lengkap, onclick: lanjut(() => konfirmHapus(r, b)) }, 'Keluarkan')) : null
    );
  }

  /* ---------- isian form dengan galat per isian ---------- */
  let nomor = 0;
  function isian(label, input, opt) {
    opt = opt || {};
    input.id = input.id || 'f2-' + (++nomor);
    const galat = h('span', { class: 'galat', id: input.id + '-galat', hidden: true });
    input.setAttribute('aria-describedby', galat.id);
    return {
      input,
      el: h('label', { class: 'field' + (opt.penuh ? ' penuh' : '') },
        h('span', { text: label + (opt.wajib ? ' *' : '') }),
        input,
        opt.bantuan ? h('span', { class: 'bantuan', text: opt.bantuan }) : null,
        galat),
      salah(p) { galat.textContent = p || ''; galat.hidden = !p; input.setAttribute('aria-invalid', p ? 'true' : 'false'); }
    };
  }

  /** Kirim aksi: cegah klik ganda, tampilkan error server di atas form. */
  async function kirim(tombol, umum, body) {
    const selesai = ELP.sibuk(tombol, 'Menyimpan…');
    umum.hidden = true;
    try {
      return await ELP.api(API, { body });
    } catch (e) {
      umum.textContent = e.message; umum.hidden = false; umum.scrollIntoView({ block: 'nearest' });
      return null;
    } finally {
      selesai();
    }
  }

  /** Dialog form kecil seragam. Mengembalikan { d, form, umum, ya }. */
  function dialogForm({ judul, sub, isi, aksi, bahaya, laci }) {
    const fid = 'form-' + Math.random().toString(36).slice(2, 8);
    const umum = h('div', { class: 'pesan bad penuh', hidden: true, role: 'alert' });
    const ya = h('button', { class: 'btn ' + (bahaya ? 'bahaya' : 'primer'), type: 'submit', form: fid }, aksi);
    const tidak = h('button', { class: 'btn', type: 'button' }, 'Batal');
    const form = h('form', { id: fid, class: 'form-grid', novalidate: true }, umum, isi);
    const d = ELP.dialog({ judul, sub, isi: form, kaki: [tidak, ya], laci });
    tidak.addEventListener('click', () => d.close());
    return { d, form, umum, ya };
  }

  /* ---------- buat rencana baru ---------- */
  function formBuat() {
    const tahunPilih = Number(fTahun.value) >= tahunIni ? Number(fTahun.value) : tahunIni + 1;
    const fT = isian('Tahun RP', h('select', { class: 'input' },
      Array.from({ length: 6 }, (_, i) => tahunIni + i).map(t => h('option', { value: t, selected: t === tahunPilih }, String(t)))), { wajib: true });
    const fK = isian('Kebun', h('select', { class: 'input' }, h('option', { value: '' }, '– Pilih kebun –'),
      data.kebun.map(k => h('option', { value: k.id, selected: data.kebun.length === 1 || String(k.id) === fKebun.value }, k.kode + ' · ' + k.nama))), { wajib: true });
    const fC = isian('Catatan', h('textarea', { class: 'input', rows: 3, maxlength: 500, placeholder: 'Contoh: lanjutan program 2026, prioritas blok SPH rendah' }), { penuh: true, bantuan: 'Dasar pemilihan atau asumsi. Boleh dikosongkan.' });
    const { d, form, umum, ya } = dialogForm({
      judul: 'Buat master plan', sub: 'Satu rencana per tahun RP per kebun.',
      isi: [fT.el, fK.el, fC.el], aksi: 'Buat rencana'
    });
    fT.input.focus();
    form.addEventListener('submit', async ev => {
      ev.preventDefault();
      fK.salah('');
      if (!fK.input.value) { fK.salah('Pilih kebun.'); fK.input.focus(); return; }
      const r = await kirim(ya, umum, { aksi: 'buat_rencana', tahun_rp: Number(fT.input.value), kebun_id: Number(fK.input.value), catatan: fC.input.value });
      if (!r) return;
      d.close();
      ELP.toast('Rencana dibuat. Tambahkan blok lalu ajukan.', 'ok');
      if (fTahun.value && fTahun.value !== fT.input.value) fTahun.value = fT.input.value;
      await muat();
      bukaDetail(r.id);
    });
  }

  /* ---------- tambah / ubah blok dalam rencana ---------- */
  async function formBlok(r, b, blokAwal) {
    const baru = !b;
    const tahun = Number(r.tahun_rp);
    let calon = [];
    if (baru) {
      try {
        const k = await ELP.api(API + '?' + new URLSearchParams({ kandidat: '1', tahun, kebun_id: r.kebun_id, semua: '1' }));
        calon = k.baris.filter(c => !c.rencana);   // hanya blok yang belum ada di rencana aktif mana pun
      } catch (e) {
        ELP.toast(e.message, 'bad');
        return;
      }
      if (!calon.length) {
        ELP.toast('Semua blok TM / Rencana RP di ' + r.kebun_kode + ' sudah ada di rencana.', 'bad');
        bukaDetail(r.rencana_id);
        return;
      }
    }

    const opsiBulan = (mulai, n, pilih) => Array.from({ length: n }, (_, i) => {
      const t = new Date(mulai.getFullYear(), mulai.getMonth() + i, 1);
      const v = t.getFullYear() + '-' + String(t.getMonth() + 1).padStart(2, '0');
      return h('option', { value: v, selected: v === pilih }, BULAN[t.getMonth()] + ' ' + t.getFullYear());
    });
    const awalTumbang = b ? b.target_tumbang.slice(0, 7) : '';
    const awalTanam = b ? b.target_tanam.slice(0, 7) : '';

    const fB = baru ? isian('Blok', h('select', { class: 'input' }, h('option', { value: '' }, '– Pilih blok –'),
      calon.map(c => h('option', { value: c.blok_id, selected: c.blok_id === blokAwal },
        c.kode_lengkap + ' · ' + ELP.angka(c.luas_ha, 2) + ' ha · umur ' + c.umur_saat_rp + ' th · ' + kriteriaTeks(c.kriteria)))), { wajib: true, penuh: true }) : null;
    const fTb = isian('Bulan tumbang', h('select', { class: 'input' }, h('option', { value: '' }, '– Pilih bulan –'),
      opsiBulan(new Date(tahun, 0, 1), 12, awalTumbang)), { wajib: true, bantuan: 'Mulai tumbang / chipping, di tahun ' + tahun });
    const fTn = isian('Bulan tanam', h('select', { class: 'input' }), { wajib: true, bantuan: 'Target tanam, paling lama 18 bulan setelah tumbang' });
    const fA = isian('Alasan khusus', h('textarea', { class: 'input', rows: 3, maxlength: 300 }, b ? b.alasan_khusus || '' : ''),
      { penuh: true, bantuan: 'Wajib bila blok di luar kriteria atau kelas tanah N.' });
    const infoBlok = h('div', { class: 'penuh', 'aria-live': 'polite' });

    function isiTanam() {
      const tb = fTb.input.value;
      const pilih = fTn.input.value || awalTanam;
      if (!tb) { fTn.input.replaceChildren(h('option', { value: '' }, 'Pilih bulan tumbang dulu')); return; }
      const [y, m] = tb.split('-').map(Number);
      fTn.input.replaceChildren(h('option', { value: '' }, '– Pilih bulan –'), ...opsiBulan(new Date(y, m - 1, 1), 19, pilih));
    }
    /** Data blok terpilih: dari daftar calon (baru) atau baris rencana (ubah). */
    function blokTerpilih() {
      if (!baru) return { kriteria: b.kriteria, kelas: b.kelas_kini || b.kelas_kesesuaian, tanah: b.tanah_kini || b.status_tanah, kode: b.kode_lengkap, umur: b.umur_saat_rp, sph: b.sph_aktual };
      const c = calon.find(x => String(x.blok_id) === fB.input.value);
      return c ? { kriteria: c.kriteria, kelas: c.kelas_kesesuaian, tanah: c.status_data, kode: c.kode_lengkap, umur: c.umur_saat_rp, sph: c.sph_aktual } : null;
    }
    function tampilInfo() {
      const s = blokTerpilih();
      if (!s) { infoBlok.replaceChildren(); return; }
      const [tt, tj] = TANAH[s.tanah] || [s.tanah, ''];
      const catatan = [];
      if (perluAlasan(s.kriteria, s.kelas)) catatan.push(s.kriteria ? 'Kelas tanah N (tidak sesuai): tulis alasan tetap direplanting.' : 'Di luar kriteria (umur ' + s.umur + ' th, SPH ' + ELP.angka(s.sph) + '): tulis alasan khusus.');
      if (s.tanah !== 'TERKINI') catatan.push('Data tanah ' + tt.replace('Tanah ', '') + ': minta Agronomi sampling di DS-01 sebelum diajukan.');
      infoBlok.replaceChildren(...[h('div', { class: 'pill-grup' }, pillKriteria(s.kriteria), pill(tt, tj), s.kelas ? pill(KELAS[s.kelas][0], KELAS[s.kelas][1], true) : null),
        catatan.length ? h('div', { class: 'pesan info' }, ELP.ikon(ELP.IKON.info, 18), h('span', { text: catatan.join(' ') })) : null].filter(Boolean));
      fA.el.querySelector('span').textContent = 'Alasan khusus' + (perluAlasan(s.kriteria, s.kelas) ? ' *' : '');
    }

    const { d, form, umum, ya } = dialogForm({
      judul: baru ? 'Tambah blok ke rencana' : 'Ubah jadwal blok',
      sub: namaRencana(r) + (b ? ' · ' + b.kode_lengkap : ''),
      isi: [fB ? fB.el : null, infoBlok, fTb.el, fTn.el, fA.el], aksi: baru ? 'Tambah blok' : 'Simpan', laci: true
    });
    isiTanam(); tampilInfo();
    fTb.input.addEventListener('change', isiTanam);
    if (fB) fB.input.addEventListener('change', tampilInfo);
    (fB && !fB.input.value ? fB.input : fTb.input).focus();

    form.addEventListener('submit', async ev => {
      ev.preventDefault();
      [fB, fTb, fTn, fA].filter(Boolean).forEach(x => x.salah(''));
      const s = blokTerpilih();
      if (fB && !s) fB.salah('Pilih blok yang direncanakan.');
      if (!fTb.input.value) fTb.salah('Pilih bulan mulai tumbang.');
      if (!fTn.input.value) fTn.salah('Pilih bulan target tanam.');
      if (s && perluAlasan(s.kriteria, s.kelas) && fA.input.value.trim().length < 10) fA.salah('Tulis alasan minimal 10 karakter, mis. serangan Ganoderma berat.');
      const salah = form.querySelector('[aria-invalid="true"]');
      if (salah) { salah.focus(); return; }

      const res = await kirim(ya, umum, {
        aksi: 'simpan_blok', rencana_id: r.rencana_id, baris_id: b ? b.baris_id : 0, blok_id: fB ? Number(fB.input.value) : b.blok_id,
        target_tumbang: fTb.input.value, target_tanam: fTn.input.value, alasan_khusus: fA.input.value
      });
      if (!res) return;
      d.close();
      ELP.toast(baru ? 'Blok ' + s.kode + ' masuk rencana.' : 'Jadwal blok tersimpan.', 'ok');
      muat();
      bukaDetail(r.rencana_id);
    });
  }

  async function konfirmHapus(r, b) {
    const ok = await ELP.konfirmasi({
      judul: 'Keluarkan ' + b.kode_lengkap + '?',
      pesan: 'Blok ' + b.kode_lengkap + ' (' + ELP.angka(b.luas_ha, 2) + ' ha) dikeluarkan dari draf ' + namaRencana(r) + '. Blok kembali menjadi kandidat dan bisa dimasukkan lagi.',
      aksi: 'Keluarkan blok', bahaya: true
    });
    if (!ok) { bukaDetail(r.rencana_id); return; }
    try {
      await ELP.api(API, { body: { aksi: 'hapus_blok', baris_id: b.baris_id } });
      ELP.toast('Blok dikeluarkan dari rencana.', 'ok');
      muat();
    } catch (e) { ELP.toast(e.message, 'bad'); }
    bukaDetail(r.rencana_id);
  }

  function formCatatan(r) {
    const fC = isian('Catatan perencana', h('textarea', { class: 'input', rows: 4, maxlength: 500 }, r.catatan || ''), { penuh: true });
    const { d, form, umum, ya } = dialogForm({ judul: 'Ubah catatan', sub: namaRencana(r), isi: [fC.el], aksi: 'Simpan' });
    fC.input.focus();
    form.addEventListener('submit', async ev => {
      ev.preventDefault();
      if (!await kirim(ya, umum, { aksi: 'simpan_catatan', rencana_id: r.rencana_id, catatan: fC.input.value })) return;
      d.close(); ELP.toast('Catatan tersimpan.', 'ok'); muat(); bukaDetail(r.rencana_id);
    });
  }

  /* ---------- alur: ajukan · tarik · setujui · kembalikan · revisi · batal ---------- */
  async function aksiSederhana(r, body, sukses) {
    try {
      await ELP.api(API, { body });
      ELP.toast(sukses, 'ok');
      await muat();
    } catch (e) { ELP.toast(e.message, 'bad'); }
    bukaDetail(r.rencana_id);
  }

  async function konfirmAjukan(r, baris) {
    const kurang = baris.filter(b => perluAlasan(b.kriteria, b.kelas_kini) && (b.alasan_khusus || '').trim().length < 10);
    if (kurang.length) {
      ELP.toast('Isi alasan khusus dulu untuk: ' + kurang.map(b => b.kode_lengkap).join(', ') + '.', 'bad');
      bukaDetail(r.rencana_id);
      return;
    }
    const tanah = baris.filter(b => b.tanah_kini !== 'TERKINI').length;
    const ok = await ELP.konfirmasi({
      judul: 'Ajukan ' + namaRencana(r) + '?',
      pesan: ['Master plan ' + r.tahun_rp + ' ' + r.kebun_kode + ': ' + baris.length + ' blok, ' + ELP.angka(r.luas_ha, 2) + ' ha diajukan ke Manajemen.',
        'Selama diajukan, blok tidak bisa diubah. Bila perlu perbaikan, tarik kembali rencananya.']
        .concat(tanah ? [h('div', { class: 'pesan info' }, ELP.ikon(ELP.IKON.info, 18), h('span', { text: tanah + ' blok data tanahnya belum terkini. Manajemen akan melihat tanda ini.' }))] : []),
      aksi: 'Ajukan'
    });
    if (!ok) { bukaDetail(r.rencana_id); return; }
    aksiSederhana(r, { aksi: 'ajukan', rencana_id: r.rencana_id }, 'Rencana diajukan ke Manajemen.');
  }

  async function konfirmTarik(r) {
    const ok = await ELP.konfirmasi({
      judul: 'Tarik kembali ' + namaRencana(r) + '?',
      pesan: 'Rencana kembali menjadi draf agar bisa diperbaiki, lalu perlu diajukan ulang.',
      aksi: 'Tarik kembali'
    });
    if (!ok) { bukaDetail(r.rencana_id); return; }
    aksiSederhana(r, { aksi: 'tarik', rencana_id: r.rencana_id }, 'Rencana ditarik kembali ke draf.');
  }

  async function konfirmRevisi(r) {
    const ok = await ELP.konfirmasi({
      judul: 'Buat revisi ' + r.tahun_rp + ' ' + r.kebun_kode + '?',
      pesan: ['Semua blok versi ' + r.versi + ' disalin ke draf versi baru untuk diubah.',
        'Versi ' + r.versi + ' tetap berlaku sampai revisinya disetujui Manajemen.'],
      aksi: 'Buat revisi'
    });
    if (!ok) { bukaDetail(r.rencana_id); return; }
    try {
      const x = await ELP.api(API, { body: { aksi: 'revisi', rencana_id: r.rencana_id } });
      ELP.toast('Draf revisi dibuat.', 'ok');
      await muat();
      bukaDetail(x.id);
    } catch (e) { ELP.toast(e.message, 'bad'); bukaDetail(r.rencana_id); }
  }

  function formSetujui(r, baris) {
    const tanah = baris.filter(b => b.status_tanah !== 'TERKINI').length;
    const luar = baris.filter(b => !b.kriteria || b.kelas_kesesuaian === 'N').length;
    const fC = isian('Catatan persetujuan', h('textarea', { class: 'input', rows: 3, maxlength: 500, placeholder: 'Contoh: disetujui rapat manajemen 10 Des' }), { penuh: true, bantuan: 'Boleh dikosongkan.' });
    const { d, form, umum, ya } = dialogForm({
      judul: 'Setujui ' + namaRencana(r) + '?',
      isi: [
        h('div', { class: 'pesan ok penuh' }, ELP.ikon(ELP.IKON.cek, 18),
          h('span', { text: 'Master plan ' + r.tahun_rp + ' ' + r.kebun_kode + ': ' + baris.length + ' blok, ' + ELP.angka(r.luas_ha, 2) + ' ha menjadi rencana berlaku. Blok TM di dalamnya berubah status menjadi Rencana RP.' + (r.versi > 1 ? ' Versi sebelumnya otomatis diganti.' : '') })),
        tanah || luar ? h('div', { class: 'pesan info penuh' }, ELP.ikon(ELP.IKON.info, 18),
          h('span', { text: [luar ? luar + ' blok di luar kriteria / kelas N (beralasan khusus)' : '', tanah ? tanah + ' blok data tanah belum terkini' : ''].filter(Boolean).join(' · ') + '. Periksa daftar blok sebelum menyetujui.' })) : null,
        fC.el
      ],
      aksi: 'Setujui'
    });
    form.addEventListener('submit', async ev => {
      ev.preventDefault();
      const x = await kirim(ya, umum, { aksi: 'setujui', rencana_id: r.rencana_id, catatan: fC.input.value });
      if (!x) return;
      d.close();
      ELP.toast('Master plan disetujui' + (x.blok_naik ? '; ' + x.blok_naik + ' blok jadi Rencana RP' : '') + '.', 'ok');
      await muat();
      bukaDetail(r.rencana_id);
    });
  }

  function formTolak(r) {
    const fC = isian('Yang perlu diperbaiki', h('textarea', { class: 'input', rows: 4, maxlength: 500 }), { wajib: true, penuh: true, bantuan: 'Contoh: B04 tunggu hasil sampling ulang; geser C04 ke 2028.' });
    const { d, form, umum, ya } = dialogForm({
      judul: 'Kembalikan ' + namaRencana(r) + '?',
      isi: [h('div', { class: 'pesan info penuh', text: 'Rencana kembali menjadi draf ke Perencana dengan catatan Anda.' }), fC.el],
      aksi: 'Kembalikan', bahaya: true
    });
    fC.input.focus();
    form.addEventListener('submit', async ev => {
      ev.preventDefault();
      fC.salah('');
      if (fC.input.value.trim().length < 10) { fC.salah('Tulis minimal 10 karakter agar Perencana tahu yang harus diperbaiki.'); fC.input.focus(); return; }
      if (!await kirim(ya, umum, { aksi: 'tolak', rencana_id: r.rencana_id, catatan: fC.input.value.trim() })) return;
      d.close(); ELP.toast('Rencana dikembalikan ke Perencana.', 'ok'); await muat(); bukaDetail(r.rencana_id);
    });
  }

  function formBatal(r) {
    const fC = isian('Alasan pembatalan', h('textarea', { class: 'input', rows: 3, maxlength: 200 }), { wajib: true, penuh: true, bantuan: 'Contoh: salah pilih kebun, dibuat ulang.' });
    const { d, form, umum, ya } = dialogForm({
      judul: 'Batalkan ' + namaRencana(r) + '?',
      isi: [h('div', { class: 'pesan info penuh', text: 'Draf ditandai DIBATALKAN dan tidak bisa dipakai lagi. Riwayatnya tetap tersimpan.' }), fC.el],
      aksi: 'Batalkan rencana', bahaya: true
    });
    fC.input.focus();
    form.addEventListener('submit', async ev => {
      ev.preventDefault();
      fC.salah('');
      if (fC.input.value.trim().length < 5) { fC.salah('Tulis alasan minimal 5 karakter.'); fC.input.focus(); return; }
      if (!await kirim(ya, umum, { aksi: 'batal', rencana_id: r.rencana_id, alasan: fC.input.value.trim() })) return;
      d.close(); ELP.toast('Rencana dibatalkan.', 'ok'); muat();
    });
  }

  /* ---------- saringan ---------- */
  fTahun.addEventListener('change', muat);
  fKebun.addEventListener('change', muat);
  fStatus.addEventListener('change', muat);
  fSemua.addEventListener('change', muatKandidat);
  muat();
})();
