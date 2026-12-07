============================================================
LANGKAH PASCA-PEMASANGAN (jalankan manual):

1. Cipta akaun seller produksi: Dashboard -> Authentication ->
   Users -> Add user (Auto Confirm ON). Kata laluan pilihan
   seller - jangan masukkan dalam chat/Git.

2. Masukkan UID seller ke allowlist (SQL Editor):
   insert into public.seller_accounts (user_id)
   values ('UID_SELLER_PRODUKSI'::uuid);

3. Sahkan kebenaran RPC:
   anon_v1=f, auth_v1=f (skema sudah revoke V1),
   anon_v2=f, auth_v2=f, service_v2=t (V2 server-only).
   Tiada cutover tambahan diperlukan pada pemasangan segar.

4. Authentication -> Providers -> Email ON;
   Authentication -> Sign Up disable (tiada pendaftaran awam).;
============================================================
