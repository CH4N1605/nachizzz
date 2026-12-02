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
