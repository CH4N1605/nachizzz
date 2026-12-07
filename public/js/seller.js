import { connect } from './supabase.js';

// NACHIZZZ Seller Logic V2 — sambungan penuh kepada seller.html Pah:
// carian (order-search), penapis status (status-filter), clear (search-clear),
// pagination, Weekly Overview (stat-*, week-switch) dan Order Details
// (detail-*) — semuanya data sebenar daripada RPC. Modul di luar skop
// (stock, sales basket, helper) kekal hidden dan tidak disentuh.
// Semua data pelanggan dipaparkan melalui textContent sahaja; tiada
// data peribadi ditulis ke log.

const byId = (id) => document.getElementById(id);
const login = byId('login-form');
const button = byId('login-button');
const email = byId('seller-email');
const password = byId('seller-password');
const panel = byId('seller-panel');
const body = byId('orders-body');
const message = byId('seller-message');
const refresh = byId('refresh-orders');
const exit = byId('sign-out');
const previous = byId('prev-page');
const next = byId('next-page');
const pageLabel = byId('page-label');
const search = byId('order-search');
const filter = byId('status-filter');
const clear = byId('search-clear');
const overview = byId('weekly-overview');
const weekLabel = byId('week-label');
const weekThis = byId('week-this');
const weekLast = byId('week-last');
const overviewMessage = byId('overview-message');
const stats = {
  totalOrders: byId('stat-total-orders'),
  completedOrders: byId('stat-completed-orders'),
  completedPacks: byId('stat-completed-packs'),
  completedValue: byId('stat-completed-value'),
  cancelledOrders: byId('stat-cancelled-orders'),
};
const details = {
  alias: byId('detail-customer-alias'),
  phone: byId('detail-contact-phone'),
  crunch: byId('detail-crunch-pass'),
  reference: byId('detail-reference'),
  flavour: byId('detail-flavour'),
  quantity: byId('detail-quantity'),
  fulfilment: byId('detail-fulfilment'),
  location: byId('detail-delivery-location'),
  subtotal: byId('detail-subtotal'),
  fee: byId('detail-delivery-fee'),
  total: byId('detail-total-payment'),
  status: byId('detail-order-status'),
  datetime: byId('detail-order-datetime'),
};
const detailNote = byId('order-details-note');
const waCustomer = byId('wa-customer');
const callCustomer = byId('call-customer');

const pageSize = 20;
const labels = {
  pending: 'Pending', preparing: 'Preparing', ready: 'Ready',
  completed: 'Completed', cancelled: 'Cancelled',
  pickup: 'Pickup (FST, USIM)', delivery: 'Delivery/COD (Nilai)',
};
const transitions = {
  pending: ['preparing', 'cancelled'],
  preparing: ['ready', 'cancelled'],
  ready: ['completed', 'cancelled'],
};
const date = new Intl.DateTimeFormat('ms-MY', {
  dateStyle: 'short', timeStyle: 'short', timeZone: 'Asia/Kuala_Lumpur',
});
const money = new Intl.NumberFormat('ms-MY', {
  style: 'currency', currency: 'MYR',
});
const sen = (n) => money.format((n ?? 0) / 100);
let db, sellerId;
let generation = 0;
let currentPage = 0;
let busy = false;
let searchTimer = 0;
let selectedRow = null;

function showLogin(text, enable = true) {
  generation += 1;
  sellerId = null;
  if (search) search.disabled = true;
if (filter) filter.disabled = true;
if (clear) clear.disabled = true;
  busy = false;
  currentPage = 0;
  selectedRow = null;
  body.replaceChildren();
  panel.hidden = true;
  login.hidden = false;
  button.disabled = !enable;
  message.textContent = text;
}

async function membership(userId) {
  const { data, error, status } = await db.from('seller_accounts')
    .select('user_id').eq('user_id', userId).maybeSingle();
  if (error) throw { ...error, status };
  return !!data;
}

async function endSession(text) {
  showLogin(text, false);
  const version = generation;
  try {
    const { error } = await db.auth.signOut({ scope: 'local' });
    if (error) throw error;
  } catch {
    // Reload discards the in-memory client if remote logout failed.
    window.location.reload();
    return;
  } finally {
    if (version === generation) button.disabled = false;
  }
}

// Crunch Pass ialah kod paparan: NZ- + 8 hex pertama order_reference.
function crunchPass(reference) {
  return 'NZ-' + String(reference).slice(0, 8).toUpperCase();
}

// Isnin minggu semasa/lepas dalam Asia/Kuala_Lumpur untuk p_week_start.
function mondayMYT(weeksBack = 0) {
  const now = new Date();
  const myt = new Date(now.toLocaleString('en-US', { timeZone: 'Asia/Kuala_Lumpur' }));
  const day = (myt.getDay() + 6) % 7; // Isnin = 0
  const monday = new Date(myt);
  monday.setDate(myt.getDate() - day - weeksBack * 7);
  return monday.toISOString().slice(0, 10);
}

function formatWeekRange(w) {
  const start = new Date(w.week_start);
  const end = new Date(w.week_end);
  end.setDate(end.getDate() - 1); // week_end eksklusif.
  const fmt = (d) => d.toLocaleDateString('ms-MY', { day: 'numeric', month: 'short', year: 'numeric' });
  return `${fmt(start)} – ${fmt(end)} · Asia/Kuala_Lumpur`;
}

function renderWeekly(w) {
  if (!overview || !w) return;
  overview.hidden = false;
  if (weekLabel) weekLabel.textContent = formatWeekRange(w);
  if (stats.totalOrders) stats.totalOrders.textContent = String(w.total_orders_placed ?? 0);
  if (stats.completedOrders) stats.completedOrders.textContent = String(w.completed_orders ?? 0);
  if (stats.completedPacks) stats.completedPacks.textContent = String(w.completed_packs ?? 0);
  if (stats.completedValue) stats.completedValue.textContent = sen(w.completed_value_sen);
  if (stats.cancelledOrders) stats.cancelledOrders.textContent = String(w.cancelled_orders ?? 0);
}

async function loadWeekly(weeksBack = 0) {
  if (!overview) return;
  if (weekThis) weekThis.disabled = true;
  if (weekLast) weekLast.disabled = true;
  try {
    const { data, error, status } = await db.rpc('weekly_overview', {
      p_week_start: weeksBack ? mondayMYT(weeksBack) : null,
    });
    if (error) throw { ...error, status };
    if (Array.isArray(data) && data.length) {
      renderWeekly(data[0]);
      if (overviewMessage) overviewMessage.textContent = '';
    }
  } catch {
    // Minggu kosong dan ralat dibezakan: sifar dipaparkan hanya selepas
    // kejayaan; ralat mengekalkan nilai lama dan mesej.
    if (overviewMessage) overviewMessage.textContent = 'Weekly Overview gagal dimuatkan. Tekan semula.';
  } finally {
    if (weekThis) { weekThis.disabled = false; weekThis.setAttribute('aria-pressed', weeksBack === 0 ? 'true' : 'false'); }
    if (weekLast) { weekLast.disabled = false; weekLast.setAttribute('aria-pressed', weeksBack === 1 ? 'true' : 'false'); }
  }
}

function fillDetails(row) {
  if (detailNote) detailNote.hidden = true;
  const pairs = [
    [details.alias, row.customer_alias ?? '—'],
    [details.phone, row.contact_phone ?? '—'],
    [details.crunch, crunchPass(row.order_reference)],
    [details.reference, String(row.order_reference ?? '—')],
    [details.flavour, row.flavour ?? '—'],
    [details.quantity, String(row.quantity ?? '—')],
    [details.fulfilment, labels[row.fulfilment] ?? row.fulfilment ?? '—'],
    [details.location, row.delivery_location ?? '—'],
    [details.subtotal, sen(row.subtotal_sen)],
    [details.fee, sen(row.delivery_fee_sen)],
    [details.total, sen(row.total_sen)],
    [details.status, labels[row.status] ?? row.status ?? '—'],
    [details.datetime, row.created_at ? date.format(new Date(row.created_at)) : '—'],
  ];
  for (const [el, value] of pairs) {
    if (el) el.textContent = value; // textContent sahaja: data pelanggan selamat.
  }
  // Butang hubungan diaktifkan hanya dengan telefon yang ada; nombor
  // tidak dicetak ke log — hanya digunakan untuk href/tel.
  if (waCustomer) {
    waCustomer.disabled = !row.contact_phone;
    waCustomer.onclick = () => {
      if (row.contact_phone) window.open(`https://wa.me/${row.contact_phone.replace('+', '')}`, '_blank', 'noopener');
    };
  }
  if (callCustomer) {
    callCustomer.disabled = !row.contact_phone;
    callCustomer.onclick = () => {
      if (row.contact_phone) window.location.href = `tel:${row.contact_phone}`;
    };
  }
}

function showDetails(row) {
  selectedRow = row;
  fillDetails(row);
}

function actionButtons(row, cell) {
  cell.className = 'row-actions';
  const info = document.createElement('button');
  info.type = 'button';
  info.textContent = 'Butiran';
  info.setAttribute('aria-label', 'Butiran ' + row.order_reference);
  info.addEventListener('click', () => showDetails(row));
  cell.append(info);
  for (const status of transitions[row.status] ?? []) {
    const action = document.createElement('button');
    action.type = 'button';
    action.textContent = status === 'cancelled' ? 'Batal' : labels[status];
    action.setAttribute('aria-label', action.textContent + ' ' + row.order_reference);
    action.addEventListener('click', () => {
      if (status === 'cancelled' && !window.confirm('Batalkan pesanan ini?')) return;
      void changeStatus(row, status);
    });
    cell.append(action);
  }
}

function renderRows(rows) {
  for (const row of rows) {
    const tr = body.insertRow();
    const values = [
      row.order_reference, date.format(new Date(row.created_at)),
      row.customer_alias, row.flavour ?? '—',
      row.quantity, sen(row.total_sen),
    ];
    for (const value of values) tr.insertCell().textContent = value;
    const badge = document.createElement('span');
    badge.className = 'status';
    badge.dataset.status = row.status;
    badge.textContent = labels[row.status] ?? row.status;
    tr.insertCell().append(badge);
    actionButtons(row, tr.insertCell());
  }
}

function accessError(error) {
  return error?.status === 401 || error?.code === 'PGRST301' ||
    error?.code === '42501';
}

async function loadOrders(page, notice = '') {
  if (!sellerId || busy) return;
  busy = true;
  const version = generation;
  const start = page * pageSize;
  body.replaceChildren();
  refresh.disabled = previous.disabled = next.disabled = true;
  message.textContent = 'Memuatkan pesanan…';
  try {
    const approved = await membership(sellerId);
    if (version !== generation) return;
    if (!approved) {
      await endSession('Akses penjual tidak lagi tersedia.');
      return;
    }

    // V2: carian dan penapis dihantar kepada RPC; subtotal, caj dan jumlah
    // akhir datang sepenuhnya daripada database (tiada harga hardcode).
    const params = {
      p_page: page,
      p_query: search ? search.value.trim() : '',
      p_status: filter && filter.value && filter.value !== 'all' ? filter.value : null,
    };
    const { data, error, status } = await db.rpc('seller_order_search', params);
    if (version !== generation) return;
    if (error) throw { ...error, status };
    const rows = Array.isArray(data) ? data : [];
    currentPage = page;
    pageLabel.textContent = 'Halaman ' + (page + 1);
    renderRows(rows.slice(0, pageSize));
    previous.disabled = page === 0;
    next.disabled = rows.length <= pageSize;
    message.textContent = notice || (rows.length ? '' : 'Tiada pesanan pada halaman ini.');
  } catch (error) {
    if (version !== generation) return;
    if (accessError(error)) {
      await endSession('Sesi tamat atau akses ditarik balik. Log masuk semula.');
    } else {
      pageLabel.textContent = '';
      message.textContent = 'Gagal memuatkan pesanan. Tekan Muat semula.';
    }
  } finally {
    if (version === generation) {
      busy = false;
      refresh.disabled = false;
    }
  }
}

async function changeStatus(row, target) {
  if (!sellerId || busy) return;
  busy = true;
  const version = generation;
  for (const control of body.querySelectorAll('button')) control.disabled = true;
  message.textContent = 'Mengemas kini status…';
  let notice;
  try {
    const { data, error, status } = await db.rpc('set_order_status', {
      p_order_id: row.id, p_expected: row.status, p_next: target,
    });
    if (version !== generation) return;
    if (error && accessError({ ...error, status })) {
      await endSession('Sesi tamat atau akses ditarik balik.');
      return;
    }
    notice = !error && data === target ? 'Status dikemas kini.'
      : 'Status belum disahkan. Semak keadaan semasa pada jadual.';
  } catch {
    notice = 'Sambungan terganggu. Semak status semasa sebelum cuba lagi.';
  } finally {
    if (version === generation) busy = false;
  }
  if (version === generation) {
    await loadOrders(currentPage, notice);
    await loadWeekly(weekLast && weekLast.getAttribute('aria-pressed') === 'true' ? 1 : 0);
  }
}

login.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (!db || button.disabled) return;
  button.disabled = true;
  const version = generation;
  message.textContent = 'Sedang log masuk…';
  try {
    const credentials = { email: email.value.trim(), password: password.value };
    password.value = '';
    const { data, error } = await db.auth.signInWithPassword(credentials);
    if (version !== generation) return;
    if (error || !data.user) {
      message.textContent = 'Log masuk gagal. Semak butiran dan sambungan.';
      return;
    }
    const approved = await membership(data.user.id);
    if (version !== generation) return;
    if (!approved) {
      await endSession('Akaun ini tiada akses penjual.');
      return;
    }
    sellerId = data.user.id;
login.hidden = true;
panel.hidden = false;

if (search) search.disabled = false;
if (filter) filter.disabled = false;
if (clear) clear.disabled = false;

await loadOrders(0);
await loadWeekly(0);
  } catch {
    if (version === generation) await endSession('Akses gagal disahkan. Cuba lagi.');
  } finally {
    if (version === generation) button.disabled = false;
  }
});

refresh.addEventListener('click', () => {
  void loadOrders(0).then(() => loadWeekly(
    weekLast && weekLast.getAttribute('aria-pressed') === 'true' ? 1 : 0));
});
previous.addEventListener('click', () => void loadOrders(currentPage - 1));
next.addEventListener('click', () => void loadOrders(currentPage + 1));
exit.addEventListener('click', () => void endSession('Anda telah log keluar.'));

// Carian debounce: jangan hentak RPC pada setiap kekunci.
if (search) {
  search.addEventListener('input', () => {
    window.clearTimeout(searchTimer);
    searchTimer = window.setTimeout(() => void loadOrders(0), 400);
  });
}
if (filter) {
  filter.addEventListener('change', () => void loadOrders(0));
}
if (clear) {
  clear.addEventListener('click', () => {
    if (search) search.value = '';
    if (filter) filter.value = 'all';
    void loadOrders(0);
  });
}
// Pilihan minggu: This Week / Last Week melalui p_week_start eksplisit.
if (weekThis) weekThis.addEventListener('click', () => void loadWeekly(0));
if (weekLast) weekLast.addEventListener('click', () => void loadWeekly(1));

try {
  db = connect({ seller: true });
  db.auth.onAuthStateChange((event, session) => {
    if (sellerId && (event === 'SIGNED_OUT' || !session)) {
      showLogin('Sesi tamat. Log masuk semula.');
    }
  });
  showLogin('Log masuk menggunakan akaun penjual yang diluluskan.');
} catch (error) {
  showLogin(error.message, false);
}
