# M05 · DS-03 Kebutuhan Kecambah

**Target selesai:** Pembibitan menghitung kebutuhan kecambah per blok **dari master plan yang disetujui (DS-02)** dan parameter rumus, boleh menambah penyesuaian manual beralasan, lalu **Agronomi atau Manajemen menyetujui**. Angka yang disetujui terkunci dan menjadi sumber M06 (produksi kecambah) dan M07 (PR/PO/GR). `M05_cek.sql` menampilkan **OK** di semua baris.

**Perkiraan waktu:** 30 menit · **Butuh:** M04 (master plan disetujui)

---

## Isi paket M05

```
elp-replanting/
  database/
    migrations/0501_ds03_kebutuhan_kecambah.sql -> 3 tabel, prosedur rumus, 8 trigger, 3 view, menu DS03 aktif
    seeds/0501_seed_contoh_kebutuhan.sql        -> 2 hitungan contoh 2026 (hanya lokal)
    checks/M05_cek.sql                          -> uji otomatis (20 baris)
  api/ds03.php                                  -> daftar, detail, CSV, hitung, penyesuaian, alur persetujuan
  public/
    ds03.html  assets/js/ds03.js                -> halaman DS-03
    assets/css/elp.css                          -> DIUBAH: kelas bersama .pill-grup, .ringkas-rencana, .jadwal, .alur
    assets/css/ds02.css                         -> DIUBAH: tinggal gaya khusus DS-02 (kelas bersama pindah ke elp.css)
    assets/js/admin-log.js                      -> DIUBAH: label 9 aksi KECAMBAH_*
  docs/M05-ds03-kebutuhan-kecambah.md           -> dokumen ini
```

---

## Rumus (satu-satunya tempat: prosedur `sp_ds03_hitung`)

| Langkah | Rumus | Pembulatan |
|---|---|---|
| SPH standar | `SPH_STANDAR_GAMBUT` bila blok gambut, selain itu `SPH_STANDAR_MINERAL` | – |
| Pokok ditanam | luas × SPH | dibulatkan |
| Bibit siap tanam | luas × SPH × (1 + `PCT_CADANGAN_SISIP`) | ke atas |
| **Kecambah disemai** | bibit siap tanam ÷ ((1 − `PCT_AFKIR_PN`) × (1 − `PCT_AFKIR_MN`)) | ke atas |
| Kecambah akhir | kecambah disemai + penyesuaian manual | – |
| Tanggal semai | bulan target tanam (DS-02) − `UMUR_BIBIT_SIAP_TANAM` bulan | – |
| PO paling lambat | tanggal semai − `LEAD_TIME_PO_KECAMBAH` hari | – |

Contoh 1 ha mineral dengan nilai awal: 143 × 1,05 ÷ (0,90 × 0,85) = **196,27 kecambah** (sama dengan contoh di PRD dan `M01_cek` C1).
Parameter dibaca **per kebun** (`fn_param`), jadi nilai khusus kebun yang disetujui di M13 otomatis dipakai.

## Cara kerjanya

```mermaid
flowchart LR
  MP[(v_ds02_berlaku<br/>master plan disetujui)] --> H[sp_ds03_hitung]
  P[(Parameter berversi<br/>fn_param per kebun)] --> H
  H --> D[DRAFT: hasil per blok<br/>+ penyesuaian beralasan]
  D -->|Ajukan: Pembibitan| A[DIAJUKAN]
  A -->|Kembalikan / tarik| D
  A -->|Setujui: Agronomi / Manajemen, orang lain| S[DISETUJUI]
  S --> V[v_ds03_berlaku] --> M06[M06 produksi]
  V --> M07[M07 PR/PO/GR]
  MP2[Master plan direvisi<br/>atau parameter berubah] -.tanda 'perlu dihitung ulang'.-> S
  S -->|Hitung versi baru| D2[DRAFT v+1, penyesuaian dibawa]
```

| Objek | Fungsi |
|---|---|
| `ds03_kebutuhan` | Satu **versi** hitungan per tahun RP × kebun. Menyimpan dasar master plan (`rencana_id`) dan **salinan 7 nilai parameter** saat dihitung |
| `ds03_kebutuhan_blok` | Hasil per blok + `penyesuaian` (± butir, wajib alasan ≥ 10 karakter) + `kecambah_final` |
| `ds03_kebutuhan_log` | Jejak alur: buat, hitung, ajukan, tarik, kembalikan, setujui, diganti, batal |
| `sp_ds03_hitung(id)` | Rumus. Menghitung ulang DRAFT; penyesuaian manual tidak hilang |
| `v_ds03_kebutuhan` | Kepala + total + tanda `rencana_berubah` (master plan dasar sudah diganti) dan `parameter_berubah` |
| `v_ds03_berlaku` | **Kontrak untuk M06 & M07:** hanya hitungan DISETUJUI, per blok: kecambah akhir, tanggal semai, PO paling lambat |

### Aturan penting

- Hitungan **hanya** dari master plan yang **DISETUJUI**. Master plan 2027 yang masih diajukan belum bisa dihitung.
- **Satu hitungan berlaku per tahun × kebun**; satu draf terbuka per tahun × kebun.
- **Pembuat ≠ penyetuju** (CHECK database), sama seperti DS-02.
- Hitungan disetujui **terkunci**. Bila master plan direvisi atau parameter berubah, muncul tanda **Perlu dihitung ulang**, lalu Pembibitan membuat **versi baru** (penyesuaian per blok ikut dibawa). Versi lama tetap berlaku sampai versi baru disetujui.
- Server **menolak** versi baru yang tidak perlu (master plan dan parameter masih sama).
- Draf yang dasarnya sudah tidak berlaku atau parameternya berubah **tidak bisa diajukan** sebelum *Hitung ulang*.

### Penjaga data

| Penjaga | Menolak |
|---|---|
| 11 `CHECK` | disetujui pengajunya sendiri, batal tanpa alasan, diajukan tanpa dihitung, penyesuaian tanpa alasan, kecambah akhir < 0, urutan kecambah ≥ bibit ≥ pokok, PO ≤ semai ≤ tanam |
| `uq_ds03_terbuka`, `uq_ds03_berlaku` | dua draf / dua hitungan berlaku untuk tahun × kebun yang sama |
| `trg_ds03_bi/bu/bd` | hitungan dari master plan belum disetujui, tahun/kebun tidak cocok, mengubah yang disetujui/diganti, lompat DRAFT → DISETUJUI, mengajukan/menyetujui saat master plan dasar sudah direvisi, menghapus |
| `trg_ds03b_*`, `trg_ds03log_*` | mengubah angka blok di luar DRAFT; mengubah/menghapus jejak |

### Hak akses (matriks bawaan M02)

| Peran | Lihat | Hitung & ajukan (I) | Penyesuaian / hitung ulang / tarik (U) | Setujui / kembalikan (S) | CSV |
|---|---|---|---|---|---|
| Admin | ✅ semua | ✅ | ✅ | ✅ (kecuali yang ia ajukan) | ✅ |
| Pembibitan | ✅ semua | ✅ | ✅ | – | ✅ |
| Agronomi | ✅ semua | – | ✅ | ✅ | ✅ |
| Manajemen | ✅ semua | – | – | ✅ | ✅ |
| Perencana, Pengadaan | ✅ hanya yang **berlaku** | – | – | – | ✅ |
| Operasional kebun | – | – | – | – | – |

---

## Langkah 1 · Migrasi dan seed

phpMyAdmin → `elp_replanting` → **Import** `database/migrations/0501_ds03_kebutuhan_kecambah.sql`, lalu (lokal) `database/seeds/0501_seed_contoh_kebutuhan.sql`. Aman diulang. *(Di komputer ini sudah dijalankan 6 Des 2026.)*

## Langkah 2 · Cek otomatis

Tab **SQL** → tempel `database/checks/M05_cek.sql` → **Go** → **20 baris OK**, antara lain:
- B2: berlaku 2026 KBN01 → **3 blok / 14.484 pokok / 15.210 bibit / 19.882 kecambah**
- B3: 2026 KBN02 → **24.250 dihitung, −300 penyesuaian, 23.950 akhir**
- B4: blok gambut B05 → SPH **160**, **7.830** kecambah

## Langkah 3 · Coba sebagai Agronomi / Manajemen

1. Login `agronomi.demo` (atau `mgmt.demo`) → **DS-03 Kebutuhan kecambah** → pesan kuning *1 hitungan menunggu persetujuan Anda* → **Buka**.
2. Periksa: penyesuaian D06 **−300** beserta alasannya, parameter yang dipakai, jadwal *PO ≤ … → semai … → tanam …*.
3. **Kembalikan** dengan catatan → kembali ke draf, Pembibitan melihat pesan merah. Atau **Setujui** → kartu *Kecambah disetujui 2026* menjadi 43.832.

## Langkah 4 · Coba sebagai Pembibitan

1. Login `bibit.demo` → buka 2026 KBN02 (bila dikembalikan) → **Penyesuaian** pada satu blok tanpa alasan → ditolak; isi alasan → tersimpan, total berubah.
2. **Hitung ulang** → angka hitung tetap, penyesuaian tidak hilang.
3. Setujui master plan 2027 KBN01 di DS-02 (sebagai `mgmt.demo`) → di DS-03 muncul kartu **Master plan disetujui, kebutuhan belum dihitung** → **Hitung kebutuhan** → ajukan.

## Langkah 5 · Hak akses

- `planner.demo` / `proc.demo`: hanya hitungan **Berlaku**, tanpa tombol Hitung/Setujui.
- `kebun.demo`: menu DS-03 tidak muncul; membuka `ds03.html` → **Akses ditolak**.

---

## Hasil uji (6 Des 2026, MariaDB 10.4.32, akun admin)

| Uji | Hasil |
|---|---|
| Migrasi & seed 2x | ✅ tanpa error, tidak ganda |
| `M05_cek.sql` | ✅ 20/20 OK; angka sama dengan hitungan terpisah (Python) |
| Penjaga database (10 uji, dibatalkan): hapus, ubah yang disetujui, hitung yang disetujui, setujui sendiri, dari master plan belum disetujui, tahun tidak cocok, dua draf, penyesuaian tanpa alasan, kecambah akhir negatif, hapus jejak | ✅ semua ditolak |
| Skenario revisi (dibatalkan): master plan v2 disetujui → hitungan v1 bertanda *master plan direvisi* → v2 dihitung (12.052) → disetujui → v1 DIGANTI | ✅ |
| API (14 uji): versi baru tidak perlu, master plan belum disetujui, draf ganda, penyesuaian saat diajukan / tanpa alasan / desimal / membuat negatif, hitung ulang mempertahankan penyesuaian, setujui sendiri → `PEMBUAT_SAMA`, kembalikan tanpa catatan | ✅; data contoh kembali 23.950 |
| Halaman DS-03 & DS-02 (setelah CSS bersama dipindah): lebar 375px tanpa geser, tanpa error JavaScript | ✅ |
| Catatan | 2026 KBN02 kini tercatat **diajukan oleh admin** (uji tarik → ajukan). Setujui dengan `agronomi.demo` / `mgmt.demo` |
| Belum diuji | ⏳ Langkah 3–5 dengan akun demo per peran |

---

## Keputusan desain & alternatifnya

| Topik | Dipakai sekarang | Alternatif | Kapan pindah |
|---|---|---|---|
| Hitung | Disimpan + disetujui (angka resmi terkunci) | Selalu dihitung langsung dari view, tanpa persetujuan | Bila PR (M07) boleh mengikuti angka yang bisa berubah sewaktu-waktu (tidak disarankan) |
| Letak rumus | Prosedur database `sp_ds03_hitung` | Di PHP | Tidak disarankan: rumus harus sama untuk API, seed, dan cek |
| Parameter dipakai | Nilai **hari ini**, disalin ke hitungan | Nilai pada tanggal semai / tanam | Bila perusahaan menjadwalkan perubahan parameter ke depan dan ingin tahun RP memakai nilai tahun itu |
| Tanah selain gambut | Pasir & lainnya memakai SPH mineral | Parameter SPH terpisah per jenis tanah | Bila Agronomi punya standar SPH pasir |
| Penyesuaian | ± butir per blok, wajib alasan | Stok bibit sisa dicatat di DS-04 dan dikurangi otomatis | Setelah M06 punya data stok nursery |
| Satuan persetujuan | Per tahun × kebun, mengikuti DS-02 | Per tahun untuk semua kebun | Ikut keputusan satuan di DS-02 |
| Jadwal semai | Satu tanggal per blok (tanam − umur bibit) | Rincian PN & MN (mis. 3 + 9 bulan) | Di M06 bila nursery dicatat per tahap |

## Checklist selesai M05

- [x] Migrasi 0501 jalan, aman diulang
- [x] Seed contoh masuk (1 disetujui, 1 diajukan)
- [x] `M05_cek.sql`: 20 baris **OK**
- [x] Penjaga database & API menolak data salah dan "setujui sendiri"
- [x] Menu DS-03 aktif; perubahan tercatat di Log aktivitas (9 kode `KECAMBAH_*`)
- [x] Halaman lolos checklist `elp-ui` untuk akun admin (4 keadaan, form, HP 375px, tanpa error console)
- [x] Uji Langkah 3–5 dengan akun demo per peran (2026-12-06, dikonfirmasi pemilik)
- [x] Commit `M05: DS-03 kebutuhan kecambah` dan push, lalu ubah M05 di ROADMAP menjadi ✅

## Catatan untuk modul berikutnya

- **M06 (Produksi kecambah):** target semai dan bibit siap tanam per blok dibaca dari **`v_ds03_berlaku`** (`kecambah_final`, `tgl_semai`, `bibit_siap_tanam`). Afkir aktual PN/MN dibandingkan dengan `pct_afkir_pn/mn` yang disalin di `ds03_kebutuhan`.
- **M07 (PR/PO/GR):** jumlah PR = total `kecambah_final` per kebun; batas PO = `tgl_po_terakhir`. Keterlambatan = GR setelah `tgl_semai`.
- **M11 (Alert):** hitungan berlaku dengan `rencana_berubah` / `parameter_berubah` = 1 layak jadi alert "kebutuhan kecambah perlu dihitung ulang".
- Kelas tampilan bersama (`.pill-grup`, `.ringkas-rencana`, `.jadwal`, `.alur`) kini di `elp.css`; pakai untuk halaman berikutnya.
