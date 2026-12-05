// DS-01 Kondisi tanah (M03): analisa tanah per blok, tanda kedaluwarsa & pH, riwayat.
(async function () {
  'use strict';
  const h = ELP.h;
  const MENU = 'DS01';
  const API = 'ds01.php';

  const me = await ELP.boot({ menu: MENU, judul: 'DS-01 Kondisi tanah', eyebrow: 'Data replanting' });
  if (!me) return;

  const BOLEH = { input: ELP.boleh(MENU, 'input'), ubah: ELP.boleh(MENU, 'ubah'), ekspor: ELP.boleh(MENU, 'ekspor') };

  /* ---------- label (warna selalu bersama teks) ---------- */
  const JENIS = { MINERAL: 'Mineral', GAMBUT: 'Gambut', PASIR: 'Pasir', LAINNYA: 'Lainnya' };
  const TOPO = { DATAR: 'Datar', BERGELOMBANG: 'Bergelombang', BERBUKIT: 'Berbukit', TERAS: 'Teras' };
  const DRAIN = { BAIK: 'Baik', SEDANG: 'Sedang', TERHAMBAT: 'Terhambat', BURUK: 'Buruk' };
  const BLOK = { TBM: 'TBM', TM: 'TM', RENCANA_RP: 'Rencana RP', PROSES_RP: 'Proses RP', NONAKTIF: 'Nonaktif' };
  const DATA = { TERKINI: ['Terkini', 'ok'], KEDALUWARSA: ['Kedaluwarsa', 'warn'], BELUM: ['Belum dianalisa', ''] };
  const PH = { RENDAH: ['Rendah', 'warn'], TINGGI: ['Tinggi', 'warn'], NORMAL: ['Normal', 'ok'] };
  const KELAS = {
    S1: ['S1 · Sangat sesuai', 'ok'], S2: ['S2 · Cukup sesuai', ''],
    S3: ['S3 · Sesuai marginal', 'warn'], N: ['N · Tidak sesuai', 'bad']
  };
  const pill = (teks, jenis) => h('span', { class: 'pill ' + (jenis || '') }, h('span', { class: 'dot' }), teks);

  let ambang = {};
  let daftarBlok = [];

  /* ---------- elemen halaman ---------- */
  const fCari = h('input', { class: 'input', type: 'search', placeholder: 'Kode blok, afdeling, kebun', 'aria-label': 'Cari blok' });
  const fKebun = h('select', { class: 'input', 'aria-label': 'Kebun', hidden: true }, h('option', { value: '' }, 'Semua kebun'));
  const fJenis = h('select', { class: 'input', 'aria-label': 'Jenis tanah' },
    h('option', { value: '' }, 'Semua jenis tanah'), Object.entries(JENIS).map(([v, t]) => h('option', { value: v }, t)));
  const fData = h('select', { class: 'input', 'aria-label': 'Status data analisa' },
    h('option', { value: '' }, 'Semua status data'), Object.entries(DATA).map(([v, [t]]) => h('option', { value: v }, t)));
  const fPh = h('select', { class: 'input', 'aria-label': 'Status pH' },
    h('option', { value: '' }, 'Semua pH'), Object.entries(PH).map(([v, [t]]) => h('option', { value: v }, 'pH ' + t.toLowerCase())));

  const tblInput = BOLEH.input ? h('button', { class: 'btn primer', type: 'button', onclick: () => formAnalisa(null, null) }, '+ Input analisa') : null;
  const tblEkspor = BOLEH.ekspor ? h('button', { class: 'btn', type: 'button', onclick: () => { location.href = '../api/' + API + '?' + query() + '&format=csv'; } }, 'Unduh CSV') : null;
  const penjelasan = h('p', { text: 'Hasil analisa tanah laboratorium per blok, diisi Agronomi. Blok yang akan direplanting sebaiknya punya analisa terkini.' });
  const stats = h('div', { class: 'stats', 'aria-live': 'polite' });
  const info = h('div', { class: 'sub' });
  const wadah = h('div', { class: 'tabel-wrap', 'aria-live': 'polite' });

  document.getElementById('konten').replaceChildren(
    h('section', { class: 'halaman-kepala' }, penjelasan, h('div', { class: 'aksi-kepala' }, tblEkspor, tblInput)),
    stats,
    h('section', { class: 'kartu' },
      h('div', { class: 'kartu-head' },
        h('div', null, h('h2', { text: 'Kondisi tanah per blok' }), info),
        h('div', { class: 'filter' }, fCari, fKebun, fJenis, fData, fPh)),
      wadah)
  );

  function query() {
    const p = new URLSearchParams();
    if (fCari.value.trim()) p.set('q', fCari.value.trim());
    if (fKebun.value) p.set('kebun_id', fKebun.value);
    if (fJenis.value) p.set('jenis_tanah', fJenis.value);
    if (fData.value) p.set('status_data', fData.value);
    if (fPh.value) p.set('ph_status', fPh.value);
    return p.toString();
  }
  const disaring = () => !!(fCari.value.trim() || fKebun.value || fJenis.value || fData.value || fPh.value);

  /* ---------- daftar: memuat · kosong · error · ada data ---------- */
  let pertama = true;
  async function muat() {
    wadah.replaceChildren(h('div', { class: 'kosong', text: 'Memuat data…' }));
    try {
      const r = await ELP.api(API + '?' + query());
      ambang = r.ambang || {};
      if (pertama) {
        pertama = false;
        if (r.kebun.length > 1) {
          r.kebun.forEach(k => fKebun.append(h('option', { value: k.id }, k.kode + ' · ' + k.nama)));
          fKebun.hidden = false;
        }
        penjelasan.textContent = 'Hasil analisa tanah laboratorium per blok, diisi Agronomi. Analisa lebih dari '
          + ELP.angka(ambang.umur_maks_tahun) + ' tahun dianggap kedaluwarsa; pH normal '
          + ELP.angka(ambang.ph_min, 1) + '–' + ELP.angka(ambang.ph_maks, 1) + '.';
      }
      tampilStats(r.ringkasan);
      if (!disaring()) daftarBlok = r.baris;
      info.textContent = ELP.angka(r.baris.length) + ' blok' + (r.baris.length >= r.batas ? ' (dibatasi ' + r.batas + ', persempit saringan)' : '');

      if (!r.baris.length) {
        wadah.replaceChildren(h('div', { class: 'kosong' },
          h('b', { text: disaring() ? 'Tidak ada blok yang cocok' : 'Belum ada blok di cakupan Anda' }),
          disaring() ? 'Coba hapus kata kunci atau ganti saringan.' : 'Blok ditambahkan admin di master data.'));
        return;
      }
      wadah.replaceChildren(tabel(r.baris));
    } catch (e) {
      wadah.replaceChildren(h('div', { class: 'pesan bad' }, e.message + ' ',
        h('button', { class: 'btn kecil', type: 'button', onclick: muat }, 'Coba lagi')));
    }
  }

  function tampilStats(s) {
    const n = Number(s.blok) || 0;
    const kartu = (k, v, sub) => h('div', { class: 'stat' }, h('div', { class: 'stat-k', text: k }), h('div', { class: 'stat-v num', text: v }), h('div', { class: 'sub', text: sub }));
    stats.replaceChildren(
      kartu('Blok dalam cakupan', ELP.angka(n), ELP.angka(s.luas_ha, 2) + ' ha'),
      kartu('Sudah dianalisa', ELP.angka(s.sudah), n ? ELP.persen(s.sudah / n * 100, 0) + ' dari semua blok' : '–'),
      kartu('Perlu sampling', ELP.angka(Number(s.belum) + Number(s.kedaluwarsa)), ELP.angka(s.belum) + ' belum · ' + ELP.angka(s.kedaluwarsa) + ' kedaluwarsa'),
      kartu('pH di luar rentang', ELP.angka(s.ph_luar), 'normal ' + ELP.angka(ambang.ph_min, 1) + '–' + ELP.angka(ambang.ph_maks, 1))
    );
  }

  function selData(b) {
    const [t, j] = DATA[b.status_data] || [b.status_data, ''];
    return pill(b.status_data === 'KEDALUWARSA' ? t + ' · ' + ELP.angka(b.umur_analisa_tahun, 1) + ' th' : t, j);
  }
  function selPh(b) {
    if (b.ph_h2o === null) return '–';
    const [t, j] = PH[b.ph_status] || ['', ''];
    return b.ph_status === 'NORMAL' ? ELP.angka(b.ph_h2o, 1) : pill(ELP.angka(b.ph_h2o, 1) + ' · ' + t, j);
  }
  function selKelas(k) {
    if (!k) return '–';
    const [t, j] = KELAS[k];
    return h('span', { class: 'pill ' + j, title: t, text: k });
  }

  function tabel(baris) {
    // Kolom penting (status, pH, kelas) di depan agar terlihat tanpa menggeser tabel
    const kolom = [['Blok'], ['Afdeling'], ['Luas (ha)', 1], ['Jenis tanah'], ['Status data'], ['pH'], ['Kelas'], ['Analisa terakhir'], ['Topografi'], ['']];
    return h('table', { class: 'tabel hp-kartu', style: 'min-width:980px' },
      h('thead', null, h('tr', null, kolom.map(([t, kanan]) => h('th', { scope: 'col', class: kanan ? 'kanan' : null }, t || h('span', { class: 'sr', text: 'Aksi' }))))),
      h('tbody', null, baris.map(b => h('tr', null,
        h('td', { 'data-label': 'Blok', class: 'mono', text: b.kode_lengkap }),
        h('td', { 'data-label': 'Afdeling', text: b.afdeling_nama }),
        h('td', { 'data-label': 'Luas (ha)', class: 'kanan num', text: ELP.angka(b.luas_ha, 2) }),
        h('td', { 'data-label': 'Jenis tanah', text: JENIS[b.jenis_tanah] || b.jenis_tanah }),
        h('td', { 'data-label': 'Status data' }, selData(b)),
        h('td', { 'data-label': 'pH', class: 'num' }, selPh(b)),
        h('td', { 'data-label': 'Kelas' }, selKelas(b.kelas_kesesuaian)),
        h('td', { 'data-label': 'Analisa terakhir', class: 'num', text: ELP.tgl(b.tgl_sampling, false) }),
        h('td', { 'data-label': 'Topografi', text: TOPO[b.topografi] || b.topografi }),
        h('td', { class: 'kanan' }, h('button', { class: 'btn kecil', type: 'button', 'aria-label': 'Detail blok ' + b.kode_lengkap, onclick: () => bukaDetail(b.blok_id) }, 'Detail'))
      )))
    );
  }

  /* ---------- panel detail blok ---------- */
  async function bukaDetail(blokId) {
    const isi = h('div', { class: 'kosong', text: 'Memuat detail…' });
    const tutup = h('button', { class: 'btn', type: 'button' }, 'Tutup');
    const tambah = BOLEH.input ? h('button', { class: 'btn primer', type: 'button' }, '+ Input analisa baru') : null;
    const d = ELP.dialog({ judul: 'Detail blok', sub: 'Memuat…', isi, kaki: [tutup, tambah], laci: true });
    tutup.addEventListener('click', () => d.close());

    let r;
    try {
      r = await ELP.api(API + '?blok_id=' + blokId);
    } catch (e) {
      isi.replaceWith(h('div', { class: 'pesan bad', text: e.message }));
      return;
    }
    const b = r.blok;
    d.querySelector('.dlg-kepala h2').textContent = b.kode_lengkap;
    d.querySelector('.dlg-kepala .sub').textContent = b.kebun_nama + ' · ' + b.afdeling_nama + ' · ' + ELP.angka(b.luas_ha, 2) + ' ha · ' + (BLOK[b.status_blok] || b.status_blok);
    if (tambah) tambah.addEventListener('click', () => { d.close(); formAnalisa(b, null); });

    const dd = (k, v, penuh) => h('div', { class: penuh ? 'penuh' : null }, h('dt', { text: k }), h('dd', null, v === null || v === undefined || v === '' ? '–' : v));
    const satuan = (v, des, s) => v === null ? null : ELP.angka(v, des) + ' ' + s;

    const lahan = h('section', { class: 'bagian' },
      h('div', { class: 'bagian-kepala' }, h('h3', { text: 'Lahan' }),
        BOLEH.ubah ? h('button', { class: 'btn kecil', type: 'button', onclick: () => { d.close(); formLahan(b); } }, 'Ubah jenis tanah / topografi') : null),
      h('dl', { class: 'data-grid' },
        dd('Jenis tanah', JENIS[b.jenis_tanah]), dd('Topografi', TOPO[b.topografi]),
        dd('Tahun tanam', String(b.tahun_tanam)), dd('Umur', ELP.angka(b.umur_tahun) + ' tahun'))
    );

    const terakhir = h('section', { class: 'bagian' },
      h('div', { class: 'bagian-kepala' }, h('h3', { text: 'Analisa terakhir' }), selData(b)),
      b.analisa_id ? h('dl', { class: 'data-grid' },
        dd('Tanggal sampling', ELP.tgl(b.tgl_sampling, false)), dd('Lab / laporan', [b.lab, b.no_laporan].filter(Boolean).join(' · ')),
        dd('pH H₂O', selPh(b)), dd('C-organik', satuan(b.c_organik_pct, 2, '%')),
        dd('N total', satuan(b.n_total_pct, 2, '%')), dd('P tersedia', satuan(b.p_tersedia_ppm, 1, 'ppm')),
        dd('K-dd', satuan(b.k_dd_cmol, 2, 'cmol/kg')), dd('KTK', satuan(b.ktk_cmol, 1, 'cmol/kg')),
        dd('Tekstur (pasir/debu/liat)', b.pasir_pct === null ? null : [b.pasir_pct, b.debu_pct, b.liat_pct].map(x => ELP.angka(x, 0)).join(' / ') + ' %'),
        dd('Kedalaman gambut', satuan(b.kedalaman_gambut_cm, 0, 'cm')),
        dd('Drainase', DRAIN[b.drainase]), dd('Kelas kesesuaian', b.kelas_kesesuaian ? KELAS[b.kelas_kesesuaian][0] : null),
        dd('Faktor pembatas', b.faktor_pembatas, true), dd('Rekomendasi', b.rekomendasi, true)
      ) : h('div', { class: 'kosong' }, h('b', { text: 'Belum ada analisa tanah' }), 'Blok ini belum pernah dianalisa.')
    );

    const riwayat = h('section', { class: 'bagian' },
      h('h3', { text: 'Riwayat analisa (' + r.riwayat.length + ')' }),
      r.riwayat.length ? h('div', { class: 'riwayat' }, r.riwayat.map(a => {
        const batal = a.status === 'BATAL';
        return h('div', { class: 'riwayat-item' + (batal ? ' batal' : '') },
          h('div', { class: 'riwayat-baris' },
            h('b', { class: 'num', text: ELP.tgl(a.tgl_sampling, false) + ' · pH ' + ELP.angka(a.ph_h2o, 1) + (a.kelas_kesesuaian ? ' · ' + a.kelas_kesesuaian : '') }),
            batal ? pill('Dibatalkan', 'gelap') : (a.id === b.analisa_id ? pill('Dipakai', 'ok') : pill('Lama', ''))),
          h('div', { class: 'sub', text: [a.lab, a.no_laporan, 'diinput ' + a.dibuat_username + ' ' + ELP.tgl(a.created_at)].filter(Boolean).join(' · ') }),
          batal ? h('div', { class: 'sub', text: 'Alasan batal: ' + a.alasan_batal }) : null,
          !batal && BOLEH.ubah ? h('div', { class: 'aksi-baris' },
            h('button', { class: 'btn kecil', type: 'button', onclick: () => { d.close(); formAnalisa(b, a); } }, 'Ubah'),
            h('button', { class: 'btn kecil bahaya', type: 'button', onclick: () => { d.close(); formBatal(b, a); } }, 'Batalkan')) : null
        );
      })) : h('div', { class: 'sub', text: 'Belum ada riwayat.' })
    );

    isi.replaceWith(lahan, terakhir, riwayat);
  }

  /* ---------- isian form dengan galat per isian ---------- */
  let nomor = 0;
  function isian(label, input, opt) {
    opt = opt || {};
    input.id = input.id || 'f' + (++nomor);
    const galat = h('span', { class: 'galat', id: input.id + '-galat', hidden: true });
    input.setAttribute('aria-describedby', galat.id);
    return {
      input,
      el: h('label', { class: 'field' + (opt.penuh ? ' penuh' : '') },
        h('span', { text: label + (opt.wajib ? ' *' : '') }),
        opt.satuan ? h('div', { class: 'satuan' }, input, h('span', { text: opt.satuan })) : input,
        opt.bantuan ? h('span', { class: 'bantuan', text: opt.bantuan }) : null,
        galat),
      salah(p) { galat.textContent = p || ''; galat.hidden = !p; input.setAttribute('aria-invalid', p ? 'true' : 'false'); }
    };
  }
  const nomorInput = (step, min, max, nilai) => h('input', { class: 'input num', type: 'number', inputmode: 'decimal', step, min, max, value: nilai === null || nilai === undefined ? '' : nilai });
  const pilihan = (peta, nilai, kosong) => h('select', { class: 'input' }, h('option', { value: '' }, kosong || '– Tidak diisi –'),
    Object.entries(peta).map(([v, t]) => h('option', { value: v, selected: v === nilai }, Array.isArray(t) ? t[0] : t)));
  const hariIni = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);

  /** Kirim form: cegah klik ganda, tampilkan error server di atas form. */
  async function kirim(tombol, umum, body, sukses) {
    tombol.disabled = true; const teks = tombol.textContent; tombol.textContent = 'Menyimpan…';
    try {
      await ELP.api(API, { body });
      sukses();
    } catch (e) {
      umum.textContent = e.message; umum.hidden = false; umum.scrollIntoView({ block: 'nearest' });
    } finally {
      tombol.disabled = false; tombol.textContent = teks;
    }
  }

  /* ---------- form analisa (tambah / ubah) ---------- */
  function formAnalisa(blok, a) {
    const baru = !a;
    a = a || {};
    const umum = h('div', { class: 'pesan bad penuh', hidden: true });

    const fBlok = blok ? null : isian('Blok', h('select', { class: 'input' }, h('option', { value: '' }, '– Pilih blok –'),
      daftarBlok.map(b => h('option', { value: b.blok_id }, b.kode_lengkap + ' · ' + JENIS[b.jenis_tanah] + (b.status_data !== 'TERKINI' ? ' · ' + DATA[b.status_data][0].toLowerCase() : '')))), { wajib: true, penuh: true });
    const f = {
      tgl: isian('Tanggal sampling', h('input', { class: 'input', type: 'date', max: hariIni(), value: a.tgl_sampling || '' }), { wajib: true }),
      lab: isian('Laboratorium', h('input', { class: 'input', maxlength: 80, value: a.lab || '' })),
      lap: isian('Nomor laporan', h('input', { class: 'input', maxlength: 40, value: a.no_laporan || '' })),
      dlm: isian('Kedalaman sampel', nomorInput('1', 1, 200, a.kedalaman_sampel_cm ?? (baru ? 20 : '')), { satuan: 'cm' }),
      ph: isian('pH H₂O', nomorInput('0.1', 2, 9.5, a.ph_h2o), { wajib: true, bantuan: 'Normal ' + ELP.angka(ambang.ph_min, 1) + '–' + ELP.angka(ambang.ph_maks, 1) }),
      c: isian('C-organik', nomorInput('0.01', 0, 60, a.c_organik_pct), { satuan: '%' }),
      n: isian('N total', nomorInput('0.01', 0, 5, a.n_total_pct), { satuan: '%' }),
      p: isian('P tersedia', nomorInput('0.1', 0, 2000, a.p_tersedia_ppm), { satuan: 'ppm' }),
      k: isian('K-dd', nomorInput('0.01', 0, 20, a.k_dd_cmol), { satuan: 'cmol/kg' }),
      ktk: isian('KTK', nomorInput('0.1', 0, 300, a.ktk_cmol), { satuan: 'cmol/kg' }),
      pasir: isian('Pasir', nomorInput('0.1', 0, 100, a.pasir_pct), { satuan: '%', bantuan: 'Pasir + debu + liat = 100%' }),
      debu: isian('Debu', nomorInput('0.1', 0, 100, a.debu_pct), { satuan: '%' }),
      liat: isian('Liat', nomorInput('0.1', 0, 100, a.liat_pct), { satuan: '%' }),
      gambut: isian('Kedalaman gambut', nomorInput('1', 0, 2000, a.kedalaman_gambut_cm), { satuan: 'cm', bantuan: 'Isi untuk blok gambut' }),
      drain: isian('Drainase', pilihan(DRAIN, a.drainase)),
      kelas: isian('Kelas kesesuaian', pilihan(KELAS, a.kelas_kesesuaian)),
      batas: isian('Faktor pembatas', h('input', { class: 'input', maxlength: 200, value: a.faktor_pembatas || '' }), { penuh: true }),
      rekom: isian('Rekomendasi', h('textarea', { class: 'input', maxlength: 500, rows: 3 }, a.rekomendasi || ''), { penuh: true })
    };

    const simpan = h('button', { class: 'btn primer', type: 'submit', form: 'form-ds01' }, baru ? 'Simpan analisa' : 'Simpan perubahan');
    const batal = h('button', { class: 'btn', type: 'button' }, 'Batal');
    const form = h('form', { id: 'form-ds01', class: 'form-grid', novalidate: true },
      umum, fBlok ? fBlok.el : null, Object.values(f).map(x => x.el));
    const d = ELP.dialog({
      judul: baru ? 'Input analisa tanah' : 'Ubah analisa tanah',
      sub: blok ? blok.kode_lengkap + ' · ' + JENIS[blok.jenis_tanah] : 'Kolom bertanda * wajib diisi.',
      isi: form, kaki: [batal, simpan], laci: true
    });
    batal.addEventListener('click', () => d.close());
    (fBlok ? fBlok.input : f.tgl.input).focus();

    form.addEventListener('submit', (ev) => {
      ev.preventDefault();
      const semua = [fBlok, ...Object.values(f)].filter(Boolean);
      semua.forEach(x => x.salah(''));
      umum.hidden = true;
      const angka = x => x.input.value === '' ? null : Number(x.input.value);

      if (fBlok && !fBlok.input.value) fBlok.salah('Pilih blok yang dianalisa.');
      if (!f.tgl.input.value) f.tgl.salah('Tanggal sampling wajib diisi.');
      else if (f.tgl.input.value > hariIni()) f.tgl.salah('Tanggal tidak boleh setelah hari ini.');
      const ph = angka(f.ph);
      if (ph === null) f.ph.salah('pH wajib diisi.');
      else if (ph < 2 || ph > 9.5) f.ph.salah('pH harus antara 2 dan 9,5.');
      const tekstur = [f.pasir, f.debu, f.liat].map(angka);
      const terisi = tekstur.filter(x => x !== null).length;
      if (terisi > 0 && terisi < 3) f.pasir.salah('Isi ketiganya (pasir, debu, liat) atau kosongkan semua.');
      else if (terisi === 3 && Math.abs(tekstur.reduce((s, x) => s + x, 0) - 100) > 2) {
        f.pasir.salah('Jumlah sekarang ' + ELP.angka(tekstur.reduce((s, x) => s + x, 0), 1) + '%, harus 100%.');
      }
      const salah = form.querySelector('[aria-invalid="true"]');
      if (salah) { salah.focus(); return; }

      kirim(simpan, umum, {
        aksi: 'simpan_analisa', id: a.id || 0, blok_id: blok ? blok.blok_id : Number(fBlok.input.value),
        tgl_sampling: f.tgl.input.value, lab: f.lab.input.value, no_laporan: f.lap.input.value,
        kedalaman_sampel_cm: angka(f.dlm), ph_h2o: ph, c_organik_pct: angka(f.c), n_total_pct: angka(f.n),
        p_tersedia_ppm: angka(f.p), k_dd_cmol: angka(f.k), ktk_cmol: angka(f.ktk),
        pasir_pct: tekstur[0], debu_pct: tekstur[1], liat_pct: tekstur[2], kedalaman_gambut_cm: angka(f.gambut),
        drainase: f.drain.input.value, kelas_kesesuaian: f.kelas.input.value,
        faktor_pembatas: f.batas.input.value, rekomendasi: f.rekom.input.value
      }, () => {
        d.close();
        ELP.toast(baru ? 'Analisa tanah tersimpan.' : 'Perubahan analisa tersimpan.', 'ok');
        muat();
      });
    });
  }

  /* ---------- batalkan analisa (konfirmasi: apa & kenapa) ---------- */
  function formBatal(blok, a) {
    const umum = h('div', { class: 'pesan bad', hidden: true });
    const fAlasan = isian('Alasan pembatalan', h('textarea', { class: 'input', maxlength: 200, rows: 3 }), { wajib: true, bantuan: 'Contoh: salah ketik pH, laporan lab direvisi.' });
    const ya = h('button', { class: 'btn primer', type: 'submit', form: 'form-batal' }, 'Batalkan analisa');
    const tidak = h('button', { class: 'btn', type: 'button' }, 'Kembali');
    const form = h('form', { id: 'form-batal', novalidate: true, class: 'bagian' },
      h('div', { class: 'pesan info', text: 'Analisa ' + ELP.tgl(a.tgl_sampling, false) + ' (pH ' + ELP.angka(a.ph_h2o, 1) + ') blok ' + blok.kode_lengkap
        + ' akan ditandai BATAL dan tidak dipakai lagi. Riwayatnya tetap tersimpan dan tidak bisa diubah kembali.' }),
      umum, fAlasan.el);
    const d = ELP.dialog({ judul: 'Batalkan analisa?', isi: form, kaki: [tidak, ya] });
    tidak.addEventListener('click', () => d.close());
    fAlasan.input.focus();
    form.addEventListener('submit', (ev) => {
      ev.preventDefault();
      fAlasan.salah(''); umum.hidden = true;
      if (fAlasan.input.value.trim().length < 5) { fAlasan.salah('Tulis alasan minimal 5 karakter.'); fAlasan.input.focus(); return; }
      kirim(ya, umum, { aksi: 'batal_analisa', id: a.id, alasan: fAlasan.input.value.trim() }, () => {
        d.close(); ELP.toast('Analisa dibatalkan.', 'ok'); muat();
      });
    });
  }

  /* ---------- koreksi jenis tanah & topografi blok ---------- */
  function formLahan(blok) {
    const umum = h('div', { class: 'pesan bad penuh', hidden: true });
    const fJ = isian('Jenis tanah', pilihan(JENIS, blok.jenis_tanah, '– Pilih –'), { wajib: true });
    const fT = isian('Topografi', pilihan(TOPO, blok.topografi, '– Pilih –'), { wajib: true });
    const simpan = h('button', { class: 'btn primer', type: 'submit', form: 'form-lahan' }, 'Simpan');
    const batal = h('button', { class: 'btn', type: 'button' }, 'Batal');
    const form = h('form', { id: 'form-lahan', class: 'form-grid', novalidate: true }, umum, fJ.el, fT.el,
      h('div', { class: 'pesan info penuh', text: 'Perubahan ini mengubah master blok dan dipakai modul lain (mis. SPH standar mineral/gambut di DS-03).' }));
    const d = ELP.dialog({ judul: 'Ubah lahan blok', sub: blok.kode_lengkap, isi: form, kaki: [batal, simpan] });
    batal.addEventListener('click', () => d.close());
    form.addEventListener('submit', (ev) => {
      ev.preventDefault();
      fJ.salah(''); fT.salah('');
      if (!fJ.input.value) fJ.salah('Pilih jenis tanah.');
      if (!fT.input.value) fT.salah('Pilih topografi.');
      if (!fJ.input.value || !fT.input.value) return;
      kirim(simpan, umum, { aksi: 'ubah_blok', blok_id: blok.blok_id, jenis_tanah: fJ.input.value, topografi: fT.input.value }, () => {
        d.close(); ELP.toast('Data lahan blok tersimpan.', 'ok'); muat();
      });
    });
  }

  /* ---------- saringan ---------- */
  let tunda;
  fCari.addEventListener('input', () => { clearTimeout(tunda); tunda = setTimeout(muat, 300); });
  [fKebun, fJenis, fData, fPh].forEach(x => x.addEventListener('change', muat));
  muat();
})();
