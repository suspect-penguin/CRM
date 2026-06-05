const API = '';
let token = localStorage.getItem('crm_token');
let allContacts = [];
let currentContactId = null;

// ---- AUTH ----

function switchTab(tab, btn) {
  document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
  document.getElementById('login-form').style.display = tab === 'login' ? '' : 'none';
  document.getElementById('register-form').style.display = tab === 'register' ? '' : 'none';
  btn.classList.add('active');
}

async function login(e) {
  e.preventDefault();
  const email = document.getElementById('login-email').value;
  const password = document.getElementById('login-password').value;
  const res = await fetch(`${API}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: `username=${encodeURIComponent(email)}&password=${encodeURIComponent(password)}`,
  });
  const data = await res.json();
  if (!res.ok) { showAuthError(data.detail); return; }
  saveToken(data.access_token, data.user_name);
}

async function register(e) {
  e.preventDefault();
  const res = await fetch(`${API}/api/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: document.getElementById('reg-name').value,
      email: document.getElementById('reg-email').value,
      password: document.getElementById('reg-password').value,
    }),
  });
  const data = await res.json();
  if (!res.ok) { showAuthError(data.detail); return; }
  saveToken(data.access_token, data.user_name);
}

function saveToken(t, name) {
  token = t;
  localStorage.setItem('crm_token', t);
  localStorage.setItem('crm_user', name);
  enterApp(name);
}

function showAuthError(msg) {
  document.getElementById('auth-error').textContent = msg;
}

function logout() {
  localStorage.removeItem('crm_token');
  localStorage.removeItem('crm_user');
  token = null;
  document.getElementById('app-screen').style.display = 'none';
  document.getElementById('auth-screen').style.display = '';
}

function enterApp(name) {
  document.getElementById('auth-screen').style.display = 'none';
  document.getElementById('app-screen').style.display = '';
  document.getElementById('user-name').textContent = name || localStorage.getItem('crm_user');
  loadContacts();
}

// ---- API helpers ----

async function apiFetch(path, options = {}) {
  const res = await fetch(`${API}${path}`, {
    ...options,
    headers: {
      'Authorization': `Bearer ${token}`,
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
  });
  if (res.status === 401) { logout(); return null; }
  return res;
}

// ---- CONTACTS ----

async function loadContacts() {
  const res = await apiFetch('/api/contacts/');
  if (!res) return;
  allContacts = await res.json();
  renderContacts(allContacts);
}

function filterContacts() {
  const q = document.getElementById('search-input').value.toLowerCase();
  renderContacts(allContacts.filter(c =>
    c.name.toLowerCase().includes(q) || (c.company || '').toLowerCase().includes(q)
  ));
}

function renderContacts(contacts) {
  const el = document.getElementById('contacts-list');
  if (contacts.length === 0) {
    el.innerHTML = '<div class="empty-state"><p>Нет контактов. Добавь первый!</p></div>';
    return;
  }
  el.innerHTML = contacts.map(c => {
    const initials = c.name.split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase();
    const badge = daysbage(c.days_since_contact);
    return `
      <div class="contact-card" onclick="openContact(${c.id})">
        <div class="contact-avatar">${initials}</div>
        <div class="contact-name">${c.name}</div>
        <div class="contact-company">${c.company || ''}</div>
        <div class="contact-meta">
          ${badge}
          ${c.interactions_count > 0 ? `<span class="badge badge-gray">${c.interactions_count} встреч</span>` : ''}
        </div>
      </div>
    `;
  }).join('');
}

function daysbage(d) {
  if (d === null) return '<span class="badge badge-gray">Ещё не общались</span>';
  if (d <= 14) return `<span class="badge badge-green">${d} дн. назад</span>`;
  if (d <= 30) return `<span class="badge badge-orange">${d} дн. назад</span>`;
  return `<span class="badge badge-red">${d} дн. назад</span>`;
}

function daysbage(d) {
  if (d === null) return '<span class="badge badge-gray">Не общались</span>';
  if (d <= 14) return `<span class="badge badge-green">${d} дн. назад</span>`;
  if (d <= 30) return `<span class="badge badge-orange">${d} дн. назад</span>`;
  return `<span class="badge badge-red">${d} дн. назад</span>`;
}

async function createContact(e) {
  e.preventDefault();
  const res = await apiFetch('/api/contacts/', {
    method: 'POST',
    body: JSON.stringify({
      name: document.getElementById('new-name').value,
      phone: document.getElementById('new-phone').value || null,
      email: document.getElementById('new-email').value || null,
      telegram: document.getElementById('new-telegram').value || null,
      company: document.getElementById('new-company').value || null,
      notes: document.getElementById('new-notes').value || null,
    }),
  });
  if (!res || !res.ok) return;
  closeModal();
  e.target.reset();
  loadContacts();
}

// ---- CONTACT DETAIL ----

async function openContact(id) {
  currentContactId = id;
  const res = await apiFetch(`/api/contacts/${id}`);
  if (!res) return;
  const c = await res.json();
  renderDetail(c);
  showView('detail');
}

function renderDetail(c) {
  const initials = c.name.split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase();
  const badge = daysbage(c.days_since_contact);

  const interactions = c.interactions.length > 0
    ? c.interactions.map(i => `
        <div class="interaction-item">
          <div class="interaction-date">${formatDate(i.date)}</div>
          <div class="interaction-summary">${i.summary}</div>
        </div>`).join('')
    : '<div style="color:#888;font-size:14px;">Ещё нет записей</div>';

  const reminders = c.reminders.length > 0
    ? c.reminders.map(r => `
        <div class="reminder-item">
          <div style="flex:1">
            <div class="reminder-date">${formatDate(r.remind_at)}</div>
            <div class="reminder-msg">${r.message}</div>
          </div>
          <button class="btn-done" onclick="doneReminder(${r.id})">Готово</button>
        </div>`).join('')
    : '<div style="color:#888;font-size:14px;">Нет напоминаний</div>';

  document.getElementById('contact-detail').innerHTML = `
    <div class="detail-card">
      <div class="detail-header">
        <div class="detail-avatar">${initials}</div>
        <div class="detail-info">
          <h2>${c.name}</h2>
          <p>${c.company || ''}</p>
          <div style="margin-top:6px">${badge}</div>
        </div>
        <div class="detail-actions">
          <button class="btn-danger" onclick="deleteContact(${c.id})">Удалить</button>
        </div>
      </div>

      <div class="detail-fields">
        ${c.phone ? `<div class="field"><div class="field-label">Телефон</div><div class="field-value">${c.phone}</div></div>` : ''}
        ${c.email ? `<div class="field"><div class="field-label">Email</div><div class="field-value">${c.email}</div></div>` : ''}
        ${c.telegram ? `<div class="field"><div class="field-label">Telegram</div><div class="field-value">${c.telegram}</div></div>` : ''}
        ${c.notes ? `<div class="field" style="grid-column:1/-1"><div class="field-label">Заметки</div><div class="field-value">${c.notes}</div></div>` : ''}
      </div>

      <div style="margin-bottom:24px">
        <div class="section-title">
          Встречи и разговоры
          <button class="btn-secondary" onclick="openModal('add-interaction-modal')">+ Добавить</button>
        </div>
        ${interactions}
      </div>

      <div>
        <div class="section-title">
          Напоминания
          <button class="btn-secondary" onclick="openModal('add-reminder-modal')">+ Добавить</button>
        </div>
        ${reminders}
      </div>
    </div>
  `;
}

async function deleteContact(id) {
  if (!confirm('Удалить этот контакт?')) return;
  await apiFetch(`/api/contacts/${id}`, { method: 'DELETE' });
  showView('contacts');
  loadContacts();
}

async function addInteraction(e) {
  e.preventDefault();
  const dateVal = document.getElementById('interaction-date').value;
  const res = await apiFetch(`/api/contacts/${currentContactId}/interactions`, {
    method: 'POST',
    body: JSON.stringify({
      summary: document.getElementById('interaction-summary').value,
      date: dateVal ? dateVal + 'T12:00:00' : null,
    }),
  });
  if (!res || !res.ok) return;
  closeModal();
  e.target.reset();
  openContact(currentContactId);
}

async function addReminder(e) {
  e.preventDefault();
  const res = await apiFetch(`/api/contacts/${currentContactId}/reminders`, {
    method: 'POST',
    body: JSON.stringify({
      remind_at: document.getElementById('reminder-date').value + ':00',
      message: document.getElementById('reminder-message').value,
    }),
  });
  if (!res || !res.ok) return;
  closeModal();
  e.target.reset();
  openContact(currentContactId);
}

async function doneReminder(id) {
  await apiFetch(`/api/reminders/${id}/done`, { method: 'PATCH' });
  openContact(currentContactId);
}

// ---- REMINDERS VIEW ----

async function loadReminders() {
  const res = await apiFetch('/api/reminders');
  if (!res) return;
  const reminders = await res.json();
  const el = document.getElementById('reminders-list');
  if (reminders.length === 0) {
    el.innerHTML = '<div class="empty-state"><p>Нет активных напоминаний</p></div>';
    return;
  }
  el.innerHTML = reminders.map(r => `
    <div class="reminder-item">
      <div style="flex:1">
        <div class="reminder-contact" onclick="openContact(${r.contact_id})" style="cursor:pointer">${r.contact_name}</div>
        <div class="reminder-date">${formatDate(r.remind_at)}</div>
        <div class="reminder-msg">${r.message}</div>
      </div>
      <button class="btn-done" onclick="markDoneFromList(${r.id})">Готово</button>
    </div>
  `).join('');
}

async function markDoneFromList(id) {
  await apiFetch(`/api/reminders/${id}/done`, { method: 'PATCH' });
  loadReminders();
}

// ---- NAVIGATION ----

function showView(name) {
  ['contacts', 'reminders', 'detail'].forEach(v => {
    document.getElementById(`view-${v}`).style.display = v === name ? '' : 'none';
  });
  document.querySelectorAll('.nav-btn').forEach(b => b.classList.remove('active'));
  if (name === 'contacts') {
    document.querySelectorAll('.nav-btn')[0].classList.add('active');
    loadContacts();
  }
  if (name === 'reminders') {
    document.querySelectorAll('.nav-btn')[1].classList.add('active');
    loadReminders();
  }
}

// ---- MODALS ----

function openModal(id) {
  document.getElementById(id).style.display = '';
  document.getElementById('modal-overlay').style.display = '';
}

function closeModal() {
  ['add-contact-modal', 'add-interaction-modal', 'add-reminder-modal'].forEach(id => {
    document.getElementById(id).style.display = 'none';
  });
  document.getElementById('modal-overlay').style.display = 'none';
}

// ---- UTILS ----

function formatDate(iso) {
  return new Date(iso).toLocaleString('ru-RU', {
    day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit'
  });
}

// ---- INIT ----

if (token) {
  enterApp();
}
