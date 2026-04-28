/* ============================================================
   script.js — IMS Inventory Management System
   ============================================================ */

/* ── DATA STORE ──
   Users and inventory are kept in localStorage so they persist
   across page reloads without a backend.
----------------------------------------------------------------*/
function loadUsers()      { return JSON.parse(localStorage.getItem('ims_users')     || '[]'); }
function saveUsers(u)     { localStorage.setItem('ims_users', JSON.stringify(u)); }
function loadInventory()  { return JSON.parse(localStorage.getItem('ims_inventory') || '[]'); }
function saveInventory(i) { localStorage.setItem('ims_inventory', JSON.stringify(i)); }

let currentUser = null;
let inventory   = [];
let nextId      = 1;

/* ── SCREEN ROUTER ── */
function goTo(screen) {
  document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
  document.getElementById(screen + '-screen').classList.add('active');
  clearAuthErrors();
}

function clearAuthErrors() {
  document.querySelectorAll('.field-error').forEach(e => e.textContent = '');
  document.querySelectorAll('.field-input').forEach(i => i.classList.remove('err'));
}

/* ── PASSWORD VALIDATION HELPERS ── */
function pwErrors(pw) {
  const errs = [];
  if (pw.length < 8)
    errs.push('Password must be at least 8 characters.');
  if (/^\d+$/.test(pw))
    errs.push('Password cannot consist only of numbers.');
  if (!/[a-z]/.test(pw) || !/[A-Z]/.test(pw))
    errs.push('Password needs both uppercase and lowercase letters.');
  return errs;
}

function updateRules(prefix) {
  const pw = document.getElementById(prefix + '-password').value;
  toggleRule(prefix + '-r-len', pw.length >= 8);
  toggleRule(prefix + '-r-num', pw.length === 0 || !/^\d+$/.test(pw));
  toggleRule(prefix + '-r-mix', /[a-z]/.test(pw) && /[A-Z]/.test(pw));
}

function toggleRule(id, pass) {
  document.getElementById(id).classList.toggle('pass', pass);
}

/* ── SIGN UP ── */
function doSignup() {
  clearAuthErrors();
  const username = document.getElementById('su-username').value.trim();
  const password = document.getElementById('su-password').value;
  const confirm  = document.getElementById('su-confirm').value;
  let ok = true;

  if (!username) {
    showFieldErr('su-username', 'su-username-err', 'Username is required.');
    ok = false;
  }

  const errs = pwErrors(password);
  if (errs.length) {
    showFieldErr('su-password', 'su-password-err', errs[0]);
    ok = false;
  }

  if (password !== confirm) {
    showFieldErr('su-confirm', 'su-confirm-err', 'Passwords do not match.');
    ok = false;
  }

  if (!ok) return;

  const users = loadUsers();
  if (users.find(u => u.username.toLowerCase() === username.toLowerCase())) {
    showFieldErr('su-username', 'su-username-err', 'Username already taken.');
    return;
  }

  users.push({ username, password });
  saveUsers(users);

  /* clear signup form */
  ['su-username', 'su-password', 'su-confirm'].forEach(id => {
    document.getElementById(id).value = '';
  });
  updateRules('su');

  toast('Account created! You can now sign in.');
  goTo('login');
}

/* ── LOGIN ── */
function doLogin() {
  clearAuthErrors();
  const username = document.getElementById('li-username').value.trim();
  const password = document.getElementById('li-password').value;
  let ok = true;

  if (!username) {
    showFieldErr('li-username', 'li-username-err', 'Username is required.');
    ok = false;
  }

  const errs = pwErrors(password);
  if (errs.length) {
    showFieldErr('li-password', 'li-password-err', errs[0]);
    ok = false;
  }

  if (!ok) return;

  const users = loadUsers();
  const match = users.find(u => u.username === username && u.password === password);

  if (!match) {
    showFieldErr('li-password', 'li-password-err', 'Incorrect username or password.');
    return;
  }

  currentUser = username;
  inventory   = loadInventory();
  nextId      = inventory.length ? Math.max(...inventory.map(i => i.id)) + 1 : 1;

  /* clear login form */
  ['li-username', 'li-password'].forEach(id => {
    document.getElementById(id).value = '';
  });
  updateRules('li');

  document.getElementById('display-user').textContent = currentUser;
  renderTable();
  goTo('inventory');
  toast('Welcome back, ' + currentUser + '.');
}

/* ── LOGOUT ── */
function doLogout() {
  currentUser = null;
  inventory   = [];
  goTo('login');
}

/* ── INVENTORY CRUD ── */
function addItem() {
  const name = document.getElementById('new-name').value.trim();
  const cat  = document.getElementById('new-cat').value.trim() || 'Uncategorized';
  const qty  = parseInt(document.getElementById('new-qty').value) || 0;

  if (!name) { toast('Item name is required.'); return; }

  inventory.push({ id: nextId++, name, category: cat, qty });
  saveInventory(inventory);

  document.getElementById('new-name').value = '';
  document.getElementById('new-cat').value  = '';
  document.getElementById('new-qty').value  = '';

  renderTable();
  toast('Item added to inventory.');
}

function deleteItem(id) {
  inventory = inventory.filter(i => i.id !== id);
  saveInventory(inventory);
  renderTable();
  toast('Item removed.');
}

function editQty(id) {
  const item = inventory.find(i => i.id === id);
  if (!item) return;
  const orig = item.qty;
  const cell = document.getElementById('qty-cell-' + id);

  cell.innerHTML =
    '<input class="qty-input" id="qty-edit-' + id +
    '" type="number" value="' + orig + '" min="0" />';

  const inp = document.getElementById('qty-edit-' + id);
  inp.focus();
  inp.select();

  function commit() {
    const v  = parseInt(inp.value);
    item.qty = (!isNaN(v) && v >= 0) ? v : orig;
    saveInventory(inventory);
    renderTable();
    toast('Quantity updated.');
  }

  inp.addEventListener('blur', commit);
  inp.addEventListener('keydown', e => {
    if (e.key === 'Enter')  inp.blur();
    if (e.key === 'Escape') { item.qty = orig; renderTable(); }
  });
}

/* ── RENDER TABLE ── */
function renderTable() {
  const tbody = document.getElementById('inv-body');

  if (!inventory.length) {
    tbody.innerHTML =
      '<tr class="empty-row"><td colspan="5">No items yet. Add your first item above.</td></tr>';
    updateStats();
    return;
  }

  tbody.innerHTML = inventory.map((item, idx) => `
    <tr>
      <td style="color:var(--dimmer);font-variant-numeric:tabular-nums">
        ${String(idx + 1).padStart(2, '0')}
      </td>
      <td class="td-name">${esc(item.name)}</td>
      <td><span class="cat-pill">${esc(item.category)}</span></td>
      <td class="r qty-wrap" id="qty-cell-${item.id}" ondblclick="editQty(${item.id})">
        <span class="qty-num ${item.qty <= 5 ? 'low' : ''}">${item.qty}</span>
        <span class="qty-hint">dbl-click to edit</span>
      </td>
      <td class="r">
        <button class="btn-del" onclick="deleteItem(${item.id})" title="Remove">&times;</button>
      </td>
    </tr>
  `).join('');

  updateStats();
  document.getElementById('item-count').textContent =
    inventory.length + ' item' + (inventory.length !== 1 ? 's' : '') + ' tracked';
}

function updateStats() {
  document.getElementById('stat-total').textContent = inventory.length;
  document.getElementById('stat-units').textContent =
    inventory.reduce((s, i) => s + i.qty, 0).toLocaleString();
  document.getElementById('stat-low').textContent =
    inventory.filter(i => i.qty <= 5).length;
}

/* ── UTILITIES ── */
function showFieldErr(inputId, errId, msg) {
  document.getElementById(inputId).classList.add('err');
  document.getElementById(errId).textContent = msg;
}

function esc(s) {
  return String(s)
    .replace(/&/g,  '&amp;')
    .replace(/</g,  '&lt;')
    .replace(/>/g,  '&gt;')
    .replace(/"/g,  '&quot;');
}

let toastTimer;
function toast(msg) {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2600);
}

/* ── BIND LIVE PASSWORD RULE UPDATES ── */
document.addEventListener('DOMContentLoaded', () => {
  document.getElementById('su-password').addEventListener('input', () => updateRules('su'));
  document.getElementById('li-password').addEventListener('input', () => updateRules('li'));
});