// Admin: Pengguna & hak akses (M02, tampilan diperbarui)
// Bagian: statistik · daftar peran + matriks akses (bisa diubah) · daftar pengguna (tambah/ubah/reset).
(async function () {
  'use strict';
  const h = ELP.h;
  const I = ELP.IKON;
  const me = await ELP.boot({ menu: 'ADM_USER', judul: 'Pengguna & hak akses', eyebrow: 'Admin · Keamanan' });
  if (!me) return;

  const konten = document.getElementById('konten');
  let D = null;                 // data dari api/admin-user.php
  let peranPilih = 'ADMIN';     // peran yang matriksnya tampil
  let cari = '';
  let filterPeran = '';

  async function muat() {
    if (!D) konten.replaceChildren(ELP.kerangka(6, true));
    try {
      D = await ELP.api('admin-user.php');
      if (!D.peran.some(p => p.kode === peranPilih)) peranPilih = D.peran[0] ? D.peran[0].kode : '';
      render();
    } catch (e) {
      konten.replaceChildren(ELP.gagalMuat(e.message, muat));
    }
  }

  const namaPeran = kode => (D.peran.find(p => p.kode === kode) || { nama: kode }).nama;
  const namaKebun = id => (D.kebun.find(k => k.id === id) || { kode: '#' + id }).kode;

  function tombol(teks, fn, cls, ikon) {
    const b = h('button', { class: cls || 'btn kecil', type: 'button' }, ikon ? ELP.ikon(ikon, 16) : null, teks);
    b.addEventListener('click', fn);
    return b;
  }

  function kotakStat(label, nilai, ikon, perhatian, ket) {
    return h('div', { class: 'stat' + (perhatian ? ' perhatian' : '') },
      h('div', { class: 'stat-k' }, ELP.ikon(ikon, 16), label),
      h('div', { class: 'stat-v num', text: nilai }),
      ket ? h('div', { class: 'sub', text: ket }) : null);
  }

  /* ================= render utama ================= */
  function render() {
    const s = D.statistik;
    konten.replaceChildren(
      h('section', { class: 'halaman-kepala' },
        h('p', { text: 'Peran menentukan menu yang terlihat dan aksi yang boleh dilakukan. Cakupan kebun membatasi data yang terlihat. Semua perubahan tercatat di log aktivitas.' }),
        h('div', { class: 'aksi-kepala' },
          ELP.boleh('ADM_LOG') ? h('a', { class: 'btn', href: 'admin-log.html' }, ELP.ikon(I.log, 16), 'Log aktivitas') : null,
          D.boleh.input ? tombol('Tambah pengguna', () => formUser(null), 'btn primer', I.tambah) : null
        )
      ),
      h('section', { class: 'stats' },
        kotakStat('Pengguna aktif', s.aktif, I.pengguna),
        kotakStat('Peran', s.peran, I.perisai),
        kotakStat('Belum ganti password awal', s.belum_ganti_pw, I.kunci, s.belum_ganti_pw > 0, s.belum_ganti_pw > 0 ? 'Ingatkan untuk login dan mengganti' : null),
        kotakStat('Login gagal 24 jam', s.gagal_24jam, I.alert, s.gagal_24jam > 0, s.gagal_24jam > 0 ? 'Periksa di log aktivitas' : null)
      ),
      h('section', { class: 'dua-kolom' },
        h('div', { class: 'kartu kol-peran' },
          h('div', { class: 'kartu-head', style: 'margin-bottom:4px' },
            h('h2', { id: 'judul-peran', text: 'Peran' }), h('span', { class: 'sub', style: 'margin:0', text: 'pilih untuk lihat akses' })),
          h('div', { class: 'peran-list-v', role: 'group', 'aria-labelledby': 'judul-peran' },
            D.peran.map(p => {
              const b = h('button', { class: 'peran-btn', type: 'button', 'aria-pressed': String(p.kode === peranPilih) },
                h('span', { class: 'baris' }, h('span', { class: 'nm', text: p.nama }),
                  h('span', { class: 'jml num', title: p.jumlah_user + ' pengguna aktif', 'aria-label': p.jumlah_user + ' pengguna aktif', text: p.jumlah_user })),
                h('span', { class: 'ds', text: p.deskripsi || '' })
              );
              b.addEventListener('click', () => { peranPilih = p.kode; render(); document.querySelector('.peran-btn[aria-pressed="true"]').focus(); });
              return b;
            }))
        ),
        h('div', { class: 'kartu kol-matriks' }, renderMatriks())
      ),
      h('section', { class: 'kartu' }, renderUsers())
    );
  }

  /* ================= matriks akses ================= */
  function renderMatriks() {
    const hakPeran = D.matriks[peranPilih] || {};
    const bisaUbah = D.boleh.ubah;
    const per = {};
    D.menu.forEach(m => { (per[m.grup] = per[m.grup] || []).push(m); });
    const jumlah = Object.keys(hakPeran).length;

    const body = [];
    Object.keys(ELP.GRUP).filter(g => per[g]).forEach(g => {
      body.push(h('tr', { class: 'grup' }, h('td', { colspan: '6', text: ELP.GRUP[g] })));
      per[g].forEach(m => {
        const hak = hakPeran[m.kode] || '';
        body.push(h('tr', { class: hak ? '' : 'tanpa-akses' },
          h('th', { scope: 'row' },
            h('span', { class: 'menu-baris' }, ELP.ikonMenu(m.kode, 16), h('span', { class: 'menu-nm', text: m.nama }), h('span', { class: 'menu-md', text: m.modul }))),
          ELP.HAK.map(([huruf, , nama]) => {
            if (!m.hak_tersedia.includes(huruf)) {
              return h('td', { class: 'hk' }, h('span', { class: 'na', title: 'Tidak berlaku untuk menu ini' }, h('span', { 'aria-hidden': 'true' }, '–'), h('span', { class: 'sr', text: nama + ' tidak berlaku' })));
            }
            const on = hak.includes(huruf);
            const kunci = peranPilih === 'ADMIN' && m.kode === 'ADM_USER' && (huruf === 'L' || huruf === 'U');
            const b = h('button', {
              class: 'sel', type: 'button', role: 'switch', 'aria-checked': String(on),
              'aria-label': nama + ' · ' + m.nama + ' · ' + namaPeran(peranPilih),
              title: kunci ? 'Dikunci: ADMIN harus tetap bisa mengelola pengguna' : nama + (on ? ': diizinkan' : ': tidak'),
              disabled: !bisaUbah || kunci
            }, on ? ELP.ikon(I.cek, 16) : null, kunci ? h('span', { class: 'gembok' }, ELP.ikon(I.kunci, 10)) : null);
            b.addEventListener('click', () => ubahSel(b, m, hak, huruf));
            return h('td', { class: 'hk' }, b);
          })
        ));
      });
    });

    return [
      h('div', { class: 'kartu-head' },
        h('div', null,
          h('h2', { text: 'Matriks akses · ' + namaPeran(peranPilih) }),
          h('div', { class: 'sub' }, h('b', { class: 'num', text: jumlah + ' dari ' + D.menu.length }), ' menu terlihat oleh peran ini' + (bisaUbah ? '. Klik kotak untuk mengubah, tersimpan langsung.' : '.'))
        ),
        h('div', { class: 'legenda' },
          h('span', null, h('span', { class: 'kotak on' }), 'Diizinkan'),
          h('span', null, h('span', { class: 'kotak off' }), 'Tidak'),
          h('span', null, h('span', { class: 'na' }, '–'), 'Tidak berlaku')
        )
      ),
      h('div', { class: 'tabel-wrap' },
        h('table', { class: 'tabel matriks', style: 'min-width:640px' },
          h('thead', null, h('tr', null, h('th', { scope: 'col', text: 'Menu / modul' }), ELP.HAK.map(([, , nama]) => h('th', { scope: 'col', class: 'hk', text: nama })))),
          h('tbody', null, body)
        )
      ),
      h('p', { class: 'sub catatan' }, ELP.ikon(I.info, 14), 'Lihat wajib aktif sebelum hak lain. Mematikan Lihat mencabut semua hak di menu itu. Setujui = memberi persetujuan data atau perubahan rumus.')
    ];
  }

  async function ubahSel(btn, menu, hakLama, huruf) {
    let set = new Set(hakLama.split('').filter(Boolean));
    if (set.has(huruf)) {
      if (huruf === 'L' && set.size > 1) {
        const ok = await ELP.konfirmasi({
          judul: 'Cabut semua akses ke ' + menu.nama + '?',
          pesan: 'Peran ' + namaPeran(peranPilih) + ' akan kehilangan semua hak (' + hakLama + ') di menu ini dan menunya hilang dari tampilan mereka.',
          aksi: 'Cabut akses', bahaya: true
        });
        if (!ok) return;
      }
      set.delete(huruf);
      if (huruf === 'L') set = new Set();            // tanpa Lihat = tanpa akses
    } else {
      set.add(huruf);
      set.add('L');                                  // hak apa pun butuh Lihat
    }
    const hakBaru = 'LIUSE'.split('').filter(x => set.has(x)).join('');
    btn.classList.add('sibuk');
    btn.disabled = true;
    btn.setAttribute('aria-busy', 'true');
    try {
      await ELP.api('admin-user.php', { body: { aksi: 'simpan_akses', peran: peranPilih, menu: menu.kode, hak: hakBaru } });
      D.matriks[peranPilih] = D.matriks[peranPilih] || {};
      if (hakBaru) D.matriks[peranPilih][menu.kode] = hakBaru; else delete D.matriks[peranPilih][menu.kode];
      ELP.toast(namaPeran(peranPilih) + ' · ' + menu.nama + ': ' + (hakBaru || 'tanpa akses'), 'ok');
      const label = btn.getAttribute('aria-label');
      render();
      const lagi = document.querySelector('.sel[aria-label="' + CSS.escape(label) + '"]');
      if (lagi) lagi.focus();
    } catch (e) {
      ELP.toast(e.message, 'bad');
      btn.classList.remove('sibuk');
      btn.removeAttribute('aria-busy');
      btn.disabled = false;
    }
  }

  /* ================= daftar pengguna ================= */
  function statusUser(u) {
    if (!u.aktif) return h('span', { class: 'pill' }, h('span', { class: 'dot' }), 'Nonaktif');
    if (u.terkunci) return h('span', { class: 'pill bad' }, h('span', { class: 'dot' }), 'Terkunci');
    if (u.wajib_ganti_pw) return h('span', { class: 'pill warn' }, h('span', { class: 'dot' }), 'Belum ganti password');
    return h('span', { class: 'pill ok' }, h('span', { class: 'dot' }), 'Aktif');
  }

  function cocok(u) {
    const q = cari.toLowerCase();
    return (!filterPeran || u.peran.includes(filterPeran)) &&
      (!q || [u.nama_lengkap, u.username, u.email || '', u.kebun.map(namaKebun).join(' ')].join(' ').toLowerCase().includes(q));
  }

  function renderUsers() {
    const inputCari = h('input', { class: 'input', type: 'search', placeholder: 'Nama, username, email, kebun', value: cari, 'aria-label': 'Cari pengguna' });
    const pilih = h('select', { class: 'input', 'aria-label': 'Saring peran' },
      h('option', { value: '' }, 'Semua peran'),
      D.peran.map(p => h('option', { value: p.kode, selected: p.kode === filterPeran }, p.nama)));
    const info = h('div', { class: 'sub', 'aria-live': 'polite' });
    const wadah = h('div', { class: 'tabel-wrap' });

    function gantiTabel() {
      const rows = D.users.filter(cocok);
      info.textContent = (rows.length === D.users.length ? D.users.length + ' akun' : rows.length + ' dari ' + D.users.length + ' akun') +
        '. Akun tidak dihapus, cukup dinonaktifkan agar jejak log tetap utuh.';
      if (rows.length) { wadah.replaceChildren(tabelUsers(rows)); return; }
      const hapus = tombol('Hapus saringan', () => { cari = ''; filterPeran = ''; inputCari.value = ''; pilih.value = ''; gantiTabel(); inputCari.focus(); });
      wadah.replaceChildren(ELP.kosong('Tidak ada pengguna yang cocok', 'Coba kata kunci lain atau hapus saringan peran.', hapus, 'cari'));
    }
    let tunda;
    inputCari.addEventListener('input', () => { clearTimeout(tunda); tunda = setTimeout(() => { cari = inputCari.value; gantiTabel(); }, 150); });
    pilih.addEventListener('change', () => { filterPeran = pilih.value; gantiTabel(); });
    gantiTabel();

    return [
      h('div', { class: 'kartu-head' },
        h('div', null, h('h2', { text: 'Daftar pengguna' }), info),
        h('div', { class: 'filter' }, h('span', { class: 'cari-wrap' }, ELP.ikon(I.cari, 16), inputCari), pilih)
      ),
      wadah
    ];
  }

  function tabelUsers(rows) {
    return h('table', { class: 'tabel hp-kartu', style: 'min-width:820px' },
      h('thead', null, h('tr', null,
        ['Pengguna', 'Peran', 'Cakupan', 'Login terakhir', 'Status'].map(t => h('th', { scope: 'col', text: t })),
        h('th', { scope: 'col' }, h('span', { class: 'sr', text: 'Aksi' })))),
      h('tbody', null, rows.map(u => h('tr', { class: u.aktif ? '' : 'redup' },
        h('td', null, h('div', { class: 'u-sel' },
          h('span', { class: 'avatar', 'aria-hidden': 'true', text: ELP.inisial(u.nama_lengkap) }),
          h('span', null, h('b', { text: u.nama_lengkap + (u.id === D.saya ? ' (Anda)' : '') }), h('small', { text: u.username + (u.email ? ' · ' + u.email : '') }))
        )),
        h('td', { 'data-label': 'Peran' }, h('div', { class: 'chip-list' }, u.peran.length
          ? u.peran.map(k => h('span', { class: 'chip' + (k === 'ADMIN' ? ' admin' : ''), title: namaPeran(k), text: k }))
          : h('span', { class: 'pill bad', text: 'Tanpa peran' }))),
        h('td', { 'data-label': 'Cakupan', text: u.kebun.length ? u.kebun.map(namaKebun).join(', ') : 'Semua kebun' }),
        h('td', { 'data-label': 'Login terakhir', class: 'num', text: ELP.tgl(u.last_login_at) }),
        h('td', { 'data-label': 'Status' }, statusUser(u)),
        h('td', null, h('div', { class: 'aksi-baris' },
          D.boleh.ubah ? tombol('Ubah', () => formUser(u)) : null,
          D.boleh.ubah && u.terkunci ? tombol('Buka kunci', e => bukaKunci(u, e.currentTarget)) : null,
          D.boleh.ubah && u.id !== D.saya ? tombol('Reset password', () => resetPw(u), 'btn kecil bahaya') : null
        ))
      )))
    );
  }

  /* ================= form tambah / ubah ================= */
  function formUser(u) {
    const baru = !u;
    const v = u || { username: '', nama_lengkap: '', email: '', aktif: true, peran: [], kebun: [] };
    const pesan = h('div', { class: 'pesan bad', role: 'alert', hidden: true });

    const fUser = h('input', { class: 'input mono', id: 'f-user', value: v.username, readonly: !baru, autocomplete: 'off', spellcheck: 'false', placeholder: 'contoh: rina.sitompul', 'aria-required': 'true' });
    const fNama = h('input', { class: 'input', id: 'f-nama', value: v.nama_lengkap, autocomplete: 'off', 'aria-required': 'true' });
    const fEmail = h('input', { class: 'input', id: 'f-email', type: 'email', inputmode: 'email', value: v.email || '', autocomplete: 'off', placeholder: 'nama@perusahaan.co.id' });
    const fAktif = h('input', { type: 'checkbox', checked: v.aktif });

    const cekPeran = D.peran.map(p => {
      const c = h('input', { type: 'checkbox', value: p.kode, checked: v.peran.includes(p.kode) });
      return { c, el: h('label', { class: 'cek' }, c, h('span', null, h('b', { text: p.nama }), h('small', { text: p.deskripsi || '' }))) };
    });
    const grupPeran = h('div', { class: 'daftar-cek', id: 'f-peran', tabindex: '-1' }, cekPeran.map(x => x.el));

    const semua = v.kebun.length === 0;
    const rSemua = h('input', { type: 'radio', name: 'cakupan', value: 'semua', checked: semua });
    const rPilih = h('input', { type: 'radio', name: 'cakupan', value: 'pilih', checked: !semua });
    const cekKebun = D.kebun.map(k => {
      const c = h('input', { type: 'checkbox', value: String(k.id), checked: v.kebun.includes(k.id) });
      return { c, el: h('label', { class: 'cek' }, c, h('span', null, h('b', { text: k.kode }), h('small', { text: k.nama }))) };
    });
    const daftarKebun = h('div', { class: 'daftar-cek', id: 'f-kebun', tabindex: '-1', hidden: semua }, cekKebun.map(x => x.el));
    [rSemua, rPilih].forEach(r => r.addEventListener('change', () => { daftarKebun.hidden = rSemua.checked; ELP.galat(daftarKebun, null); }));

    // validasi per isian (dipanggil saat keluar dari isian dan saat Simpan)
    const CEK = {
      user: () => !baru || /^[a-z0-9._]{3,50}$/.test(fUser.value.trim().toLowerCase()) ? null : '3–50 karakter: huruf kecil, angka, titik, atau garis bawah. Contoh: rina.sitompul',
      nama: () => { const n = fNama.value.trim().length; return n >= 3 && n <= 100 ? null : 'Isi nama lengkap, minimal 3 huruf.'; },
      email: () => !fEmail.value.trim() || fEmail.checkValidity() ? null : 'Format email belum benar, contoh: nama@perusahaan.co.id',
      peran: () => cekPeran.some(x => x.c.checked) ? null : 'Pilih minimal satu peran.',
      kebun: () => rSemua.checked || cekKebun.some(x => x.c.checked) ? null : 'Pilih minimal satu kebun, atau pilih "Semua kebun".'
    };
    const ISIAN = { user: fUser, nama: fNama, email: fEmail, peran: grupPeran, kebun: daftarKebun };
    [['user', fUser], ['nama', fNama], ['email', fEmail]].forEach(([k, el]) => {
      el.addEventListener('blur', () => { if (el.value) ELP.galat(el, CEK[k]()); });
      el.addEventListener('input', () => ELP.galat(el, null));
    });
    cekPeran.forEach(x => x.c.addEventListener('change', () => ELP.galat(grupPeran, null)));
    cekKebun.forEach(x => x.c.addEventListener('change', () => ELP.galat(daftarKebun, null)));

    const simpan = h('button', { class: 'btn primer', type: 'button' }, baru ? 'Buat pengguna' : 'Simpan perubahan');
    const batal = h('button', { class: 'btn', type: 'button' }, 'Batal');
    const wajib = () => h('span', { class: 'wajib', 'aria-hidden': 'true' }, '*');

    const d = ELP.dialog({
      laci: true,
      judul: baru ? 'Tambah pengguna' : 'Ubah pengguna',
      sub: baru ? 'Password sementara dibuat otomatis dan tampil sekali setelah disimpan.' : v.username,
      isi: [
        pesan,
        h('div', { class: 'form-grid' },
          h('div', { class: 'field penuh' }, h('label', { class: 'field-label', for: 'f-user' }, 'Username', baru ? wajib() : null), fUser,
            h('span', { class: 'bantuan', text: baru ? 'Huruf kecil, angka, titik, garis bawah. Tidak bisa diubah setelah dibuat.' : 'Username tidak bisa diubah.' })),
          h('div', { class: 'field penuh' }, h('label', { class: 'field-label', for: 'f-nama' }, 'Nama lengkap', wajib()), fNama),
          h('div', { class: 'field penuh' }, h('label', { class: 'field-label', for: 'f-email' }, 'Email (opsional)'), fEmail)
        ),
        h('fieldset', { class: 'field kelompok' }, h('legend', { class: 'field-label' }, 'Peran ', wajib(), h('span', { class: 'bantuan', text: ' boleh lebih dari satu; hak digabung' })), grupPeran),
        h('fieldset', { class: 'field kelompok' }, h('legend', { class: 'field-label', text: 'Cakupan kebun' }),
          h('div', { class: 'pilih-cakupan' },
            h('label', { class: 'cek' }, rSemua, h('span', null, h('b', { text: 'Semua kebun' }))),
            h('label', { class: 'cek' }, rPilih, h('span', null, h('b', { text: 'Kebun tertentu' })))),
          daftarKebun),
        h('label', { class: 'saklar' }, fAktif, h('span', null, h('b', { text: 'Akun aktif' }), h('small', { text: 'Bisa login. Matikan untuk menutup akses tanpa menghapus jejak.' })))
      ],
      kaki: [batal, simpan]
    });
    batal.addEventListener('click', () => d.close());
    setTimeout(() => (baru ? fUser : fNama).focus(), 50);

    simpan.addEventListener('click', async () => {
      pesan.hidden = true;
      // validasi semua, fokus ke isian pertama yang salah
      let pertama = null;
      Object.keys(CEK).forEach(k => {
        const salah = CEK[k]();
        ELP.galat(ISIAN[k], salah);
        if (salah && !pertama) pertama = ISIAN[k];
      });
      if (pertama) { pertama.focus(); return; }

      if (!baru && v.aktif && !fAktif.checked) {
        const ok = await ELP.konfirmasi({
          judul: 'Nonaktifkan ' + v.nama_lengkap + '?',
          pesan: 'Pengguna ini langsung tidak bisa login. Data dan jejak lognya tetap tersimpan, dan akun bisa diaktifkan lagi kapan saja.',
          aksi: 'Nonaktifkan', bahaya: true
        });
        if (!ok) return;
      }

      const body = {
        aksi: 'simpan_user',
        id: baru ? 0 : u.id,
        username: fUser.value.trim().toLowerCase(),
        nama_lengkap: fNama.value.trim(),
        email: fEmail.value.trim(),
        aktif: fAktif.checked,
        peran: cekPeran.filter(x => x.c.checked).map(x => x.c.value),
        kebun: rSemua.checked ? [] : cekKebun.filter(x => x.c.checked).map(x => +x.c.value)
      };
      const selesai = ELP.sibuk(simpan, 'Menyimpan…');
      try {
        const r = await ELP.api('admin-user.php', { body });
        d.close();
        ELP.toast(r.pesan, 'ok');
        if (r.pw_sementara) ELP.tampilPassword(body.username, r.pw_sementara);
        muat();
      } catch (e) {
        selesai();
        // pesan server tentang username/email ditaruh di isiannya
        if (/username|duplikat/i.test(e.message) && baru) { ELP.galat(fUser, e.message); fUser.focus(); }
        else if (/email/i.test(e.message)) { ELP.galat(fEmail, e.message); fEmail.focus(); }
        else { pesan.replaceChildren(ELP.ikon(I.galat, 18), h('span', { text: e.message })); pesan.hidden = false; pesan.scrollIntoView({ block: 'nearest' }); }
      }
    });
  }

  /* ================= aksi lain ================= */
  async function resetPw(u) {
    const ok = await ELP.konfirmasi({
      judul: 'Reset password ' + u.nama_lengkap + '?',
      pesan: ['Password lama (' + u.username + ') langsung tidak berlaku.', 'Sistem membuat password sementara yang tampil sekali. Pengguna wajib menggantinya saat login.'],
      aksi: 'Reset password', bahaya: true
    });
    if (!ok) return;
    try {
      const r = await ELP.api('admin-user.php', { body: { aksi: 'reset_pw', id: u.id } });
      ELP.tampilPassword(u.username, r.pw_sementara);
      muat();
    } catch (e) { ELP.toast(e.message, 'bad'); }
  }

  async function bukaKunci(u, btn) {
    const selesai = ELP.sibuk(btn, 'Membuka…');
    try {
      const r = await ELP.api('admin-user.php', { body: { aksi: 'buka_kunci', id: u.id } });
      ELP.toast(r.pesan + ' ' + u.username + ' bisa login lagi.', 'ok');
      muat();
    } catch (e) { selesai(); ELP.toast(e.message, 'bad'); }
  }

  muat();
})();
