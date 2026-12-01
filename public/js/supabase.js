// Wan: isi dengan tepat seperti yang ditunjukkan di Supabase Dashboard.
const productionHosts = ['GANTI_HOST_PRODUKSI'];
const staging = {
  url: 'GANTI_URL_STAGING',
  key: 'GANTI_PUBLISHABLE_KEY_STAGING',
};
const production = {
  url: 'GANTI_URL_PRODUKSI',
  key: 'GANTI_PUBLISHABLE_KEY_PRODUKSI',
};

export function connect({ seller = false } = {}) {
  const live = productionHosts.includes(window.location.hostname);
  const config = live ? production : staging;
  if (!/^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/.test(config.url) ||
      !/^sb_publishable_[A-Za-z0-9_-]+$/.test(config.key) ||
      (live && production.url === staging.url)) {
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
  return window.supabase.createClient(config.url, config.key, {
    auth: {
      persistSession: false,
      autoRefreshToken: seller,
      detectSessionInUrl: false,
    },
  });
}
