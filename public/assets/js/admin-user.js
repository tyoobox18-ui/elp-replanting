// Admin: Pengguna & hak akses (M02)
// Bagian: statistik · daftar peran + matriks akses (bisa diubah) · daftar pengguna (tambah/ubah/reset).
(async function () {
  'use strict';
  const h = ELP.h;
  const me = await ELP.boot({ menu: 'ADM_USER', judul: 'Pengguna & hak akses', eyebrow: 'Admin · Keamanan' });
  if (!me) return;

  const konten = document.getElementById('konten');
  let D = null;                 // data dari api/admin-user.php
  let peranPilih = 'ADMIN';     // peran yang matriksnya tampil
  let cari = '';
  let filterPeran = '';

  async function muat() {
    try {
      D = await ELP.api('admin-user.php');
      if (!D.peran.some(p => p.kode === peranPilih)) peranPilih = D.peran[0] ? D.peran[0].kode : '';
      render();
    } catch (e) {
      konten.replaceChildren(h('div', { class: 'pesan bad', text: e.message }));
    }
  }

  const namaPeran = kode => (D.peran.find(p => p.kode === kode) || { nama: kode }).nama;
  const namaKebun = id => (D.kebun.find(k => k.id === id) || { kode: '#' + id }).kode;

  /* ================= render utama ================= */
  function render() {
    const s = D.statistik;
    konten.replaceChildren(
      h('section', { class: 'halaman-kepala' },
        h('p', { text: 'Peran menentukan menu yang terlihat dan aksi yang boleh dilakukan. Cakupan kebun membatasi data yang terlihat. Semua perubahan tercatat di log aktivitas.' }),
        h('div', { class: 'aksi-kepala' },
          ELP.boleh('ADM_LOG') ? h('a', { class: 'btn', href: 'admin-log.html' }, 'Log aktivitas') : null,
          D.boleh.input ? tombol('+ Tambah pengguna', () => formUser(null), 'btn primer') : null
        )
      ),
      h('section', { class: 'stats' },
        [['Pengguna aktif', s.aktif], ['Peran', s.peran], ['Belum ganti password awal', s.belum_ganti_pw], ['Login gagal 24 jam', s.gagal_24jam]]
          .map(([k, v]) => h('div', { class: 'stat' }, h('div', { class: 'stat-k', text: k }), h('div', { class: 'stat-v num', text: v })))
      ),
      h('section', { class: 'dua-kolom' },
        h('div', { class: 'kartu kol-peran' },
          h('div', { class: 'kartu-head', style: 'margin-bottom:4px' }, h('h2', { text: 'Peran' }), h('span', { class: 'sub', style: 'margin:0', text: 'pilih untuk lihat akses' })),
          D.peran.map(p => {
            const b = h('button', { class: 'peran-btn', type: 'button', 'aria-pressed': String(p.kode === peranPilih) },
              h('span', { class: 'baris' }, h('span', { class: 'nm', text: p.nama }), h('span', { class: 'jml num', title: 'User aktif', text: p.jumlah_user })),
              h('span', { class: 'ds', text: p.deskripsi || '' })
            );
            b.addEventListener('click', () => { peranPilih = p.kode; render(); });
            return b;
          })
        ),
        h('div', { class: 'kartu kol-matriks' }, renderMatriks())
      ),
      h('section', { class: 'kartu' }, renderUsers())
    );
  }

  function tombol(teks, fn, cls) {
    const b = h('button', { class: cls || 'btn kecil', type: 'button' }, teks);
    b.addEventListener('click', fn);
    return b;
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
        body.push(h('tr', null,
          h('td', null, h('span', { class: 'menu-nm', text: m.nama }), h('span', { class: 'menu-md', text: m.modul })),
          ELP.HAK.map(([huruf, , nama]) => {
            if (!m.hak_tersedia.includes(huruf)) {
              return h('td', { class: 'hk' }, h('span', { class: 'na', title: 'Tidak berlaku untuk menu ini', 'aria-label': 'tidak berlaku' }, '–'));
            }
            const on = hak.includes(huruf);
            const kunci = peranPilih === 'ADMIN' && m.kode === 'ADM_USER' && (huruf === 'L' || huruf === 'U');
            const b = h('button', {
              class: 'sel', type: 'button', role: 'switch', 'aria-checked': String(on),
              'aria-label': nama + ' · ' + m.nama + ' · ' + namaPeran(peranPilih),
              title: kunci ? 'Dikunci: ADMIN harus tetap bisa mengelola pengguna' : nama,
              disabled: !bisaUbah || kunci
            }, on ? ELP.ikon('M5 12.5l4.5 4.5L19 7.5', 16) : null);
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
          h('div', { class: 'sub' }, jumlah + ' dari ' + D.menu.length + ' menu terlihat oleh peran ini' + (bisaUbah ? '. Klik kotak untuk mengubah, tersimpan langsung.' : '.'))
        ),
        h('div', { class: 'legenda' },
          h('span', null, h('span', { class: 'kotak on' }), 'Diizinkan'),
          h('span', null, h('span', { class: 'kotak off' }), 'Tidak'),
          h('span', null, h('span', { class: 'na' }, '–'), 'Tidak berlaku')
        )
      ),
      h('div', { class: 'tabel-wrap' },
        h('table', { class: 'tabel matriks', style: 'min-width:640px' },
          h('thead', null, h('tr', null, h('th', { text: 'Menu / modul' }), ELP.HAK.map(([, , nama]) => h('th', { class: 'hk', text: nama })))),
          h('tbody', null, body)
        )
      ),
      h('p', { class: 'sub' }, 'Lihat wajib aktif sebelum hak lain. Mematikan Lihat mencabut semua hak di menu itu. Setujui = memberi persetujuan data atau perubahan rumus.')
    ];
  }

  async function ubahSel(btn, menu, hakLama, huruf) {
    let set = new Set(hakLama.split('').filter(Boolean));
    if (set.has(huruf)) {
      set.delete(huruf);
      if (huruf === 'L') set = new Set();            // tanpa Lihat = tanpa akses
    } else {
      set.add(huruf);
      set.add('L');                                  // hak apa pun butuh Lihat
    }
    const hakBaru = 'LIUSE'.split('').filter(x => set.has(x)).join('');
    btn.classList.add('sibuk');
    btn.disabled = true;
    try {
      await ELP.api('admin-user.php', { body: { aksi: 'simpan_akses', peran: peranPilih, menu: menu.kode, hak: hakBaru } });
      D.matriks[peranPilih] = D.matriks[peranPilih] || {};
      if (hakBaru) D.matriks[peranPilih][menu.kode] = hakBaru; else delete D.matriks[peranPilih][menu.kode];
      ELP.toast(namaPeran(peranPilih) + ' · ' + menu.nama + ': ' + (hakBaru || 'tanpa akses'), 'ok');
      render();
    } catch (e) {
      ELP.toast(e.message, 'bad');
      btn.classList.remove('sibuk');
      btn.disabled = false;
    }
  }

  /* ================= daftar pengguna ================= */
  function statusUser(u) {
    if (!u.aktif) return h('span', { class: 'pill' }, 'Nonaktif');
    if (u.terkunci) return h('span', { class: 'pill bad' }, 'Terkunci');
    if (u.wajib_ganti_pw) return h('span', { class: 'pill warn' }, 'Belum ganti password');
    return h('span', { class: 'pill ok' }, 'Aktif');
  }

  function renderUsers() {
    const q = cari.toLowerCase();
    const rows = D.users.filter(u =>
      (!filterPeran || u.peran.includes(filterPeran)) &&
      (!q || [u.nama_lengkap, u.username, u.email || '', u.kebun.map(namaKebun).join(' ')].join(' ').toLowerCase().includes(q))
    );

    const inputCari = h('input', { class: 'input', type: 'search', placeholder: 'nama, username, email, kebun', value: cari, 'aria-label': 'Cari pengguna' });
    inputCari.addEventListener('input', () => { cari = inputCari.value; gantiTabel(); });
    const pilih = h('select', { class: 'input', 'aria-label': 'Saring peran' },
      h('option', { value: '' }, 'Semua peran'),
      D.peran.map(p => h('option', { value: p.kode, selected: p.kode === filterPeran }, p.nama)));
    pilih.addEventListener('change', () => { filterPeran = pilih.value; gantiTabel(); });

    const wadah = h('div', { class: 'tabel-wrap' }, tabelUsers(rows));
    function gantiTabel() {
      const qq = cari.toLowerCase();
      wadah.replaceChildren(tabelUsers(D.users.filter(u =>
        (!filterPeran || u.peran.includes(filterPeran)) &&
        (!qq || [u.nama_lengkap, u.username, u.email || '', u.kebun.map(namaKebun).join(' ')].join(' ').toLowerCase().includes(qq)))));
    }

    return [
      h('div', { class: 'kartu-head' },
        h('div', null, h('h2', { text: 'Daftar pengguna' }), h('div', { class: 'sub', text: D.users.length + ' akun. Akun tidak dihapus, cukup dinonaktifkan agar jejak log tetap utuh.' })),
        h('div', { class: 'filter' }, inputCari, pilih)
      ),
      wadah
    ];
  }

  function tabelUsers(rows) {
    if (!rows.length) return h('div', { class: 'kosong', text: 'Tidak ada pengguna yang cocok.' });
    return h('table', { class: 'tabel', style: 'min-width:820px' },
      h('thead', null, h('tr', null,
        ['Pengguna', 'Peran', 'Cakupan', 'Login terakhir', 'Status'].map(t => h('th', { text: t })),
        h('th', null, h('span', { class: 'sr', text: 'Aksi' })))),
      h('tbody', null, rows.map(u => h('tr', null,
        h('td', null, h('div', { class: 'u-sel' },
          h('span', { class: 'avatar', text: ELP.inisial(u.nama_lengkap) }),
          h('span', null, h('b', { text: u.nama_lengkap + (u.id === D.saya ? ' (Anda)' : '') }), h('small', { text: u.username + (u.email ? ' · ' + u.email : '') }))
        )),
        h('td', null, h('div', { class: 'chip-list' }, u.peran.length
          ? u.peran.map(k => h('span', { class: 'chip' + (k === 'ADMIN' ? ' admin' : ''), title: namaPeran(k), text: k }))
          : h('span', { class: 'pill bad', text: 'Tanpa peran' }))),
        h('td', { text: u.kebun.length ? u.kebun.map(namaKebun).join(', ') : 'Semua kebun' }),
        h('td', { class: 'num', text: ELP.tgl(u.last_login_at) }),
        h('td', null, statusUser(u)),
        h('td', null, h('div', { class: 'aksi-baris' },
          D.boleh.ubah ? tombol('Ubah', () => formUser(u)) : null,
          D.boleh.ubah && u.terkunci ? tombol('Buka kunci', () => bukaKunci(u)) : null,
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

    const fUser = h('input', { class: 'input mono', value: v.username, readonly: !baru, autocomplete: 'off', spellcheck: 'false', placeholder: 'contoh: rina.sitompul' });
    const fNama = h('input', { class: 'input', value: v.nama_lengkap, autocomplete: 'off' });
    const fEmail = h('input', { class: 'input', type: 'email', value: v.email || '', autocomplete: 'off' });
    const fAktif = h('input', { type: 'checkbox', checked: v.aktif });

    const cekPeran = D.peran.map(p => {
      const c = h('input', { type: 'checkbox', value: p.kode, checked: v.peran.includes(p.kode) });
      return { c, el: h('label', { class: 'cek' }, c, h('span', null, h('b', { text: p.nama }), h('small', { text: p.deskripsi || '' }))) };
    });

    const semua = v.kebun.length === 0;
    const rSemua = h('input', { type: 'radio', name: 'cakupan', value: 'semua', checked: semua });
    const rPilih = h('input', { type: 'radio', name: 'cakupan', value: 'pilih', checked: !semua });
    const cekKebun = D.kebun.map(k => {
      const c = h('input', { type: 'checkbox', value: String(k.id), checked: v.kebun.includes(k.id) });
      return { c, el: h('label', { class: 'cek' }, c, h('span', null, h('b', { text: k.kode }), h('small', { text: k.nama }))) };
    });
    const daftarKebun = h('div', { class: 'daftar-cek', hidden: semua }, cekKebun.map(x => x.el));
    [rSemua, rPilih].forEach(r => r.addEventListener('change', () => { daftarKebun.hidden = rSemua.checked; }));

    const simpan = h('button', { class: 'btn primer', type: 'button' }, baru ? 'Buat pengguna' : 'Simpan perubahan');
    const batal = h('button', { class: 'btn', type: 'button' }, 'Batal');

    const d = ELP.dialog({
      laci: true,
      judul: baru ? 'Tambah pengguna' : 'Ubah pengguna',
      sub: baru ? 'Password sementara dibuat otomatis dan tampil sekali setelah disimpan.' : v.username,
      isi: [
        pesan,
        h('div', { class: 'form-grid' },
          h('label', { class: 'field penuh' }, h('span', { text: 'Username' }), fUser,
            h('span', { class: 'bantuan', text: baru ? 'Huruf kecil, angka, titik, garis bawah. Tidak bisa diubah setelah dibuat.' : 'Username tidak bisa diubah.' })),
          h('label', { class: 'field penuh' }, h('span', { text: 'Nama lengkap' }), fNama),
          h('label', { class: 'field penuh' }, h('span', { text: 'Email (opsional)' }), fEmail)
        ),
        h('div', { class: 'field' }, h('span', { class: 'field-label', text: 'Peran (boleh lebih dari satu; hak digabung)' }),
          h('div', { class: 'daftar-cek' }, cekPeran.map(x => x.el))),
        h('div', { class: 'field' }, h('span', { class: 'field-label', text: 'Cakupan kebun' }),
          h('div', { class: 'pilih-cakupan' },
            h('label', { class: 'cek' }, rSemua, h('span', null, h('b', { text: 'Semua kebun' }))),
            h('label', { class: 'cek' }, rPilih, h('span', null, h('b', { text: 'Kebun tertentu' })))),
          daftarKebun),
        h('label', { class: 'saklar' }, fAktif, 'Akun aktif (bisa login)')
      ],
      kaki: [batal, simpan]
    });
    batal.addEventListener('click', () => d.close());
    setTimeout(() => (baru ? fUser : fNama).focus(), 50);

    simpan.addEventListener('click', async () => {
      pesan.hidden = true;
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
      if (rPilih.checked && body.kebun.length === 0) {
        pesan.textContent = 'Pilih minimal satu kebun, atau pilih "Semua kebun".';
        pesan.hidden = false;
        return;
      }
      simpan.disabled = true;
      try {
        const r = await ELP.api('admin-user.php', { body });
        d.close();
        ELP.toast(r.pesan, 'ok');
        if (r.pw_sementara) ELP.tampilPassword(body.username, r.pw_sementara);
        muat();
      } catch (e) {
        pesan.textContent = e.message;
        pesan.hidden = false;
        simpan.disabled = false;
      }
    });
  }

  /* ================= aksi lain ================= */
  async function resetPw(u) {
    if (!confirm('Reset password ' + u.nama_lengkap + ' (' + u.username + ')?\nPassword lama langsung tidak berlaku.')) return;
    try {
      const r = await ELP.api('admin-user.php', { body: { aksi: 'reset_pw', id: u.id } });
      ELP.tampilPassword(u.username, r.pw_sementara);
      muat();
    } catch (e) { ELP.toast(e.message, 'bad'); }
  }

  async function bukaKunci(u) {
    try {
      const r = await ELP.api('admin-user.php', { body: { aksi: 'buka_kunci', id: u.id } });
      ELP.toast(r.pesan, 'ok');
      muat();
    } catch (e) { ELP.toast(e.message, 'bad'); }
  }

  muat();
})();
