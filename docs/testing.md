# Log ujian NACHIZZZ

Isi satu baris selepas setiap percubaan. Data rekaan di staging.
Jangan salin nama sebenar, sesi Auth, kod tuntutan atau kata laluan.

| ID | Tarikh MYT | Commit | Persekitaran | Langkah | Jangkaan |
| --- | --- | --- | --- | --- | --- |
| | | | | | |

| ID | Hasil sebenar | Pass/Fail | Pemilik | Retest |
| --- | --- | --- | --- | --- |
| | | | | |

Bukti sensitif disimpan secara terhad di luar repo. Catat keputusan selepas
retest dan pautkan isu yang boleh dikongsi. Guna ID ujian daripada manual.

## Senarai semak ujian seller UI (Pah)

Jalankan `py -m http.server 5500 --directory public --bind 127.0.0.1` dan
buka `http://localhost:5500/seller.html`. Tandakan setiap item selepas uji.
Ujian melibatkan log masuk sebenar perlu menunggu konfigurasi Supabase
staging oleh Wan; jangan tanda lulus sebelum betul-betul diuji.

- [ ] S1 — Antara muka log masuk: skrin log masuk muncul dahulu dengan
      latar `seller-bg.jpg`, kad putih lut sinar dan tajuk serif putih.
- [ ] S2 — `seller-message` wujud di luar panel, ada `aria-live="polite"`,
      dan memapar mesej sambungan/log masuk daripada `js/seller.js`.
- [ ] S3 — `seller-panel` kekal tersembunyi (atribut `hidden`) sebelum log
      masuk berjaya; CSS tidak memaksanya papar semasa `hidden`.
- [ ] S4 — Semua ID kontrak wujud dan unik: `login-form`, `login-button`,
      `seller-email`, `seller-password`, `seller-message`, `seller-panel`,
      `orders-body`, `refresh-orders`, `sign-out`, `prev-page`, `next-page`,
      `page-label`.
- [ ] S5 — Selepas log masuk staging yang sah, `seller-panel` muncul dan
      `orders-body` terisi daripada database, bukan HTML statik.
      (Belum diuji — menunggu Supabase staging.)
- [ ] S6 — Jadual kosong sebelum data dimuatkan: `orders-body` ialah tbody
      kosong dan tiada pesanan rekaan dalam HTML.
- [ ] S7 — Struktur baris pesanan dinamik: rujukan, masa MYT, alias,
      topping (perisa), kuantiti, jumlah MYR (sen ÷ 100), pil status dan
      ruang tindakan (logik daripada `js/seller.js`).
- [ ] S8 — Lima status disokong dengan pil warna masing-masing: Pending,
      Preparing, Ready, Completed, Cancelled (`.status[data-status=…]`).
- [ ] S9 — Butang tindakan status mengikut kontrak: pending → preparing/
      cancelled, preparing → ready/cancelled, ready → completed/cancelled;
      completed dan cancelled tiada butang. Butang "Batal" bertanya dahulu.
- [ ] S10 — `refresh-orders` membaca semula jadual dan mengembalikan mesej
      kepada keadaan normal.
- [ ] S11 — `sign-out` menamatkan sesi, kembali ke skrin log masuk dan
      memerlukan log masuk semula selepas muat semula halaman.
- [ ] S12 — Pagination: `prev-page`/`next-page` berfungsi, `page-label`
      memapar nombor halaman, 20 pesanan sekali; butang dilumpuhkan di
      sempadan.
- [ ] S13 — Responsif desktop (≥ 56rem): sidebar jadi lajur kiri sticky,
      dua lajur dashboard.
- [ ] S14 — Responsif tablet (~48rem): sidebar jadi bar atas, kandungan
      penuh lebar.
- [ ] S15 — Responsif telefon (360px): borang log masuk masih boleh diguna,
      jadual boleh gelongsor mendatar dalam `.table-region`.
- [ ] S16 — Aksesibiliti papan kekunci: Tab sampai ke semua medan dan
      butang dalam susunan logik, fokus kelihatan (`:focus-visible`),
      `table-region` boleh difokus dan berlabel.
- [ ] S17 — Tiada pesanan rekaan, statistik palsu atau keadaan log masuk
      palsu dalam HTML atau CSS.
- [ ] S18 — Keserasian atribut `hidden`: buang/letak semula `hidden` pada
      `seller-panel` melalui DevTools dan pastikan panel hilang/papar
      dengan betul (`common.css` ada `[hidden] { display:none !important; }`).
- [ ] S19 — Keserasian dengan `js/seller.js` Wan: tiada ralat konsol pada
      `seller.html`; semua `getElementById` dalam seller.js jumpai
      sasarannya.
- [ ] S20 — Gaya konsisten: `common.css` dimuat dahulu, tema perang/krim/
      kuning tidak berubah.

## Senarai semak V2 — feature/final-seller-ui (Pah, 2026-12-07)

Nota: **Contract V2 belum wujud** — tiada cawangan yang ada ID seller untuk
Crunch Pass, nombor telefon, kaedah kutipan atau lokasi penghantaran, dan
schema belum ada lajur tersebut. Jadi bahagian V2 dibina sebagai cadangan
reka bentuk dengan penukar tempat jujur ("—") dan kawalan dilumpuhkan.
Tiada ujian berikut ditanda PASS sehingga benar-benar dijalankan.

### A. Polih dashboard (boleh diuji sekarang, tanpa backend)

- [ ] V1 — Skrin log masuk tidak berubah: latar `seller-bg.jpg`, kad putih
      lut sinar, wordmark NACHIZZZ, animasi butang seperti sebelum ini.
- [ ] V2 — Selepas log masuk: header perang gelap dengan garis emas,
      tajuk "Dashboard Penjual", mesej status berkad krim.
- [ ] V3 — Weekly Overview kelihatan dengan enam kad (Total Orders,
      Completed Orders, Completed Packs, Completed Order Value, Cancelled
      Orders, Best-Selling Flavour) — semua papar "—", bukan nombor rekaan.
- [ ] V4 — Butang This Week / Last Week dilumpuhkan (chips pudar) dan
      `overview-message` menerangkan backend belum sambung.
- [ ] V5 — Search "alias or reference" dan "Status filter" kelihatan tetapi
      dilumpuhkan, dengan hint "Enabled after Wan connects Contract V2".
- [ ] V6 — Order Details proposal terbuka/tutup `<details>` dengan betul;
      WhatsApp / Call Customer dilumpuhkan; tiada maklumat peribadi dalam
      HTML statik.
- [ ] V7 — Jadual Orders sedia ada: baris dinamik Wan kekal berfungsi
      (status pills, Preparing/Ready/Batal, pagination) — tiada regresi.
- [ ] V8 — Papan kekunci: Tab melalui sidebar, chips, jadual, butiran
      terkembang; `:focus-visible` kelihatan di semua tempat.

### B. Ujian mudah alih (manual, DevTools device toolbar)

- [ ] V9 — 360px: kad overview 2 lajur atau susun, grid details satu
      lajur, butang chips penuh lebar, jadual boleh gelongsor mendatar.
- [ ] V10 — 768px: sidebar jadi bar atas, kandungan penuh lebar, order
      tools susun dengan kemas.
- [ ] V11 — 1280px: dua lajur dashboard, sticky sidebar, header melebar.

### C. Privasi (wajib selepas backend V2 siap — JANGAN tanda dulu)

- [ ] V12 — Nombor telefon / lokasi / contact hanya dipapar selepas log
      masuk seller yang sah; sumber halaman tidak mengandungi data itu.
- [ ] V13 — Bukan penjual (akaun biasa) tidak nampak panel; `seller-panel`
      kekal `hidden`; RPC/RLS Wan menolak bacaan lajur peribadi.
- [ ] V14 — Butang WhatsApp/Call hanya aktif bila nombor sah wujud; tiada
      nombor dihardcode.
- [ ] V15 — Selepas log keluar, tiada data peribadi kekal dalam DOM.

### D. Pengurusan pesanan V2 (selepas Wan sambung — JANGAN tanda dulu)

- [ ] V16 — Carian alias/rujukan pulangkan barisan betul; tiada hasil
      papar mesej kosong yang jelas.
- [ ] V17 — Penapis status menapis betul bagi kelima-lima status;
      gabungan carian + penapis berfungsi.
- [ ] V18 — Kiraan status dan ringkasan mingguan merentasi seluruh minggu
      (bukan satu halaman), Isnin–Ahad MYT; Last Week betul di sempadan
      bulan/tahun.
- [ ] V19 — Crunch Pass (NZ-XXXXXXXX) dipapar bersama UUID penuh di
      Order Details; pass diterbitkan daripada UUID disahkan sahaja.
- [ ] V20 — Transisi status sedia ada tidak berubah (pending → preparing
      → ready → completed; batal ikut kontrak; stale_status ditolak).

### F. Keperluan perniagaan muktamad (seller disahkan 2026-12-07)

Peraturan disahkan oleh penjual: **Self Pickup** di FST, USIM — yuran
RM0; **Delivery** dalam kawasan Nilai — yuran **RM1 per pesanan**; tiada
minimum order; bayaran dibuat semasa pelanggan menerima pesanan.

Order Details (baris terkembang) mesti memapar: Customer Name, Contact
Number, Crunch Pass, Flavour, Quantity, Subtotal, Delivery Fee, Total
Payment, Order Method (Self Pickup / Delivery), Delivery Location (untuk
delivery sahaja), Order Status, Order Date & Time.

- [ ] V21 — Order Details papar ketiga-belas medan di atas untuk pesanan
      sebenar; medan datang daripada database (harga sebenar), bukan
      pengiraan frontend.
- [ ] V22 — Contoh pengesahan: 2 pek × RM3 = RM6 subtotal + RM1 delivery
      fee = RM7 Total Payment (pesanan delivery sebenar di staging).
- [ ] V23 — Pesanan Self Pickup papar Delivery Fee RM0.00 dan tiada
      Delivery Location (medan disembunyikan atau "—", bukan kosong).
- [ ] V24 — Delivery Location dipapar untuk pesanan delivery sahaja, dan
      hanya dalam kawasan Nilai (backend menolak luar liputan).
- [ ] V25 — Weekly Overview kekal label "Completed Order Value" (laman
      tidak menjejak pengesahan pembayaran); jumlah merentas semua
      pesanan completed termasuk yuran penghantaran RM1.
- [ ] V26 — Bayaran tidak disahkan oleh website: tiada medan "paid" di
      dashboard; penjejakkan bayaran di luar website (tunai semasa
      terima).
- [ ] V27 — Privasi: nama, nombor telefon dan lokasi hanya dalam
      dashboard berautentikasi; tidak dalam halaman awam, sumber halaman
      atau tangkapan skrin untuk submission.

Cadangan medan backend untuk Wan (migrasi ADD COLUMN tak musnah):
`customer_name text`, `contact_number text`, `order_method text`
(`pickup` / `delivery`), `delivery_location text` (NULL untuk pickup),
`delivery_fee_sen int` (0 atau 100 — nilai dari database, bukan frontend;
subtotal dan total kekal `total_sen` terjana di database). Crunch Pass
diterbitkan daripada `order_reference` (NZ- + 8 aksara pertama, konsisten
dengan customer.js) — tidak perlu lajur baru.

### E. Arahan ujian pengguna sebenar

1. Jalankan `py -m http.server 5500 --directory public --bind 127.0.0.1`
   dan buka `http://localhost:5500/seller.html`.
2. Log masuk dengan akaun seller staging Wan. Jika log masuk gagal, catat
   langkah dan mesej — jangan tanda V1/V2 lulus.
3. Semak setiap item A–B di atas dalam susunan; tandakan PASS hanya
   selepas dilihat sendiri. Item C–D menunggu backend Wan.
4. Rekod hasil dalam jadual log di atas fail ini (ID, tarikh MYT, commit,
   langkah, jangkaan, hasil sebenar, Pass/Fail).
5. Uji juga dengan pembaca skrin (contoh Narrator/NVDA) untuk V8 jika
   boleh, dan catat apa-apa yang tidak konsisten.
