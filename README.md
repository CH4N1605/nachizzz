# NACHIZZZ

Laman tempahan nachos dan dashboard penjual oleh IWAS TROOPERS, USIM.
Projek menyokong promosi melalui pautan dan pengurusan pesanan berstatus.

## Mula di komputer

1. Clone repo atau ekstrak ZIP ke folder sendiri. Buka akar repo dalam VS Code.
2. Wan jalankan supabase/schema.sql sekali pada projek staging baharu.
   Aktifkan Email Auth dan Data API. Tutup pendaftaran terbuka.
3. Cipta pengguna ujian melalui Authentication → Users. Di SQL Editor,
   tambah UUID seller kepada public.seller_accounts seperti dalam manual.
4. Isi staging.url dan staging.key di public/js/supabase.js.
   Gunakan Project URL dan publishable key.
5. Jalankan arahan di bawah dari akar projek (gunakan python jika py tiada).

    py -m http.server 5500 --directory public --bind 127.0.0.1

6. Buka http://localhost:5500/ dan http://localhost:5500/seller.html.
   Sambungan internet diperlukan untuk SDK dan Supabase. Ctrl+C hentikan.
7. Isi docs/testing.md selepas jalankan ujian. Gunakan alias rekaan.

## Laluan dan konfigurasi live

- / ialah menu pelanggan. /seller.html ialah dashboard penjual.
- Netlify menerbitkan public/ daripada main, tanpa arahan build.
- Wan isi production.url, production.key dan host tepat dalam
  productionHosts. Gunakan Supabase produksi berasingan.
- Tetapkan Site URL Auth kepada host produksi. Uji semula apabila domain
  ditukar. Jangan masukkan kata laluan, token atau data pelanggan dalam repo.

## Dashboard penjual (Pah)

Halaman `seller.html` dan `css/seller.css` dimiliki Pah. Penjelasan ringkas
untuk ahli baru:

- **Tujuan** — Dashboard penjual ialah ruang untuk penjual NACHIZZZ melihat
  dan mengurus pesanan pelanggan: tukar status pesanan, pantau pesanan
  baharu dan log keluar selepas siap. Ia tidak terbuka kepada pelanggan.
- **Antara muka log masuk** — Borang `login-form` ada medan `seller-email`
  dan `seller-password`. Butang `login-button` dilumpuhkan sehingga
  JavaScript Wan mengaktifkannya. Mesej status (contoh "Sedang log masuk…")
  dipapar di `seller-message` di luar panel, dengan `aria-live` supaya
  pembaca skrin dimaklumkan.
- **Susunan dashboard** — `seller-panel` mula tersembunyi (atribut
  `hidden`) dan hanya muncul selepas log masuk berjaya. Sidebar krim di
  kiri (atau bar atas pada telefon) mengandungi jenama, highlight kuning
  "Pesanan", butang `refresh-orders` (Muat semula) dan `sign-out` (Log
  keluar). Kawalan halaman (`prev-page`, `page-label`, `next-page`)
  menunjukkan 20 pesanan sekali.
- **Jadual pesanan** — `orders-body` ialah tbody kosong. Baris dicipta oleh
  `js/seller.js` dan mengandungi: rujukan pesanan (UUID), masa Asia/
  Kuala_Lumpur, alias pelanggan, perisa topping, kuantiti pek, jumlah MYR
  (sen ÷ 100), pil status berwarna dan ruang tindakan.
- **Status pesanan** — Pending, Preparing, Ready, Completed dan Cancelled.
  Aliran: pending → preparing → ready → completed; pending, preparing dan
  ready boleh dibatalkan; completed dan cancelled muktamad. Setiap status
  ada warna pil sendiri melalui `.status[data-status=…]`.
- **Muat semula dan log keluar** — `refresh-orders` membaca jadual semula
  daripada database; `sign-out` menamatkan sesi dan kembali ke skrin log
  masuk. Kedua-dua logik dalam `js/seller.js` (Wan).
- **Responsif** — Pada skrin ≥ 56rem sidebar jadi lajur kiri tetap
  (sticky); pada skrin kecil ia jadi bar atas dan jadual boleh gelongsor
  mendatar dalam `.table-region`. Skrin log masuk kekal di sebelah kiri
  dengan latar `assets/seller-bg.jpg`.

Nota tanggungjawab: fail ini tiada log masuk sebenar, panggilan database,
kod JavaScript seller atau statistik rekaan — semuanya tanggungjawab Wan
melalui `js/seller.js` dan `js/supabase.js` mengikut CONTRACT.md. Jadual
tidak memaparkan pesanan rekaan; baris hanya muncul daripada data sebenar.

### Cara pratonton dashboard secara tempatan

1. Buka terminal di akar repo dan jalankan:

       py -m http.server 5500 --directory public --bind 127.0.0.1

2. Buka `http://localhost:5500/seller.html` dalam pelayar. Skrin log masuk
   muncul dahulu; panel dashboard hanya kelihatan selepas log masuk
   berjaya (perlu konfigurasi Supabase staging oleh Wan).
3. Untuk semak susun atur panel tanpa data, buang atribut `hidden` pada
   `seller-panel` sementara melalui DevTools (F12 → Elements). Ini untuk
   semak reka letak sahaja — jangan simpan perubahan itu ke git.
4. Uji responsif dengan F12 → device toolbar (Ctrl+Shift+M): cuba 360px,
   768px dan 1280px.

## Pasukan dan kredit

Ihsan (integrasi), Wan (backend), Arfa (laman pelanggan), Pah (seller dan QA).
Kontrak di CONTRACT.md. Supabase JS v2 melalui jsDelivr, lesen MIT.
https://github.com/supabase/supabase-js
Foto produk boleh ditambah selepas izin penjual. Rekod kredit foto di sini.
Simpan bukti pilot dan butiran penyertaan dalam folder pasukan terhad.
