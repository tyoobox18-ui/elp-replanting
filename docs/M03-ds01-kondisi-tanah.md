# M03 · DS-01 Kondisi Tanah

**Target selesai:** Agronomi bisa mencatat hasil analisa tanah per blok. Sistem menandai blok yang **belum dianalisa**, analisa yang **kedaluwarsa**, dan **pH di luar rentang**. Manajemen dan Perencana bisa melihat dan mengunduh datanya. `M03_cek.sql` menampilkan **OK** di semua baris.

**Perkiraan waktu:** 30–45 menit · **Butuh:** M02 selesai (login & hak akses, `M02_cek.sql` OK)

---

## Isi paket M03

```
elp-replanting/
  database/
    migrations/0301_ds01_tanah.sql      -> tabel analisa, trigger, 3 parameter, view, menu DS01 aktif
    seeds/0301_seed_contoh_tanah.sql    -> 17 analisa contoh fiktif (hanya lokal)
    checks/M03_cek.sql                  -> uji otomatis (14 baris)
    checks/M01_cek.sql, M02_cek.sql     -> DIUBAH: tidak ikut menghitung parameter/menu modul lain
  api/ds01.php                          -> daftar, detail, simpan, batal, ubah lahan, CSV
  public/
    ds01.html  assets/js/ds01.js        -> halaman DS-01
    assets/css/elp.css                  -> DIUBAH: panel detail, textarea, kode tabel tidak terputus
    assets/js/admin-log.js              -> DIUBAH: label aksi tanah di Log aktivitas
  .htaccess                             -> DIUBAH: CSS/JS/HTML selalu dicek ulang ke server
  docs/M03-ds01-kondisi-tanah.md        -> dokumen ini
```

---

## Cara kerjanya

```mermaid
flowchart LR
  A[Agronomi: Input analisa] --> T[(ds01_analisa_tanah)]
  T --> V[v_ds01_tanah: analisa AKTIF terakhir per blok]
  P[(Parameter: umur maks, pH min/maks)] --> V
  B[(mst_blok)] --> V
  V --> H[Halaman DS-01: tanda Terkini / Kedaluwarsa / Belum, pH Rendah / Tinggi]
  V --> M04[M04 Master plan: blok rencana RP wajib punya analisa terkini]
```

| Objek | Fungsi |
|---|---|
| `ds01_analisa_tanah` | Satu baris = satu kali sampling satu blok: pH, C-org, N, P, K, KTK, tekstur, gambut, drainase, kelas kesesuaian (S1/S2/S3/N), faktor pembatas, rekomendasi |
| `v_ds01_tanah` | Satu baris per blok aktif + analisa **AKTIF terakhir**, `status_data`, `ph_status`, `umur_analisa_tahun` |
| Parameter baru | `UMUR_MAKS_ANALISA_TANAH` = 3 tahun · `PH_TANAH_MIN` = 4,0 · `PH_TANAH_MAKS` = 6,5 (pemilik: Agronomi) |
| Menu `DS01` | `tersedia = 1`, terlihat oleh ADMIN, MGMT, PLANNER, AGRONOMI |

### Penjaga data (database menolak data yang salah)

| Penjaga | Menolak |
|---|---|
| 14 `CHECK` | pH di luar 2–9,5, C-org/N/P/K/KTK di luar batas wajar, pasir+debu+liat ≠ 100% (±2), drainase/kelas di luar daftar, **batal tanpa alasan** |
| `trg_ds01_bi/bu` | tanggal sampling di masa depan, mengubah analisa yang sudah BATAL |
| `trg_ds01_bd` | **menghapus** analisa: salah input dibatalkan (status BATAL + alasan), riwayat tetap utuh |

> **Pelajaran:** di MariaDB, `CHECK` yang hasilnya NULL dianggap **lulus**. Karena itu aturan "batal wajib alasan" memakai `IFNULL(CHAR_LENGTH(alasan_batal), 0) >= 5`. Pakai pola yang sama untuk kolom opsional di modul berikutnya.

### Hak akses (matriks bawaan M02)

| Peran | Lihat | Input analisa | Ubah / batal / ubah lahan | Unduh CSV |
|---|---|---|---|---|
| Admin | ✅ | ✅ | ✅ | ✅ |
| Agronomi | ✅ | ✅ | ✅ | ✅ |
| Manajemen, Perencana | ✅ | – | – | ✅ |
| Pembibitan, Pengadaan, Operasional kebun | – | – | – | – |

---

## Langkah 1 · Jalankan migrasi dan seed

1. `http://localhost/phpmyadmin` → database `elp_replanting` → tab **Import**.
2. Import `database/migrations/0301_ds01_tanah.sql`.
3. (Lokal saja) Import `database/seeds/0301_seed_contoh_tanah.sql`.

Keduanya aman dijalankan ulang.

## Langkah 2 · Jalankan cek otomatis

Tab **SQL** → tempel seluruh isi `database/checks/M03_cek.sql` → **Go**. Harus muncul **14 baris OK**, antara lain:
- B2: status data **12 / 4 / 8** (terkini / kedaluwarsa / belum)
- B3: pH **2 / 13 / 1** (rendah / normal / tinggi)

Jalankan juga `M01_cek.sql` dan `M02_cek.sql`: tetap OK semua.

## Langkah 3 · Coba sebagai Agronomi

1. Login `agronomi.demo` → menu **DS-01 Kondisi tanah**.
2. **Cek berhasil:** 4 kartu: 24 blok (770,14 ha) · 16 sudah dianalisa (67%) · 12 perlu sampling (8 belum, 4 kedaluwarsa) · 3 pH di luar rentang.
3. Saringan **pH rendah** → tinggal B04 dan B05 (gambut).
4. **Detail** blok B04 → lihat analisa terakhir dan riwayat.
5. **+ Input analisa baru** → klik **Simpan** tanpa mengisi → pesan muncul di bawah Tanggal dan pH.
6. Isi tanggal + pH → simpan → blok berubah jadi **Terkini**, tercatat di Log aktivitas sebagai *Analisa tanah baru*.
7. Di riwayat, **Batalkan** analisa tadi dengan alasan → blok kembali memakai analisa sebelumnya.

## Langkah 4 · Coba hak akses

- `mgmt.demo`: tabel terlihat, hanya tombol **Unduh CSV** (tanpa Input/Ubah/Batal).
- `kebun.demo`: menu DS-01 tidak muncul; membuka `ds01.html` langsung → **Akses ditolak**.

---

## Hasil uji (5 Des 2026)

| Uji | Hasil |
|---|---|
| Migrasi & seed dijalankan 2x | ✅ tanpa error, data tidak ganda |
| Penjaga database: tanggal masa depan, pH 12, tekstur 80%, hapus, ubah yang BATAL, batal tanpa alasan | ✅ semua ditolak |
| API: validasi pH wajib, tekstur ≠ 100%, tanpa CSRF, saringan tidak dikenal | ✅ ditolak dengan pesan jelas |
| API: simpan → ubah → batal → ubah lahan, tercatat di log | ✅ |
| Hak: MGMT input → `TIDAK_BERHAK`; KEBUN lihat/detail → `TIDAK_BERHAK` | ✅ |
| Halaman: KPI, saringan, detail, form + validasi, klik Simpan 3x → 1 data, batal dengan konfirmasi | ✅ |
| Lebar HP 375px: tanpa geser horizontal, tabel jadi kartu | ✅ |
| Keyboard: Tab ke tombol Detail, Enter buka, Escape tutup | ✅ |
| Cek otomatis M01 / M02 / M03 | ✅ 18/18 · 13/13 · 14/14 |

---

## Keputusan desain & alternatifnya

| Topik | Dipakai sekarang | Alternatif | Kapan pindah |
|---|---|---|---|
| Riwayat analisa | Setiap sampling = baris baru; yang dipakai = AKTIF terbaru | Satu baris per blok yang ditimpa | Tidak disarankan: tren hara antar tahun hilang |
| Salah input | Status BATAL + alasan, tidak bisa dihapus | Hapus permanen | Tidak disarankan (jejak audit) |
| Kelas kesesuaian | Diisi agronom (penilaian ahli) | Dihitung otomatis dari pH, tekstur, lereng, gambut | Bila perusahaan punya tabel kriteria baku; bisa dibuat di M10 |
| Ambang pH & umur analisa | Parameter berversi (`fn_param`) | Angka tetap di kode | Tidak disarankan |
| Satu kedalaman sampel per baris | Ya (kolom `kedalaman_sampel_cm`) | Beberapa lapisan (0–20, 20–40 cm) per sampling | Bila lab melaporkan per lapisan secara rutin |
| Unggah PDF laporan lab | Belum (cukup nomor laporan) | Lampiran file per analisa | Saat ada kebutuhan audit dokumen; perlu folder unggahan yang aman |
| Cache browser | `Cache-Control: no-cache` untuk HTML/CSS/JS | Nomor versi di nama file (`app.v3.css`) | Bila aplikasi dibuka lewat internet dan lalu lintas perlu dihemat |

## Nilai parameter awal (wajib divalidasi Agronomi)

| Kode | Nilai | Satuan | Arti |
|---|---|---|---|
| UMUR_MAKS_ANALISA_TANAH | 3 | tahun | Lebih tua dari ini = kedaluwarsa |
| PH_TANAH_MIN | 4,0 | pH | Di bawah ini = pH rendah |
| PH_TANAH_MAKS | 6,5 | pH | Di atas ini = pH tinggi |

## Checklist selesai M03

- [x] Migrasi 0301 jalan tanpa error, aman diulang
- [x] Seed contoh masuk (16 AKTIF, 1 BATAL)
- [x] `M03_cek.sql`: 14 baris **OK**; M01 dan M02 tetap OK
- [x] Agronomi bisa input, ubah, batalkan analisa dan ubah lahan; tercatat di Log aktivitas
- [x] Manajemen hanya lihat + unduh; Operasional kebun ditolak
- [x] Tampilan lolos checklist skill `elp-ui` (4 keadaan, form, HP, keyboard, tanpa error console)
- [x] Commit `M03: ...` dan push ke GitHub

## Catatan untuk modul berikutnya

- **M04 (Master plan):** baca `v_ds01_tanah.status_data`. Blok yang diusulkan masuk rencana replanting sebaiknya `TERKINI`; tampilkan peringatan bila `BELUM` / `KEDALUWARSA`. Kelas `N` = tidak sesuai, perlu alasan khusus bila tetap direplanting.
- **M05 (Kebutuhan kecambah):** SPH standar dipilih dari `mst_blok.jenis_tanah` (mineral/gambut), yang kini bisa dikoreksi Agronomi di DS-01.
- **M13:** nilai 3 parameter tanah dikonfirmasi lewat menu Pengaturan rumus.
- **Kode aksi log** hanya huruf A–Z dan `_` (lihat `CLAUDE.md`).
