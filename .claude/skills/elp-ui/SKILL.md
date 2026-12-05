---
name: elp-ui
description: Standar UI/UX ELP Replanting. Wajib dibaca sebelum membuat atau mengubah halaman di public/ (HTML, CSS, JS), form, tabel, kartu KPI, grafik ECharts, atau peta Leaflet, termasuk halaman DS-01 s/d DS-08, alert, dashboard, dan menu admin.
---

# ELP UI · standar tampilan & pengalaman pengguna

Pengguna: staf kebun, perencana, dan manajemen. Sebagian mengisi data **dari HP di lapangan** dengan sinyal lemah. Prioritas: **jelas → cepat diisi → konsisten → indah**.

Sebelum menulis halaman baru, salin template:
- `templates/halaman.html` → `public/dsxx.html`
- `templates/halaman.js` → `public/assets/js/dsxx.js` (ganti semua `GANTI`)

Contoh nyata yang sudah jadi: `public/admin-log.html` + `assets/js/admin-log.js` (tabel + saringan), `admin-user.*` (form, dialog, matriks).

---

## 1. Token desain: pakai yang ada, jangan buat baru

Semua warna dan ukuran ada di `:root` di `public/assets/css/elp.css`. **Jangan menulis kode warna hex baru** di CSS atau JS halaman.

| Token | Untuk |
|---|---|
| `--green` / `--green-dk` | Aksi utama (`.btn.primer`), tautan, item aktif |
| `--ink`, `--ink-2`, `--muted` | Teks utama, teks kedua, keterangan |
| `--bg`, `--card`, `--line`, `--line-2`, `--field` | Latar, kartu, garis, tepi isian |
| `--ok` / `--ok-bg` | Berhasil, sesuai target |
| `--warn` / `--warn-bg` / `--warn-dot` | Perlu perhatian (kuning) |
| `--bad` / `--bad-bg` | Error, lewat ambang merah, aksi hapus. **Bukan** untuk hiasan |
| `--radius` (16px), `--shadow` | Kartu |

Font: Plus Jakarta Sans (teks), JetBrains Mono (`.mono`: kode blok, username, ID). Angka di tabel/KPI pakai `.num` (lebar angka sama).

Butuh gaya baru? Tambah dulu ke `elp.css` bila dipakai > 1 halaman; bila khusus satu modul, buat `assets/css/dsxx.css`. **Tanpa inline `style=`** kecuali `min-width` tabel.

## 2. Kerangka halaman

```
.app > aside.side#side          (menu, dibangun core.js)
     > .main > header.top#top   (judul, akun, dibangun core.js)
             > main.konten#konten
                 section.halaman-kepala   p penjelasan 1 kalimat + .aksi-kepala (Ekspor, + Tambah)
                 div.stats                kartu KPI (opsional, maks 4)
                 section.kartu            .kartu-head (h2 + .sub info, .filter) + .tabel-wrap
```

```js
const me = await ELP.boot({ menu: 'DS01', judul: 'DS-01 Kondisi tanah', eyebrow: 'Data replanting' });
if (!me) return;   // belum login / tidak berhak: core.js sudah menangani
```

- `judul` sama persis dengan `sys_menu.nama`. `eyebrow` = nama grup menu (`Data replanting`, `Analisa`, `Panduan & rumus`, `Admin · …`).
- Tombol hanya muncul bila berhak: `ELP.boleh('DS01', 'input' | 'ubah' | 'setuju' | 'ekspor')`. Server tetap memeriksa.

## 3. Komponen (sudah ada di elp.css + core.js)

| Butuh | Pakai |
|---|---|
| Membuat elemen | `ELP.h(tag, attrs, ...anak)`. **Jangan `innerHTML`** dengan data |
| Panggil API | `await ELP.api('dsxx.php?..')`, kirim: `ELP.api('dsxx.php', { body })` (CSRF otomatis) |
| Tombol | `.btn` · `.btn.primer` (1 per area) · `.btn.bahaya` · `.btn.kecil` |
| Isian | `label.field > span + .input` · bantuan `.bantuan` · error `.galat` · satuan `.satuan` |
| Form 2 kolom | `.form-grid` (+ `.penuh` untuk satu baris penuh); otomatis 1 kolom di HP |
| Dialog / panel samping | `ELP.dialog({ judul, sub, isi, kaki, laci })` |
| Notifikasi singkat | `ELP.toast('Data tersimpan.', 'ok' \| 'bad')` |
| Pesan dalam halaman | `.pesan.ok` / `.pesan.info` / `.pesan.bad` |
| Status / badge | `.pill` + `.ok` / `.warn` / `.bad` / `.gelap`, isi `span.dot` + teks |
| KPI | `.stats > .stat > .stat-k + .stat-v.num + .sub` |
| Tabel | `.tabel-wrap > table.tabel.hp-kartu`, angka `td.kanan.num`, setiap `td` punya `data-label` |
| Kosong / memuat | `.kosong` (boleh berisi `b` judul + tombol) |
| Ikon | `ELP.ikon(['M4 7h16', ...])` garis 1.8, `aria-hidden` otomatis |

## 4. Empat keadaan WAJIB di setiap area data

| Keadaan | Tampilkan |
|---|---|
| **Memuat** | `.kosong` "Memuat data…" (jangan layar kosong) |
| **Kosong** | Bedakan: *belum ada data* (+ tombol "Tambah data pertama" bila berhak) vs *tidak cocok saringan* ("Coba hapus kata kunci") |
| **Error** | `.pesan.bad` dengan pesan server + tombol **Coba lagi** |
| **Tidak berhak** | Ditangani `ELP.boot`. Untuk aksi: sembunyikan tombol, jangan tampilkan lalu ditolak |

## 5. Form & input data

- Label **selalu terlihat** di atas isian (placeholder hanya contoh, bukan label). Wajib ditandai `*`.
- Satuan di samping isian: `ha`, `pokok/ha`, `mm`, `%`, `hari`, `butir`.
- Angka: `type="number"` + `inputmode="decimal"` (keyboard angka di HP), `step` sesuai presisi.
- Validasi saat **Simpan**, pesan di bawah isian yang salah (`.galat`, `aria-invalid`), fokus ke isian pertama yang salah. Pesan menyebut **cara memperbaiki**: "Luas harus lebih dari 0 ha", bukan "Input tidak valid".
- Tombol Simpan dinonaktifkan + teks "Menyimpan…" selama proses (cegah data ganda).
- Setelah berhasil: tutup dialog, `ELP.toast(..., 'ok')`, muat ulang daftar.
- Aksi yang tidak bisa dibatalkan (hapus, setujui, kunci): dialog konfirmasi yang menyebut **apa** dan **berapa** ("Setujui master plan 2027: 12 blok, 340,50 ha?").
- Tidak ada hapus permanen untuk data operasional: pakai status nonaktif/batal (lihat keputusan desain M02).

## 6. Angka, tanggal, teks

| Jenis | Format | Fungsi |
|---|---|---|
| Bilangan | `1.234` · `1.234,56` | `ELP.angka(n, desimal)` |
| Luas | 2 desimal + "ha" | `ELP.angka(luas, 2)` |
| Persen | 1 desimal | `ELP.persen(n)` → `12,3%` |
| SPH, pokok, butir kecambah | 0 desimal | `ELP.angka(n)` |
| Curah hujan | 0–1 desimal + "mm" | `ELP.angka(ch, 1)` |
| Tanggal | `5 Des 2026` (`, 14:30` bila perlu jam) | `ELP.tgl(s, false)` / `ELP.tgl(s)` |
| Kosong | `–` | otomatis di kedua fungsi |

- Bahasa Indonesia baku tapi ringkas. Istilah kebun dipakai apa adanya: afdeling, blok, SPH, TM, PN/MN, PR/PO/GR, kecambah.
- Tombol = kata kerja: **Simpan**, **Tambah blok**, **Setujui**, **Unduh CSV**. Bukan "OK" / "Submit".
- Kolom tabel menyebut satuan di judul: "Luas (ha)", "CH (mm)".
- Angka rata kanan, teks rata kiri, status di tengah-kiri.

## 7. Status & risiko: warna tidak boleh sendirian

Selalu **warna + teks** (dan ikon/dot bila ada), karena sebagian pengguna buta warna dan layar HP di bawah matahari.

| Arti | Kelas | Contoh teks |
|---|---|---|
| Sesuai / selesai | `.pill.ok` | "Sesuai rencana", "Tertanam" |
| Perhatian (deviasi ≥ ambang kuning) | `.pill.warn` | "Terlambat 12 hari" |
| Kritis (deviasi ≥ ambang merah) | `.pill.bad` | "Deviasi 24%" |
| Netral / informasi | `.pill` | "Tanaman menghasilkan" |

Ambang kuning/merah **dibaca dari parameter** (`PCT_DEVIASI_KUNING`, `PCT_DEVIASI_MERAH`) lewat API, jangan ditulis di JS.

## 8. HP & lapangan

- Uji di lebar **375px**. Tidak boleh ada geser horizontal halaman (tabel boleh, dalam `.tabel-wrap`).
- Tabel data input lapangan (DS-06, DS-07) wajib `hp-kartu` + `data-label`.
- Target sentuh ≥ 44px (sudah otomatis di elp.css < 640px).
- Form panjang di HP: pakai `ELP.dialog({ laci: true })`.
- Muat data seperlunya: saringan di server (`?q=`, `?status=`, `?kebun=`), batasi baris, tampilkan "dibatasi N terbaru" bila terpotong (pola admin-log).

## 9. Aksesibilitas (minimal)

- Kontras teks ≥ 4,5:1. Jangan teks `--muted` di atas `--line-2`.
- Semua bisa dipakai dengan keyboard; fokus terlihat (`:focus-visible` sudah ada).
- Tombol ikon saja wajib `aria-label`. Isian tanpa label terlihat wajib `aria-label`.
- Area yang berubah setelah memuat: `aria-live="polite"`. `th` pakai `scope="col"`.
- Hormati `prefers-reduced-motion` (sudah ada).

## 10. Grafik (ECharts) & peta (Leaflet) · M09, M12

- Muat dari CDN dengan versi pasti (mis. `echarts@5.5.1`, `leaflet@1.9.4`), hanya di halaman yang memakai.
- Warna seri: `--green` (realisasi), `--ink-2` (rencana, garis putus-putus), `--warn-dot` / `--bad` hanya untuk ambang.
- Satuan di judul sumbu; tooltip memakai `ELP.angka`. Judul grafik menyebut periode ("Curah hujan Jan–Des 2026, KBN01").
- Setiap grafik punya ringkasan teks di bawahnya (angka kunci) untuk yang tidak bisa membaca grafik.
- Peta: warna blok = status risiko + legenda bertulis; klik blok → panel detail, bukan popup kecil.

## 11. Checklist sebelum commit halaman

Cek sendiri di Browser pane (http://localhost/elp-replanting/public/…), lalu laporkan hasilnya:

1. [ ] Login sebagai peran yang berhak → halaman tampil, menu aktif tersorot
2. [ ] Login sebagai peran yang **tidak** berhak → kartu "Akses ditolak"; tombol Tambah tidak muncul untuk peran tanpa hak Input
3. [ ] Keadaan memuat, kosong, error (matikan MySQL sebentar atau ubah URL API), dan ada data, semua tampil benar
4. [ ] Form: kosongkan isian wajib → pesan di bawah isian; Simpan dua kali cepat → hanya 1 data
5. [ ] Angka & tanggal format Indonesia (`1.234,56`, `5 Des 2026`)
6. [ ] Lebar 375px (`resize_window` preset mobile): tanpa geser horizontal, tabel jadi kartu
7. [ ] Navigasi dengan Tab saja bisa sampai ke semua tombol dan isian
8. [ ] Tidak ada error di console (`read_console_messages`)
9. [ ] Tidak ada warna hex baru, `innerHTML` dengan data, atau inline style selain `min-width`
10. [ ] Perubahan data tercatat di Log aktivitas
