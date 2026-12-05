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
const copyButton = byId('copy-reference');
const copyMessage = byId('copy-message');
let currentReference = '';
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

function showReference(text, { previous = false } = {}) {
  if (!text) {
    confirmation.hidden = true;
    reference.textContent = '';
    copyButton.hidden = true;
    copyMessage.hidden = true;
    copyMessage.textContent = '';
    currentReference = '';
    return;
  }
  confirmation.hidden = false;
  reference.textContent = (previous
    ? 'Rujukan pesanan terdahulu: '
    : 'Rujukan pesanan: ') + text;
  copyButton.hidden = false;
  copyMessage.hidden = true;
  copyMessage.textContent = '';
  currentReference = text;
}

async function copyReference() {
  if (!currentReference) return;
  const version = currentReference;
  try {
    if (!navigator.clipboard?.writeText) throw new Error('no-clipboard');
    await navigator.clipboard.writeText(version);
    if (version !== currentReference) return;
    copyMessage.textContent = 'Rujukan disalin!';
    copyMessage.hidden = false;
  } catch {
    if (version !== currentReference) return;
    copyMessage.textContent = 'Gagal menyalin. Sila pilih teks rujukan dan salin secara manual.';
    copyMessage.hidden = false;
    try { reference.focus?.(); } catch { /* fokus pilihan; bukan kritikal */ }
  }
}

copyButton.addEventListener('click', () => void copyReference());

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
      sessionStorage.removeItem(storageKey);
      pending = null;
      await loadMenu(error.message === 'product_unavailable'
        ? 'Topping itu sudah tidak tersedia.'
        : 'Pesanan ditolak. Semak maklumat dan cuba lagi.');
      return;
    }
    if (error || typeof data !== 'string' || !uuid.test(data)) {
      throw new Error('Pesanan belum dapat disahkan.');
    }
    try { sessionStorage.removeItem(storageKey); } catch { /* storage baca-saja; pesanan tetap sah */ }
    pending = null;
    form.reset();
    try { localStorage.setItem(refKey, data); } catch { /* storage penuh atau disekat */ }
    showReference(data);
    await loadMenu('Pesanan telah direkodkan. Simpan rujukan ini.');
  } catch {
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
  const saved = sessionStorage.getItem(storageKey);
  if (saved) {
    pending = JSON.parse(saved);
    message.textContent = 'Sahkan percubaan terdahulu sebelum membuat pesanan baharu.';
    updateForm();
  } else {
    void loadMenu();
  }
} catch (error) {
  message.textContent = error.message;
}
