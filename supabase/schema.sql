-- NACHIZZZ | supabase/schema.sql
-- Pemilik: Wan. Jalankan sekali pada projek staging baharu (lihat README.md).
-- TODO (ikut CONTRACT.md):
--   1. Jadual products: id UUID PK, flavour text, price_sen int, is_available bool
--   2. Jadual orders: id, request_id, order_reference, product_id FK,
--      customer_alias, quantity, unit_price_sen, total_sen, status,
--      created_at, updated_at
--   3. Jadual seller_accounts: user_id UUID PK/FK ke auth.users.id
--   4. RLS pada semua jadual; tiada geran tulis untuk pengguna browser
--   5. RPC place_order({p_product_id, p_alias, p_quantity, p_request_id})
--      -> UUID rujukan; idempoten; request_conflict jika input berbeza
--   6. RPC set_order_status({p_order_id, p_expected, p_next}) -> status baharu
--   7. Trigger updated_at pada orders
bhjhjfjdftfgkhjl
kjjjggl./
gyghfdtrjdtr
hghjfyttftyf
vghdgdg
hmhfh,mjh
fghcgfd
ghyykry