# M04 · DS-02 Master Plan Replanting

**Target selesai:** Perencana menyusun master plan replanting per **tahun RP × kebun** (blok + bulan tumbang + bulan tanam), mengajukannya, lalu Manajemen **menyetujui atau mengembalikan**. Rencana yang disetujui terkunci dan menjadi sumber data M05 (kebutuhan kecambah) dan M08 (eksekusi). `M04_cek.sql` menampilkan **OK** di semua baris.

**Perkiraan waktu:** 30–45 menit · **Butuh:** M03 selesai (`M03_cek.sql` OK)

---

## Isi paket M04

```
elp-replanting/
  database/
    migrations/0401_ds02_master_plan.sql   -> 3 tabel, 8 trigger, fungsi kriteria, 3 view, menu DS02 aktif
    seeds/0401_seed_contoh_rencana.sql     -> 4 rencana contoh fiktif (hanya lokal)
    checks/M04_cek.sql                     -> uji otomatis (20 baris)
    migrations/README.md                   -> DIUBAH: daftar migrasi
  api/ds02.php                             -> daftar, kandidat, detail, CSV, alur persetujuan
  public/
    ds02.html  assets/js/ds02.js           -> halaman DS-02
    assets/css/ds02.css                    -> gaya khusus DS-02 (token dari elp.css)
    assets/js/admin-log.js                 -> DIUBAH: label 11 aksi master plan di Log aktivitas
  docs/M04-ds02-master-plan.md             -> dokumen ini
  docs/ROADMAP.md, docs/PRD.md, README.md  -> DIUBAH: status M04
```

---

## Cara kerjanya

```mermaid
flowchart LR
  K[Kandidat: umur >= 25 th ATAU SPH < 100<br/>fn_ds02_kriteria + parameter] --> D
  T[(DS-01 v_ds01_tanah)] -->|tanda tanah & kelas| D
  P[Perencana: buat rencana<br/>tahun x kebun] --> D[DRAFT: tambah blok<br/>bulan tumbang & tanam]
  D -->|Ajukan| A[DIAJUKAN]
  A -->|Tarik / Kembalikan + catatan| D
  A -->|Setujui: orang lain| S[DISETUJUI = berlaku]
  S -->|Buat revisi| D2[DRAFT versi +1]
  D2 -->|disetujui| S2[versi baru berlaku,<br/>versi lama DIGANTI]
  S --> V[v_ds02_berlaku] --> M05[M05 kebutuhan kecambah]
  V --> M08[M08 eksekusi]
```

| Objek | Fungsi |
|---|---|
| `ds02_rencana` | Satu baris = satu **versi** rencana untuk satu tahun RP di satu kebun. Status DRAFT → DIAJUKAN → DISETUJUI → DIGANTI, atau DIBATALKAN |
| `ds02_rencana_blok` | Blok dalam rencana: bulan tumbang, bulan tanam, alasan khusus + **salinan** luas, umur, SPH, kriteria, status tanah, kelas saat diajukan |
| `ds02_rencana_log` | Jejak alur (buat, ajukan, tarik, kembalikan, setujui, revisi, diganti, batal). Hanya bisa ditambah |
| `fn_ds02_kriteria(blok, tahun)` | `UMUR`, `SPH`, `UMUR,SPH`, atau kosong. Umur dihitung **pada tahun RP**. Ambang dari parameter `UMUR_MIN_REPLANTING` (25) dan `SPH_MIN_PRODUKTIF` (100) |
| `v_ds02_rencana` | Kepala rencana + jumlah blok, luas, dan jumlah tanda perhatian |
| `v_ds02_baris` | Satu baris per blok dalam rencana (semua status) |
| `v_ds02_berlaku` | **Kontrak untuk modul berikutnya:** hanya blok dari rencana DISETUJUI |
| Menu `DS02` | `tersedia = 1`. Hak bawaan M02 dipakai apa adanya (lihat tabel hak) |

### Aturan penting

- **Satu rencana per tahun × kebun.** Hanya boleh 1 yang terbuka (DRAFT/DIAJUKAN) dan 1 yang berlaku (DISETUJUI).
- **Pembuat ≠ penyetuju.** Orang yang mengajukan tidak bisa menyetujui rencananya sendiri, juga Admin.
- **Rencana disetujui dikunci.** Perubahan lewat **Buat revisi**: semua blok disalin ke versi baru. Versi lama tetap berlaku sampai revisi disetujui, lalu otomatis menjadi DIGANTI.
- **Satu blok hanya di satu tahun.** Blok yang sudah ada di rencana aktif tahun lain ditolak.
- **Di luar kriteria atau kelas tanah N** boleh masuk draf, tapi **wajib alasan khusus (min. 10 karakter)** sebelum diajukan.
- **Data tanah belum terkini** (BELUM / KEDALUWARSA di DS-01) hanya peringatan, tidak memblokir. Manajemen melihat tandanya saat menyetujui.
- **Saat disetujui**, blok TM di dalamnya berubah status menjadi `RENCANA_RP` di master blok. Pada revisi, blok RENCANA_RP yang dikeluarkan kembali menjadi `TM`.
- **Tidak ada hapus.** Rencana dibatalkan (dengan alasan), blok hanya bisa dikeluarkan selama DRAFT.

### Penjaga data (database menolak data yang salah)

| Penjaga | Menolak |
|---|---|
| 13 `CHECK` | status di luar daftar, **disetujui oleh pengajunya sendiri**, batal tanpa alasan, bulan bukan tanggal 1, tanam sebelum tumbang, jarak tumbang→tanam > 18 bulan, kriteria/tanah/kelas di luar daftar |
| `uq_ds02_terbuka`, `uq_ds02_berlaku` | dua draf atau dua rencana berlaku untuk tahun + kebun yang sama |
| `trg_ds02_bi/bu/bd` | rencana baru selain DRAFT, mengubah rencana disetujui/diganti/dibatalkan, lompat DRAFT → DISETUJUI, mengajukan tanpa blok atau tanpa alasan khusus, menghapus rencana |
| `trg_ds02b_bi/bu/bd` (+ `sp_ds02_cek_baris`) | mengubah blok di rencana non-DRAFT, blok kebun lain, bulan tumbang di luar tahun RP, blok yang sudah ada di rencana tahun lain |
| `trg_ds02log_bu/bd` | mengubah atau menghapus jejak alur |

### Hak akses (matriks bawaan M02)

| Peran | Lihat | Susun & ajukan (I) | Ubah blok / tarik / batal (U) | Setujui / kembalikan (S) | Unduh CSV |
|---|---|---|---|---|---|
| Admin | ✅ semua status | ✅ | ✅ | ✅ (kecuali yang ia ajukan sendiri) | ✅ |
| Perencana | ✅ semua status | ✅ | ✅ | – | ✅ |
| Manajemen | ✅ semua status | – | – | ✅ | ✅ |
| Agronomi, Pembibitan | ✅ hanya yang **berlaku** | – | – | – | ✅ |
| Operasional kebun | ✅ hanya yang berlaku, kebunnya sendiri | – | – | – | – |
| Pengadaan | – | – | – | – | – |

---

## Langkah 1 · Jalankan migrasi dan seed

1. `http://localhost/phpmyadmin` → database `elp_replanting` → tab **Import**.
2. Import `database/migrations/0401_ds02_master_plan.sql`.
3. (Lokal saja) Import `database/seeds/0401_seed_contoh_rencana.sql`.

Keduanya aman dijalankan ulang. *(Di komputer ini keduanya sudah dijalankan pada 6 Des 2026.)*

## Langkah 2 · Jalankan cek otomatis

Tab **SQL** → tempel seluruh isi `database/checks/M04_cek.sql` → **Go**. Harus muncul **20 baris OK**, antara lain:
- A8: rumus kriteria 2027 → `UMUR,SPH / - / UMUR` (A04 / A01 / D04)
- B2: berlaku 2026 → **7 blok / 220,59 ha**
- B3: menunggu persetujuan → **1 rencana / 4 blok / 138,20 ha**
- B4: kandidat 2027 yang belum direncanakan → **KBN02-AFD02-D04**

Jalankan juga `M01_cek.sql`, `M02_cek.sql`, `M03_cek.sql`: tetap OK semua (sebelum Langkah 4 menyetujui rencana).

## Langkah 3 · Coba sebagai Perencana

1. Login `planner.demo` → menu **DS-02 Master plan RP** → saringan **Tahun RP 2027**.
2. **Cek berhasil:** kartu *Kandidat belum direncanakan* = **1 blok (32,30 ha)**; tabel kandidat paling atas **KBN02-AFD02-D04 · Belum direncanakan** dengan tombol **Masukkan**.
3. Klik **Masukkan** → klik **Tambah blok** tanpa mengisi → pesan muncul di bawah Bulan tumbang dan Bulan tanam.
4. Pilih tumbang *Sep 2027*, tanam *Jan 2028* → simpan. Blok masuk draf 2027 KBN02, tercatat di Log aktivitas sebagai *Blok masuk master plan*.
5. Centang **Tampilkan juga blok TM di luar kriteria** → tambahkan C01 ke draf tanpa alasan → klik **Ajukan ke Manajemen** → ditolak: *isi alasan khusus untuk C01*. Keluarkan C01 (atau isi alasannya).
6. **Ajukan ke Manajemen** → status *Menunggu persetujuan*, tombol Ubah/Keluarkan hilang.

## Langkah 4 · Coba sebagai Manajemen

1. Login `mgmt.demo` → muncul pesan kuning *2 rencana menunggu persetujuan Anda* → **Buka**.
2. Rencana 2027 KBN02 → **Kembalikan** dengan catatan, mis. *D03 tunggu hasil sampling tanah* → kembali ke draf dengan pesan merah untuk Perencana.
3. Rencana 2027 KBN01 → **Setujui** → konfirmasi menyebut *4 blok, 138,20 ha* → status **Berlaku**, kartu *Berlaku 2027* = 4 blok.
4. Login `planner.demo` → buka 2027 KBN01 → **Buat revisi** → draf v2 berisi 4 blok; v1 tetap berlaku sampai v2 disetujui.

> Setelah Langkah 3–4, baris B di `M04_cek.sql` boleh GAGAL (data contoh sudah berubah). Baris A, C, D harus tetap OK.

## Langkah 5 · Coba hak akses

- `agronomi.demo` / `bibit.demo`: hanya rencana **Berlaku** yang terlihat, tanpa tombol Buat/Ajukan/Setujui.
- `kebun.demo`: hanya rencana berlaku KBN01, tanpa Unduh CSV.
- `proc.demo`: menu DS-02 tidak muncul; membuka `ds02.html` langsung → **Akses ditolak**.

---

## Hasil uji (6 Des 2026, MariaDB 10.4.32, akun admin)

| Uji | Hasil |
|---|---|
| Migrasi & seed dijalankan 2x | ✅ tanpa error, data tidak ganda (4 rencana, 14 blok, 9 jejak) |
| `M04_cek.sql` | ✅ 20/20 OK |
| Penjaga database (13 uji dalam transaksi yang dibatalkan): hapus rencana, ubah yang disetujui, setujui sendiri, DRAFT langsung disetujui, blok ke rencana disetujui, blok kebun lain, tumbang tahun lain, tanam sebelum tumbang, blok di 2 tahun, 2 draf tahun sama, ajukan tanpa alasan, hapus jejak, batal tanpa alasan | ✅ semua ditolak dengan pesan jelas |
| Revisi → ajukan → setujui di database (dalam transaksi yang dibatalkan): v1 → DIGANTI, v2 berlaku, blok TM → RENCANA_RP | ✅ |
| API (17 uji): validasi bulan & jarak 18 bulan, duplikat, blok di luar kriteria, ajukan tanpa alasan, ubah saat diajukan, **setujui oleh pengaju sendiri → PEMBUAT_SAMA**, kembalikan tanpa catatan, tarik, buat rencana ganda, revisi dari DIAJUKAN | ✅ sesuai harapan; draf contoh dikembalikan seperti semula |
| Halaman: KPI, pesan "menunggu persetujuan Anda", tabel rencana, kandidat, panel detail, validasi form | ✅ |
| Lebar HP 375px: tanpa geser horizontal | ✅ |
| Error JavaScript di console | ✅ tidak ada |
| Belum diuji | ⏳ Langkah 3–5 dengan akun demo per peran (password demo sudah diganti pemilik) |

---

## Keputusan desain & alternatifnya

| Topik | Dipakai sekarang | Alternatif | Kapan pindah |
|---|---|---|---|
| Satuan persetujuan | Per **tahun × kebun** | Satu master plan per tahun untuk semua kebun | Bila Manajemen selalu menyetujui seluruh perusahaan sekaligus dalam satu rapat |
| Kriteria kandidat | Umur **atau** SPH (salah satu cukup) | Keduanya wajib (umur **dan** SPH) | Bila Perencana memutuskan begitu; cukup ubah `fn_ds02_kriteria` |
| Umur dihitung | Pada **tahun RP** (2027 − tahun tanam) | Umur hari ini | Tidak disarankan: rencana 2028 akan melewatkan blok yang baru cukup umur |
| Perubahan setelah disetujui | **Revisi berversi** (v1 → v2, v1 tetap tercatat) | Buka kunci dan ubah langsung | Tidak disarankan: hilang jejak apa yang pernah disetujui |
| Data tanah belum terkini | Peringatan saja | Blokir pengajuan | Bila SOP mewajibkan analisa tanah terkini sebelum masuk rencana |
| Rincian waktu | Bulan tumbang + bulan tanam | Tanggal per tahap (tumbang, chipping, lubang, tanam) | Di M08 bila operasional butuh rincian tahapan |
| Luas rencana | Seluruh luas blok (salinan saat diajukan) | Sebagian blok (replanting bertahap) | Bila ada blok yang direplanting sebagian |
| Status master blok | Disinkronkan otomatis saat disetujui | Diubah manual oleh Admin | Tidak disarankan: status bisa tidak sama dengan rencana |
| Prioritas / urutan blok | Diurutkan menurut bulan tumbang | Kolom skor prioritas (umur, SPH, Ganoderma, produksi) | Bila ada data produksi/penyakit per blok (M10) |

## Checklist selesai M04

- [x] Migrasi 0401 jalan tanpa error, aman diulang
- [x] Seed contoh masuk (2 disetujui, 1 diajukan, 1 draf)
- [x] `M04_cek.sql`: 20 baris **OK**
- [x] Penjaga database & API menolak data salah dan "setujui sendiri"
- [x] Menu DS-02 aktif; perubahan tercatat di Log aktivitas (11 kode aksi `RENCANA_*`)
- [x] Halaman lolos checklist skill `elp-ui` untuk akun admin (4 keadaan, form, HP 375px, tanpa error console)
- [x] Uji Langkah 3–5 dengan akun demo per peran (2026-12-06, dikonfirmasi pemilik)
- [x] `M01_cek` / `M02_cek` / `M03_cek` dijalankan ulang, tetap OK (18/13/14)
- [x] Commit `M04: DS-02 master plan RP` dan push ke GitHub, lalu ubah M04 di ROADMAP menjadi ✅

## Catatan untuk modul berikutnya

- **M05 (Kebutuhan kecambah):** baca **`v_ds02_berlaku`** saja (blok, luas, jenis tanah, `target_tanam`). Jangan baca `ds02_rencana_blok` langsung, agar draf tidak ikut dihitung. Jadwal semai = `target_tanam` − `UMUR_BIBIT_SIAP_TANAM`.
- **M08 (Eksekusi):** realisasi tumbang/tanam dibandingkan dengan `target_tumbang` / `target_tanam`; saat mulai dikerjakan, status blok `RENCANA_RP` → `PROSES_RP`.
- **M12 (Dashboard):** `v_ds02_rencana` sudah punya jumlah tanda perhatian per rencana.
- **Pelajaran collation:** hasil fungsi SQL yang berupa teks (mis. `fn_ds02_kriteria`) dibandingkan dengan `''` dari koneksi PHP memicu *Illegal mix of collations*. Pakai `CHAR_LENGTH(x) > 0` atau bandingkan di PHP.
- **Kode aksi log** hanya huruf A–Z dan `_` (lihat `CLAUDE.md`).
