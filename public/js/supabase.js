// Wan: isi dengan tepat seperti yang ditunjukkan di Supabase Dashboard.
const productionHosts = ['GANTI_HOST_PRODUKSI'];
const staging = {
  url: 'https://hiyuionstbqomocdjqdb.supabase.co/',
  key: 'sb_publishable_M979druNISVmSbaM8_dwcQ_e4H8EaPp',
};
const production = {
  url: 'GANTI_URL_PRODUKSI',
  key: 'GANTI_PUBLISHABLE_KEY_PRODUKSI',
};

export function connect({ seller = false } = {}) {
  const live = productionHosts.includes(window.location.hostname);
  const config = live ? production : staging;
  const url = config.url.replace(/\/$/, '');
  const sharedProject = production.url.replace(/\/$/, '') === staging.url.replace(/\/$/, '');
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
