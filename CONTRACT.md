# NACHIZZZ | Kontrak pembangunan V2

## Halaman dan pemilikan

- Arfa menjaga public/index.html, public/css/common.css, public/css/customer.css dan public/assets/.
- Pah menjaga public/seller.html, public/css/seller.css, README.md dan docs/testing.md.
- Ihsan menjaga public/js/customer.js, CONTRACT.md, .gitignore dan netlify.toml.
- Wan menjaga public/js/supabase.js, public/js/seller.js, supabase/schema.sql dan netlify/functions/place-order.mjs.
- Laluan aset HTML relatif kepada public/. Muatkan common.css dahulu. Muatkan SDK Supabase JS v2 sebelum modul halaman. Kedua-dua modul guna connect() daripada ./supabase.js.

## Harga, kutipan dan pembayaran

- Spicy dan BBQ berharga RM3.00 sepek. Harga seunit diambil daripada products.price_sen dan disimpan dalam rekod ketika pesanan diterima.
- Self Pickup di Fakulti Sains dan Teknologi (FST), USIM. Caj kutipan 0 sen. Hantar p_fulfilment = 'pickup' dan p_delivery_location = null.
- Delivery/COD tersedia dalam kawasan Nilai. Caj 100 sen bagi satu pesanan, tanpa mengira bilangan pek. Hantar p_fulfilment = 'delivery' dan lokasi sebenar yang jelas di kawasan Nilai. Penjual mengesahkan alamat dalam liputan dengan pelanggan kerana lokasi disimpan sebagai teks.
- Kedua-dua kaedah menerima 1 hingga 10 pek bagi satu varian. Delivery tiada minimum tambahan.
- Pelanggan membayar apabila menerima pesanan. Tiada payment gateway atau pengesahan bayaran dalam sistem.
- Nama untuk pengambilan, nombor telefon dan persetujuan pelanggan wajib bagi pesanan V2. Lokasi wajib bagi delivery sahaja.
- Subtotal = harga seunit × kuantiti. Jumlah akhir = subtotal + caj penghantaran. Dua pek pickup ialah RM6.00. Dua pek delivery ialah RM7.00.
- Pelayar boleh memaparkan anggaran. RPC mengambil harga daripada pangkalan data dan menentukan caj berdasarkan kaedah. Payload tidak mengandungi harga, caj, subtotal atau jumlah.

## ID pelanggan

| ID | Jenis / tugas |
| --- | --- |
| order-form | Form dikendalikan customer.js. |
| order-fields | Fieldset dikunci semasa permintaan atau menu kosong. |
| product-id | Select menggunakan UUID produk. |
| customer-alias | Nama untuk pesanan. Teks 1 hingga 40 aksara selepas trim. |
| quantity | Nombor bulat 1 hingga 10, asal 1. |
| contact-phone | Input tel. Telefon Malaysia dinormalkan pada pelayan. |
| fulfilment-method | Pilihan pickup di FST, USIM atau delivery/COD di Nilai. |
| delivery-field | Ruang lokasi ditunjukkan hanya untuk delivery. |
| delivery-location | Teks 1 hingga 200 aksara selepas trim, wajib untuk delivery. Untuk pickup, payload menghantar null. |
| data-agreement | Checkbox persetujuan wajib. Teks akhir menunggu pengesahan polisi. |
| order-total | Anggaran MYR merangkumi caj kaedah yang dipilih. |
| submit-order | Butang hantar apabila input lengkap. |
| retry-order | Hantar semula payload dan UUID permintaan yang sama. |
| reload-menu | Ulang bacaan menu jika gagal atau tutup. |
| order-message | Status loading, kosong dan gagal. aria-live. |
| order-reference | Rujukan UUID penuh yang disahkan RPC. aria-live. |
| crunch-pass | Kod paparan NZ- diikuti lapan aksara heksadesimal pertama UUID dalam huruf besar. aria-live. |

## ID penjual

ID di bawah sepadan dengan seller.html terakhir (commit 20e008d, Pah). js/seller.js mengisi semuanya daripada RPC; elemen yang tiada diabaikan secara senyap.

| ID | Jenis / tugas |
| --- | --- |
| login-form, login-button | Form dan butang log masuk. |
| seller-email, seller-password | Input e-mel dan kata laluan. |
| seller-message | Mesej aria-live di luar panel. |
| seller-panel | Section bermula dengan hidden. |
| orders-body | Tbody kosong sehingga akses disahkan. |
| refresh-orders, sign-out | Muat semula dan log keluar. |
| prev-page, next-page, page-label | Kawalan halaman, 20 pesanan setiap halaman. |
| order-search, status-filter, search-clear | Carian (debounce 400 ms), penapis status (nilai "all" dihantar sebagai null) dan kosongkan penapis. |
| weekly-overview, week-label | Bahagian dan rentang minggu Weekly Overview. |
| week-this, week-last | Pilihan minggu; week-last menghantar p_week_start Isnin minggu lepas. |
| overview-message | Mesej ralat Weekly Overview (minggu kosong tidak dianggap ralat). |
| stat-total-orders, stat-completed-orders, stat-completed-packs, stat-completed-value, stat-cancelled-orders | Nilai Weekly Overview. |
| detail-customer-alias, detail-contact-phone, detail-crunch-pass, detail-reference, detail-flavour, detail-quantity, detail-fulfilment, detail-delivery-location, detail-subtotal, detail-delivery-fee, detail-total-payment, detail-order-status, detail-order-datetime | Order Details daripada seller_order_search. |
| order-details-note, order-details-proposal | Nota cadangan; nota disembunyikan selepas butiran diisi. |
| wa-customer, call-customer | WhatsApp / telefon diaktifkan hanya dengan telefon yang ada. |
| nav-orders, nav-overview, nav-sales, nav-stock | Navigasi; modul sales/stock di luar skop V2 dan kekal tersembunyi. |

Penjual memaparkan subtotal_sen, delivery_fee_sen dan total_sen daripada pangkalan data, dibahagi 100 dalam MYR. Crunch Pass ialah "NZ-" + 8 hex pertama order_reference. Papar masa dalam Asia/Kuala_Lumpur. Semua maklumat pelanggan dipaparkan menggunakan textContent. Selepas kemas kini status atau ralat, baca semula pesanan sebelum tindakan seterusnya. Tiada data peribadi ditulis ke log pelayar.

## Jadual dan akses

- products menyimpan id UUID, flavour, price_sen dan is_available. Tetamu baca produk aktif. Penjual diluluskan boleh baca produk yang ditutup.
- orders mengekalkan id, request_id yang unik, order_reference UUID yang unik, product_id, customer_alias, quantity, unit_price_sen, status, created_at dan updated_at.
- orders.subtotal_sen ialah integer terjana daripada quantity × unit_price_sen. delivery_fee_sen ialah integer yang disimpan ketika pesanan dibuat. total_sen ialah integer terjana daripada quantity × unit_price_sen + delivery_fee_sen.
- Pesanan yang sudah direkodkan sebelum caj baharu diperkenalkan mengekalkan jumlah asal dengan delivery_fee_sen = 0. Tiada caj dikenakan secara retrospektif.
- Pesanan V2 menyimpan contact_phone, fulfilment, delivery_location dan data_agreed. Pesanan V1/warisan boleh tiada telefon, kaedah dan persetujuan yang direkodkan. Lokasi delivery boleh dikosongkan apabila rekod dianonimkan melalui prosedur pentadbir.
- finalized_at mencatat masa RPC status memuktamadkan pesanan. personal_data_removed_at mencatat masa penganoniman. Pesanan lama tanpa masa muktamad yang boleh disahkan mengekalkan finalized_at = null.
- seller_accounts menggunakan user_id UUID yang merujuk auth.users.id. RLS menghadkan bacaan ke rekod sendiri. Akaun Auth perlu berada dalam senarai penjual sebelum boleh mengurus pesanan.
- RLS dan geran sedia ada melindungi jadual. Tiada geran tulis jadual untuk pelayar. request_id kekal dalaman. Telefon dan lokasi boleh dibaca oleh penjual yang diluluskan melalui seller_order_search. order_phone_rate tertutup kepada peranan pelayar.

## Endpoint dan RPC

- POST /api/place-order ialah Netlify Function dalam netlify/functions/place-order.mjs. Payload JSON maksimum 4,096 bait menggunakan lapan medan RPC di bawah. Respons berjaya HTTP 200 mengandungi { reference: "<UUID penuh>" }.
- Ralat endpoint berbentuk { error: "<kod>" }. HTTP 400 untuk input tidak sah, produk tidak tersedia, lokasi atau persetujuan yang diperlukan. HTTP 405 untuk kaedah selain POST, 409 untuk request_conflict, 413 untuk badan melebihi had dan 429 untuk rate_limited. Konfigurasi hilang/salah atau kegagalan menghubungi RPC memberi HTTP 503. Ralat dalaman menggunakan unknown_error. Pelayar mengendalikan HTTP 429 daripada Netlify walaupun responsnya menggunakan format lain.
- place_order_v2(p_product_id uuid, p_alias text, p_quantity integer, p_request_id uuid, p_contact_phone text, p_fulfilment text, p_delivery_location text, p_agreed boolean) memulangkan UUID rujukan penuh sebagai text. Geran execute khusus untuk service_role, melalui endpoint pelayan. p_agreed wajib true.
- Telefon menerima format 01…, 601… atau +601… dengan pemisah yang dibenarkan. RPC menyimpan format +601 diikuti 8 atau 9 digit. Huruf dan aksara yang tidak dibenarkan ditolak. Lokasi delivery dipangkas sebelum disimpan. RPC menolak jika lokasi delivery kosong atau lokasi pickup diisi.
- Cubaan semula dengan UUID dan input ternormalisasi yang sama memulangkan rujukan asal tanpa membuat pesanan baru, mengubah caj asal atau menambah kiraan per telefon. Input lain, UUID pesanan warisan pada laluan V2, atau rekod yang sudah dianonimkan menghasilkan request_conflict. Persetujuan tetap wajib semasa retry.
- Crunch Pass ialah kod paparan dan boleh bertembung. Gunakan UUID penuh sebagai rujukan utama.
- Endpoint Netlify menetapkan had cadangan staging 10 permintaan setiap 60 saat mengikut IP dan domain. RPC menghadkan dua pesanan berjaya bagi setiap telefon dalam tetingkap 10 minit. Penguatkuasaan Netlify masih perlu diuji pada staging dengan data rekaan.
- set_order_status(p_order_id uuid, p_expected text, p_next text) memulangkan text. Akses terhad kepada penjual diluluskan. Status yang sudah berubah menghasilkan stale_status. Aliran pending → preparing → ready → completed. Batal dibenarkan dari pending, preparing dan ready. Completed dan cancelled muktamad.
- seller_order_search(p_query text default null, p_status text default null, p_page integer default 0) terhad kepada penjual diluluskan. Ia menyokong nama, telefon, UUID penuh dan Crunch Pass. Tapis dahulu, susun created_at desc, id asc dan pulangkan 20 baris setiap halaman. Hasil mengandungi id uuid, order_reference uuid, customer_alias text, contact_phone text, fulfilment text, delivery_location text, quantity integer, subtotal_sen integer, delivery_fee_sen integer, total_sen integer, status text, created_at timestamptz dan flavour text. Harga, caj dan jumlah dalam hasil datang sepenuhnya daripada lajur terjana pangkalan data; js/seller.js tidak membina semula sejarah harga secara tempatan. Jika Crunch Pass bertembung, padanan muncul melalui halaman biasa.
- weekly_overview(p_week_start date default null) terhad kepada penjual diluluskan. Ia memulangkan week_start dan week_end (date), total_orders_placed, completed_orders, completed_packs, completed_value_sen dan cancelled_orders (bigint). Isnin 00:00 inklusif hingga Isnin berikutnya 00:00 eksklusif dalam Asia/Kuala_Lumpur, berdasarkan created_at. Metrik siap menggunakan status semasa. completed_value_sen menjumlahkan total_sen akhir termasuk caj penghantaran. Ia mengukur nilai pesanan siap. Minggu kosong yang berjaya memulangkan sifar. Paparkan ralat bagi pertanyaan yang gagal.

## Data peribadi dan penyimpanan manual

- Kumpul nama, telefon, persetujuan dan lokasi yang diperlukan untuk delivery. Lindungi mengikut keperluan Seksyen 16 yang diberikan pasukan. Kecualikan data pelanggan daripada log, bukti ujian, demo dan submission. Gunakan data rekaan di staging.
- Simpan payload retry hanya selama perlu di tab asal dan kosongkan selepas rujukan diterima atau input ditolak dengan jelas. Semak pengendalian data retry dengan pasukan sebelum membuka V2.
- Cadangan simpanan ialah 30 hari selepas completed atau cancelled, tertakluk kepada kelulusan polisi. Pakai tempoh yang diluluskan sahaja. Tiada proses berjadual.
- Selepas tempoh diluluskan, pentadbir menyemak calon berdasarkan id, status dan finalized_at. Langkau pesanan aktif, rekod yang telah diproses dan pesanan warisan tanpa masa muktamad yang disahkan.
- Dalam SQL Editor pentadbir, pilih ID pesanan yang telah disemak. Contoh untuk satu pesanan apabila polisi 30 hari diluluskan:

      update public.orders
      set customer_alias = 'Data dipadam',
          contact_phone = null,
          delivery_location = null,
          personal_data_removed_at = now()
      where id = 'UUID_DISAHKAN'::uuid
        and status in ('completed', 'cancelled')
        and finalized_at <= now() - interval '30 days'
        and personal_data_removed_at is null
      returning id;

- Semak rekod kekal boleh dicari melalui UUID, dengan kaedah kutipan, status, kuantiti, harga, caj, jumlah dan tarikh pesanan terpelihara. Semak Weekly Overview sebelum dan selepas.
- Semak juga rekod telefon dalam order_phone_rate. Pentadbir boleh memadam rekod yang tetingkap 10 minitnya sudah tamat, menggunakan window_start <= now() - interval '10 minutes'. Rekod bilangan yang diproses tanpa nombor telefon.

## Persekitaran, integrasi dan cutover

- localhost dan 127.0.0.1 serta hostname preview yang diluluskan guna nachizzz-v2-staging. Hanya nachizzz.netlify.app dikhaskan untuk produksi. Host yang tidak diluluskan, konfigurasi tidak lengkap atau rujukan projek yang sama gagal sebelum klien dibuat. Staging dan produksi guna projek Supabase berasingan.
- Browser menyimpan publishable key sahaja. Endpoint menggunakan secret key di Netlify pada persekitaran yang diluluskan, melalui header apikey. Sesi penjual dalam memori dan refresh memerlukan log masuk semula.
- Frontend pelanggan V2 perlu berpindah ke /api/place-order. Selaraskan paparan nama, telefon, kaedah, caj dan persetujuan dengan pemilik frontend. Seller search dan Weekly Overview masih perlu disambungkan pada halaman penjual sebelum ujian integrasi penuh.
- Sebelum V2 dibuka kepada pelanggan, tarik balik geran execute browser untuk place_order V1 pada projek V2. Projek MVP berasingan kekal digunakan oleh laman MVP. Untuk rollback, pulihkan laluan MVP yang diluluskan dan pelihara pesanan, caj serta lajur V2.
- Skema penuh untuk pemasangan baharu. Gunakan migrasi naik taraf PostgreSQL 17 yang diluluskan untuk pangkalan data V2 yang sudah dipasang. Sahkan pesanan lama, jadual produk, akses dan metrik sebelum cutover.
- Selesaikan semakan kontrak dan ujian integrasi staging sebelum sebarang migrasi atau deployment produksi.
