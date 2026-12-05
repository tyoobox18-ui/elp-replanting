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

  /* ---------- API ---------- */
  ELP.api = async function (path, opt) {
    opt = opt || {};
    const o = { method: opt.method || (opt.body !== undefined ? 'POST' : 'GET'), credentials: 'same-origin', headers: { Accept: 'application/json' } };
    if (opt.body !== undefined) {
      o.headers['Content-Type'] = 'application/json';
      o.body = JSON.stringify(opt.body);
    }
    if (o.method !== 'GET') o.headers['X-CSRF-Token'] = csrf;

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
  ELP.toast = function (pesan, jenis) {
    let w = document.querySelector('.toast-wadah');
    if (!w) { w = h('div', { class: 'toast-wadah', role: 'status', 'aria-live': 'polite' }); document.body.append(w); }
    const t = h('div', { class: 'toast ' + (jenis || '') , text: pesan });
    w.append(t);
    setTimeout(() => t.remove(), jenis === 'bad' ? 6000 : 3500);
  };

  /* ---------- dialog ---------- */
  ELP.dialog = function ({ judul, sub, isi, kaki, laci }) {
    const tutup = h('button', { class: 'tutup', type: 'button', 'aria-label': 'Tutup' }, '×');
    const d = h('dialog', { class: 'dlg' + (laci ? ' laci' : '') },
      h('div', { class: 'dlg-kepala' },
        h('div', null, h('h2', { text: judul }), sub ? h('div', { class: 'sub', text: sub }) : null),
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
  function bangunSamping(aktif) {
    const per = {};
    me.menu.forEach(m => { (per[m.grup] = per[m.grup] || []).push(m); });

    const nav = h('nav', { class: 'nav', 'aria-label': 'Menu utama' },
      h('div', { class: 'nav-grup' },
        h('a', { class: 'nav-item' + (aktif === 'BERANDA' ? ' aktif' : ''), href: 'index.html', 'aria-current': aktif === 'BERANDA' ? 'page' : null }, 'Beranda')
      ),
      Object.keys(GRUP).filter(g => per[g]).map(g =>
        h('div', { class: 'nav-grup' },
          h('div', { class: 'nav-judul', text: GRUP[g] }),
          per[g].map(m => m.tersedia
            ? h('a', { class: 'nav-item' + (m.menu_kode === aktif ? ' aktif' : ''), href: m.url, 'aria-current': m.menu_kode === aktif ? 'page' : null }, m.menu_nama)
            : h('div', { class: 'nav-item belum', title: 'Halaman dibangun di modul ' + m.modul },
                h('span', { text: m.menu_nama }), h('span', { class: 'modul', text: m.modul }))
          )
        )
      )
    );

    return [
      h('a', { class: 'brand', href: 'index.html' },
        h('span', { class: 'logo' }, (() => { const s = ELP.ikon(ELP.LOGO, 22); s.setAttribute('stroke', '#fff'); return s; })()),
        h('span', null, h('span', { class: 'eyebrow', text: 'ELP Project' }), h('span', { class: 'brand-name', style: 'display:block', text: 'Replanting Command Center' }))
      ),
      nav,
      h('div', { class: 'side-foot', text: 'Menu bertanda M0x sedang dibangun di modul tersebut.' })
    ];
  }

  function bangunAtas(opt) {
    const peranTeks = me.peran.map(p => p.nama).join(', ') || 'Tanpa peran';
    const kebunTeks = me.cakupan_kebun.semua ? 'Semua kebun' : me.cakupan_kebun.kebun.map(k => k.kode).join(', ');

    const burger = h('button', { class: 'btn burger', type: 'button', 'aria-label': 'Buka menu' }, ELP.ikon(['M4 7h16', 'M4 12h16', 'M4 17h16']));
    burger.addEventListener('click', () => document.getElementById('app').classList.toggle('nav-buka'));

    const keluar = h('button', { type: 'button' }, 'Keluar');
    keluar.addEventListener('click', ELP.logout);

    return [
      h('div', { class: 'top-kiri' }, burger,
        h('div', null, h('div', { class: 'eyebrow', text: opt.eyebrow || 'Replanting Command Center' }), h('h1', { text: opt.judul || document.title }))
      ),
      h('div', { class: 'top-kanan' },
        h('span', { class: 'pill', title: 'Cakupan data Anda' }, 'Kebun: ' + kebunTeks),
        h('details', { class: 'akun' },
          h('summary', null,
            h('span', { class: 'avatar', text: ELP.inisial(me.user.nama_lengkap) }),
            h('span', { class: 'akun-teks' }, h('span', { class: 'akun-nama', style: 'display:block', text: me.user.nama_lengkap }), h('span', { class: 'akun-peran', text: peranTeks }))
          ),
          h('div', { class: 'akun-menu' },
            h('div', { class: 'info' }, h('b', { text: me.user.nama_lengkap }), me.user.username + ' · ' + peranTeks),
            h('a', { href: 'ganti-password.html' }, 'Ganti password'),
            keluar
          )
        )
      )
    ];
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
      document.body.prepend(h('div', { class: 'pesan bad', style: 'margin:16px', text: e.message }));
      return null;
    }
    if (me.user.wajib_ganti_pw) { location.href = 'ganti-password.html'; return null; }
    csrf = me.csrf;
    ELP.me = me;

    document.getElementById('side').replaceChildren(...bangunSamping(opt.menu || 'BERANDA'));
    document.getElementById('top').replaceChildren(...bangunAtas(opt));
    document.body.classList.add('siap');

    if (opt.menu && !ELP.boleh(opt.menu, 'lihat')) {
      document.getElementById('konten').replaceChildren(
        h('div', { class: 'kartu terlarang' },
          h('span', { class: 'pill bad' }, 'Akses ditolak'),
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
