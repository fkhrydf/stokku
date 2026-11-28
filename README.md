# Stokku — Inventory Management System

Stokku adalah sistem manajemen inventaris yang ringan dan siap pakai: katalog produk,
pencatatan mutasi stok masuk/keluar, penyesuaian stok opname, data pemasok, dan dashboard
ringkasan persediaan. Dibangun dengan **JavaScript** murni (Node.js + Express + SQLite),
tanpa build step, tanpa framework front-end, dan tanpa layanan pihak ketiga.

Tampilan sengaja dibuat tenang — palet sage/teal dengan latar krem lembut — agar nyaman
dipakai berjam-jam tanpa melelahkan mata.

---

## Daftar isi

- [Fitur](#fitur)
- [Tumpukan teknologi](#tumpukan-teknologi)
- [Menjalankan proyek](#menjalankan-proyek)
- [Akun awal](#akun-awal)
- [Variabel lingkungan](#variabel-lingkungan)
- [Struktur proyek](#struktur-proyek)
- [Skema database](#skema-database)
- [Dokumentasi API](#dokumentasi-api)
- [Catatan keamanan](#catatan-keamanan)
- [Ekspor data](#ekspor-data)
- [Lisensi](#lisensi)

---

## Fitur

**Landing page** (`/`)
Halaman publik yang menjelaskan produk, fitur, alur kerja, dan tautan ke dashboard.

**Autentikasi** (`/login`)
Login dengan email + password, sesi berbasis cookie `HttpOnly` yang disimpan di database,
dan logout yang menghapus sesi di server.

**Dashboard** (`/app#/dashboard`)
- Nilai persediaan (harga jual dan harga beli), total unit, jumlah produk aktif.
- Jumlah produk yang perlu restock dan produk yang habis.
- Grafik arus barang masuk/keluar tujuh hari terakhir.
- Daftar produk yang menyentuh batas stok minimum.
- Delapan aktivitas mutasi terakhir dan nilai persediaan per kategori.

**Produk**
- CRUD lengkap: SKU, nama, kategori, supplier, satuan, harga jual, harga beli,
  stok, stok minimum, dan lokasi penyimpanan.
- Pencarian (nama/SKU/lokasi), filter kategori, dan filter status stok.
- Pagination di sisi server.
- Status otomatis: **Aman**, **Menipis**, **Habis**.
- Penghapusan bersifat *soft delete* agar riwayat mutasi tetap utuh.
- Ekspor katalog ke CSV (kompatibel Excel, UTF-8 BOM).

**Mutasi stok**
- Tipe `in` (barang masuk), `out` (barang keluar), dan `adjust` (penyesuaian/stok opname).
- Stok dan riwayat diperbarui dalam satu transaksi database.
- Validasi stok tidak boleh minus saat barang keluar.
- Setiap mutasi mencatat jumlah, stok akhir, referensi, catatan, waktu, dan pencatat.
- Filter tipe, pencarian, dan pagination.

**Master data**
- Kategori dengan jumlah produk dan total unit.
- Supplier dengan kontak, telepon, email, dan alamat.
- Penghapusan ditolak (HTTP 409) bila masih dipakai produk.

## Tumpukan teknologi

| Lapisan | Teknologi | Alasan |
| --- | --- | --- |
| Bahasa | JavaScript (ES Modules) | Satu bahasa untuk server dan browser, mudah dipelajari |
| Runtime | Node.js 20+ | Stabil, tanpa kompilasi |
| Web server | Express 5 | Routing dan middleware yang sederhana |
| Database | SQLite via `better-sqlite3` | Tanpa server database, satu berkas, transaksi sinkron |
| Front-end | HTML + CSS + JavaScript vanilla | Tanpa build step, cukup dibuka browser |
| Autentikasi | `scrypt` + tabel sesi | Bawaan Node.js, tanpa dependensi tambahan |

## Menjalankan proyek

Prasyarat: **Node.js 20 atau lebih baru** dan npm.

```bash
# 1. Pasang dependensi
npm install

# 2. Jalankan server
npm start

# 3. Buka di browser
#    Landing page  : http://127.0.0.1:3000
#    Dashboard     : http://127.0.0.1:3000/app
```

Mode pengembangan (server restart otomatis saat berkas diubah):

```bash
npm run dev
```

Saat pertama kali dijalankan, Stokku membuat berkas `data/inventory.db`, akun admin,
dan data contoh (kategori, supplier, produk, serta riwayat mutasi tujuh hari) supaya
dashboard langsung terisi.

Untuk memulai dari database kosong, hentikan server lalu hapus folder `data/` dan
jalankan ulang — data contoh akan dibuat kembali.

## Akun awal

| Email | Password | Peran |
| --- | --- | --- |
| `admin@stokku.id` | `admin12345` | admin |

Ubah sebelum dipakai di server nyata (lihat bagian berikut). Ganti kata sandi dengan
menjalankan ulang pada database baru, atau perbarui hash pada tabel `users`.

## Variabel lingkungan

Semua opsional — nilai default cocok untuk pengembangan lokal.

| Variabel | Default | Keterangan |
| --- | --- | --- |
| `PORT` | `3000` | Port HTTP |
| `HOST` | `127.0.0.1` | Alamat bind. Gunakan `0.0.0.0` di dalam container/server |
| `DB_FILE` | `inventory.db` | Nama berkas di dalam folder `data/` |
| `ADMIN_NAME` | `Admin Stokku` | Nama akun admin yang dibuat saat seeding |
| `ADMIN_EMAIL` | `admin@stokku.id` | Email akun admin |
| `ADMIN_PASSWORD` | `admin12345` | Password akun admin (hanya dipakai saat seeding) |
| `COOKIE_SECURE` | mati | Set `1` bila situs dilayani lewat HTTPS |
| `NODE_ENV` | — | Set `production` di server (mengaktifkan cookie Secure + cache statis) |

Contoh menjalankan dengan konfigurasi sendiri:

```bash
# macOS / Linux
PORT=8080 ADMIN_EMAIL=admin@toko.id ADMIN_PASSWORD=sandiRahasia123 npm start
```

```powershell
# Windows PowerShell
$env:PORT=8080; $env:ADMIN_EMAIL="admin@toko.id"; $env:ADMIN_PASSWORD="sandiRahasia123"; npm start
```

> Catatan: variabel `ADMIN_*` hanya dipakai ketika tabel `users` masih kosong.

## Struktur proyek

```
.
├── server/
│   ├── index.js              # Bootstrap Express, middleware, static, error handler
│   ├── db.js                 # Koneksi SQLite, skema, dan data contoh
│   ├── auth.js               # Sesi, cookie, middleware requireAuth
│   ├── lib/password.js       # Hash & verifikasi password (scrypt)
│   └── routes/
│       ├── auth.js           # /api/auth
│       ├── dashboard.js      # /api/dashboard
│       ├── products.js       # /api/products + mutasi per produk
│       └── inventory.js      # /api/categories, /api/suppliers, /api/movements
├── public/
│   ├── index.html            # Landing page
│   ├── login.html            # Halaman masuk
│   ├── app.html              # Shell dashboard
│   └── assets/
│       ├── css/styles.css    # Token desain, landing page, login
│       ├── css/app.css       # Gaya dashboard
│       └── js/{landing,app}.js
├── data/                     # Database SQLite (dibuat otomatis, tidak di-commit)
├── package.json
└── README.md
```

## Skema database

```
users            (id, name, email, password_hash, role, created_at)
sessions         (token, user_id, created_at, expires_at)
categories       (id, name, description, created_at)
suppliers        (id, name, contact_name, phone, email, address, created_at)
products         (id, sku, name, category_id, supplier_id, unit, price, cost,
                  stock, min_stock, location, is_active, created_at, updated_at)
stock_movements  (id, product_id, user_id, type, quantity, stock_after,
                  note, reference, created_at)
```

Relasi:

- `products.category_id → categories.id` (`ON DELETE SET NULL`)
- `products.supplier_id → suppliers.id` (`ON DELETE SET NULL`)
- `stock_movements.product_id → products.id` (`ON DELETE CASCADE`)
- `stock_movements.user_id → users.id` (`ON DELETE SET NULL`)

## Dokumentasi API

Semua endpoint (kecuali login) memerlukan cookie sesi. Respons error memakai bentuk
`{ "error": "pesan" }`, dan validasi field menambahkan `{ "fields": { "sku": "..." } }`.

### Autentikasi

| Metode | Endpoint | Keterangan |
| --- | --- | --- |
| `POST` | `/api/auth/login` | Body `{ email, password }`, menyetel cookie sesi |
| `POST` | `/api/auth/logout` | Menghapus sesi aktif |
| `GET` | `/api/auth/me` | Data pengguna yang sedang masuk |

### Dashboard

| Metode | Endpoint | Keterangan |
| --- | --- | --- |
| `GET` | `/api/dashboard` | Total, ringkasan hari ini, grafik 7 hari, stok menipis, aktivitas, kategori |

### Produk

| Metode | Endpoint | Keterangan |
| --- | --- | --- |
| `GET` | `/api/products` | Query: `q`, `category`, `status` (`low`/`out`/`safe`), `page`, `limit` |
| `GET` | `/api/products/export.csv` | Unduh katalog sebagai CSV |
| `GET` | `/api/products/:id` | Detail produk + 20 mutasi terakhir |
| `POST` | `/api/products` | Buat produk. Stok awal dicatat sebagai mutasi `in` |
| `PUT` | `/api/products/:id` | Perbarui produk |
| `DELETE` | `/api/products/:id` | Soft delete (`is_active = 0`) |
| `POST` | `/api/products/:id/movements` | Body `{ type: 'in'\|'out'\|'adjust', quantity, note, reference }` |

### Master data & mutasi

| Metode | Endpoint | Keterangan |
| --- | --- | --- |
| `GET/POST` | `/api/categories` | Daftar (dengan jumlah produk) / tambah kategori |
| `PUT/DELETE` | `/api/categories/:id` | Ubah / hapus (409 bila masih dipakai) |
| `GET/POST` | `/api/suppliers` | Daftar supplier / tambah supplier |
| `PUT/DELETE` | `/api/suppliers/:id` | Ubah / hapus (409 bila masih dipakai) |
| `GET` | `/api/movements` | Query: `type`, `product_id`, `q`, `page`, `limit` |

Contoh cepat dengan `curl`:

```bash
curl -c cookies.txt -X POST http://127.0.0.1:3000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"admin@stokku.id","password":"admin12345"}'

curl -b cookies.txt http://127.0.0.1:3000/api/products?status=low
```

## Catatan keamanan

- Password di-hash dengan `scrypt` + salt acak per pengguna, diverifikasi secara
  *timing-safe*.
- Token sesi 32 byte acak, disimpan di database, berlaku 7 hari, dan dikirim sebagai
  cookie `HttpOnly`, `SameSite=Lax`.
- Permintaan `POST/PUT/DELETE` dari origin berbeda ditolak (lapisan CSRF tambahan).
- Semua query memakai *prepared statement* berparameter (aman dari SQL injection).
- Nama header `X-Powered-By` dinonaktifkan dan respons diberi `X-Content-Type-Options`,
  `X-Frame-Options`, serta `Referrer-Policy`.
- Untuk produksi: jalankan di balik HTTPS, set `NODE_ENV=production` dan `COOKIE_SECURE=1`,
  ganti kredensial admin, dan cadangkan folder `data/` secara berkala.

## Ekspor data

Katalog produk dapat diunduh dari tombol **Ekspor CSV** pada halaman Produk, atau langsung:

```
GET /api/products/export.csv
```

Untuk mencadangkan seluruh data, salin berkas `data/inventory.db` (hentikan server
terlebih dahulu agar salinan konsisten).

## Lisensi

Dirilis di bawah lisensi MIT. Lihat berkas [LICENSE](LICENSE).
