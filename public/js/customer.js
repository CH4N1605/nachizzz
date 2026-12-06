import { connect } from './supabase.js';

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
const money = new Intl.NumberFormat('ms-MY', {
  style: 'currency', currency: 'MYR',
});
const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
let db, storageKey, refKey, reviewKey, pending, storageBlocked = false;
let menu = new Map();
let busy = false;
let conflicted = false;

function updateSummary() {
  const item = menu.get(product.value);
  const count = quantity.valueAsNumber;
  const valid = item && Number.isInteger(count) && count >= 1 && count <= 10;
  summaryRows.hidden = !item;
  summaryTotalRow.hidden = !valid;
  if (item) {
    summaryNote.hidden = true;
    summaryFlavour.textContent = item.flavour;
    summaryUnit.textContent = money.format(item.price_sen / 100);
    summaryQuantity.textContent = valid ? String(count) : '—';
    if (valid) summaryTotal.textContent = money.format(item.price_sen * count / 100);
  } else {
    summaryNote.hidden = false;
  }
}

function updateForm() {
  updateSummary();
  const item = menu.get(product.value);
  const count = quantity.valueAsNumber;
  total.textContent = item && Number.isInteger(count) && count >= 1 && count <= 10
    ? money.format(item.price_sen * count / 100)
    : '—';
  fields.disabled = busy || !!pending || !menu.size || storageBlocked;
  submit.disabled = fields.disabled || !item;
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

// Bentuk pesanan tertangguh yang selamat dihantar semula: hanya empat
// medan RPC sahaja, supaya medan luar yang tersimpan tidak bocor ke
// panggilan database.
function sanitizeAttempt(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const alias = typeof raw.p_alias === 'string' ? raw.p_alias : '';
  if (!uuid.test(String(raw.p_product_id ?? ''))) return null;
  if (!uuid.test(String(raw.p_request_id ?? ''))) return null;
  if (alias.trim().length < 1 || alias.length > 40) return null;
  const count = raw.p_quantity;
  if (!Number.isInteger(count) || count < 1 || count > 10) return null;
  return {
    p_product_id: String(raw.p_product_id),
    p_alias: alias,
    p_quantity: count,
    p_request_id: String(raw.p_request_id),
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
    return localStorage.getItem(reviewKey) === '1';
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

async function sendOrder() {
  if (busy || !pending || conflicted) return;
  busy = true;
  updateForm();
  message.textContent = 'Sedang menghantar pesanan…';
  try {
    const { data, error } = await db.rpc('place_order', pending);
    if (error?.message === 'request_conflict') {
      conflicted = true;
      message.textContent = 'Percubaan ini bercanggah. Semak dengan penjual.';
      return;
    }
    if (['invalid_order', 'product_unavailable'].includes(error?.message)) {
      clearSavedAttempt();
      pending = null;
      await loadMenu(error.message === 'product_unavailable'
        ? 'Topping itu sudah tidak tersedia.'
        : 'Pesanan ditolak. Semak maklumat dan cuba lagi.');
      return;
    }
    if (error || typeof data !== 'string' || !uuid.test(data)) {
      throw new Error('Pesanan belum dapat disahkan.');
    }

    // Dari titik ini pesanan TELAH direkodkan oleh database. Langkah
    // selepasnya hanya pembersihan dan paparan; kegagalan mana-mana
    // tidak boleh menyebabkan pesanan dilaporkan sebagai gagal.
    pending = null;
    clearSavedAttempt();
    try { form.reset(); } catch { /* borang tidak boleh dikosongkan; abaikan */ }
    try { localStorage.setItem(refKey, data); } catch { /* storage penuh atau disekat */ }
    try { showReference(data); } catch { /* elemen paparan tiada; abaikan */ }
    message.textContent = 'Pesanan telah direkodkan. Simpan rujukan ini.';
    try {
      await loadMenu('Pesanan telah direkodkan. Simpan rujukan ini.');
    } catch { /* muatan menu gagal; rujukan tetap dipaparkan */ }
    return;
  } catch {
    if (!pending) {
      // Kita sampai ke sini selepas kejayaan disahkan tapi langkah susulan
      // bermasalah — jangan laporkan pesanan yang sudah direkodkan sebagai gagal.
      message.textContent = 'Pesanan telah direkodkan. Simpan rujukan di atas.';
      return;
    }
    message.textContent =
      'Belum dapat disahkan. Cuba semula di sini dengan pesanan yang sama.';
  } finally {
    busy = false;
    updateForm();
  }
}

form.addEventListener('input', updateForm);
form.addEventListener('submit', (event) => {
  event.preventDefault();
  if (busy || pending || storageBlocked || !menu.has(product.value)) return;
  const name = alias.value.trim();
  if (!form.reportValidity() || !name) {
    message.textContent = 'Masukkan nama panggilan yang sah.';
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
    p_quantity: quantity.valueAsNumber,
    p_request_id: requestId,
  };
  if (!uuid.test(attempt.p_product_id) || !uuid.test(attempt.p_request_id)) {
    message.textContent = 'Pesanan tidak lengkap. Muat semula halaman dan cuba lagi.';
    return;
  }
  try {
    sessionStorage.setItem(storageKey, JSON.stringify(attempt));
  } catch {
    // Sandaran tab tidak dapat dibuat (penyimpanan penuh, mod peribadi
    // atau disekat). Tanpa sandaran, request_id hilang jika halaman
    // dimuat semula ketika rangkaian terganggu — hantar sekarang akan
    // berisiko pesanan berganda. Jangan hantar.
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
  if (!busy && !pending) void loadMenu();
});

try {
  db = connect();
  storageKey = 'nachizzz.pending.' + db.supabaseUrl;
  refKey = 'nachizzz.reference.' + db.supabaseUrl;
  reviewKey = 'nachizzz.review.' + db.supabaseUrl;
  try {
    const savedReference = localStorage.getItem(refKey);
    if (savedReference && uuid.test(savedReference)) {
      showReference(savedReference, { previous: true });
    }
  } catch { /* storage tidak tersedia; teruskan tanpa rujukan tersimpan */ }
  const saved = readSavedAttempt();
  if (saved?.attempt) {
    const attempt = sanitizeAttempt(saved.attempt);
    if (attempt) {
      pending = attempt;
      message.textContent =
        'Sahkan percubaan terdahulu sebelum membuat pesanan baharu.';
      updateForm();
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
  } else if (readReviewNeeded()) {
    // Tiada simpanan baharu, tetapi amaran lama belum lagi diakui —
    // kekalkan sehingga pelanggan mengaku telah berjumpa penjual.
    // Mesej amaran dihantar sebagai notis loadMenu supaya tidak
    // ditindih oleh status muatan menu.
    const warning = 'Kami masih menunggu pengesahan anda: sila semak dengan penjual sama ada pesanan terdahulu anda telah direkodkan sebelum memesan semula.';
    showReviewRequired(warning);
    void loadMenu(warning);
  } else {
    void loadMenu();
  }
} catch (error) {
  message.textContent = error.message;
}
