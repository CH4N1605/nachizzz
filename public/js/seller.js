import { connect } from './supabase.js';

// V2: log masuk, jadual pesanan dengan carian/penapis (seller_order_search),
// Weekly Overview (weekly_overview) dan Order Details dengan subtotal, caj
// penghantaran dan jumlah akhir — semuanya data sebenar daripada database.
// Elemen V2 (order-search, status-filter, search-clear, weekly-overview,
// week-label, weekly-metrics, order-details) mungkin belum wujud dalam HTML
// sehingga UI Pah siap: setiap elemen disemak dahulu dan ciri tersebut
// tersembunyi secara senyap tanpa memecahkan dashboard asas.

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
const metrics = byId('weekly-metrics');
const details = byId('order-details');
const pageSize = 20;
const labels = {
  pending: 'Pending', preparing: 'Preparing', ready: 'Ready',
  completed: 'Completed', cancelled: 'Cancelled',
  pickup: 'Pickup FST', delivery: 'Delivery Nilai',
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

function showLogin(text, enable = true) {
  generation += 1;
  sellerId = null;
  busy = false;
  currentPage = 0;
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

function renderWeekly(w) {
  if (!overview || !w) return;
  overview.hidden = false;
  if (weekLabel) {
    const start = new Date(w.week_start);
    const end = new Date(w.week_end);
    const startText = start.toLocaleDateString('ms-MY', { day: 'numeric', month: 'short' });
    // week_end eksklusif: paparkan hari sebelumnya sebagai hujung minggu.
    end.setDate(end.getDate() - 1);
    const endText = end.toLocaleDateString('ms-MY', { day: 'numeric', month: 'short' });
    weekLabel.textContent = `${startText} – ${endText}`;
  }
  if (metrics) {
    metrics.replaceChildren();
    const rows = [
      ['Pesanan selesai', String(w.completed_orders ?? 0)],
      ['Pek terjual', String(w.completed_packs ?? 0)],
      ['Nilai selesai', sen(w.completed_value_sen)],
      ['Dibatalkan', String(w.cancelled_orders ?? 0)],
      ['Semua pesanan', String(w.total_orders_placed ?? 0)],
    ];
    for (const [name, value] of rows) {
      const row = document.createElement('div');
      row.className = 'metric';
      const dt = document.createElement('span');
      dt.className = 'metric-name';
      dt.textContent = name;
      const dd = document.createElement('strong');
      dd.className = 'metric-value';
      dd.textContent = value;
      row.append(dt, dd);
      metrics.append(row);
    }
  }
}

async function loadWeekly() {
  if (!overview) return;
  try {
    const { data, error, status } = await db.rpc('weekly_overview', {});
    if (error) throw { ...error, status };
    if (Array.isArray(data) && data.length) renderWeekly(data[0]);
  } catch {
    // Weekly Overview gagal tidak memecahkan jadual; papar kosong sahaja.
    if (weekLabel) weekLabel.textContent = 'Minggu semasa';
  }
}

function orderDetailsHtml(row) {
  return [
    ['Rujukan penuh', String(row.order_reference ?? '—')],
    ['Crunch Pass', crunchPass(row.order_reference)],
    ['Alias', String(row.customer_alias ?? '—')],
    ['Telefon', row.contact_phone ?? '—'],
    ['Kaedah', labels[row.fulfilment] ?? row.fulfilment ?? '—'],
    ['Lokasi', row.delivery_location ?? '—'],
    ['Topping', row.flavour ?? '—'],
    ['Pek', String(row.quantity ?? '—')],
    ['Subtotal', sen(row.subtotal_sen)],
    ['Caj penghantaran', sen(row.delivery_fee_sen)],
    ['Jumlah akhir', sen(row.total_sen)],
    ['Status', labels[row.status] ?? row.status ?? '—'],
    ['Masa dibuat', row.created_at ? date.format(new Date(row.created_at)) : '—'],
  ];
}

function showDetails(row) {
  // Order Details: modal ringkas dibina secara dinamik jika Pah belum
  // menyediakan elemen #order-details; guna textContent sahaja supaya
  // data pelanggan tidak pernah dihuraikan sebagai HTML.
  let box = details;
  if (!box) {
    box = document.createElement('dialog');
    box.id = 'order-details';
    document.body.append(box);
  }
  box.replaceChildren();
  const list = document.createElement('dl');
  for (const [name, value] of orderDetailsHtml(row)) {
    const dt = document.createElement('dt');
    dt.textContent = name;
    const dd = document.createElement('dd');
    dd.textContent = value;
    list.append(dt, dd);
  }
  const close = document.createElement('button');
  close.type = 'button';
  close.textContent = 'Tutup';
  close.addEventListener('click', () => {
    if (box.close) box.close();
    box.hidden = true;
  });
  box.append(list, close);
  if (box.showModal) box.showModal();
  else box.hidden = false;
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
      row.customer_alias, row.products?.flavour ?? row.flavour ?? '—',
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

    // V2: carian dan penapis dihantar kepada RPC; keputusan (termasuk
    // subtotal, caj dan jumlah akhir) datang sepenuhnya daripada database.
    const params = {
      p_page: page,
      p_query: search ? search.value.trim() : '',
      p_status: filter && filter.value ? filter.value : null,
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
    await loadWeekly();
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
    await loadOrders(0);
    await loadWeekly();
  } catch {
    if (version === generation) await endSession('Akses gagal disahkan. Cuba lagi.');
  } finally {
    if (version === generation) button.disabled = false;
  }
});

refresh.addEventListener('click', () => {
  void loadOrders(0).then(loadWeekly);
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
    if (filter) filter.value = '';
    void loadOrders(0);
  });
}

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
