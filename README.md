# ELP Replanting Command Center

Dashboard end-to-end replanting kelapa sawit: kondisi tanah, master plan, kecambah, PR/PO/GR, eksekusi, penanaman, dan curah hujan IoT.

## Stack

- XAMPP (Apache + PHP 8.1+ + MariaDB)
- HTML, CSS, JavaScript (ECharts, Leaflet)
- PHP PDO sebagai API JSON

## Menjalankan di komputer lokal

1. Start **Apache** dan **MySQL** di XAMPP Control Panel.
2. phpMyAdmin → Import berurutan: `database/01_schema.sql`, lalu semua file `database/migrations/` dari nomor terkecil (0101 … 0501), lalu `database/seeds/` (hanya lokal).
3. Salin `api/config.example.php` menjadi `api/config.local.php`, sesuaikan bila perlu.
4. Buka http://localhost/elp-replanting/ → halaman login. Akun awal `admin` / `ElpLokal#2026` (wajib diganti saat login pertama).
5. Cek lingkungan tanpa login: http://localhost/elp-replanting/public/cek-lingkungan.html

Panduan per modul ada di `docs/` (M01, M02, …).

**Kebutuhan produk:** [docs/PRD.md](docs/PRD.md) · **Progres modul:** [docs/ROADMAP.md](docs/ROADMAP.md)

## Struktur folder

```
api/        endpoint PHP (JSON)
database/   skema & migrasi SQL
docs/       kartu data, SOP/IK
public/     halaman aplikasi, assets/css, assets/js
```

## Aturan commit

Awali pesan dengan kode modul, contoh `M01: tabel mst_blok`.
