import { connect } from './supabase.js';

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
const pageSize = 20;
const labels = {
  pending: 'Pending', preparing: 'Preparing', ready: 'Ready',
  completed: 'Completed', cancelled: 'Cancelled',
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
let db, sellerId;
let generation = 0;
let currentPage = 0;
let busy = false;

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

function actionButtons(row, cell) {
  cell.className = 'row-actions';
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
      row.customer_alias, row.products?.flavour ?? '—',
      row.quantity, money.format(row.total_sen / 100),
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

    const { data, error, status } = await db.from('orders')
      .select('id,order_reference,customer_alias,quantity,total_sen,' +
              'status,created_at,products(flavour)')
      .order('created_at', { ascending: false }).order('id')
      .range(start, start + pageSize);
    if (version !== generation) return;
    if (error) throw { ...error, status };
    currentPage = page;
    pageLabel.textContent = 'Halaman ' + (page + 1);
    renderRows(data.slice(0, pageSize));
    previous.disabled = page === 0;
    next.disabled = data.length <= pageSize;
    message.textContent = notice || (data.length ? '' : 'Tiada pesanan pada halaman ini.');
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
  if (version === generation) await loadOrders(currentPage, notice);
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
  } catch {
    if (version === generation) await endSession('Akses gagal disahkan. Cuba lagi.');
  } finally {
    if (version === generation) button.disabled = false;
  }
});

refresh.addEventListener('click', () => void loadOrders(0));
previous.addEventListener('click', () => void loadOrders(currentPage - 1));
next.addEventListener('click', () => void loadOrders(currentPage + 1));
exit.addEventListener('click', () => void endSession('Anda telah log keluar.'));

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

