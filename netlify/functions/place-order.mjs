// NACHIZZZ | Endpoint pelayan untuk place_order_v2 (server-only RPC).
//
// Laluan: POST /api/place-order  (dinyatakan dalam config eksport di bawah —
// Netlify Functions v2 membaca `config` dan mendaftar laluan itu sendiri,
// jadi tiada suntingan netlify.toml diperlukan untuk laluan ini).
//
// Rahsia: service key dibaca daripada environment variable Netlify semasa
// runtime. Ia tidak pernah dalam kod ini, Git, log, atau gerak balas.
// Environment hilang/salah → gagal tutup (503, mesej generik).
//
// Pesanan menerima pickup di FST, USIM atau delivery/COD di Nilai.
// Harga dan caj penghantaran ditentukan oleh RPC.
//
// Anti-spam dua lapis:
//   1. Had IP melalui config.rateLimit Netlify (urus di edge Netlify,
//      merentas semua instance) menggunakan sifat didokumenkan Netlify:
//      windowLimit, windowSize (saat), aggregateBy.
//   2. Had per telefon dalam RPC place_order_v2 (database, muktamad).
//
// THRESHOLD CADANGAN STAGING: 10 permintaan per IP per 60 saat
// (windowLimit: 10, windowSize: 60). NOTA BANDINGAN YANG DIBETULKAN:
// 10/60saat TIDAK lebih ketat daripada 10/10minit versi lama —
// 10/10minit membenarkan 60 permintaan sejam, 10/60saat membenarkan
// 600 sejam. Ia lebih LONGGAR untuk penyerang berterusan tetapi lebih
// ketat untuk ledakan segera (burst). Jika seller mahu kesan lama,
// windowSize boleh dinaikkan (contoh 600 saat) selepas semakan format
// yang diterima Netlify pada staging.

// ===== Konfigurasi laluan + rate limit Netlify (sifat didokumenkan) =====
export const config = {
  path: '/api/place-order',
  rateLimit: {
    windowLimit: 10,          // 10 permintaan
    windowSize: 60,           // per 60 saat (saat, bukan ms)
    aggregateBy: ['ip', 'domain'],
  },
};

// ===== Hostname V2 yang diluluskan secara eksplisit =====
// Projek V2 staging yang disahkan oleh Wan: nachizzz-v2-staging.
// Host MVP lama TIDAK dianggap diluluskan untuk V2. Jika env menunjuk
// ke mana-mana host lain → 503 gagal tutup sebelum panggilan Supabase.
const APPROVED_V2_SUPABASE_HOST = 'ciihubvebzzgvjrwcevs.supabase.co';

// ===== Saiz badan maksimum (bytes) =====
const MAX_BODY_BYTES = 4096;

const ALLOWED_FULFILMENT = ['pickup', 'delivery'];

const UUID_RE = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const PHONE_RE = /^[+0-9][0-9 ()\.-]{7,20}$/;

// ===== Log selamat: tiada telefon, lokasi, atau rahsia =====
function safeLog(message) {
  // Satu-satunya log yang dibenarkan: mesej generik tanpa data permintaan.
  console.log(message);
}

// ===== Baca env — gagal tutup jika hilang/salah =====
function readEnv() {
  const url = process.env.SUPABASE_URL_STAGING;
  const key = process.env.SUPABASE_SERVICE_KEY_STAGING;
  if (!url || !/^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/.test(url)) {
    return null;
  }
  if (!key || typeof key !== 'string' || key.length < 40 || key.includes('publishable')) {
    return null;
  }
  return { url: url.replace(/\/$/, ''), key };
}

// ===== Panggilan RPC melalui native fetch (tiada dependency baharu) =====
// fetchFn disuntik untuk ujian tempatan; produksi guna native fetch.
async function callPlaceOrderV2(env, payload, fetchFn = fetch) {
  const res = await fetchFn(`${env.url}/rest/v1/rpc/place_order_v2`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      // Kunci service (sb_secret_) dihantar melalui header apikey SAHAJA.
      // Authorization sengaja ditiadakan — kunci service tidak pernah
      // berfungsi sebagai subjek pengguna dan PostgREST menerima apikey.
      apikey: env.key,
    },
    body: JSON.stringify(payload),
  });
  const text = await res.text();
  if (!res.ok) {
    // Petakan ralat RPC kepada kod stabil; tiada detail dalaman.
    // PostgREST memulangkan ralat dalam JSON: { message, code, details, hint }.
    // Pengecualian PL/pgSQL (raise exception 'kod') sampai dengan code=P0001
    // dan message=kod. Kod stabil dikenal pasti daripada message.
    let rpcMessage = text.trim();
    let rpcCode = null;
    try {
      const parsed = JSON.parse(rpcMessage);
      if (parsed && typeof parsed === 'object' && typeof parsed.message === 'string') {
        rpcMessage = parsed.message.trim();
        rpcCode = parsed.code ?? null;
      }
    } catch {
      // Bukan JSON (contoh badan telanjang) — guna teks mentah.
    }
    if (rpcMessage === 'request_conflict') return { error: 'request_conflict', status: 409 };
    if (rpcMessage === 'rate_limited') return { error: 'rate_limited', status: 429 };
    if (rpcMessage === 'invalid_order') return { error: 'invalid_order' };
    if (rpcMessage === 'product_unavailable') return { error: 'product_unavailable' };
    if (rpcMessage === 'delivery_not_available') return { error: 'delivery_not_available' };
    if (rpcMessage === 'delivery_required') return { error: 'delivery_required' };
    if (rpcMessage === 'location_not_needed') return { error: 'location_not_needed' };
    if (rpcMessage === 'agreement_required') return { error: 'agreement_required' };
    if (res.status === 401 || res.status === 403) {
      safeLog('place-order: RPC auth rejected');
      return { error: 'unknown_error' };
    }
    safeLog('place-order: RPC failed with status ' + res.status + (rpcCode ? ' code ' + rpcCode : ''));
    return { error: 'unknown_error' };
  }
  let reference;
  try {
    // PostgREST memulangkan skalar RPC sebagai rentetan JSON (berpetik)
    // atau telanjang bergantung pada Accept; tangani kedua-duanya.
    const trimmed = text.trim().replace(/^"|"$/g, '');
    reference = trimmed;
  } catch {
    return { error: 'unknown_error' };
  }
  if (typeof reference !== 'string' || !UUID_RE.test(reference)) {
    return { error: 'unknown_error' };
  }
  return { reference };
}

// ===== Pengesahan medan (lapisan pertama; RPC kekal muktamad) =====
function validate(body) {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    return 'invalid_order';
  }
  const { p_product_id, p_alias, p_quantity, p_request_id,
          p_contact_phone, p_fulfilment, p_delivery_location, p_agreed } = body;
  if (typeof p_product_id !== 'string' || !UUID_RE.test(p_product_id)) return 'invalid_order';
  if (typeof p_request_id !== 'string' || !UUID_RE.test(p_request_id)) return 'invalid_order';
  if (typeof p_alias !== 'string' || p_alias.trim().length < 1 || p_alias.trim().length > 40) return 'invalid_order';
  if (!Number.isInteger(p_quantity) || p_quantity < 1 || p_quantity > 10) return 'invalid_order';
  if (typeof p_contact_phone !== 'string' || !PHONE_RE.test(p_contact_phone)) return 'invalid_order';
  if (!ALLOWED_FULFILMENT.includes(p_fulfilment)) return 'invalid_order';
  if (p_delivery_location !== null && typeof p_delivery_location !== 'string') return 'invalid_order';
  if (p_fulfilment === 'pickup' && p_delivery_location !== null) return 'location_not_needed';
  if (p_fulfilment === 'delivery') {
    const location = p_delivery_location?.trim();
    if (!location) return 'delivery_required';
    if (Array.from(location).length > 200) return 'invalid_order';
  }
  if (p_agreed !== true) return 'invalid_order';
  return null;
}

// ===== Handler terasing (boleh diuji tanpa Netlify) =====
// deps: { fetchFn, envSource } disuntik untuk ujian.
export async function handler(request, deps = {}) {
  const fetchFn = deps.fetchFn ?? fetch;
  const envSource = deps.envSource ?? process.env;
  const json = (status, payload) => new Response(JSON.stringify(payload), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

  // Env gagal tutup — termasuk semakan projek Supabase yang diluluskan.
  // Env mesti menunjuk tepat ke projek staging V2; projek lain → 503
  // sebelum sebarang panggilan Supabase.
  const env = readEnvFrom(envSource);
  if (!env) {
    safeLog('place-order: environment not configured or unapproved project');
    return json(503, { error: 'unknown_error' });
  }

  if (request.method !== 'POST') {
    return json(405, { error: 'invalid_order' });
  }

  // Saiz badan dalam BAIT sebelum penukaran kepada teks: Content-Length
  // (jika ada) diperiksa dahulu sebagai penapis awal.
  const contentLength = Number(request.headers.get('content-length') ?? '0');
  if (contentLength > MAX_BODY_BYTES) {
    return json(413, { error: 'invalid_order' });
  }

  // Baca badan sebagai BAIT (bukan teks) dan periksa panjang bait sebelum
  // decoding — badan melebihi had tidak pernah ditukar kepada rentetan.
  // Ini menangkap badan multibyte dan BOM UTF-8 yang mengira aksara lebih
  // sedikit daripada bait.
  let bodyBytes;
  try {
    bodyBytes = new Uint8Array(await request.arrayBuffer());
  } catch {
    return json(400, { error: 'invalid_order' });
  }
  if (bodyBytes.byteLength > MAX_BODY_BYTES) {
    return json(413, { error: 'invalid_order' });
  }

  let raw;
  try {
    raw = new TextDecoder().decode(bodyBytes);
  } catch {
    return json(400, { error: 'invalid_order' });
  }

  let body;
  try {
    body = JSON.parse(raw);
  } catch {
    return json(400, { error: 'invalid_order' });
  }

  const invalid = validate(body);
  if (invalid) {
    return json(400, { error: invalid });
  }

  // Had IP dikendalikan Netlify melalui config.rateLimit di edge —
  // handler ini tidak mengehadkan IP lagi. Netlify pulangkan 429 sendiri
  // apabila limit tercapai; handler tidak melihat permintaan tersebut.

  const payload = {
    p_product_id: body.p_product_id,
    p_alias: body.p_alias,
    p_quantity: body.p_quantity,
    p_request_id: body.p_request_id,
    p_contact_phone: body.p_contact_phone,
    p_fulfilment: body.p_fulfilment,
    p_delivery_location: body.p_delivery_location ?? null,
    p_agreed: body.p_agreed,
  };

  let result;
  try {
    result = await callPlaceOrderV2(env, payload, fetchFn);
  } catch {
    safeLog('place-order: RPC unreachable');
    return json(503, { error: 'unknown_error' });
  }

  if (result.error) {
    // Kod stabil RPC dipulangkan dengan status yang ditetapkan oleh
    // pemetaan di callPlaceOrderV2 (409 untuk request_conflict,
    // 429 untuk rate_limited, 400 untuk lain); tiada detail dalaman.
    return json(result.status ?? 400, { error: result.error });
  }
  return json(200, { reference: result.reference });
}

// readEnv dibungkus supaya ujian boleh menyuntik envSource.
// Hostname V2 yang diluluskan mesti wujud secara eksplisit, dan URL
// konfigurasi mesti menunjuk TEPAT ke host itu. Jika host diluluskan
// masih belum diisytiharkan (null) atau URL tidak sepadan → null
// (handler pulangkan 503 sebelum panggilan Supabase).
function readEnvFrom(source) {
  const url = source.SUPABASE_URL_STAGING;
  const key = source.SUPABASE_SERVICE_KEY_STAGING;
  if (!APPROVED_V2_SUPABASE_HOST) return null; // gagal tutup: tiada host V2 diluluskan
  if (!url || typeof url !== 'string') return null;
  const normalized = url.replace(/\/$/, '');
  if (normalized !== `https://${APPROVED_V2_SUPABASE_HOST}`) return null;
  if (!key || typeof key !== 'string' || key.length < 40 || key.includes('publishable')) return null;
  return { url: normalized, key };
}

// Eksport default Netlify Functions v2: pembungkus nipis yang memanggil
// handler dinamakan dengan permintaan sahaja (env dibaca daripada
// process.env di dalam handler). Kekalkan handler dinamakan untuk ujian
// tempatan ber-mock.
export default async function placeOrder(request) {
  return handler(request);
}
