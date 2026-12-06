/* =============================================================
   ELP Replanting · core.js (M02)
   Dipakai semua halaman yang butuh login:
     const me = await ELP.boot({ menu: 'ADM_USER' });
   - memanggil api/me.php (401 -> ke login.html)
   - membangun menu samping sesuai hak peran
   - menyediakan ELP.api(), ELP.h(), ELP.toast(), ELP.tgl()
   Catatan keamanan: menyembunyikan menu hanya tampilan.
   Penjaga sebenarnya ada di setiap endpoint PHP (wajib_akses).
   ============================================================= */
(function () {
  'use strict';

  const ELP = (window.ELP = {});
  let csrf = '';
  let terakhirAktif = Date.now();
  let me = null;

  const GRUP = {
    RINGKASAN: 'Ringkasan',
    DATA: 'Data replanting',
    ANALISA: 'Analisa',
    PANDUAN: 'Panduan & rumus',
    ADMIN: 'Admin'
  };
  ELP.GRUP = GRUP;
  ELP.HAK = [
    ['L', 'lihat', 'Lihat'],
    ['I', 'input', 'Input'],
    ['U', 'ubah', 'Ubah'],
    ['S', 'setuju', 'Setujui'],
    ['E', 'ekspor', 'Ekspor']
  ];

  /* ---------- pembuat elemen aman (tanpa innerHTML) ---------- */
  ELP.h = function (tag, attrs, ...anak) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v === null || v === undefined || v === false) continue;
      if (k === 'class') el.className = v;
      else if (k === 'text') el.textContent = v;
      else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
      else if (v === true) el.setAttribute(k, '');
      else el.setAttribute(k, v);
    }
    for (const c of anak.flat(Infinity)) {
      if (c === null || c === undefined || c === false) continue;
      el.append(c instanceof Node ? c : document.createTextNode(String(c)));
    }
    return el;
  };
  const h = ELP.h;

  /** Ikon garis kecil. d = isi atribut d path (boleh array). */
  ELP.ikon = function (d, ukuran) {
    const ns = 'http://www.w3.org/2000/svg';
    const s = document.createElementNS(ns, 'svg');
    const u = String(ukuran || 18);
    s.setAttribute('width', u); s.setAttribute('height', u); s.setAttribute('viewBox', '0 0 24 24');
    s.setAttribute('fill', 'none'); s.setAttribute('stroke', 'currentColor');
    s.setAttribute('stroke-width', '1.8'); s.setAttribute('stroke-linecap', 'round'); s.setAttribute('stroke-linejoin', 'round');
    s.setAttribute('aria-hidden', 'true');
    [].concat(d).forEach(p => { const e = document.createElementNS(ns, 'path'); e.setAttribute('d', p); s.append(e); });
    return s;
  };
  ELP.LOGO = ['M12 21V11', 'M12 11C9 6 5 5 3 6c1 3 4 5 9 5z', 'M12 11c3-5 7-6 9-5-1 3-4 5-9 5z', 'M12 14c-2-3-5-4-7-3', 'M12 14c2-3 5-4 7-3'];

  /* Ikon garis (gaya Lucide, 24×24, stroke 1.8). Pakai: ELP.ikon(ELP.IKON.cari) */
  ELP.IKON = {
    beranda: ['M3 10.5 12 3l9 7.5', 'M5 9.5V20h14V9.5', 'M10 20v-6h4v6'],
    peta: ['M9 4 3 6.5v13L9 17l6 3 6-2.5v-13L15 7 9 4z', 'M9 4v13', 'M15 7v13'],
    tanah: ['M3 20h18', 'M5 16c2-1 4-1 6 0s4 1 6 0', 'M5 12c2-1 4-1 6 0s4 1 6 0', 'M12 8V3', 'M9.5 5.5 12 3l2.5 2.5'],
    rencana: ['M8 3v3', 'M16 3v3', 'M4 7h16v13H4z', 'M8 11h3', 'M8 15h8'],
    kecambah: ['M12 20v-7', 'M12 13c-3 0-5-2-5-5 3 0 5 2 5 5z', 'M12 13c0-3 2-5 5-5 0 3-2 5-5 5z', 'M8 20h8'],
    produksi: ['M4 20V10l5 3V10l5 3V6l6 3v11z', 'M4 20h16'],
    pengadaan: ['M3 5h2l2 10h11l2-7H7', 'M9 19.5a1 1 0 1 0 0 .01', 'M17 19.5a1 1 0 1 0 0 .01'],
    eksekusi: ['M14 4l6 6-9 9H5v-6z', 'M12 6l6 6'],
    tanam: ['M12 21v-9', 'M12 12C9 7 5 6 3 7c1 3 4 5 9 5z', 'M12 12c3-5 7-6 9-5-1 3-4 5-9 5z', 'M7 21h10'],
    hujan: ['M7 15a4 4 0 0 1 .5-8A6 6 0 0 1 19 9a3.5 3.5 0 0 1-1 6.9', 'M8 18l-1 3', 'M12 18l-1 3', 'M16 18l-1 3'],
    alert: ['M12 3 2 20h20L12 3z', 'M12 10v4', 'M12 17.5v.01'],
    panduan: ['M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2z', 'M4 21V5', 'M9 7h6'],
    rumus: ['M4 6h16', 'M4 12h10', 'M4 18h7', 'M17 15l4 4', 'M21 15l-4 4'],
    pengguna: ['M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z', 'M2 21c0-3.5 3-6 7-6s7 2.5 7 6', 'M16 3.5a4 4 0 0 1 0 7.5', 'M22 21c0-3-1.8-5-4.5-5.7'],
    log: ['M12 8v4l3 2', 'M3.5 12a8.5 8.5 0 1 0 2.5-6', 'M3 3v5h5'],
    diagram: ['M4 4h6v6H4z', 'M14 14h6v6h-6z', 'M14 4h6v6h-6z', 'M7 10v4h7', 'M17 10v4'],
    kebun: ['M12 21s-7-5.5-7-11a7 7 0 0 1 14 0c0 5.5-7 11-7 11z', 'M12 12.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z'],
    kunci: ['M6 11h12v10H6z', 'M8 11V7a4 4 0 0 1 8 0v4'],
    keluar: ['M15 4h4v16h-4', 'M10 17l5-5-5-5', 'M15 12H3'],
    bawah: ['M6 9l6 6 6-6'],
    x: ['M6 6l12 12', 'M18 6 6 18'],
    cek: ['M5 12.5l4.5 4.5L19 7.5'],
    info: ['M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z', 'M12 11v5', 'M12 7.5v.01'],
    galat: ['M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z', 'M12 7.5v5', 'M12 16v.01'],
    cari: ['M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14z', 'M20 20l-4-4'],
    tambah: ['M12 5v14', 'M5 12h14'],
    unduh: ['M12 4v11', 'M7 10l5 5 5-5', 'M5 20h14'],
    mata: ['M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z', 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z'],
    mataTutup: ['M3 3l18 18', 'M10.6 5.1A10 10 0 0 1 12 5c6.5 0 10 7 10 7a17 17 0 0 1-3 3.9', 'M6.6 6.6C3.9 8.4 2 12 2 12s3.5 7 10 7a9.8 9.8 0 0 0 5.4-1.6', 'M9.9 9.9a3 3 0 0 0 4.2 4.2'],
    ulang: ['M20 11a8 8 0 1 0-2.3 5.7', 'M20 4v7h-7'],
    perisai: ['M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z', 'M9 12l2 2 4-4'],
    jam: ['M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z', 'M12 7v5l3 2']
  };
  /** Ikon per kode menu (sys_menu.kode). Menu baru tanpa entri memakai ikon 'panduan'. */
  ELP.IKON_MENU = {
    BERANDA: 'beranda', DASHBOARD: 'peta', DS01: 'tanah', DS02: 'rencana', DS03: 'kecambah', DS04: 'produksi',
    DS05: 'pengadaan', DS06: 'eksekusi', DS07: 'tanam', DS08: 'hujan', ALERT: 'alert', PANDUAN: 'panduan',
    RUMUS: 'rumus', ADM_USER: 'pengguna', ADM_LOG: 'log', ADM_DIAGRAM: 'diagram'
  };
  ELP.ikonMenu = function (kode, ukuran) {
    return ELP.ikon(ELP.IKON[ELP.IKON_MENU[kode] || 'panduan'], ukuran || 18);
  };

  /* ---------- API ---------- */
  ELP.api = async function (path, opt) {
    opt = opt || {};
    const o = { method: opt.method || (opt.body !== undefined ? 'POST' : 'GET'), credentials: 'same-origin', headers: { Accept: 'application/json' } };
    if (opt.body !== undefined) {
      o.headers['Content-Type'] = 'application/json';
      o.body = JSON.stringify(opt.body);
    }
    if (o.method !== 'GET') o.headers['X-CSRF-Token'] = csrf;
    terakhirAktif = Date.now();

    let res;
    try {
      res = await fetch('../api/' + path, o);
    } catch (e) {
      throw new Error('Server tidak merespons. Pastikan Apache dan MySQL di XAMPP menyala.');
    }
    let data = null;
    try { data = await res.json(); } catch (e) { /* bukan JSON */ }
    if (!data) throw new Error('Jawaban server tidak terbaca (HTTP ' + res.status + '). Cek pesan error PHP.');

    if (res.status === 401 && !opt.tanpaAlih) {
      const sini = location.pathname.split('/').pop() || 'index.html';
      location.href = 'login.html?next=' + encodeURIComponent(sini) + (data.error === 'SESI_HABIS' ? '&habis=1' : '');
      throw new Error(data.pesan || 'Silakan login.');
    }
    if (data.error === 'WAJIB_GANTI_PW' && !/ganti-password/.test(location.pathname)) {
      location.href = 'ganti-password.html';
      throw new Error(data.pesan);
    }
    if (!data.ok) {
      const err = new Error(data.pesan || 'Permintaan gagal.');
      err.kode = data.error;
      throw err;
    }
    return data;
  };

  /* ---------- bantuan format ---------- */
  const BULAN = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  ELP.tgl = function (s, denganJam) {
    if (!s) return '–';
    const m = /^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2}))?/.exec(s);
    if (!m) return s;
    let t = (+m[3]) + ' ' + BULAN[+m[2] - 1] + ' ' + m[1];
    if (denganJam !== false && m[4]) t += ', ' + m[4] + ':' + m[5];
    return t;
  };
  /** Angka format Indonesia: ELP.angka(1234.5, 2) -> "1.234,50". Kosong/null -> "–". */
  ELP.angka = function (n, desimal) {
    if (n === null || n === undefined || n === '' || isNaN(n)) return '–';
    const d = desimal === undefined ? 0 : desimal;
    return Number(n).toLocaleString('id-ID', { minimumFractionDigits: d, maximumFractionDigits: d });
  };
  /** Persen: ELP.persen(12.345) -> "12,3%". */
  ELP.persen = function (n, desimal) {
    const t = ELP.angka(n, desimal === undefined ? 1 : desimal);
    return t === '–' ? t : t + '%';
  };
  ELP.inisial = function (nama) {
    return String(nama || '?').trim().split(/\s+/).slice(0, 2).map(w => w[0]).join('').toUpperCase();
  };

  /* ---------- notifikasi ---------- */
  /**
   * ELP.toast('Data tersimpan.', 'ok' | 'bad')
   * Berhasil/info hilang sendiri (4 detik). Error tetap tampil sampai ditutup.
   */
  ELP.toast = function (pesan, jenis) {
    let w = document.querySelector('.toast-wadah');
    if (!w) { w = h('div', { class: 'toast-wadah', role: 'status', 'aria-live': 'polite' }); document.body.append(w); }
    const tutup = h('button', { class: 'x', type: 'button', 'aria-label': 'Tutup pemberitahuan' }, ELP.ikon(ELP.IKON.x, 16));
    const t = h('div', { class: 'toast ' + (jenis || ''), role: jenis === 'bad' ? 'alert' : null },
      ELP.ikon(jenis === 'bad' ? ELP.IKON.galat : jenis === 'ok' ? ELP.IKON.cek : ELP.IKON.info, 18),
      h('span', { class: 'teks', text: pesan }),
      tutup);
    tutup.addEventListener('click', () => t.remove());
    w.append(t);
    if (jenis !== 'bad') setTimeout(() => t.remove(), 4000);
    return t;
  };

  /* ---------- dialog ---------- */
  /** ELP.dialog({ judul, sub, isi, kaki, laci, kecil }) -> elemen <dialog> yang sudah terbuka. */
  ELP.dialog = function ({ judul, sub, isi, kaki, laci, kecil }) {
    const tutup = h('button', { class: 'tutup', type: 'button', 'aria-label': 'Tutup' }, ELP.ikon(ELP.IKON.x, 18));
    const idJudul = 'dlg-' + Math.random().toString(36).slice(2, 8);
    const d = h('dialog', { class: 'dlg' + (laci ? ' laci' : '') + (kecil ? ' kecil' : ''), 'aria-labelledby': idJudul },
      h('div', { class: 'dlg-kepala' },
        h('div', null, h('h2', { id: idJudul, text: judul }), sub ? h('div', { class: 'sub', text: sub }) : null),
        tutup),
      h('div', { class: 'dlg-isi' }, isi),
      kaki ? h('div', { class: 'dlg-kaki' }, kaki) : null
    );
    tutup.addEventListener('click', () => d.close());
    d.addEventListener('close', () => d.remove());
    document.body.append(d);
    d.showModal();
    return d;
  };

  /**
   * Konfirmasi sebelum aksi yang tidak bisa dibatalkan.
   * if (await ELP.konfirmasi({ judul: 'Reset password Rina?', pesan: '...', aksi: 'Reset password', bahaya: true })) { ... }
   */
  ELP.konfirmasi = function ({ judul, pesan, aksi, batal, bahaya }) {
    return new Promise(resolve => {
      let hasil = false;
      const ya = h('button', { class: 'btn ' + (bahaya ? 'bahaya penuh' : 'primer'), type: 'button' }, aksi || 'Lanjutkan');
      const tidak = h('button', { class: 'btn', type: 'button' }, batal || 'Batal');
      const d = ELP.dialog({ judul, isi: [].concat(pesan || []).map(p => typeof p === 'string' ? h('p', { text: p }) : p), kaki: [tidak, ya], kecil: true });
      ya.addEventListener('click', () => { hasil = true; d.close(); });
      tidak.addEventListener('click', () => d.close());
      d.addEventListener('close', () => resolve(hasil));
      setTimeout(() => tidak.focus(), 30);   // fokus awal di pilihan aman
    });
  };

  /**
   * Tandai tombol sedang memproses. Mengembalikan fungsi untuk memulihkan.
   * const selesai = ELP.sibuk(btn, 'Menyimpan…'); try { ... } finally { selesai(); }
   */
  ELP.sibuk = function (btn, teks) {
    const asli = Array.from(btn.childNodes);
    btn.disabled = true;
    btn.setAttribute('aria-busy', 'true');
    if (teks) btn.replaceChildren(teks);
    return function () {
      btn.disabled = false;
      btn.removeAttribute('aria-busy');
      if (teks) btn.replaceChildren(...asli);
    };
  };

  /** Kerangka memuat (pengganti teks "Memuat…"). besar = baris setinggi baris tabel. */
  ELP.kerangka = function (baris, besar) {
    return h('div', { class: 'kerangka' + (besar ? ' besar' : ''), 'aria-busy': 'true', 'aria-label': 'Memuat data' },
      Array.from({ length: baris || 4 }, () => h('span')));
  };

  /** Area kosong / error yang seragam. aksi = tombol opsional. */
  ELP.kosong = function (judul, teks, aksi, ikon) {
    return h('div', { class: 'kosong' }, ELP.ikon(ELP.IKON[ikon || 'info'], 28), h('b', { text: judul }), teks ? h('span', { text: teks }) : null, aksi || null);
  };
  ELP.gagalMuat = function (pesan, ulang) {
    const b = ulang ? h('button', { class: 'btn kecil', type: 'button' }, ELP.ikon(ELP.IKON.ulang, 16), 'Coba lagi') : null;
    if (b) b.addEventListener('click', ulang);
    return h('div', { class: 'pesan bad', role: 'alert' }, ELP.ikon(ELP.IKON.galat, 18), h('span', { text: pesan }), b);
  };

  /* ---------- galat per isian ---------- */
  /** Pasang pesan galat di bawah isian (aria-invalid + aria-describedby). */
  ELP.galat = function (input, pesan) {
    const wadah = input.closest('.field') || input.parentNode;
    let g = wadah.querySelector(':scope > .galat');
    if (!pesan) {
      input.removeAttribute('aria-invalid');
      if (g) { g.remove(); input.removeAttribute('aria-describedby'); }
      return;
    }
    if (!g) {
      g = h('span', { class: 'galat', id: 'g-' + Math.random().toString(36).slice(2, 8) });
      wadah.append(g);
    }
    g.replaceChildren(ELP.ikon(ELP.IKON.galat, 14), h('span', { text: pesan }));
    input.setAttribute('aria-invalid', 'true');
    input.setAttribute('aria-describedby', g.id);
  };
  /** Hapus semua galat di dalam satu form/dialog. */
  ELP.bersihkanGalat = function (akar) {
    akar.querySelectorAll('[aria-invalid="true"]').forEach(i => ELP.galat(i, null));
  };

  /** Tampilkan password sementara satu kali. */
  ELP.tampilPassword = function (username, pw) {
    const salin = h('button', { class: 'btn kecil', type: 'button' }, 'Salin');
    salin.addEventListener('click', async () => {
      try { await navigator.clipboard.writeText(pw); salin.textContent = 'Tersalin'; }
      catch (e) { salin.textContent = 'Salin manual'; }
    });
    const ok = h('button', { class: 'btn primer', type: 'button' }, 'Sudah dicatat');
    const d = ELP.dialog({
      judul: 'Password sementara',
      sub: 'Untuk ' + username + '. Hanya ditampilkan sekali.',
      isi: [
        h('div', { class: 'pw-box' }, h('span', { text: pw }), salin),
        h('div', { class: 'pesan info', text: 'Berikan langsung ke pengguna (jangan lewat grup chat). Saat login pertama, pengguna wajib menggantinya.' })
      ],
      kaki: ok
    });
    ok.addEventListener('click', () => d.close());
  };

  /* ---------- hak ---------- */
  ELP.boleh = function (menu, hak) {
    if (!me) return false;
    const m = me.menu.find(x => x.menu_kode === menu);
    return !!(m && m[hak || 'lihat'] === 1);
  };

  /* ---------- kerangka halaman ---------- */
  function itemMenu(kode, nama, url, aktif) {
    const isAktif = kode === aktif;
    return h('a', { class: 'nav-item' + (isAktif ? ' aktif' : ''), href: url, 'aria-current': isAktif ? 'page' : null },
      ELP.ikonMenu(kode), h('span', { class: 'label', text: nama }));
  }

  function bangunSamping(aktif) {
    const per = {};
    me.menu.forEach(m => { (per[m.grup] = per[m.grup] || []).push(m); });
    const belum = me.menu.filter(m => !m.tersedia).length;

    const nav = h('nav', { class: 'nav', 'aria-label': 'Menu utama' },
      h('div', { class: 'nav-grup' }, itemMenu('BERANDA', 'Beranda', 'index.html', aktif)),
      Object.keys(GRUP).filter(g => per[g]).map(g =>
        h('div', { class: 'nav-grup', role: 'group', 'aria-label': GRUP[g] },
          h('div', { class: 'nav-judul', 'aria-hidden': 'true', text: GRUP[g] }),
          per[g].map(m => m.tersedia
            ? itemMenu(m.menu_kode, m.menu_nama, m.url, aktif)
            : h('div', { class: 'nav-item belum', title: 'Halaman dibangun di modul ' + m.modul, 'aria-disabled': 'true' },
                ELP.ikonMenu(m.menu_kode), h('span', { class: 'label', text: m.menu_nama }), h('span', { class: 'modul', text: m.modul }))
          )
        )
      )
    );

    return [
      h('a', { class: 'brand', href: 'index.html' },
        h('span', { class: 'logo' }, (() => { const s = ELP.ikon(ELP.LOGO, 22); s.setAttribute('stroke', '#fff'); return s; })()),
        h('span', null, h('span', { class: 'eyebrow', text: 'ELP Project' }), h('span', { class: 'brand-name', text: 'Replanting Command Center' }))
      ),
      nav,
      belum ? h('div', { class: 'side-foot', text: belum + ' menu bertanda M0x masih dibangun di modul tersebut.' }) : null
    ];
  }

  function bangunAtas(opt) {
    const peranTeks = me.peran.map(p => p.nama).join(', ') || 'Tanpa peran';
    const kebunTeks = me.cakupan_kebun.semua ? 'Semua kebun' : me.cakupan_kebun.kebun.map(k => k.kode).join(', ');
    const app = document.getElementById('app');

    const burger = h('button', { class: 'btn burger', type: 'button', 'aria-label': 'Buka menu', 'aria-expanded': 'false', 'aria-controls': 'side' }, ELP.ikon(['M4 7h16', 'M4 12h16', 'M4 17h16']));
    function aturNav(buka) {
      app.classList.toggle('nav-buka', buka);
      burger.setAttribute('aria-expanded', String(buka));
    }
    burger.addEventListener('click', () => aturNav(!app.classList.contains('nav-buka')));
    app.addEventListener('click', e => { if (app.classList.contains('nav-buka') && !e.target.closest('.side') && !e.target.closest('.burger')) aturNav(false); });
    document.addEventListener('keydown', e => {
      if (e.key !== 'Escape') return;
      if (app.classList.contains('nav-buka')) aturNav(false);
      const akun = document.querySelector('.akun[open]');
      if (akun) { akun.open = false; akun.querySelector('summary').focus(); }
    });

    const keluar = h('button', { type: 'button', class: 'keluar' }, ELP.ikon(ELP.IKON.keluar, 18), 'Keluar');
    keluar.addEventListener('click', ELP.logout);
    const akun = h('details', { class: 'akun' },
      h('summary', { 'aria-label': 'Akun ' + me.user.nama_lengkap },
        h('span', { class: 'avatar', text: ELP.inisial(me.user.nama_lengkap) }),
        h('span', { class: 'akun-teks' }, h('span', { class: 'akun-nama', text: me.user.nama_lengkap }), h('span', { class: 'akun-peran', text: peranTeks })),
        ELP.ikon(ELP.IKON.bawah, 16)
      ),
      h('div', { class: 'akun-menu' },
        h('div', { class: 'info' }, h('b', { text: me.user.nama_lengkap }), me.user.username + ' · ' + peranTeks),
        h('a', { href: 'ganti-password.html' }, ELP.ikon(ELP.IKON.kunci, 18), 'Ganti password'),
        keluar
      )
    );
    document.addEventListener('click', e => { if (akun.open && !akun.contains(e.target)) akun.open = false; });

    return [
      h('div', { class: 'top-kiri' }, burger,
        h('div', null, h('div', { class: 'eyebrow', text: opt.eyebrow || 'Replanting Command Center' }), h('h1', { text: opt.judul || document.title }))
      ),
      h('div', { class: 'top-kanan' },
        h('span', { class: 'cakupan', title: 'Cakupan data Anda' }, ELP.ikon(ELP.IKON.kebun, 16), 'Kebun: ' + kebunTeks),
        akun
      )
    ];
  }

  /* ---------- peringatan sesi hampir habis ---------- */
  function jagaSesi() {
    const idle = ((me.sesi && me.sesi.idle_menit) || 60) * 60000;
    let tampil = false;
    setInterval(async () => {
      const sisa = idle - (Date.now() - terakhirAktif);
      if (sisa > 5 * 60000 || tampil) return;
      if (sisa <= 0) { location.href = 'login.html?habis=1'; return; }
      tampil = true;
      const lanjut = await ELP.konfirmasi({
        judul: 'Sesi hampir berakhir',
        pesan: 'Tidak ada aktivitas hampir ' + Math.round(idle / 60000) + ' menit. Sesi berakhir dalam ' + Math.ceil(sisa / 60000) + ' menit dan Anda perlu login lagi.',
        aksi: 'Tetap masuk', batal: 'Keluar sekarang'
      });
      tampil = false;
      if (lanjut) { try { await ELP.api('me.php'); } catch (e) { /* diarahkan ke login */ } }
      else ELP.logout();
    }, 30000);
  }

  ELP.logout = async function () {
    try { await ELP.api('logout.php', { body: {}, tanpaAlih: true }); } catch (e) { /* tetap keluar */ }
    location.href = 'login.html';
  };

  /**
   * Siapkan halaman. opt.menu = kode menu yang wajib dimiliki (hak lihat).
   * Mengembalikan data me, atau null bila tidak berhak (halaman diganti pesan).
   */
  ELP.boot = async function (opt) {
    opt = opt || {};
    try {
      me = await ELP.api('me.php');
    } catch (e) {
      const k = document.getElementById('konten');
      const p = ELP.gagalMuat(e.message, () => location.reload());
      if (k) k.replaceChildren(p); else document.body.prepend(p);
      return null;
    }
    if (me.user.wajib_ganti_pw) { location.href = 'ganti-password.html'; return null; }
    csrf = me.csrf;
    ELP.me = me;

    document.getElementById('side').replaceChildren(...bangunSamping(opt.menu || 'BERANDA'));
    document.getElementById('top').replaceChildren(...bangunAtas(opt));
    document.body.classList.add('siap');
    jagaSesi();

    if (opt.menu && !ELP.boleh(opt.menu, 'lihat')) {
      document.getElementById('konten').replaceChildren(
        h('div', { class: 'kartu terlarang' },
          ELP.ikon(ELP.IKON.kunci, 32),
          h('span', { class: 'pill bad' }, h('span', { class: 'dot' }), 'Akses ditolak'),
          h('h2', { text: 'Menu ini tidak termasuk hak peran Anda' }),
          h('p', { class: 'sub', text: 'Bila Anda memerlukannya, minta admin menambahkan hak di menu Pengguna & hak akses.' }),
          h('a', { class: 'btn', href: 'index.html' }, 'Kembali ke beranda')
        )
      );
      return null;
    }
    return me;
  };

  /** Hanya untuk login.html & ganti-password.html: ambil token tanpa membangun kerangka. */
  ELP.setCsrf = function (t) { csrf = t; };
})();
