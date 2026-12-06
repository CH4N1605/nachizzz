// Wan: isi staging key daripada Dashboard projek V2 (nachizzz-v2-staging).
//
// Pemilihan persekitaran mengikut hostname, dengan gagal-tutup:
//   - localhost / 127.0.0.1 → V2 staging.
//   - Host produksi eksplisit → konfigurasi produksi.
//   - Preview diluluskan → V2 STAGING (live: false) — preview menguji
//     data rekaan staging, bukan produksi. Senarai kekal kosong sehingga
//     hostname preview Netlify diluluskan.
//   - Host lain (termasuk lookalike) → ralat SEBELUM createClient() atau
//     sebarang permintaan Supabase.
const productionHosts = ['nachizzz.netlify.app'];
const approvedPreviewHosts = [];

const staging = {
  url: 'https://ciihubvebzzgvjrwcevs.supabase.co',
  key: 'sb_publishable_Z8kVPBsi8bWvC2L873SGnw_VgemVyoI',
};
const production = {
  url: 'GANTI_URL_PRODUKSI',
  key: 'GANTI_PUBLISHABLE_KEY_PRODUKSI',
};

function resolveConfig(hostname) {
  if (hostname === 'localhost' || hostname === '127.0.0.1') {
    return { config: staging, live: false };
  }
  if (productionHosts.includes(hostname)) {
    return { config: production, live: true };
  }
  if (approvedPreviewHosts.includes(hostname)) {
    // Preview yang diluluskan menguji konfigurasi STAGING (live: false),
    // bukan produksi — data rekaan sahaja.
    return { config: staging, live: false };
  }
  return null;
}

function projectRef(url) {
  if (typeof url !== 'string') return null;
  const match = /^https:\/\/([a-z0-9-]+)\.supabase\.co\/?$/.exec(url.trim());
  return match ? match[1] : null;
}

export function connect({ seller = false } = {}) {
  const resolved = resolveConfig(window.location.hostname);
  if (!resolved) {
    throw new Error('Alamat ini tidak dibenarkan menggunakan aplikasi NACHIZZZ.');
  }
  const { config, live } = resolved;
  const url = config.url.replace(/\/$/, '');
  // Bandingkan rujukan projek selepas kedua-dua URL dinormalkan
  // (slash akhir dibuang) supaya trailing slash tidak mengelirukan.
  const productionRef = projectRef(production.url.replace(/\/$/, ''));
  const stagingRef = projectRef(staging.url.replace(/\/$/, ''));
  const sharedProject = productionRef !== null && productionRef === stagingRef;
  if (!/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(url) ||
      !/^sb_publishable_[A-Za-z0-9_-]+$/.test(config.key) ||
      sharedProject) {
    throw new Error('Konfigurasi Supabase untuk alamat ini belum lengkap.');
  }
  if (!window.supabase?.createClient) {
    throw new Error('SDK gagal dimuatkan. Semak internet dan muat semula halaman.');
  }

  if (!live) {
    const notice = document.createElement('p');
    notice.textContent = 'Mod ujian. Gunakan data rekaan sahaja.';
    document.querySelector('main').prepend(notice);
  }
  return window.supabase.createClient(url, config.key, {
    auth: {
      persistSession: false,
      autoRefreshToken: seller,
      detectSessionInUrl: false,
    },
  });
}
