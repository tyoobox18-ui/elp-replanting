# Roadmap · ELP Replanting Command Center

**Diperbarui:** 6 Desember 2026 · **Progres:** 6 dari 15 modul selesai (40%) · **Kebutuhan produk:** [PRD.md](PRD.md)

```
M00 M01 M02 M03 M04 M05 M06 M07 M08 M09 M10 M11 M12 M13 M14
 ✅  ✅  ✅  ✅  ✅  ✅  ▶️  ⏳  ⏳  ⏳  ⏳  ⏳  ⏳  ⏳  ⏳
```

Keterangan: ✅ selesai · ▶️ berikutnya · 🔧 sedang dikerjakan · ⏳ belum mulai

---

## Fase & modul

| Fase | Modul | Isi | Butuh | Status | Mulai | Selesai | Bukti selesai |
|---|---|---|---|---|---|---|---|
| **1. Fondasi** | M00 | Setup XAMPP, repo Git, database awal | – | ✅ | 2026-12-04 | 2026-12-04 | commit `7af2f7a` |
| | M01 | Database inti & master: user/peran, kebun, afdeling, blok, stasiun IoT, parameter berversi | M00 | ✅ | 2026-12-04 | 2026-12-04 | `M01_cek.sql` 18/18 OK · `8d74e70` |
| | M02 | Login, hak akses per peran, admin user, log aktivitas, alat reset password, pengaman akses web | M01 | ✅ | 2026-12-04 | 2026-12-05 | `M02_cek.sql` 13/13 OK · `305a5e1` |
| **2. Data replanting** | M03 | DS-01 Kondisi tanah: analisa tanah per blok, tanda kedaluwarsa & pH, riwayat + batal | M02 | ✅ | 2026-12-05 | 2026-12-05 | `M03_cek.sql` 14/14 OK · [M03](M03-ds01-kondisi-tanah.md) |
| | M04 | DS-02 Master plan RP + persetujuan Manajemen (berversi, pembuat ≠ penyetuju) | M03 | ✅ | 2026-12-06 | 2026-12-06 | `M04_cek.sql` 20/20 OK · [M04](M04-ds02-master-plan.md) · `f2e2a6e` |
| | M05 | DS-03 Kebutuhan kecambah (rumus `sp_ds03_hitung` via `fn_param`, penyesuaian beralasan, persetujuan berversi) | M04 | ✅ | 2026-12-06 | 2026-12-06 | `M05_cek.sql` 20/20 OK · [M05](M05-ds03-kebutuhan-kecambah.md) · `0cca329` |
| | M06 | DS-04 Produksi kecambah (PN, MN, afkir) | M05 | ▶️ | | | `M06_cek.sql` |
| | M07 | DS-05 PR · PO · GR, lead time | M05 | ⏳ | | | `M07_cek.sql` |
| | M08 | DS-06 Eksekusi replanting + DS-07 Penanaman | M04, M06 | ⏳ | | | `M08_cek.sql` |
| | M09 | DS-08 Curah hujan IoT (impor data sensor) | M01 | ⏳ | | | `M09_cek.sql` |
| **3. Analisa & laporan** | M10 | ⚠️ Perhitungan KPI rencana vs realisasi + `migrate.php` otomatis _(perlu konfirmasi)_ | M03–M09 | ⏳ | | | `M10_cek.sql` |
| | M11 | Peringatan (alert): deviasi, sensor diam, hujan kurang | M10 | ⏳ | | | `M11_cek.sql` |
| | M12 | Dashboard & peta risiko (ECharts, Leaflet) | M10, M11 | ⏳ | | | `M12_cek.sql` |
| **4. Tata kelola & go-live** | M13 | Panduan data & SOP, pengaturan rumus (pembuat ≠ penyetuju), diagram database | M01–M12 | ⏳ | | | `M13_cek.sql` |
| | M14 | Go-live: server produksi, HTTPS, `app_env=production`, akun demo nonaktif, pelatihan user | M13 | ⏳ | | | Checklist go-live |

**Catatan urutan:** M09 hanya butuh M01, jadi bisa dikerjakan paralel bila data IoT sudah tersedia lebih awal. M07 bisa berjalan bersamaan dengan M06.

---

## Definisi "selesai" untuk setiap modul

Sebuah modul dianggap selesai bila **semua** poin ini terpenuhi:

1. Migrasi `MMnn_*.sql` jalan tanpa error dan tercatat di `sys_migration`
2. File cek `database/checks/Mxx_cek.sql` → **semua baris OK**
3. Menu modul dinyalakan (`sys_menu.tersedia = 1`) dan hanya terlihat oleh peran yang berhak
4. API menolak user tanpa hak (`TIDAK_BERHAK`) dan perubahan data tercatat di log aktivitas
5. Dokumen `docs/Mxx-*.md` ada, checklist di dalamnya dicentang
6. Commit `Mxx: ...` sudah di-push ke GitHub
7. Baris modul di tabel atas diperbarui (status, tanggal, bukti)

---

## Kendala & keputusan terbuka

| Tanggal | Hal | Status |
|---|---|---|
| 2026-12-05 | Isi M10 belum terdokumentasi di repo; perlu disamakan dengan roadmap di Project Claude | Terbuka |
| 2026-12-05 | Nilai parameter awal perlu dikonfirmasi pemilik masing-masing sebelum go-live | Terbuka (M13) |
| 2026-12-05 | Format data IoT curah hujan belum diketahui | Terbuka (sebelum M09) |
| 2026-12-05 | Folder `.git`, `.claude`, `docs` sempat bisa dibuka lewat browser | ✅ Ditutup dengan `.htaccess` |
| 2026-12-05 | Contoh kode aksi log `DS01_SIMPAN` (berisi angka) ditolak CHECK sehingga log hilang diam-diam | ✅ Aturan ditulis di `CLAUDE.md`, contoh diperbaiki |
| 2026-12-05 | Browser memakai CSS/JS lama dari cache setelah pembaruan | ✅ `Cache-Control: no-cache` di `.htaccess` |
| 2026-12-05 | Nilai 3 parameter tanah (umur analisa 3 th, pH 4,0–6,5) perlu dikonfirmasi Agronomi | Terbuka (M13) |
| 2026-12-06 | Kriteria kandidat RP: umur ≥ 25 th **atau** SPH < 100 (bukan "dan"); perlu dikonfirmasi Perencana | Terbuka (M13) |
| 2026-12-06 | Parameter kecambah dibaca nilai hari ini (bukan nilai pada tahun RP); SPH pasir/lainnya memakai SPH mineral. Perlu dikonfirmasi Pembibitan & Agronomi | Terbuka (M13) |
| 2026-12-06 | Fungsi SQL yang mengembalikan teks, dibandingkan dengan `''` dari PHP, gagal *Illegal mix of collations* | ✅ Pakai `CHAR_LENGTH(x) > 0`; dicatat di M04 |

---

## Riwayat

| Tanggal | Kejadian |
|---|---|
| 2026-12-04 | M00 dan M01 selesai |
| 2026-12-05 | M02 selesai; repo terhubung ke GitHub; PRD dan roadmap dibuat |
| 2026-12-05 | CLAUDE.md + skill `elp-ui` (standar UI/UX); M03 DS-01 Kondisi tanah selesai |
| 2026-12-06 | M04 DS-02 Master plan RP dibangun dan diuji (database, API, halaman); menunggu uji peran demo & commit |
| 2026-12-06 | M05 DS-03 Kebutuhan kecambah dibangun dan diuji; kelas tampilan bersama dipindah ke `elp.css` |
| 2026-12-06 | Uji per peran demo lolos; M04 dan M05 selesai |

### Cara memperbarui roadmap ini
Setiap selesai satu modul: ubah status di tabel fase, isi tanggal dan bukti, geser tanda ▶️ ke modul berikutnya di baris progres, tambah satu baris di Riwayat, lalu commit bersama pekerjaan modulnya.
