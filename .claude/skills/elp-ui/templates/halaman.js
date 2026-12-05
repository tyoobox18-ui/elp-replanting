// TEMPLATE halaman data ELP. Salin ke public/assets/js/dsxx.js lalu ganti semua "GANTI".
// Berisi: kepala halaman, kartu KPI, saringan, tabel (4 keadaan), form tambah dengan validasi.
(async function () {
  'use strict';
  const h = ELP.h;
  const MENU = 'DSXX';                      // GANTI: kode sys_menu, mis. 'DS01'
  const API = 'dsxx.php';                   // GANTI: endpoint di api/

  const me = await ELP.boot({ menu: MENU, judul: 'DS-0X Nama menu', eyebrow: 'Data replanting' }); // GANTI
  if (!me) return;                          // tidak login / tidak berhak: core.js sudah menampilkan pesan

  // Status blok: warna SELALU bersama teks (jangan warna saja)
  // Kode status sesuai CHECK mst_blok: TBM, TM, RENCANA_RP, PROSES_RP, NONAKTIF
  const STATUS = {
    TBM:        ['Belum menghasilkan', ''],
    TM:         ['Tanaman menghasilkan', ''],
    RENCANA_RP: ['Rencana replanting', 'warn'],
    PROSES_RP:  ['Proses replanting', 'ok']
  };

  /* ---------- elemen ---------- */
  const fCari = h('input', { class: 'input', type: 'search', placeholder: 'Kode blok atau afdeling', 'aria-label': 'Cari blok' });
  const fStatus = h('select', { class: 'input', 'aria-label': 'Status blok' },
    h('option', { value: '' }, 'Semua status'),
    Object.entries(STATUS).map(([v, [t]]) => h('option', { value: v }, t)));
  const tambah = ELP.boleh(MENU, 'input') ? h('button', { class: 'btn primer', type: 'button', onclick: () => bukaForm() }, '+ Tambah data') : null;
  const ekspor = ELP.boleh(MENU, 'ekspor') ? h('button', { class: 'btn', type: 'button', onclick: () => { location.href = '../api/' + API + '?' + query() + '&format=csv'; } }, 'Unduh CSV') : null;
  const stats = h('div', { class: 'stats' });
  const info = h('div', { class: 'sub' });
  const wadah = h('div', { class: 'tabel-wrap', 'aria-live': 'polite' });

  document.getElementById('konten').replaceChildren(
    h('section', { class: 'halaman-kepala' },
      // GANTI: satu kalimat apa gunanya halaman ini dan siapa yang mengisi
      h('p', { text: 'Penjelasan singkat isi halaman dan siapa yang mengisinya.' }),
      h('div', { class: 'aksi-kepala' }, ekspor, tambah)
    ),
    stats,
    h('section', { class: 'kartu' },
      h('div', { class: 'kartu-head' },
        h('div', null, h('h2', { text: 'Daftar blok' }), info),
        h('div', { class: 'filter' }, fCari, fStatus)),
      wadah
    )
  );

  function query() {
    const p = new URLSearchParams();
    if (fCari.value.trim()) p.set('q', fCari.value.trim());
    if (fStatus.value) p.set('status', fStatus.value);
    return p.toString();
  }

  /* ---------- 4 keadaan: memuat · kosong · error · ada data ---------- */
  async function muat() {
    wadah.replaceChildren(h('div', { class: 'kosong', text: 'Memuat data…' }));
    try {
      const r = await ELP.api(API + '?' + query());
      tampilStats(r.baris);
      info.textContent = ELP.angka(r.baris.length) + ' blok';
      if (!r.baris.length) {
        const disaring = fCari.value || fStatus.value;
        wadah.replaceChildren(h('div', { class: 'kosong' },
          h('b', { text: disaring ? 'Tidak ada blok yang cocok' : 'Belum ada data' }),
          disaring ? 'Coba hapus kata kunci atau ganti status.' : 'Data akan muncul di sini setelah diinput.',
          !disaring && tambah ? h('div', null, h('button', { class: 'btn primer', type: 'button', onclick: () => bukaForm() }, '+ Tambah data pertama')) : null));
        return;
      }
      wadah.replaceChildren(tabel(r.baris));
    } catch (e) {
      // pesan dari server sudah berbahasa Indonesia; tambahkan jalan keluar
      wadah.replaceChildren(h('div', { class: 'pesan bad' }, e.message + ' ',
        h('button', { class: 'btn kecil', type: 'button', onclick: muat }, 'Coba lagi')));
    }
  }

  function tampilStats(baris) {
    const luas = baris.reduce((s, b) => s + Number(b.luas_ha || 0), 0);
    const pokok = baris.reduce((s, b) => s + Number(b.jumlah_pokok || 0), 0);
    const kartu = (k, v, sub) => h('div', { class: 'stat' }, h('div', { class: 'stat-k', text: k }), h('div', { class: 'stat-v num', text: v }), sub ? h('div', { class: 'sub', text: sub }) : null);
    stats.replaceChildren(
      kartu('Jumlah blok', ELP.angka(baris.length)),
      kartu('Total luas', ELP.angka(luas, 2), 'hektar'),
      kartu('Jumlah pokok', ELP.angka(pokok), 'pokok')
    );
  }

  function tabel(baris) {
    // class "hp-kartu" + data-label = tabel berubah jadi kartu di layar < 640px
    const kolom = ['Blok', 'Afdeling', 'Luas (ha)', 'Umur (th)', 'SPH (pokok/ha)', 'Status', 'Diperbarui'];
    return h('table', { class: 'tabel hp-kartu', style: 'min-width:760px' },
      h('thead', null, h('tr', null, kolom.map((t, i) => h('th', { class: i >= 2 && i <= 4 ? 'kanan' : null, scope: 'col', text: t })))),
      h('tbody', null, baris.map(b => {
        const [lbl, jenis] = STATUS[b.status] || [b.status, ''];
        return h('tr', null,
          h('td', { 'data-label': 'Blok', class: 'mono', text: b.kode_lengkap }),
          h('td', { 'data-label': 'Afdeling', text: b.afdeling_nama }),
          h('td', { 'data-label': 'Luas (ha)', class: 'kanan num', text: ELP.angka(b.luas_ha, 2) }),
          h('td', { 'data-label': 'Umur (th)', class: 'kanan num', text: ELP.angka(b.umur_tahun) }),
          h('td', { 'data-label': 'SPH (pokok/ha)', class: 'kanan num', text: ELP.angka(b.sph_aktual) }),
          h('td', { 'data-label': 'Status' }, h('span', { class: 'pill ' + jenis }, h('span', { class: 'dot' }), lbl)),
          h('td', { 'data-label': 'Diperbarui', class: 'num', text: ELP.tgl(b.updated_at, false) })
        );
      }))
    );
  }

  /* ---------- form: label terlihat, satuan, validasi per isian, cegah klik ganda ---------- */
  function isian(label, input, opt) {
    opt = opt || {};
    const galat = h('span', { class: 'galat', id: input.id + '-galat', hidden: true });
    input.setAttribute('aria-describedby', galat.id);
    return {
      el: h('label', { class: 'field' + (opt.penuh ? ' penuh' : '') },
        h('span', { text: label + (opt.wajib ? ' *' : '') }),
        opt.satuan ? h('div', { class: 'satuan' }, input, h('span', { text: opt.satuan })) : input,
        opt.bantuan ? h('span', { class: 'bantuan', text: opt.bantuan }) : null,
        galat),
      salah(pesan) { galat.textContent = pesan || ''; galat.hidden = !pesan; input.setAttribute('aria-invalid', pesan ? 'true' : 'false'); }
    };
  }

  function bukaForm() {
    const iKode = h('input', { class: 'input', id: 'f-kode', required: true, maxlength: 12, autocomplete: 'off' });
    const iLuas = h('input', { class: 'input num', id: 'f-luas', type: 'number', step: '0.01', min: '0.01', inputmode: 'decimal', required: true });
    const fKode = isian('Kode blok', iKode, { wajib: true, bantuan: 'Contoh: A01' });
    const fLuas = isian('Luas', iLuas, { wajib: true, satuan: 'ha' });
    const umum = h('div', { class: 'pesan bad', hidden: true });

    const simpan = h('button', { class: 'btn primer', type: 'submit', form: 'form-dsxx' }, 'Simpan');
    const batal = h('button', { class: 'btn', type: 'button' }, 'Batal');
    const form = h('form', { id: 'form-dsxx', class: 'form-grid', novalidate: true }, umum, fKode.el, fLuas.el);
    umum.classList.add('penuh');
    const d = ELP.dialog({ judul: 'Tambah data', sub: 'Kolom bertanda * wajib diisi.', isi: form, kaki: [batal, simpan] });
    batal.addEventListener('click', () => d.close());
    iKode.focus();

    form.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      // 1) validasi di browser (server tetap memvalidasi ulang)
      let ok = true;
      fKode.salah(''); fLuas.salah(''); umum.hidden = true;
      if (!iKode.value.trim()) { fKode.salah('Kode blok wajib diisi.'); ok = false; }
      if (!(Number(iLuas.value) > 0)) { fLuas.salah('Luas harus lebih dari 0 ha.'); ok = false; }
      if (!ok) { form.querySelector('[aria-invalid="true"]').focus(); return; }

      // 2) kirim, cegah klik ganda
      simpan.disabled = true; simpan.textContent = 'Menyimpan…';
      try {
        await ELP.api(API, { body: { kode_blok: iKode.value.trim(), luas_ha: Number(iLuas.value) } });
        d.close();
        ELP.toast('Data tersimpan.', 'ok');
        muat();
      } catch (e) {
        umum.textContent = e.message; umum.hidden = false;
      } finally {
        simpan.disabled = false; simpan.textContent = 'Simpan';
      }
    });
  }

  /* ---------- saringan: tunda 300 ms saat mengetik ---------- */
  let tunda;
  fCari.addEventListener('input', () => { clearTimeout(tunda); tunda = setTimeout(muat, 300); });
  fStatus.addEventListener('change', muat);
  muat();
})();
