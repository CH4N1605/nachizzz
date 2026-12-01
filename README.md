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

## Pasukan dan kredit

Ihsan (integrasi), Wan (backend), Arfa (laman pelanggan), Pah (seller dan QA).
Kontrak di CONTRACT.md. Supabase JS v2 melalui jsDelivr, lesen MIT.
https://github.com/supabase/supabase-js
Foto produk boleh ditambah selepas izin penjual. Rekod kredit foto di sini.
Simpan bukti pilot dan butiran penyertaan dalam folder pasukan terhad.
