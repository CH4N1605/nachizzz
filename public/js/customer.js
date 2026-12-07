import { connect } from './supabase.js';

// NACHIZZZ | Logik pelanggan V2.
//
// Pesanan dihantar melalui POST /api/place-order (Netlify Function ->
// RPC place_order_v2 pelayan-sahaja). db.rpc('place_order') V1 tidak
// digunakan lagi dan TIADA jatuh-balik kepada V1 jika endpoint gagal.
// db kekal hanya untuk memuatkan menu produk.

// Delivery/COD: diluluskan dalam keperluan perniagaan, tetapi pelayan V2
// semasa (place_order_v2 dalam supabase/schema.sql dan
// netlify/functions/place-order.mjs pada feature/final-backend) masih
// menolak 'delivery' dengan delivery_not_available. Selagi false, UI ini
// tidak menghantar pesanan delivery. Tukar kepada true hanya selepas
// backend sebenar disahkan menyokong delivery (dan yuran RM1 dimigrasi).
const DELIVERY_BACKEND_READY = false;

const byId = (id) => document.getElementById(id);
const form = byId('order-form');
const fields = byId('order-fields');
const product = byId('product-id');
const alias = byId('customer-alias');
const quantity = byId('quantity');
const submit = byId('submit-order');
const retry = byId('retry-order');
const reload = byId('reload-menu');
const total = byId('order-total');
const message = byId('order-message');
const reference = byId('order-reference');
const confirmation = byId('confirmation-card');
const crunchPass = byId('crunch-pass');
const copyButton = byId('copy-reference');
const copyCrunch = byId('copy-crunch');
const copyMessage = byId('copy-message');
let currentReference = '';
let currentCrunch = '';
const summaryNote = byId('summary-note');
const summaryRows = byId('summary-rows');
const summaryFlavour = byId('summary-flavour');
const summaryUnit = byId('summary-unit');
const summaryQuantity = byId('summary-quantity');
const summaryTotalRow = byId('summary-total-row');
const summaryTotal = byId('summary-total');

// Elemen V2 daripada HTML (Arfa). Semua nullable: logik mesti kekal
// selamat walaupun HTML V2 belum dikemas kini.
const phoneInput = byId('contact-phone');
const fulfilmentControl = byId('fulfilment-method');
const deliveryField = byId('delivery-field');
const deliveryLocation = byId('delivery-location');
const agreement = byId('data-agreement');
const summarySubtotal = byId('summary-subtotal');
const summaryDeliveryFee = byId('summary-delivery-fee');

// Elemen V2 mandatori: tanpa semua ini pesanan TIDAK boleh dihantar —
// jangan runtuh, jangan jatuh balik secara senyap kepada kontrak V1
// empat medan yang sudah tidak lagi diterima pelayan.
const REQUIRED_V2_IDS = ['contact-phone', 'fulfilment-method', 'data-agreement'];
const missingV2 = REQUIRED_V2_IDS.filter((id) => !byId(id));
const v2Ready = missingV2.length === 0;
const incompleteNotice = v2Ready ? '' :
  'Borang pesanan baharu belum lengkap — elemen HTML berikut belum wujud lagi: '
  + missingV2.join(', ')
  + '. Pesanan tidak boleh dihantar buat masa ini (menunggu kemas kini HTML).';

// Nota kaedah penerimaan dibuat secara dinamik kerana hanya customer.js
// boleh diubah; ia diletakkan selepas kawalan kaedah.
let fulfilmentNote = null;
if (fulfilmentControl) {
  fulfilmentNote = document.createElement('p');
  fulfilmentNote.className = 'form-note';
  fulfilmentControl.after(fulfilmentNote);
}

const money = new Intl.NumberFormat('ms-MY', {
  style: 'currency', currency: 'MYR',
});
const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

// Pengesahan telefon selari dengan pelayan (pelayan kekal autoriti):
// aksara dibenarkan oleh place-order.mjs ialah [+0-9][0-9 ()\.-]{7,20};
// place_order_v2 membuang pemisah ' ()\.-' kemudian menormalkan awalan
// (+60 / 60 / 0) kepada bentuk +601X dan memerlukan ^\+601[0-9]{8,9}$.
// Ini hanya mengesahkan format taipan — bukan bukti pemilikan nombor.
const PHONE_INPUT_RE = /^[+0-9][0-9 ()\.-]{7,20}$/;
const PHONE_NORMALIZED_RE = /^\+601[0-9]{8,9}$/;

function normalizePhone(raw) {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!PHONE_INPUT_RE.test(trimmed)) return null;
  const digits = trimmed.replace(/[ ()\.-]/g, '');
  let phone;
  if (digits.startsWith('+60')) phone = digits;
  else if (digits.startsWith('60')) phone = '+' + digits;
  else if (digits.startsWith('0')) phone = '+60' + digits.slice(1);
  else return null;
  return PHONE_NORMALIZED_RE.test(phone) ? phone : null;
}

let db, storageKey, refKey, reviewKey, pending, storageBlocked = false;
let legacyPendingKey, legacyRefKey, legacyReviewKey;
let menu = new Map();
let busy = false;
let conflicted = false;

// Yuran delivery 100 sen sekali pesanan (bukan sekilang), mengikut
// keperluan perniagaan yang diluluskan. Anggaran sahaja — harga muktamad
// dikira oleh pelayan dan tidak dihantar oleh klien.
const DELIVERY_FEE_SEN = 100;

function readFulfilment() {
  if (!fulfilmentControl) return null;
  let value = null;
  if (fulfilmentControl instanceof HTMLSelectElement) {
    value = fulfilmentControl.value;
  } else if (fulfilmentControl instanceof HTMLInputElement
             && fulfilmentControl.type === 'radio') {
    const group = form.elements[fulfilmentControl.name];
    if (group && typeof group.length === 'number' && group.length > 0) {
      for (const option of group) {
        if (option.checked) { value = option.value; break; }
      }
    } else if (fulfilmentControl.checked) {
      value = fulfilmentControl.value;
    }
  } else {
    const checked = fulfilmentControl.querySelector('input[type="radio"]:checked');
    if (checked) value = checked.value;
  }
  return (value === 'pickup' || value === 'delivery') ? value : null;
}

function updateFulfilmentNote(method) {
  if (!fulfilmentNote) return;
  if (method === 'delivery') {
    fulfilmentNote.textContent = DELIVERY_BACKEND_READY
      ? 'Penghantaran (COD) kawasan Nilai sahaja. Yuran penghantaran RM1 sekali pesanan.'
      : 'Penghantaran (COD) kawasan Nilai sahaja (yuran RM1 sekali pesanan) — akan dibuka tidak lama lagi. Buat masa ini, sila pilih Self Pickup.';
  } else if (method === 'pickup') {
    fulfilmentNote.textContent = 'Self Pickup di Fakulti Sains dan Teknologi (FST), USIM. Tiada yuran.';
  } else {
    fulfilmentNote.textContent = '';
  }
}

function applyFulfilmentUI() {
  const method = readFulfilment();
  if (deliveryField) deliveryField.hidden = method !== 'delivery';
  if (deliveryLocation) {
    deliveryLocation.disabled = method !== 'delivery';
    if (method !== 'delivery' && 'value' in deliveryLocation) {
      try { deliveryLocation.value = ''; } catch { /* abaikan */ }
    }
  }
  updateFulfilmentNote(method);
}

function deliveryFeeSen() {
  return readFulfilment() === 'delivery' ? DELIVERY_FEE_SEN : 0;
}

function updateSummary() {
  const item = menu.get(product.value);
  const count = quantity.valueAsNumber;
  const valid = item && Number.isInteger(count) && count >= 1 && count <= 10;
  const fee = deliveryFeeSen();
  summaryRows.hidden = !item;
  summaryTotalRow.hidden = !valid;
  if (summarySubtotal) summarySubtotal.textContent = '—';
  if (summaryDeliveryFee) summaryDeliveryFee.textContent = '—';
  if (item) {
    summaryNote.hidden = true;
    summaryFlavour.textContent = item.flavour;
    summaryUnit.textContent = money.format(item.price_sen / 100);
    summaryQuantity.textContent = valid ? String(count) : '—';
    if (summarySubtotal) {
      summarySubtotal.textContent = valid
        ? money.format(item.price_sen * count / 100) : '—';
    }
    if (summaryDeliveryFee) {
      summaryDeliveryFee.textContent = money.format(fee / 100);
    }
    if (valid) summaryTotal.textContent = money.format((item.price_sen * count + fee) / 100);
  } else {
    summaryNote.hidden = false;
  }
}

function updateForm() {
  applyFulfilmentUI();
  updateSummary();
  const item = menu.get(product.value);
  const count = quantity.valueAsNumber;
  const method = readFulfilment();
  const deliveryBlocked = method === 'delivery'
    && (!DELIVERY_BACKEND_READY || !deliveryLocation);
  total.textContent = item && Number.isInteger(count) && count >= 1 && count <= 10
    ? money.format((item.price_sen * count + deliveryFeeSen()) / 100)
    : '—';
  fields.disabled = busy || !!pending || !menu.size || storageBlocked;
  submit.disabled = fields.disabled || !item || !v2Ready || deliveryBlocked;
  retry.hidden = !pending || conflicted;
  retry.disabled = busy;
}

async function loadMenu(notice = '') {
  busy = true;
  reload.hidden = true;
  menu.clear();
  product.replaceChildren(new Option('Pilih topping', ''));
  message.textContent = notice || 'Memuatkan menu…';
  updateForm();
  try {
    const { data, error } = await db.from('products')
      .select('id,flavour,price_sen,is_available')
      .eq('is_available', true).order('flavour');
    if (error) throw error;
    menu = new Map(data.map((item) => [item.id, item]));
    for (const item of menu.values()) {
      const label = item.flavour + ' · ' + money.format(item.price_sen / 100);
      product.add(new Option(label, item.id));
    }
    message.textContent = [notice, menu.size ? '' : 'Pesanan sedang ditutup.']
      .filter(Boolean).join(' ');
    reload.hidden = !!menu.size;
  } catch {
    message.textContent = [notice, 'Menu gagal dimuatkan. Muat semula menu.']
      .filter(Boolean).join(' ');
    reload.hidden = false;
  } finally {
    busy = false;
    updateForm();
  }
}

function crunchPassFrom(text) {
  // Terbit daripada UUID yang telah divalidasi sahaja: NZ- + 8 aksara
  // pertama dalam huruf besar. Kod pendek BUKAN kredensial atau unik
  // terjamin — hanya untuk keselesaan pelanggan menyebut/menunjukkannya.
  return 'NZ-' + text.slice(0, 8).toUpperCase();
}

function showReference(text, { previous = false } = {}) {
  if (!text) {
    confirmation.hidden = true;
    reference.textContent = '';
    crunchPass.hidden = true;
    crunchPass.textContent = '';
    copyButton.hidden = true;
    copyCrunch.hidden = true;
    copyMessage.hidden = true;
    copyMessage.textContent = '';
    currentReference = '';
    currentCrunch = '';
    return;
  }
  confirmation.hidden = false;
  reference.textContent = (previous
    ? 'Rujukan pesanan terdahulu: '
    : 'Rujukan pesanan: ') + text;
  crunchPass.textContent = (previous
    ? 'Crunch Pass terdahulu: '
    : 'Crunch Pass: ') + crunchPassFrom(text);
  crunchPass.hidden = false;
  copyButton.hidden = false;
  copyCrunch.hidden = false;
  copyMessage.hidden = true;
  copyMessage.textContent = '';
  currentReference = text;
  currentCrunch = crunchPassFrom(text);
}

async function copyText(value, label) {
  if (!value) return;
  const version = value;
  try {
    if (!navigator.clipboard?.writeText) throw new Error('no-clipboard');
    await navigator.clipboard.writeText(version);
    if (version !== value) return;
    copyMessage.textContent = label + ' disalin!';
    copyMessage.hidden = false;
  } catch {
    if (version !== value) return;
    copyMessage.textContent = 'Gagal menyalin. Sila pilih teks dan salin secara manual.';
    copyMessage.hidden = false;
  }
}

copyButton.addEventListener('click', () => void copyText(currentReference, 'Rujukan penuh'));
copyCrunch.addEventListener('click', () => void copyText(currentCrunch, 'Crunch Pass'));

// Bentuk pesanan tertangguh V2 yang selamat dihantar semula: lapan medan
// kontrak V2 sahaja, supaya medan luar yang tersimpan tidak bocor ke
// panggilan pelayan. Payload yang disimpan tidak diubah (mutate) semasa
// pemulihan — nilai yang sama dikekalkan termasuk request_id dan
// persetujuan yang telah diberikan untuk pesanan itu.
function sanitizeAttempt(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const name = typeof raw.p_alias === 'string' ? raw.p_alias : '';
  if (!uuid.test(String(raw.p_product_id ?? ''))) return null;
  if (!uuid.test(String(raw.p_request_id ?? ''))) return null;
  if (name.trim().length < 1 || name.trim().length > 40) return null;
  const count = raw.p_quantity;
  if (!Number.isInteger(count) || count < 1 || count > 10) return null;
  const phone = typeof raw.p_contact_phone === 'string' ? raw.p_contact_phone : '';
  if (!PHONE_NORMALIZED_RE.test(phone)) return null;
  const fulfilment = raw.p_fulfilment;
  if (fulfilment !== 'pickup' && fulfilment !== 'delivery') return null;
  let location = raw.p_delivery_location;
  if (fulfilment === 'pickup') {
    if (location !== null && location !== '') return null;
    location = null;
  } else {
    if (typeof location !== 'string') return null;
    location = location.trim();
    if (location.length < 1 || location.length > 200) return null;
  }
  if (raw.p_agreed !== true) return null;
  return {
    p_product_id: String(raw.p_product_id),
    p_alias: name,
    p_quantity: count,
    p_request_id: String(raw.p_request_id),
    p_contact_phone: phone,
    p_fulfilment: fulfilment,
    p_delivery_location: location,
    p_agreed: true,
  };
}

function readSavedAttempt() {
  let text = null;
  let failed = false;
  try {
    text = sessionStorage.getItem(storageKey);
  } catch {
    // Bacaan gagal (penyimpanan mungkin disekat) tidak bermakna tiada
    // pesanan tertangguh — pesanan belum disahkan mungkin masih wujud.
    // Tandakan supaya pengguna dinasihati, bukan dianggap tiada apa-apa.
    failed = true;
  }
  if (text == null) return failed ? { reason: 'read-failed' } : null;
  try {
    return { attempt: JSON.parse(text) };
  } catch {
    return { reason: 'corrupt' };
  }
}

function clearSavedAttempt() {
  try {
    sessionStorage.removeItem(storageKey);
    return true;
  } catch {
    return false;
  }
}

// Amaran pemulihan yang berterusan: disimpan dalam localStorage supaya
// kekal merentasi muat semula halaman sehingga pelanggan sendiri mengaku
// telah menyemak dengan penjual. sessionStorage tidak boleh dipercayai
// dalam keadaan ini (ia punca masalah), jadi localStorage dipilih.
function readReviewNeeded() {
  try {
    return localStorage.getItem(reviewKey) === '1'
      || localStorage.getItem(legacyReviewKey) === '1';
  } catch {
    return false;
  }
}

function writeReviewNeeded() {
  try {
    localStorage.setItem(reviewKey, '1');
  } catch { /* sama sekali gagal — masih ada pengesahan dalam sesi ini */ }
}

function clearReviewNeeded() {
  try {
    localStorage.removeItem(reviewKey);
    localStorage.removeItem(legacyReviewKey);
  } catch { /* abaikan */ }
}

// Butang pengakuan dibuat secara dinamik kerana hanya customer.js
// boleh diubah; ia diletakkan selepas mesej status.
function showReviewRequired(reasonText) {
  storageBlocked = true;
  message.textContent = reasonText;
  updateForm();
  const acknowledge = document.createElement('button');
  acknowledge.type = 'button';
  acknowledge.textContent = 'Saya telah berjumpa penjual';
  acknowledge.className = 'secondary-button';
  acknowledge.addEventListener('click', () => {
    clearReviewNeeded();
    acknowledge.remove();
    storageBlocked = false;
    void loadMenu('Terima kasih. Anda boleh membuat pesanan baharu sekarang.');
  });
  message.after(acknowledge);
}

// Mesej untuk hasil yang tidak pasti: pending dan request_id asal
// dikekalkan supaya cuba semula tidak menduplikasi pesanan.
const RETRY_HINT = 'Pesanan belum dapat disahkan. Klik "RETRY SAME ORDER" untuk '
  + 'menghantar semula pesanan yang sama — ia tidak akan berulang. '
  + 'Jika masalah berterusan, semak dengan penjual.';

// Keputusan muktamad bahawa pesanan TIDAK direkodkan (kontrak V2
// menjamin semua kod ini ditolak sebelum insert). Bersihkan pending
// dengan selamat dan benarkan pesanan baharu.
function definitiveFailure(text) {
  pending = null;
  clearSavedAttempt();
  message.textContent = text;
}

function handleBadRequest(code) {
  switch (code) {
    case 'invalid_order':
      definitiveFailure('Pesanan ditolak. Semak maklumat anda dan cuba lagi.');
      break;
    case 'product_unavailable':
      pending = null;
      clearSavedAttempt();
      void loadMenu('Topping itu sudah tidak tersedia.');
      break;
    case 'delivery_not_available':
      definitiveFailure('Penghantaran (COD) belum tersedia sekarang. Sila pilih Self Pickup dan hantar semula.');
      break;
    case 'delivery_required':
      definitiveFailure('Masukkan lokasi penghantaran sebelum menghantar pesanan.');
      break;
    case 'location_not_needed':
      definitiveFailure('Pesanan Self Pickup tidak memerlukan lokasi. Sila pilih Self Pickup tanpa lokasi.');
      break;
    case 'agreement_required':
      definitiveFailure('Sila tandakan persetujuan perkongsian data sebelum menghantar pesanan.');
      break;
    default:
      // Kod 400 yang tidak dikenali bukan sebahagian kontrak — hasil
      // tidak pasti; kekalkan pending.
      message.textContent = RETRY_HINT;
  }
}

// Pesanan telah disahkan direkodkan oleh pelayan (rujukan UUID sah
// diterima). Dari titik ini kegagalan pembersihan/paparan tidak boleh
// menyebabkan pesanan dilaporkan sebagai gagal.
function confirmed(ref) {
  pending = null;
  clearSavedAttempt();
  try { form.reset(); } catch { /* borang tidak boleh dikosongkan; abaikan */ }
  applyFulfilmentUI();
  try { localStorage.setItem(refKey, ref); } catch { /* storage penuh atau disekat */ }
  try { showReference(ref); } catch { /* elemen paparan tiada; abaikan */ }
  message.textContent = 'Pesanan telah direkodkan. Simpan rujukan ini.';
  void loadMenu('Pesanan telah direkodkan. Simpan rujukan ini.');
}

async function sendOrder() {
  if (busy || !pending || conflicted) return;
  busy = true;
  updateForm();
  message.textContent = 'Sedang menghantar pesanan…';
  try {
    let res;
    try {
      // Laluan relatif asal-sahaja; payload lapan medan V2 tanpa harga
      // dikira klien — harga muktamad ditetapkan oleh pelayan.
      res = await fetch('/api/place-order', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(pending),
      });
    } catch {
      // Rangkaian terganggu: hasil tidak pasti, kekalkan pending.
      message.textContent = RETRY_HINT;
      return;
    }
    const rawText = await res.text();
    let body = null;
    try { body = JSON.parse(rawText); } catch { body = null; }
    const code = (body && typeof body === 'object' && typeof body.error === 'string')
      ? body.error : null;

    if (res.status === 200) {
      const ref = (body && typeof body.reference === 'string') ? body.reference : '';
      if (uuid.test(ref)) {
        confirmed(ref);
      } else {
        // 200 tanpa rujukan UUID sah — jangan anggap disahkan; cuba
        // semula dengan request_id sama adalah selamat (idempotent).
        message.textContent = 'Balasan pelayan tidak lengkap. ' + RETRY_HINT;
      }
      return;
    }

    if (res.status === 429) {
      // Boleh datang daripada RPC (had telefon) atau had IP Netlify —
      // kedua-duanya berlaku sebelum pesanan direkodkan. Hormat
      // Retry-After jika ada; tiada cuba semula automatik.
      let wait = '';
      const secs = Number(res.headers.get('retry-after'));
      if (Number.isFinite(secs) && secs > 0) {
        wait = ' (kira-kira ' + Math.max(1, Math.round(secs / 60)) + ' minit)';
      }
      definitiveFailure('Terlalu banyak percubaan. Sila tunggu' + wait
        + ' sebelum membuat pesanan baharu.');
      return;
    }

    if (res.status === 409 && code === 'request_conflict') {
      conflicted = true;
      message.textContent = 'Percubaan ini bercanggah dengan pesanan sedia ada. Sila semak dengan penjual.';
      return;
    }

    if (res.status === 400 && code) {
      handleBadRequest(code);
      return;
    }

    if (res.status === 405) {
      definitiveFailure('Pesanan tidak diproses (kaedah tidak sah). Muat semula halaman dan cuba lagi.');
      return;
    }
    if (res.status === 413) {
      definitiveFailure('Maklumat pesanan terlalu besar. Pendekkan maklumat dan cuba lagi.');
      return;
    }

    // 503 unknown_error dan status di luar kontrak (termasuk balasan
    // bukan-JSON): hasil tidak pasti — kekalkan pending dan request_id.
    message.textContent = RETRY_HINT;
  } finally {
    busy = false;
    updateForm();
  }
}

form.addEventListener('input', updateForm);
form.addEventListener('change', updateForm);
form.addEventListener('submit', (event) => {
  event.preventDefault();
  if (busy || pending || storageBlocked || !menu.has(product.value)) return;
  if (!v2Ready) {
    message.textContent = incompleteNotice;
    return;
  }
  const name = alias.value.trim();
  const count = quantity.valueAsNumber;
  if (!form.reportValidity() || !name || name.length > 40
      || !Number.isInteger(count) || count < 1 || count > 10) {
    message.textContent = 'Semak nama anda dan kuantiti (1–10 pek).';
    return;
  }
  const phone = normalizePhone(phoneInput.value);
  if (!phone) {
    message.textContent = 'Masukkan nombor telefon bimbit Malaysia yang sah, contoh 012-3456789 atau +60123456789.';
    return;
  }
  const method = readFulfilment();
  if (method !== 'pickup' && method !== 'delivery') {
    message.textContent = 'Pilih kaedah penerimaan: Self Pickup atau Penghantaran.';
    return;
  }
  if (method === 'delivery' && !DELIVERY_BACKEND_READY) {
    message.textContent = 'Penghantaran (COD) belum dibuka buat masa ini. Sila pilih Self Pickup.';
    return;
  }
  let location = null;
  if (method === 'delivery') {
    if (!deliveryLocation) {
      message.textContent = 'Borang belum lengkap untuk penghantaran (lokasi penghantaran tiada).';
      return;
    }
    location = String(deliveryLocation.value ?? '').trim();
    if (location.length < 1 || location.length > 200) {
      message.textContent = 'Masukkan lokasi penghantaran dalam kawasan Nilai (1–200 aksara).';
      return;
    }
  }
  if (!agreement || !agreement.checked) {
    message.textContent = 'Sila tandakan persetujuan perkongsian data sebelum memesan.';
    return;
  }
  let requestId = '';
  try {
    requestId = crypto.randomUUID();
  } catch {
    message.textContent = 'Gagal menyediakan pesanan. Gunakan pelayar biasa melalui HTTPS.';
    return;
  }
  const attempt = {
    p_product_id: product.value,
    p_alias: name,
    p_quantity: count,
    p_request_id: requestId,
    p_contact_phone: phone,
    p_fulfilment: method,
    p_delivery_location: location,
    p_agreed: true,
  };
  if (!uuid.test(attempt.p_product_id) || !uuid.test(attempt.p_request_id)) {
    message.textContent = 'Pesanan tidak lengkap. Muat semula halaman dan cuba lagi.';
    return;
  }
  try {
    // Data peribadi (telefon, lokasi) hanya disimpan sementara dalam
    // sessionStorage tab ini untuk membolehkan pemulihan idempotent;
    // tidak pernah dalam localStorage dan dibuang selepas keputusan
    // muktamad. Tanpa sandaran ini jangan hantar — request_id hilang
    // boleh menyebabkan pesanan berganda.
    sessionStorage.setItem(storageKey, JSON.stringify(attempt));
  } catch {
    message.textContent =
      'Pesanan belum dihantar. Penyimpanan pelayar tidak tersedia sekarang — cuba muat semula halaman, atau gunakan pelayar/tab biasa (bukan mod peribadi) sebelum memesan.';
    return;
  }
  pending = attempt;
  showReference(null);
  void sendOrder();
});
retry.addEventListener('click', sendOrder);
reload.addEventListener('click', () => {
  if (!busy && !pending) void loadMenu(incompleteNotice);
});

try {
  db = connect();
  // Kunci dipisahkan mengikut projek (persekitaran, melalui URL Supabase)
  // dan versi kontrak (v2) supaya data pending V1 lama tidak pernah
  // dianggap sebagai pesanan V2 dan tidak dihantar semula secara automatik.
  storageKey = 'nachizzz.v2.pending.' + db.supabaseUrl;
  refKey = 'nachizzz.v2.reference.' + db.supabaseUrl;
  reviewKey = 'nachizzz.v2.review.' + db.supabaseUrl;
  legacyPendingKey = 'nachizzz.pending.' + db.supabaseUrl;
  legacyRefKey = 'nachizzz.reference.' + db.supabaseUrl;
  legacyReviewKey = 'nachizzz.review.' + db.supabaseUrl;
  try {
    let savedReference = null;
    try {
      savedReference = localStorage.getItem(refKey) ?? localStorage.getItem(legacyRefKey);
    } catch { /* bacaan gagal; teruskan tanpa rujukan tersimpan */ }
    if (savedReference && uuid.test(savedReference)) {
      showReference(savedReference, { previous: true });
    }
  } catch { /* storage tidak tersedia; teruskan tanpa rujukan tersimpan */ }

  // Pending V1 warisan pada kunci lama: jangan buang (statusnya mungkin
  // tidak pasti) dan jangan hantar semula ke V2 — tahan pesanan baharu
  // sehingga pelanggan mengaku telah menyemak dengan penjual.
  let legacyPendingText = null;
  try { legacyPendingText = sessionStorage.getItem(legacyPendingKey); } catch { /* abaikan */ }

  const saved = readSavedAttempt();
  if (saved?.attempt) {
    const attempt = sanitizeAttempt(saved.attempt);
    if (attempt) {
      pending = attempt;
      message.textContent =
        'Simpanan pesanan terdahulu belum selesai. Klik "RETRY SAME ORDER" untuk menghantar semula pesanan yang sama — ia tidak akan berulang. Persetujuan data yang anda berikan untuk pesanan ini dikekalkan.';
      void loadMenu('Simpanan pesanan terdahulu belum selesai. Klik "RETRY SAME ORDER" untuk mencuba semula.');
    } else {
      // Simpanan rosak/tidak sah. Buang data yang tidak boleh dihantar
      // semula, tetapi tahan pesanan baharu sehingga pelanggan mengaku
      // telah menyemak dengan penjual — amaran berterusan merentasi
      // muat semula melalui localStorage.
      pending = null;
      writeReviewNeeded();
      const removed = clearSavedAttempt();
      const base = removed
        ? 'Simpanan pesanan terdahulu rosak dan telah dibuang.'
        : 'Simpanan pesanan terdahulu tidak sah dan tidak boleh dibuang.';
      const warning = base +
        ' Kami tidak dapat pastikan sama ada pesanan terdahulu anda telah direkodkan.';
      showReviewRequired(warning);
      void loadMenu(warning);
    }
  } else if (saved?.reason === 'corrupt') {
    pending = null;
    writeReviewNeeded();
    const removed = clearSavedAttempt();
    const warning = (removed
      ? 'Simpanan pesanan terdahulu rosak dan telah dibuang.'
      : 'Simpanan pesanan terdahulu rosak dan tidak boleh dibuang.') +
      ' Kami tidak dapat pastikan sama ada pesanan terdahulu anda telah direkodkan.';
    showReviewRequired(warning);
    void loadMenu(warning);
  } else if (saved?.reason === 'read-failed') {
    // Bacaan sessionStorage gagal. Jangan buang apa-apa (bacaan sahaja
    // gagal) dan tahan pesanan baharu sehingga keadaan selesai.
    const warning = 'Status pesanan terdahulu tidak dapat disemak sekarang. Kami tidak dapat pastikan sama ada ada pesanan anda belum disahkan.';
    showReviewRequired(warning);
    void loadMenu(warning);
  } else if (legacyPendingText) {
    const warning = 'Pesanan versi lama belum selesai dan tidak boleh dihantar semula dalam borang baharu. Kami tidak dapat pastikan sama ada pesanan terdahulu anda telah direkodkan — sila semak dengan penjual dahulu.';
    showReviewRequired(warning);
    void loadMenu(warning);
  } else if (readReviewNeeded()) {
    // Tiada simpanan baharu, tetapi amaran lama (V1 atau V2) belum lagi
    // diakui — kekalkan sehingga pelanggan mengaku telah berjumpa penjual.
    // Mesej amaran dihantar sebagai notis loadMenu supaya tidak
    // ditindih oleh status muatan menu.
    const warning = 'Kami masih menunggu pengesahan anda: sila semak dengan penjual sama ada pesanan terdahulu anda telah direkodkan sebelum memesan semula.';
    showReviewRequired(warning);
    void loadMenu(warning);
  } else {
    void loadMenu(incompleteNotice);
  }
} catch (error) {
  message.textContent = error.message;
}
