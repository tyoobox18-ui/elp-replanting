# ELP Replanting Command Center

Dashboard end-to-end replanting kelapa sawit: kondisi tanah, master plan, kecambah, PR/PO/GR, eksekusi, penanaman, dan curah hujan IoT.

## Stack

- XAMPP (Apache + PHP 8.1+ + MariaDB)
- HTML, CSS, JavaScript (ECharts, Leaflet)
- PHP PDO sebagai API JSON

## Menjalankan di komputer lokal

1. Start **Apache** dan **MySQL** di XAMPP Control Panel.
2. Jalankan `database/01_schema.sql` di HeidiSQL atau phpMyAdmin.
3. Salin `api/config.example.php` menjadi `api/config.local.php`, sesuaikan bila perlu.
4. Buka http://localhost/elp-replanting/

## Struktur folder

```
api/        endpoint PHP (JSON)
database/   skema & migrasi SQL
docs/       kartu data, SOP/IK
public/     halaman aplikasi, assets/css, assets/js
```

## Aturan commit

Awali pesan dengan kode modul, contoh `M01: tabel mst_blok`.
