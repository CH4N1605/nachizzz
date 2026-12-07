// Host dan projek Supabase yang diluluskan untuk NACHIZZZ.
const productionHostname = 'nachizzz.netlify.app';
const approvedPreviewHosts = [];

const stagingProjectRef = 'ciihubvebzzgvjrwcevs';
const legacyMvpProjectRef = 'hiyuionstbqomocdjqdb';
// Isi ref projek produksi yang telah disahkan. Nilai kosong menutup produksi.
const productionProjectRef = 'vqwvjvcuooegttfwzjwn';

export function isLoopback(hostname) {
  return hostname === 'localhost' || hostname === '127.0.0.1';
}

export function resolveEnvironment(hostname) {
  if (hostname === productionHostname) return 'production';
  if (isLoopback(hostname) || approvedPreviewHosts.includes(hostname)) return 'staging';
  return null;
}

export function approvedSupabaseUrl(environment) {
  if (environment === 'staging') return `https://${stagingProjectRef}.supabase.co`;
  if (environment !== 'production' || !/^[a-z0-9]{20}$/.test(productionProjectRef) ||
      productionProjectRef === stagingProjectRef || productionProjectRef === legacyMvpProjectRef) {
    return null;
  }
  return `https://${productionProjectRef}.supabase.co`;
}
