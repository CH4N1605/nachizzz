# NACHIZZZ | Kontrak pembangunan

## Halaman dan pemilikan

- / → public/index.html, css/common.css, css/customer.css, assets/ (Arfa).
- /seller.html → public/seller.html, css/seller.css (Pah).
- js/customer.js, CONTRACT.md, .gitignore, netlify.toml (Ihsan).
- js/supabase.js, js/seller.js, supabase/schema.sql (Wan).
- README.md, docs/testing.md (Pah). Log sebenar tanpa data pelanggan.
- Semua laluan HTML relatif kepada public/. common.css dimuat dahulu.
- SDK Supabase JS v2 dimuat sebelum module halaman. Kedua-dua module guna
  connect() daripada ./supabase.js. Hubungi pemilik sebelum ubah kontrak.

## ID pelanggan

| ID | Jenis / tugas |
| --- | --- |
| order-form | form, dikendalikan customer.js |
| order-fields | fieldset yang dikunci semasa request atau menu kosong |
| product-id | select. value ialah UUID produk |
| customer-alias | input teks. 1 hingga 40 aksara selepas trim |
| quantity | input nombor bulat. 1 hingga 10, asal 1 |
| order-total | anggaran RM menggunakan harga menu |
| submit-order | butang submit. Aktif apabila produk boleh dipilih |
| retry-order | hantar semula payload dan UUID permintaan yang sama |
| reload-menu | ulang semula bacaan menu jika gagal atau tutup |
| order-message | status loading, kosong dan gagal. aria-live |
| order-reference | rujukan UUID yang disahkan RPC. aria-live |

## ID seller

| ID | Jenis / tugas |
| --- | --- |
| login-form, login-button | form dan butang submit |
| seller-email, seller-password | input e-mel dan kata laluan |
| seller-message | mesej status di luar panel. aria-live |
| seller-panel | section bermula dengan hidden |
| orders-body | tbody kosong sehingga bacaan dibenarkan |
| refresh-orders, sign-out | butang muat semula dan log keluar |
| prev-page, next-page, page-label | kawalan halaman, 20 pesanan sekali |

## Jadual dan akses

- products: id UUID PK, flavour text, price_sen int, is_available bool.
  Tetamu baca produk aktif. Seller boleh baca varian yang ditutup.
- orders: id UUID PK, request_id UUID unik, order_reference UUID unik,
  product_id UUID FK, customer_alias text, quantity int, unit_price_sen int,
  total_sen int terjana, status text, created_at dan updated_at timestamptz.
  Seller baca lajur yang diberi geran; request_id kekal dalaman.
- seller_accounts: user_id UUID PK/FK ke auth.users.id. Akaun hanya boleh
  baca sendiri melalui RLS. Wan tambah akaun melalui SQL Editor.
- Gunakan publishable key dalam browser. Jadual menguatkuasakan RLS.
  Tiada geran tulis jadual untuk pengguna browser. Seller mesti di allowlist.
- Semua harga dikira dan disimpan dalam sen. Papar jumlah / 100 sebagai MYR.
- Seller baca id,order_reference,customer_alias,quantity,total_sen,status,
  created_at,products(flavour). Papar masa Asia/Kuala_Lumpur.

## RPC dan format

- place_order({p_product_id UUID, p_alias string, p_quantity integer,
  p_request_id UUID}) → teks UUID rujukan. Harga datang daripada database.
  Input sama dan UUID sama mengembalikan rujukan asal; input berlainan
  dengan UUID sama menghasilkan request_conflict.
- set_order_status({p_order_id UUID, p_expected string, p_next string})
  → teks status baharu. Akses diperiksa dalam fungsi. Status lama yang
  berbeza menghasilkan stale_status.
- pending → preparing → ready → completed.
- pending, preparing, ready → cancelled. completed dan cancelled muktamad.
- Papar data daripada pengguna menggunakan textContent. Selepas ralat atau
  perubahan status, baca semula peti pesanan sebelum tindakan seterusnya.

## Persekitaran

Host produksi disenaraikan dalam productionHosts. Host lain guna projek
staging. Staging hanya data rekaan. URL dan publishable key mengikut projek.
Sesi seller dalam memori; refresh halaman memerlukan login semula.
Retry pelanggan menyimpan payload belum selesai dalam sessionStorage tab
asal hingga rujukan diterima atau input jelas ditolak. Simpan rujukan di
luar tab untuk pickup. Satu varian satu pesanan; had awal 10 pek.
