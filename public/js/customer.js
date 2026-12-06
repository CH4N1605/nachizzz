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
let db, storageKey, refKey, pending;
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
  fields.disabled = busy || !!pending || !menu.size;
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
      try { sessionStorage.removeItem(storageKey); } catch { /* abaikan */ }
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
    try { sessionStorage.removeItem(storageKey); } catch { /* storage baca-saja; pesanan tetap sah */ }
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
  if (busy || pending || !menu.has(product.value)) return;
  const name = alias.value.trim();
  if (!form.reportValidity() || !name) {
    message.textContent = 'Masukkan nama panggilan yang sah.';
    return;
  }
  try {
    const attempt = {
      p_product_id: product.value,
      p_alias: name,
      p_quantity: quantity.valueAsNumber,
      p_request_id: crypto.randomUUID(),
    };
    sessionStorage.setItem(storageKey, JSON.stringify(attempt));
    pending = attempt;
    showReference(null);
    void sendOrder();
  } catch {
    message.textContent = 'Gagal menyediakan pesanan. Gunakan pelayar biasa melalui HTTPS.';
  }
});
retry.addEventListener('click', sendOrder);
reload.addEventListener('click', () => {
  if (!busy && !pending) void loadMenu();
});

try {
  db = connect();
  storageKey = 'nachizzz.pending.' + db.supabaseUrl;
  refKey = 'nachizzz.reference.' + db.supabaseUrl;
  try {
    const savedReference = localStorage.getItem(refKey);
    if (savedReference && uuid.test(savedReference)) {
      showReference(savedReference, { previous: true });
    }
  } catch { /* storage tidak tersedia; teruskan tanpa rujukan tersimpan */ }
  let saved = null;
  try {
    saved = sessionStorage.getItem(storageKey);
  } catch { /* storage tidak boleh dibaca; anggap tiada pesanan tertangguh */ }
  if (saved) {
    try {
      pending = JSON.parse(saved);
    } catch {
      pending = null;
    }
    // Struktur mesti sah sebelum dipercayai: empat medan RPC dengan
    // jenis betul dan UUID yang tulen. Nilai rosak dibuang kerana ia
    // tidak boleh dihantar semula dengan selamat.
    const valid = pending && typeof pending === 'object'
      && uuid.test(String(pending.p_product_id ?? ''))
      && uuid.test(String(pending.p_request_id ?? ''))
      && typeof pending.p_alias === 'string'
      && pending.p_alias.trim().length >= 1
      && Number.isInteger(pending.p_quantity)
      && pending.p_quantity >= 1 && pending.p_quantity <= 10;
    if (valid) {
      message.textContent =
        'Sahkan percubaan terdahulu sebelum membuat pesanan baharu.';
      updateForm();
    } else {
      pending = null;
      try { sessionStorage.removeItem(storageKey); } catch { /* abaikan */ }
      void loadMenu('Pesanan tertangguh sebelum ini tidak sah dan telah dibuang.');
    }
  } else {
    void loadMenu();
  }
} catch (error) {
  message.textContent = error.message;
}
