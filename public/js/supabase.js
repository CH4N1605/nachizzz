import { approvedSupabaseUrl, resolveEnvironment } from './supabase-environments.mjs';

const publishableKeys = {
  staging: 'sb_publishable_Z8kVPBsi8bWvC2L873SGnw_VgemVyoI',
  // Isi publishable key daripada projek produksi yang diluluskan.
  production: 'sb_publishable_L_H0A1SlcP0zAQHZm26kTA_UmBnBdJC',
};

export function connect({ seller = false } = {}) {
  const environment = resolveEnvironment(window.location.hostname);
  if (!environment) {
    throw new Error('Alamat ini tidak dibenarkan menggunakan aplikasi NACHIZZZ.');
  }

  const url = approvedSupabaseUrl(environment);
  const key = publishableKeys[environment];
  if (!url || !/^sb_publishable_[A-Za-z0-9_-]+$/.test(key)) {
    throw new Error('Konfigurasi Supabase untuk alamat ini belum lengkap.');
  }
  if (!window.supabase?.createClient) {
    throw new Error('SDK gagal dimuatkan. Semak internet dan muat semula halaman.');
  }

  if (environment === 'staging') {
    const notice = document.createElement('p');
    notice.textContent = 'Mod ujian. Gunakan data rekaan sahaja.';
    document.querySelector('main').prepend(notice);
  }
  return window.supabase.createClient(url, key, {
    auth: {
      persistSession: false,
      autoRefreshToken: seller,
      detectSessionInUrl: false,
    },
  });
}
