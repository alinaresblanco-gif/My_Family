const FALLBACK_APP_VERSION = '2026.10.6.24';
const SHEETS_API_URL = 'https://script.google.com/macros/s/AKfycbxb1CT_LCVOp63CQRMCORsXXsI7tBKDfjmk3iiN9AAX6-kRtp5MekXlaKgiG1qBNoRX/exec';
const FAMILY_ID = 'family-my-family';
const PUSH_DEVICE_ID_KEY = 'my-family-push-device-id';
let currentAppVersion = null;
let foregroundMessagingBound = false;
const defaultEvents = [];
const savedEvents = localStorage.getItem('my-family-events');
const events = [];
const today = new Date();
const todayKey = [today.getFullYear(), String(today.getMonth() + 1).padStart(2, '0'), String(today.getDate()).padStart(2, '0')].join('-');
events.forEach(event => { if (!event.date) event.date = todayKey; });
const memberNames = { antonio: 'Antonio', yayes: 'Yayes', ramsses: 'Ramssés', rosa: 'Rosa' };
const memberColorClasses = { antonio: 'papa', yayes: 'mama', ramsses: 'diego', rosa: 'lucia' };
const grid = document.querySelector('#sticky-grid');
const modal = document.querySelector('#event-modal');
const nextEventButton = document.querySelector('#next-event-button');
const nextEventModal = document.querySelector('#next-event-modal');
const dayEventsModal = document.querySelector('#day-events-modal');
const dayEventsList = document.querySelector('#day-events-list');
const reminderModal = document.querySelector('#reminder-modal');
const repeatModal = document.querySelector('#repeat-modal');
const reminderLabels = { 0: 'A la hora del Evento', 10: '10 minutos antes', 60: '1 hora antes', 1440: '1 día antes' };
const repeatLabels = { none: 'No repetir', daily: '1 vez cada día', weekly: '1 vez cada semana', monthly: '1 vez al mes', yearly: '1 vez al año' };
let remoteSyncInProgress = false;
const eventForm = document.querySelector('.event-form');
const notificationsModal = document.querySelector('#notifications-modal');
const notificationList = document.querySelector('#notification-list');
const updateModal = document.querySelector('#update-modal');
const defaultNotifications = [];
const savedNotifications = localStorage.getItem('my-family-notifications');
const notifications = savedNotifications ? JSON.parse(savedNotifications) : defaultNotifications;
const savedSettings = JSON.parse(localStorage.getItem('my-family-settings') || '{}');
const settings = { notifications: savedSettings.notifications !== false, sync: savedSettings.sync !== false, eventReminders: savedSettings.eventReminders !== false, documentReminders: savedSettings.documentReminders !== false, defaultView: savedSettings.defaultView || 'month', timeFormat: savedSettings.timeFormat || '24', appearance: savedSettings.appearance || 'light', familyName: savedSettings.familyName || 'My Family', familyAvatar: savedSettings.familyAvatar || '🏡', pinEnabled: savedSettings.pinEnabled === true };
const recipeModal = document.querySelector('#recipe-modal');
const recipeForm = document.querySelector('#recipe-form');
const recipeImagePreview = document.querySelector('#recipe-image-preview');
const recipeImageInputs = document.querySelectorAll('#recipe-gallery, #recipe-camera');
const savedRecipes = localStorage.getItem('my-family-recipes');
const recipes = savedRecipes ? JSON.parse(savedRecipes) : [];
const documentModal = document.querySelector('#document-modal');
const documentForm = document.querySelector('#document-form');
const documentFile = document.querySelector('#document-file');
const categoryDocumentsModal = document.querySelector('#category-documents-modal');
const documentDetailModal = document.querySelector('#document-detail-modal');
let currentDetailDocument = null;

const DB_NAME = 'MyFamilyDB';
const DB_VERSION = 1;
function getDB() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = e => {
      const db = e.target.result;
      if (!db.objectStoreNames.contains('documentFiles')) {
        db.createObjectStore('documentFiles');
      }
    };
    request.onsuccess = e => resolve(e.target.result);
    request.onerror = e => reject(e.target.error);
  });
}

function setDocFile(id, fileData) {
  if (!id || !fileData) return Promise.resolve();
  return getDB().then(db => {
    return new Promise((resolve, reject) => {
      const tx = db.transaction('documentFiles', 'readwrite');
      tx.objectStore('documentFiles').put(fileData, String(id));
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }).catch(e => console.error('IndexedDB put error:', e));
}

function getDocFile(id) {
  if (!id) return Promise.resolve(null);
  return getDB().then(db => {
    return new Promise((resolve) => {
      const tx = db.transaction('documentFiles', 'readonly');
      const req = tx.objectStore('documentFiles').get(String(id));
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => resolve(null);
    });
  }).catch(() => null);
}

const savedDocuments = localStorage.getItem('my-family-documents');
const documents = savedDocuments ? JSON.parse(savedDocuments) : [];
const DOCUMENT_CAPACITY_BYTES = 100 * 1024 * 1024;
const defaultMembers = [];
const savedMembers = localStorage.getItem('my-family-members');
const members = savedMembers ? JSON.parse(savedMembers) : defaultMembers;
members.forEach(member => { if (!member.key) member.key = member.name.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-'); });

function apiRequest(action, data = {}) {
  if (!settings.sync || !SHEETS_API_URL) return Promise.resolve(null);
  return fetch(SHEETS_API_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ action, familyId: FAMILY_ID, ...data }) })
    .then(response => response.ok ? response.json() : null)
    .catch(() => null);
}
async function pushApiRequest(action, data = {}) {
  const response = await fetch(SHEETS_API_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ action, familyId: FAMILY_ID, ...data }) });
  const text = await response.text();
  let payload;
  try { payload = JSON.parse(text); } catch (error) { throw new Error(`Apps Script respondió con HTTP ${response.status}.`); }
  if (!response.ok || !payload.ok) throw new Error(payload.error || `No se pudo registrar el dispositivo (HTTP ${response.status}).`);
  return payload;
}
function eventPayload(event) { return { eventId: String(event.id), familyId: FAMILY_ID, memberId: event.member || '', name: event.name || '', eventDate: event.date || todayKey, endDate: event.endDate || '', eventTime: event.time || '', place: event.place || '', category: event.category || '', description: event.description || '', status: event.done ? 'done' : 'pending', doneAt: event.done ? (event.doneAt || new Date().toISOString()) : '', reminderEnabled: event.reminderEnabled === true || event.reminderEnabled === 'true', reminderMinutesBefore: event.reminderMinutesBefore ?? '', repeatFrequency: event.repeatFrequency || 'none', createdBy: event.createdBy || 'web', createdAt: event.createdAt || new Date().toISOString(), updatedAt: new Date().toISOString(), deletedAt: '' }; }
function memberPayload(member) { return { memberId: String(member.id), familyId: FAMILY_ID, name: member.name || '', role: member.role || '', initials: member.initials || '', colorHex: member.color || '#8ec68f', phone: member.phone || '', email: member.email || '', birthDate: member.birthDate || '', notes: member.notes || '', active: member.active !== false, createdAt: member.createdAt || new Date().toISOString(), updatedAt: new Date().toISOString(), deletedAt: '' }; }
function recipePayload(recipe, imageData) { return { recipeId: String(recipe.id || Date.now()), familyId: FAMILY_ID, createdByMemberId: recipe.createdByMemberId || '', name: recipe.name || '', category: recipe.category || 'Familiares', description: recipe.description || '', prepTimeMinutes: Number.parseInt(recipe.time, 10) || '', servings: recipe.servings || '', coverFileId: recipe.coverFileId || '', coverUrl: recipe.coverUrl || '', imageData: imageData || recipe.image || '', ingredientsText: recipe.ingredients || '', stepsText: recipe.steps || '', favorite: recipe.favorite === true, createdAt: recipe.createdAt || new Date().toISOString(), updatedAt: new Date().toISOString(), deletedAt: '' }; }
function recipeImageUrl(recipe) {
  if (recipe.coverFileId) return `https://drive.google.com/thumbnail?id=${encodeURIComponent(recipe.coverFileId)}&sz=w1200`;
  return recipe.coverUrl || recipe.image || '';
}
function documentPayload(document, fileData) { return { documentId: String(document.id || document.documentId || Date.now()), familyId: FAMILY_ID, uploadedByMemberId: document.uploadedByMemberId || '', name: document.name || '', mimeType: document.type || '', extension: documentExtension(document.name || ''), sizeBytes: document.size || 0, driveFileId: document.driveFileId || '', driveUrl: document.driveUrl || '', category: document.category || '', uploadDate: document.uploadDate || todayKey, expiryDate: document.expiryDate || '', notes: document.notes || '', fileData: fileData || document.data || '', createdAt: document.createdAt || new Date().toISOString(), updatedAt: new Date().toISOString(), deletedAt: '' }; }
function settingsPayload() { return { familyId: FAMILY_ID, notificationsEnabled: settings.notifications, eventRemindersEnabled: settings.eventReminders, documentRemindersEnabled: settings.documentReminders, syncEnabled: settings.sync, defaultCalendarView: settings.defaultView, timeFormat: settings.timeFormat, appearance: settings.appearance, familyName: settings.familyName, familyAvatar: settings.familyAvatar, pinEnabled: settings.pinEnabled, updatedAt: new Date().toISOString() }; }
function saveEvents() { return Promise.all(events.map(event => apiRequest('eventUpsert', { data: eventPayload(event) }))); }
function saveEvent(event) { return apiRequest('eventUpsert', { data: eventPayload(event) }); }
function getActiveFilter() { return document.querySelector('.member-filter.selected')?.dataset.filter || 'todos'; }
function eventDateKey(event) { return String(event?.date || '').slice(0, 10); }
function isEventOnDate(event, targetKey) {
  const startKey = eventDateKey(event);
  if (!startKey || targetKey < startKey) return false;
  const endKey = String(event?.endDate || startKey).slice(0, 10);
  if (endKey < startKey || targetKey > endKey) return false;
  const repeat = event.repeatFrequency || 'none';
  if (repeat === 'none') return targetKey >= startKey && targetKey <= endKey;
  const start = new Date(`${startKey}T12:00:00`);
  const target = new Date(`${targetKey}T12:00:00`);
  const daysSinceStart = Math.round((target - start) / 86400000);
  if (repeat === 'daily') return daysSinceStart >= 0;
  if (repeat === 'weekly') return daysSinceStart >= 0 && daysSinceStart % 7 === 0;
  const lastDayOfTargetMonth = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate();
  if (repeat === 'monthly') return target.getDate() === Math.min(start.getDate(), lastDayOfTargetMonth);
  if (repeat === 'yearly') return target.getMonth() === start.getMonth() && target.getDate() === Math.min(start.getDate(), lastDayOfTargetMonth);
  return false;
}
function eventsForRange(startKey, endKey) {
  const start = new Date(`${startKey}T12:00:00`);
  const end = new Date(`${endKey}T12:00:00`);
  const occurrences = [];
  for (const eventDate = new Date(start); eventDate <= end; eventDate.setDate(eventDate.getDate() + 1)) {
    const currentKey = dateKey(eventDate);
    events.forEach(event => { if (event && isEventOnDate(event, currentKey)) occurrences.push({ ...event, date: currentKey, occurrenceId: `${event.id}-${currentKey}`, rangeStartKey: eventDateKey(event), rangeEndKey: String(event.endDate || eventDateKey(event)).slice(0, 10) }); });
  }
  return occurrences;
}
function todayEvents() { return eventsForRange(todayKey, todayKey); }
function getNextEvent(eventsForToday = todayEvents()) {
  return eventsForToday.filter(event => !event.done).sort((a, b) => String(a.time || '').localeCompare(String(b.time || '')))[0] || null;
}
function formatCurrentDate() { return new Intl.DateTimeFormat('es-ES', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(today).toUpperCase(); }
function saveNotifications() { localStorage.setItem('my-family-notifications', JSON.stringify(notifications)); }
function saveSettings() { localStorage.setItem('my-family-settings', JSON.stringify(settings)); apiRequest('settingsUpdate', { data: settingsPayload() }); }
function renderSettings() {
  document.querySelector('#notifications-setting').checked = settings.notifications;
  document.querySelector('#sync-setting').checked = settings.sync;
  document.querySelector('#notifications-setting-status').textContent = settings.notifications ? 'Recibe avisos de eventos y documentos' : 'Avisos pausados en este dispositivo';
  document.querySelector('#sync-setting-status').textContent = settings.sync ? 'Preparado para conectar con Google Sheets' : 'Sincronización pausada';
  document.querySelector('#notifications-button').disabled = !settings.notifications;
  document.querySelector('#event-reminders-setting').checked = settings.eventReminders;
  document.querySelector('#document-reminders-setting').checked = settings.documentReminders;
  document.querySelector('#default-calendar-view').value = settings.defaultView;
  document.querySelector('#time-format').value = settings.timeFormat;
  document.querySelector('#appearance-setting').value = settings.appearance;
  document.querySelector('#pin-setting').checked = settings.pinEnabled;
  document.querySelector('#family-profile-status').textContent = `${settings.familyName} ${settings.familyAvatar}`;
  document.querySelector('#pin-setting-status').textContent = settings.pinEnabled ? 'PIN activado en este dispositivo' : 'Protege la app con un PIN local';
  document.querySelector('#app-info-status').textContent = `${settings.familyName} · Datos locales`;
  document.querySelector('#app-version-label').textContent = `v${currentAppVersion || FALLBACK_APP_VERSION}`;
  document.body.dataset.theme = settings.appearance === 'auto' ? (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light') : settings.appearance;
}
function saveRecipes() { localStorage.setItem('my-family-recipes', JSON.stringify(recipes)); recipes.forEach(recipe => apiRequest('recipeUpsert', { data: recipePayload(recipe) })); }
function saveDocuments() {
  const lightDocs = documents.map(({ data, ...rest }) => rest);
  try {
    localStorage.setItem('my-family-documents', JSON.stringify(lightDocs));
  } catch (e) {
    console.error('localStorage save error:', e);
  }
}
function saveMembers() { localStorage.setItem('my-family-members', JSON.stringify(members)); members.forEach(member => apiRequest('memberUpsert', { data: memberPayload(member) })); }
function applyRemoteData(data) {
  if (Array.isArray(data.events)) events.splice(0, events.length, ...data.events.map(event => ({ ...event, id: /^\d+$/.test(String(event.eventId)) ? Number(event.eventId) : event.eventId, member: event.memberId, date: String(event.eventDate || '').slice(0, 10), endDate: String(event.endDate || '').slice(0, 10), time: String(event.eventTime || '').match(/\d{2}:\d{2}/)?.[0] || event.eventTime, done: event.status === 'done' })));
  if (data.members?.length) members.splice(0, members.length, ...data.members.map(member => ({ ...member, id: /^\d+$/.test(String(member.memberId)) ? Number(member.memberId) : member.memberId, key: member.name.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-'), color: member.colorHex })));
  if (Array.isArray(data.recipes)) recipes.splice(0, recipes.length, ...data.recipes.map(recipe => { const existingRecipe = recipes.find(r => String(r.id || r.recipeId) === String(recipe.recipeId)); return { ...recipe, id: recipe.recipeId, time: recipe.prepTimeMinutes ? `${recipe.prepTimeMinutes} min` : '', ingredients: recipe.ingredientsText, steps: recipe.stepsText, image: recipeImageUrl(recipe) || existingRecipe?.image || '' }; }));
  if (Array.isArray(data.documents)) {
    const activeDocs = data.documents.filter(doc => !doc.deletedAt);
    const remoteDocs = activeDocs.map(document => {
      const existingDoc = documents.find(d => String(d.id || d.documentId) === String(document.documentId));
      return {
        ...document,
        id: document.documentId,
        type: document.mimeType || existingDoc?.type || '',
        size: Number(document.sizeBytes) || Number(document.size) || existingDoc?.size || 0,
        driveUrl: document.driveUrl || existingDoc?.driveUrl || '',
        driveFileId: document.driveFileId || existingDoc?.driveFileId || '',
        data: existingDoc?.data || document.data || ''
      };
    });
    documents.splice(0, documents.length, ...remoteDocs);
    saveDocuments();
  }
  if (Array.isArray(data.notifications) && data.notifications.length) {
    const localReadIds = new Set(notifications.filter(notification => notification.read).map(notification => String(notification.id)));
    const localReadGroups = new Set(notifications.filter(notification => notification.read).map(notificationReadGroupKey));
    const remoteReadIds = new Set((data.notificationReads || [])
      .filter(notification => String(notification.recipientId) === getPushDeviceId() && (notification.read === true || String(notification.read).toUpperCase() === 'TRUE'))
      .map(notification => String(notification.notificationId)));
    const remoteReadGroups = new Set(data.notifications
      .filter(notification => remoteReadIds.has(String(notification.notificationId)))
      .map(notification => notificationReadGroupKey({ ...notification, id: notification.notificationId })));
    notifications.splice(0, notifications.length, ...data.notifications.map(notification => {
      const id = String(notification.notificationId);
      const groupKey = notificationReadGroupKey({ ...notification, id });
      return { ...notification, id, read: localReadIds.has(id) || remoteReadIds.has(id) || localReadGroups.has(groupKey) || remoteReadGroups.has(groupKey) };
    }));
    saveNotifications();
    notifications.filter(notification => notification.read && !remoteReadIds.has(String(notification.id)) && !remoteReadGroups.has(notificationReadGroupKey(notification))).forEach(saveNotificationRead);
  }
  if (data.settings) Object.assign(settings, { notifications: data.settings.notificationsEnabled !== false, sync: data.settings.syncEnabled !== false, eventReminders: data.settings.eventRemindersEnabled !== false, documentReminders: data.settings.documentRemindersEnabled !== false, defaultView: data.settings.defaultCalendarView || settings.defaultView, timeFormat: data.settings.timeFormat || settings.timeFormat, appearance: data.settings.appearance || settings.appearance, familyName: data.settings.familyName || settings.familyName, familyAvatar: data.settings.familyAvatar || settings.familyAvatar, pinEnabled: data.settings.pinEnabled === true });
}
async function connectSheets() {
  if (!settings.sync) return;
  const response = await apiRequest('bootstrap', { deviceId: getPushDeviceId() });
  if (!response?.ok) return;
  let data = response.data || {};
  const hadLocalData = Boolean(savedEvents || savedMembers || savedRecipes || savedDocuments);
  const hadRemoteData = Boolean(data.events?.length || data.members?.length || data.recipes?.length || data.documents?.length);
  if (!data.events?.length && savedEvents) {
    const localEvents = JSON.parse(savedEvents);
    await Promise.all(localEvents.map(event => apiRequest('eventUpsert', { data: eventPayload(event) })));
    const migrated = await apiRequest('bootstrap', { deviceId: getPushDeviceId() });
    if (migrated?.ok) data = migrated.data || {};
  }
  if (!hadRemoteData && !savedEvents && hadLocalData) { saveMembers(); saveRecipes(); }
  localStorage.removeItem('my-family-events');
  applyRemoteData(data);
  document.querySelector('.sync-status span').innerHTML = 'Sincronizado con Google Sheets<br><small>Datos locales disponibles sin conexión</small>';
}
async function refreshFromSheets() {
  if (!settings.sync || document.visibilityState === 'hidden' || remoteSyncInProgress) return;
  remoteSyncInProgress = true;
  try {
    const response = await apiRequest('bootstrap', { deviceId: getPushDeviceId() });
    if (!response?.ok) return;
    applyRemoteData(response.data || {});
    renderMemberFilters();
    renderEventMemberOptions(eventForm.elements.member.value);
    renderEvents(getActiveFilter());
    renderMembers();
    renderDocuments();
    renderRecipes();
    buildCalendar();
    renderNotifications();
  } finally {
    remoteSyncInProgress = false;
  }
}
function getMember(key) { return members.find(member => member.key === key) || { name: key, color: '#176b4d', initials: key.slice(0, 1).toUpperCase() }; }
function memberDot(memberKey, extra = '') { const member = getMember(memberKey); return `<i class="member-dot ${extra}" style="background:${member.color}" title="${member.name}"></i>`; }
function renderEventMemberOptions(selectedKey = '') {
  const select = document.querySelector('#event-member-select');
  if (!select) return;
  select.innerHTML = members.length ? members.map(member => `<option value="${member.key}">${member.name}</option>`).join('') : '<option value="">No hay miembros disponibles</option>';
  select.disabled = members.length === 0;
  if (selectedKey && members.some(member => member.key === selectedKey)) select.value = selectedKey;
}
function renderEventOptions() {
  const reminderSelect = document.querySelector('#event-reminder-trigger');
  const repeatSelect = document.querySelector('#event-repeat-trigger');
  const reminderValue = eventForm.elements.reminderMinutesBefore.value || '0';
  const reminderEnabled = eventForm.elements.reminderEnabled.value === 'true';
  const repeatValue = eventForm.elements.repeatFrequency.value || 'none';
  reminderSelect.innerHTML = `<option value="current">${reminderEnabled ? reminderLabels[reminderValue] || 'Aviso configurado' : 'Aviso desactivado'}</option><option value="configure">Configurar aviso</option>`;
  repeatSelect.innerHTML = `<option value="current">${repeatLabels[repeatValue] || repeatLabels.none}</option><option value="configure">Configurar repetición</option>`;
  reminderSelect.value = 'current';
  repeatSelect.value = 'current';
}
function closeReminderModal() { reminderModal.classList.remove('open'); reminderModal.setAttribute('aria-hidden', 'true'); renderEventOptions(); }
function closeRepeatModal() { repeatModal.classList.remove('open'); repeatModal.setAttribute('aria-hidden', 'true'); renderEventOptions(); }
function openReminderModal() {
  document.querySelector('#event-reminder-enabled').checked = eventForm.elements.reminderEnabled.value === 'true';
  const selected = eventForm.elements.reminderMinutesBefore.value || '0';
  document.querySelectorAll('[name="reminder-choice"]').forEach(option => { option.checked = option.value === selected; });
  document.querySelectorAll('[name="reminder-choice"]').forEach(option => { option.disabled = !document.querySelector('#event-reminder-enabled').checked; });
  reminderModal.classList.add('open'); reminderModal.setAttribute('aria-hidden', 'false');
}
function openRepeatModal() { document.querySelectorAll('[name="repeat-choice"]').forEach(option => { option.checked = option.value === (eventForm.elements.repeatFrequency.value || 'none'); }); repeatModal.classList.add('open'); repeatModal.setAttribute('aria-hidden', 'false'); }
function todayInputValue() { const date = new Date(); return dateKey(date); }
function closeDocumentModal() { documentModal.classList.remove('open'); documentModal.setAttribute('aria-hidden', 'true'); }
const memberModal = document.querySelector('#member-modal');
const memberForm = document.querySelector('#member-form');
function closeMemberModal() { memberModal.classList.remove('open'); memberModal.setAttribute('aria-hidden', 'true'); }
function openMemberModal(member) {
  memberForm.reset();
  memberForm.dataset.id = member ? member.id : '';
  document.querySelector('#member-modal-title').textContent = member ? 'Personalizar perfil' : 'Añadir miembro';
  document.querySelector('#member-form-error').textContent = '';
  if (member) Object.entries(member).forEach(([key, value]) => { if (memberForm.elements[key]) memberForm.elements[key].type === 'checkbox' ? memberForm.elements[key].checked = value === true || value === 'true' : memberForm.elements[key].value = value; });
  memberModal.classList.add('open');
  memberModal.setAttribute('aria-hidden', 'false');
}
function renderMembers() {
  const familyGrid = document.querySelector('#family-grid');
  familyGrid.innerHTML = members.map(member => `<article class="person-card" style="--member-color:${member.color}" data-member-id="${member.id}"><div class="person-avatar">${member.initials || member.name.slice(0, 1).toUpperCase()}</div><h2>${member.name}</h2><span>${member.role}</span><p class="member-card-meta">Post-it y datos familiares</p><button class="customize-member" data-member-id="${member.id}">Personalizar perfil →</button></article>`).join('');
  familyGrid.querySelectorAll('.customize-member').forEach(button => button.addEventListener('click', event => { event.stopPropagation(); openMemberModal(members.find(member => member.id === Number(button.dataset.memberId))); }));
  renderEventMemberOptions(document.querySelector('#event-member-select')?.value || '');
}
function renderMemberFilters() {
  const filterBar = document.querySelector('#member-filters');
  const filterList = filterBar.querySelector('.member-filter-list');
  filterBar.hidden = members.length === 0;
  filterList.innerHTML = members.length ? [`<button class="member-filter selected" data-filter="todos"><span class="member-dot all">✦</span> Todos</button>`, ...members.map(member => `<button class="member-filter" data-filter="${member.key}">${memberDot(member.key)} ${member.name}</button>`)].join('') : '';
}
function openDocumentModal() { documentForm.reset(); documentForm.elements.uploadDate.value = todayInputValue(); document.querySelector('#document-file-name').textContent = 'Ningún archivo seleccionado'; document.querySelector('#document-form-error').textContent = ''; documentModal.classList.add('open'); documentModal.setAttribute('aria-hidden', 'false'); }
function documentExtension(name) { return String(name || '').split('.').pop().toUpperCase().slice(0, 4); }
function formatBytes(bytes) {
  const size = Number(bytes) || 0;
  if (size === 0) return 'Tamaño no indicado';
  if (size >= 1024 * 1024) return `${(size / (1024 * 1024)).toFixed(2)} MB`;
  return `${Math.ceil(size / 1024)} KB`;
}
function formatDocDate(dateStr) {
  if (!dateStr) return 'Sin fecha';
  const clean = String(dateStr).slice(0, 10);
  const parts = clean.split('-');
  if (parts.length === 3) {
    const [y, m, d] = parts;
    const date = new Date(Number(y), Number(m) - 1, Number(d));
    if (!Number.isNaN(date.getTime())) {
      return new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'long', year: 'numeric' }).format(date);
    }
  }
  return dateStr;
}
function closeCategoryDocumentsModal() {
  const modalEl = document.querySelector('#category-documents-modal');
  if (!modalEl) return;
  modalEl.classList.remove('open');
  modalEl.setAttribute('aria-hidden', 'true');
}
function closeDocumentDetailModal() {
  const modalEl = document.querySelector('#document-detail-modal');
  if (!modalEl) return;
  modalEl.classList.remove('open');
  modalEl.setAttribute('aria-hidden', 'true');
}
async function deleteDocument(doc) {
  if (!doc) return;
  const docId = String(doc.id || doc.documentId);
  const confirmed = window.confirm(`¿Estás seguro de que deseas eliminar el documento "${doc.name}"?`);
  if (!confirmed) return;

  const idx = documents.findIndex(d => String(d.id || d.documentId) === docId);
  if (idx >= 0) documents.splice(idx, 1);
  saveDocuments();
  renderDocuments();

  const categoryModalEl = document.querySelector('#category-documents-modal');
  if (categoryModalEl?.classList.contains('open')) {
    openCategoryDocumentsModal(doc.category);
  }
  const detailModalEl = document.querySelector('#document-detail-modal');
  if (detailModalEl?.classList.contains('open') && currentDetailDocument && String(currentDetailDocument.id || currentDetailDocument.documentId) === docId) {
    closeDocumentDetailModal();
  }

  await apiRequest('documentDelete', { entityId: docId, documentId: docId });
  await refreshFromSheets();
}
function openCategoryDocumentsModal(category) {
  const modalEl = document.querySelector('#category-documents-modal');
  if (!modalEl) return;
  const titleEl = document.querySelector('#category-documents-title');
  if (titleEl) titleEl.textContent = category;
  const listElement = document.querySelector('#category-document-list');
  const targetCategory = String(category || '').trim().toLowerCase();
  const categoryDocs = documents.filter(doc => (doc.category || '').trim().toLowerCase() === targetCategory);
  if (!categoryDocs.length) {
    listElement.innerHTML = `<p class="notification-empty">No hay documentos guardados en la categoría "${category}".</p>`;
  } else {
    listElement.innerHTML = categoryDocs.map(doc => {
      const docId = doc.id || doc.documentId;
      const ext = documentExtension(doc.name || '');
      const extClass = ext.toLowerCase() === 'pdf' ? 'pdf' : 'jpg';
      return `<div class="category-document-item" tabindex="0" role="button" data-document-id="${docId}">
        <span class="file-icon ${extClass}">${ext}</span>
        <div class="category-document-info">
          <strong>${doc.name}</strong>
          <small>Subido: ${formatDocDate(doc.uploadDate)}${doc.expiryDate ? ` · Vence: ${formatDocDate(doc.expiryDate)}` : ''}</small>
        </div>
        <button class="category-document-delete" type="button" data-delete-id="${docId}" title="Eliminar documento" aria-label="Eliminar documento">🗑</button>
        <b class="category-document-arrow">›</b>
      </div>`;
    }).join('');
    listElement.querySelectorAll('[data-document-id]').forEach(item => {
      item.addEventListener('click', (e) => {
        const deleteBtn = e.target.closest('.category-document-delete');
        const docId = item.dataset.documentId;
        const doc = documents.find(d => String(d.id || d.documentId) === String(docId));
        if (!doc) return;
        if (deleteBtn) {
          e.stopPropagation();
          deleteDocument(doc);
        } else {
          openDocumentDetailModal(doc);
        }
      });
    });
  }
  modalEl.classList.add('open');
  modalEl.setAttribute('aria-hidden', 'false');
}
function openDocumentDetailModal(doc) {
  const modalEl = document.querySelector('#document-detail-modal');
  if (!modalEl || !doc) return;
  currentDetailDocument = doc;
  document.querySelector('#document-detail-title').textContent = doc.name;
  document.querySelector('#doc-detail-category').textContent = doc.category || 'Sin categoría';
  document.querySelector('#doc-detail-upload-date').textContent = formatDocDate(doc.uploadDate);
  document.querySelector('#doc-detail-expiry-date').textContent = doc.expiryDate ? formatDocDate(doc.expiryDate) : 'Sin fecha de vencimiento';
  document.querySelector('#doc-detail-size-type').textContent = `${formatBytes(doc.size)} · ${doc.type || documentExtension(doc.name)}`;
  document.querySelector('#doc-detail-notes').textContent = doc.notes || 'Sin notas adicionales';
  modalEl.classList.add('open');
  modalEl.setAttribute('aria-hidden', 'false');
}
function closeDocViewerModal() {
  const modalEl = document.querySelector('#doc-viewer-modal');
  if (!modalEl) return;
  modalEl.classList.remove('open');
  modalEl.setAttribute('aria-hidden', 'true');
}
function dataURLtoBlob(dataurl) {
  try {
    const arr = dataurl.split(',');
    const mime = arr[0].match(/:(.*?);/)?.[1] || 'application/octet-stream';
    const bstr = atob(arr[1]);
    let n = bstr.length;
    const u8arr = new Uint8Array(n);
    while (n--) {
      u8arr[n] = bstr.charCodeAt(n);
    }
    return new Blob([u8arr], { type: mime });
  } catch (e) {
    return null;
  }
}
async function openDocumentFile(doc) {
  if (!doc) return;
  const docId = doc.id || doc.documentId;
  let src = doc.driveUrl || doc.url || doc.data;
  if (!src && docId) {
    src = await getDocFile(docId);
  }
  if (!src && doc.data) {
    src = doc.data;
  }
  if (!src) {
    alert('El archivo no tiene enlace en Google Drive ni copia en este dispositivo. Para que esté disponible en todos los móviles, vuelve a subir el documento.');
    return;
  }

  try {
    if (src.startsWith('http://') || src.startsWith('https://')) {
      const a = document.createElement('a');
      a.href = src;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      return;
    }

    const nameLower = String(doc.name || '').toLowerCase();
    const isImage = src.startsWith('data:image/') || /\.(jpg|jpeg|png|webp|gif)$/i.test(nameLower);

    if (isImage) {
      const modalEl = document.querySelector('#doc-viewer-modal');
      if (modalEl) {
        document.querySelector('#doc-viewer-title').textContent = doc.name || 'Documento';
        const bodyEl = document.querySelector('#doc-viewer-body');
        bodyEl.innerHTML = `<img src="${src}" alt="${doc.name}" style="max-width:100%;max-height:60vh;object-fit:contain;border-radius:8px;display:block;margin:0 auto;">`;
        const openBtn = document.querySelector('#doc-viewer-open-btn');
        if (openBtn) {
          openBtn.href = src;
          openBtn.download = doc.name || 'imagen';
          openBtn.textContent = 'Descargar imagen';
        }
        modalEl.classList.add('open');
        modalEl.setAttribute('aria-hidden', 'false');
        return;
      }
    }

    if (src.startsWith('data:')) {
      const blob = dataURLtoBlob(src);
      if (!blob) throw new Error('DataURL no válido');
      const blobUrl = URL.createObjectURL(blob);
      const win = window.open(blobUrl, '_blank');
      if (!win || win.closed || typeof win.closed === 'undefined') {
        const a = document.createElement('a');
        a.href = blobUrl;
        a.download = doc.name || 'documento';
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
      }
    } else {
      const win = window.open(src, '_blank', 'noopener');
      if (!win || win.closed || typeof win.closed === 'undefined') {
        window.location.href = src;
      }
    }
  } catch (err) {
    console.error('Error abriendo documento:', err);
    alert('No se pudo abrir la vista previa del archivo.');
  }
}
function renderDocuments() {
  const counts = documents.reduce((result, document) => { result[document.category] = (result[document.category] || 0) + 1; return result; }, {});
  document.querySelectorAll('#folder-grid .folder').forEach(folder => {
    const category = folder.dataset.category || folder.querySelector('strong').textContent.trim();
    folder.querySelector('small').textContent = `${counts[category] || 0} documentos`;
  });
  const todayDate = new Date();
  const limitDate = new Date(todayDate);
  limitDate.setDate(limitDate.getDate() + 90);
  const upcoming = documents.filter(document => document.expiryDate && new Date(`${document.expiryDate}T23:59:59`) >= todayDate && new Date(`${document.expiryDate}T23:59:59`) <= limitDate).sort((a, b) => a.expiryDate.localeCompare(b.expiryDate));
  document.querySelector('#document-list').innerHTML = upcoming.length ? upcoming.map(document => `<div data-document-id="${document.id || document.documentId}"><span class="file-icon ${documentExtension(document.name).toLowerCase() === 'pdf' ? 'pdf' : 'jpg'}">${documentExtension(document.name)}</span><strong>${document.name}</strong><small>Vence el ${new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(`${document.expiryDate}T12:00:00`))}</small><b>›</b></div>`).join('') : '<p class="week-empty">No hay documentos próximos a vencer.</p>';
  document.querySelectorAll('#document-list [data-document-id]').forEach(item => {
    item.style.cursor = 'pointer';
    item.addEventListener('click', () => {
      const docId = item.dataset.documentId;
      const doc = documents.find(d => String(d.id || d.documentId) === String(docId));
      if (doc) openDocumentDetailModal(doc);
    });
  });
  const usedBytes = documents.reduce((total, document) => total + (Number(document.size) || 0), 0);
  const freeBytes = Math.max(0, DOCUMENT_CAPACITY_BYTES - usedBytes);
  const usedPercent = Math.min(100, (usedBytes / DOCUMENT_CAPACITY_BYTES) * 100);
  const formattedFree = freeBytes >= 1024 * 1024 ? `${(freeBytes / (1024 * 1024)).toFixed(freeBytes % (1024 * 1024) === 0 ? 0 : 2)} MB` : `${Math.ceil(freeBytes / 1024)} KB`;
  document.querySelector('#document-storage-text').textContent = `${documents.length} documentos · Google Sheets · ${formattedFree} de espacio libre`;
  document.querySelector('#document-storage-bar').style.width = `${usedPercent}%`;
  document.querySelector('#document-storage-percent').textContent = `${usedPercent.toFixed(1)}%`;
}
function closeRecipeModal() { recipeModal.classList.remove('open'); recipeModal.setAttribute('aria-hidden', 'true'); }
function resetRecipeImage() { recipeForm.dataset.image = ''; recipeImagePreview.innerHTML = '🍲'; recipeImageInputs.forEach(input => { input.value = ''; }); }
function readRecipeImage(file) {
  if (!file) return;
  const reader = new FileReader();
  reader.addEventListener('load', () => { recipeForm.dataset.image = reader.result; recipeImagePreview.innerHTML = `<img src="${reader.result}" alt="Vista previa de la receta">`; });
  reader.readAsDataURL(file);
}
function openRecipeModal(recipe = null) {
  recipeForm.reset();
  recipeForm.dataset.id = recipe ? String(recipe.id || recipe.recipeId) : '';
  recipeForm.dataset.image = recipe?.image || '';
  recipeForm.dataset.coverUrl = recipe?.coverUrl || '';
  resetRecipeImage();
  if (recipe) {
    ['name', 'category', 'time', 'servings', 'ingredients', 'steps'].forEach(field => { if (recipeForm.elements[field]) recipeForm.elements[field].value = recipe[field] || ''; });
    if (recipe.image) recipeImagePreview.innerHTML = `<img src="${recipe.image}" alt="Vista previa de la receta">`;
  }
  document.querySelector('#recipe-modal-title').textContent = recipe ? 'Editar receta' : 'Nueva receta';
  document.querySelector('#recipe-form-error').textContent = '';
  recipeModal.classList.add('open'); recipeModal.setAttribute('aria-hidden', 'false');
}
async function deleteRecipe(recipe) {
  const recipeId = String(recipe.id || recipe.recipeId);
  if (!window.confirm(`¿Estás seguro de que deseas eliminar la receta "${recipe.name}"?`)) return;
  const index = recipes.findIndex(item => String(item.id || item.recipeId) === recipeId);
  if (index >= 0) recipes.splice(index, 1);
  localStorage.setItem('my-family-recipes', JSON.stringify(recipes));
  renderRecipes(document.querySelector('#recipe-search').value);
  hideRecipeResult(true);
  await apiRequest('recipeDelete', { entityId: recipeId, recipeId: recipeId });
  await refreshFromSheets();
}
function recipeIcon(category) { return { Postres: '🍰', Saludables: '🥗', Rápidos: '🍳', Favoritas: '⭐' }[category] || '🍲'; }
function formatRecipeTime(value) {
  const minutes = Number.parseFloat(String(value || '').replace(',', '.')) || 0;
  if (!minutes) return 'Sin tiempo';
  const hours = Math.round((minutes / 60) * 10) / 10;
  return `${String(hours).replace('.', ',')} h`;
}
function hideRecipeResult(clearSearch = false) {
  document.querySelector('#recipe-search-result').hidden = true;
  if (clearSearch) document.querySelector('#recipe-search').value = '';
}
function showRecipeResult(match) {
  const resultPanel = document.querySelector('#recipe-search-result');
  document.querySelector('#recipe-result-name').textContent = match.name;
  document.querySelector('#recipe-result-description').textContent = match.description || `Receta familiar de la categoría ${match.category}.`;
  document.querySelector('#recipe-result-meta').innerHTML = `<span>◷ ${formatRecipeTime(match.time)}</span><span>♨ ${match.category}</span>${match.servings ? `<span>♟ ${match.servings}</span>` : ''}`;
  document.querySelector('#recipe-result-ingredients').textContent = match.ingredients;
  document.querySelector('#recipe-result-steps').textContent = match.steps;
  const image = document.querySelector('#recipe-result-image');
  image.innerHTML = recipeImageUrl(match) ? `<img src="${recipeImageUrl(match)}" alt="${match.name}">` : recipeIcon(match.category);
  resultPanel.hidden = false;
}
function renderRecipeResult(search) {
  const query = search.trim().toLowerCase();
  if (!query) { hideRecipeResult(); return; }
  const match = recipes.find(recipe => `${recipe.name} ${recipe.ingredients} ${recipe.category}`.toLowerCase().includes(query));
  if (!match) { hideRecipeResult(); return; }
  showRecipeResult(match);
}
function renderRecipes(search = '') {
  const query = search.trim().toLowerCase();
  const visible = recipes.filter(recipe => `${recipe.name} ${recipe.ingredients} ${recipe.category}`.toLowerCase().includes(query));
  const gridElement = document.querySelector('#recipe-grid');
  gridElement.innerHTML = '';
  const groups = visible.reduce((grouped, recipe) => { (grouped[recipe.category] ||= []).push(recipe); return grouped; }, {});
  Object.entries(groups).forEach(([category, categoryRecipes]) => {
    const heading = document.createElement('h3');
    heading.className = 'recipe-category-heading';
    heading.textContent = category;
    gridElement.appendChild(heading);
    categoryRecipes.forEach(recipe => {
      const card = document.createElement('article');
      card.className = 'recipe-card';
      card.dataset.recipeId = recipe.id || '';
      card.dataset.recipeName = recipe.name;
      const editable = recipes.some(item => String(item.id) === String(recipe.id));
      card.classList.toggle('recipe-card-editable', editable);
      const imageUrl = recipeImageUrl(recipe);
      card.innerHTML = `${imageUrl ? `<div class="recipe-art"><img class="recipe-card-image" src="${imageUrl}" alt="${recipe.name}"></div>` : `<div class="recipe-art">${recipeIcon(recipe.category)}</div>`}<strong>${recipe.name}</strong><small>${recipe.category} · ${formatRecipeTime(recipe.time)}</small><small>🧂 ${recipe.ingredients.split(/\r?\n/).filter(Boolean).length} ingredientes</small>${editable ? '<div class="recipe-card-actions"><button type="button" class="recipe-edit-button" title="Editar receta" aria-label="Editar receta">✎</button><button type="button" class="recipe-delete-button" title="Eliminar receta" aria-label="Eliminar receta">🗑</button></div>' : ''}`;
      gridElement.appendChild(card);
    });
  });
  const recipeCount = recipes.length;
  document.querySelector('#recipe-count').textContent = `${recipeCount} ${recipeCount === 1 ? 'receta' : 'recetas'} guardada${recipeCount === 1 ? '' : 's'}`;
  gridElement.querySelectorAll('.recipe-card').forEach(card => card.addEventListener('click', event => {
    const match = recipes.find(recipe => recipe.id === Number(card.dataset.recipeId) || recipe.name === card.dataset.recipeName);
    if (!match) return;
    if (event.target.closest('.recipe-edit-button')) { event.stopPropagation(); openRecipeModal(match); return; }
    if (event.target.closest('.recipe-delete-button')) { event.stopPropagation(); deleteRecipe(match); return; }
    showRecipeResult(match);
  }));
}
function showUpdateModal() { updateModal.classList.add('open'); updateModal.setAttribute('aria-hidden', 'false'); }
function closeUpdateModal() { updateModal.classList.remove('open'); updateModal.setAttribute('aria-hidden', 'true'); localStorage.setItem('my-family-update-version', currentAppVersion); }
function checkForAppUpdate() { if (localStorage.getItem('my-family-update-version') !== currentAppVersion) showUpdateModal(); }
async function checkPublishedVersion() {
  try {
    const response = await fetch(`./version.json?ts=${Date.now()}`, { cache: 'no-store' });
    if (!response.ok) return;
    const publishedVersion = (await response.json()).version;
    currentAppVersion = publishedVersion || FALLBACK_APP_VERSION;
    checkForAppUpdate();
  } catch (error) {
    currentAppVersion = FALLBACK_APP_VERSION;
    checkForAppUpdate();
  }
}
function currentDateKey() {
  const date = new Date();
  return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-');
}
function notificationDateKey(notification) {
  const value = notification.scheduledAt || notification.sentAt || notification.createdAt || notification.updatedAt;
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value).slice(0, 10);
  return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-');
}
function notificationReadGroupKey(notification) {
  const id = String(notification.id || notification.notificationId || '');
  const reminder = id.match(/^event-reminder-(.+)-(\d{4}-\d{2}-\d{2})-\d+$/);
  if ((notification.type === 'event' || notification.entityType === 'event') && notification.entityId && reminder) {
    return `event:${notification.entityId}:${reminder[2]}`;
  }
  return `notification:${id}`;
}
function todayNotifications() { return notifications.filter(notification => notificationDateKey(notification) === currentDateKey()); }
function saveNotificationRead(notification) {
  if (!settings.sync) return;
  apiRequest('notificationRead', {
    data: {
      notificationId: String(notification.id),
      recipientId: getPushDeviceId(),
      read: true,
      readAt: new Date().toISOString()
    }
  }).then(response => {
    if (!response?.ok) console.error('No se pudo sincronizar la lectura del aviso:', response?.error || 'sin respuesta del servidor');
  });
}
function markNotificationsRead(targetNotifications) {
  const groupKeys = new Set(targetNotifications.map(notificationReadGroupKey));
  notifications.filter(notification => groupKeys.has(notificationReadGroupKey(notification))).forEach(notification => {
    if (notification.read) return;
    notification.read = true;
    saveNotificationRead(notification);
  });
  saveNotifications();
  renderNotifications();
}
function renderNotifications() {
  const visibleNotifications = todayNotifications().filter(notification => !notification.read);
  const unreadCount = visibleNotifications.length;
  const count = document.querySelector('#notification-count');
  if (!settings.notifications) { count.hidden = true; return; }
  count.textContent = unreadCount;
  count.hidden = unreadCount === 0;
  document.querySelector('#mark-all-read').disabled = unreadCount === 0;
  notificationList.innerHTML = visibleNotifications.length ? visibleNotifications.map(notification => `<button class="notification-item unread" data-notification-id="${notification.id}"><i class="notification-dot"></i><span><strong>${notification.title}</strong><small>${notification.message}</small></span></button>`).join('') : '<p class="notification-empty">No tienes avisos sin leer para hoy.</p>';
  notificationList.querySelectorAll('[data-notification-id]').forEach(button => button.addEventListener('click', () => {
    const notification = notifications.find(item => String(item.id) === button.dataset.notificationId);
    if (!notification) return;
    markNotificationsRead([notification]);
  }));
}
function openNotificationsModal() { if (!settings.notifications) return; renderNotifications(); notificationsModal.classList.add('open'); notificationsModal.setAttribute('aria-hidden', 'false'); }
function closeNotificationsModal() { notificationsModal.classList.remove('open'); notificationsModal.setAttribute('aria-hidden', 'true'); }
function getPushDeviceId() {
  let deviceId = localStorage.getItem(PUSH_DEVICE_ID_KEY);
  if (!deviceId) {
    deviceId = self.crypto?.randomUUID?.() || `device-${Date.now()}-${Math.random().toString(16).slice(2)}`;
    localStorage.setItem(PUSH_DEVICE_ID_KEY, deviceId);
  }
  return deviceId;
}
function firebaseMessagingReady() {
  const firebaseSettings = self.MY_FAMILY_FIREBASE;
  return Boolean(self.firebase?.messaging && firebaseSettings?.vapidKey && !firebaseSettings.vapidKey.startsWith('REEMPLAZAR_'));
}
function devicePlatform() {
  if (/iPhone|iPad|iPod/i.test(navigator.userAgent)) return 'iOS';
  if (/Android/i.test(navigator.userAgent)) return 'Android';
  return 'escritorio';
}
async function getFcmToken_(messaging, registration) {
  const options = { vapidKey: self.MY_FAMILY_FIREBASE.vapidKey, serviceWorkerRegistration: registration };
  try {
    return await messaging.getToken(options);
  } catch (firstError) {
    await registration.update().catch(() => null);
    const staleSubscription = await registration.pushManager.getSubscription().catch(() => null);
    if (staleSubscription) await staleSubscription.unsubscribe().catch(() => false);
    await messaging.deleteToken().catch(() => false);
    try {
      return await messaging.getToken(options);
    } catch (retryError) {
      const code = retryError.code || firstError.code || retryError.name || firstError.name;
      throw new Error(`${retryError.message || firstError.message}${code ? ` [${code}]` : ''}`);
    }
  }
}
async function registerPushDevice(requestPermission = false) {
  if (!('serviceWorker' in navigator) || !('Notification' in window)) throw new Error('Este navegador no admite notificaciones push.');
  if (/iPhone|iPad|iPod/i.test(navigator.userAgent) && !navigator.standalone && !matchMedia('(display-mode: standalone)').matches) throw new Error('En iPhone, añade My Family a la pantalla de inicio y ábrela desde su icono.');
  if (!firebaseMessagingReady()) throw new Error('Falta completar firebase-config.js.');
  const permission = requestPermission ? await Notification.requestPermission() : Notification.permission;
  if (permission !== 'granted') throw new Error(permission === 'denied' ? 'El permiso de notificaciones está bloqueado en el navegador.' : 'Debes permitir las notificaciones.');
  if (!firebase.apps.length) firebase.initializeApp(self.MY_FAMILY_FIREBASE.config);
  const registration = await navigator.serviceWorker.ready;
  const messaging = firebase.messaging();
  const token = await getFcmToken_(messaging, registration);
  if (!token) throw new Error('Firebase no devolvió un token para este dispositivo.');
  await pushApiRequest('pushSubscribe', { data: { deviceId: getPushDeviceId(), fcmToken: token, platform: devicePlatform(), browser: navigator.userAgent, permission, active: true, lastSeenAt: new Date().toISOString() } });
  localStorage.setItem('my-family-push-registered', 'true');
  if (!foregroundMessagingBound) {
    foregroundMessagingBound = true;
    messaging.onMessage(payload => {
      const data = payload.data || {};
      registration.showNotification(data.title || 'My Family', { body: data.body || 'Tienes una nueva notificación.', icon: data.icon || 'imagenes/logo-myfamily-trans-ok.png', tag: data.notificationId || undefined, data: { url: data.url || './', notificationId: data.notificationId || '' } });
    });
  }
  return registration;
}
async function disablePushDevice() {
  await pushApiRequest('pushUnsubscribe', { data: { deviceId: getPushDeviceId(), active: false, permission: Notification.permission, lastSeenAt: new Date().toISOString() } }).catch(() => null);
  localStorage.removeItem('my-family-push-registered');
  if (firebaseMessagingReady()) {
    if (!firebase.apps.length) firebase.initializeApp(self.MY_FAMILY_FIREBASE.config);
    await firebase.messaging().deleteToken().catch(() => false);
  }
}
async function enableDeviceNotifications() {
  const button = document.querySelector('#enable-device-notifications');
  const status = document.querySelector('#push-registration-status');
  button.disabled = true;
  status.textContent = 'Registrando este dispositivo...';
  try {
    const registration = await registerPushDevice(true);
    await registration.showNotification('Dispositivo registrado', { body: 'Comprueba la entrega con una notificación de prueba desde Apps Script.', icon: 'imagenes/logo-myfamily-trans-ok.png' });
    document.querySelector('#notifications-setting-status').textContent = 'Dispositivo registrado para avisos push';
    status.textContent = 'Dispositivo registrado. Comprueba el envío con una prueba desde Apps Script.';
  } catch (error) {
    document.querySelector('#notifications-setting-status').textContent = error.message;
    status.textContent = error.message;
  } finally {
    button.disabled = false;
  }
}

function renderEvents(filter = 'todos') {
  const currentEvents = todayEvents();
  const nextEvent = currentEvents.filter(event => !event.done).sort((a, b) => String(a.time || '').localeCompare(String(b.time || '')))[0] || null;
  const visible = currentEvents.filter(event => filter === 'todos' || event.member === filter).sort((a, b) => a.time.localeCompare(b.time));
  grid.innerHTML = visible.length ? visible.map(event => `<article class="sticky ${memberColorClasses[event.member]} ${event.done ? 'done' : ''}" style="--member-color:${getMember(event.member).color}" data-id="${event.id}"><span class="sticky-time">${event.time}</span><h3>${event.name}</h3><p>${event.place}</p><div class="sticky-foot"><span class="category">${event.category}</span><button class="done-button" data-done="${event.id}">${event.done ? '✓ Hecho' : 'Marcar hecho'}</button></div></article>`).join('') : `<div class="empty-events"><i>◷</i><span>PARA ${formatCurrentDate()} NO EXISTEN EVENTOS NI ACTIVIDADES MARCADAS EN LA AGENDA.</span></div>`;
  document.querySelector('#pending-count').textContent = currentEvents.filter(event => !event.done).length;
  document.querySelector('#nav-pending-count').textContent = currentEvents.filter(event => !event.done).length;
  document.querySelector('#completed-count').textContent = currentEvents.filter(event => event.done).length;
  document.querySelector('#next-event-count').textContent = nextEvent ? '1' : '0';
  nextEventButton.disabled = !nextEvent;
  document.querySelector('#event-count').textContent = `${currentEvents.length} eventos`;
  grid.querySelectorAll('.sticky').forEach(card => card.addEventListener('click', () => openModal(Number(card.dataset.id))));
  grid.querySelectorAll('[data-done]').forEach(button => button.addEventListener('click', event => { event.stopPropagation(); toggleDone(Number(button.dataset.done)); }));
}
async function toggleDone(id) { const event = events.find(item => String(item.id) === String(id)); if (!event) return; event.done = !event.done; renderEvents(getActiveFilter()); await saveEvent(event); await refreshFromSheets(); renderEvents(getActiveFilter()); }
async function deleteEvent(id, closePopup) {
  const eventIndex = events.findIndex(item => String(item.id) === String(id));
  if (eventIndex < 0) return;
  const event = events[eventIndex];
  if (!window.confirm(`¿Estás seguro de que deseas eliminar el evento "${event.name}"?`)) return;
  events.splice(eventIndex, 1);
  closePopup();
  renderEvents(getActiveFilter());
  buildCalendar();
  await apiRequest('eventDelete', { entityId: String(event.id), eventId: String(event.id) });
  await refreshFromSheets();
}
function showForm(event) {
  modal.querySelector('.modal-detail-view').hidden = true;
  eventForm.hidden = false;
  eventForm.reset();
  eventForm.elements.reminderEnabled.value = event?.reminderEnabled === true ? 'true' : 'false';
  eventForm.elements.reminderMinutesBefore.value = String(event?.reminderMinutesBefore || '0');
  eventForm.elements.repeatFrequency.value = event?.repeatFrequency || 'none';
  renderEventMemberOptions(event?.member || members[0]?.key || '');
  document.querySelector('.form-error').textContent = '';
  document.querySelector('#form-kicker').textContent = event ? 'EDITAR POST-IT' : 'NUEVO POST-IT';
  document.querySelector('#form-title').textContent = event ? 'Editar Post-it' : 'Añadir Post-it';
  if (event) Object.entries(event).forEach(([key, value]) => { if (eventForm.elements[key]) eventForm.elements[key].value = value; }); else eventForm.elements.date.value = todayKey;
  eventForm.elements.endDate.min = eventForm.elements.date.value || todayKey;
  renderEventOptions();
}
function openModal(id) { const event = events.find(item => String(item.id) === String(id)); if (!event) return; const member = getMember(event.member); const eventDate = new Date(`${event.date}T12:00:00`); const dateLabel = new Intl.DateTimeFormat('es-ES', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(eventDate); const endLabel = event.endDate && event.endDate !== event.date ? ` al ${new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(`${event.endDate}T12:00:00`))}` : ''; const memberName = member.name === event.member ? (memberNames[event.member] || member.name) : member.name; modal.querySelector('.modal-detail-view').hidden = false; eventForm.hidden = true; modal.querySelector('#modal-title').textContent = event.name; modal.querySelector('.modal-category').textContent = event.category.toUpperCase(); modal.querySelector('.modal-member').innerHTML = `${memberDot(event.member)} ${memberName}`; modal.querySelectorAll('.modal-detail')[0].textContent = `${dateLabel}${endLabel} · ${event.time}`; modal.querySelectorAll('.modal-detail')[1].textContent = event.place; modal.dataset.id = id; modal.classList.add('open'); modal.setAttribute('aria-hidden', 'false'); }
function openCreateModal() { delete modal.dataset.id; modal.classList.add('open'); modal.setAttribute('aria-hidden', 'false'); showForm(); }
function closeModal() { modal.classList.remove('open'); modal.setAttribute('aria-hidden', 'true'); }
function openDayEventsModal(selectedDateKey) {
  const date = new Date(`${selectedDateKey}T12:00:00`);
  const dayEvents = eventsForRange(selectedDateKey, selectedDateKey).sort((a, b) => String(a.time || '').localeCompare(String(b.time || '')));
  const eventHour = event => {
    const time = String(event.time || '').trim();
    return /^(?:[01]?\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$/.test(time) ? Number(time.split(':')[0]) : null;
  };
  const renderEvent = event => `<div class="day-event-item"><button class="day-event-button ${event.done ? 'done' : ''}" type="button" data-day-event-id="${event.id}"><strong>${event.name}</strong><small>${event.time || 'Sin hora'} · ${getMember(event.member).name} · ${event.place || 'Sin lugar indicado'}</small></button><button class="event-delete-button" type="button" data-day-event-delete-id="${event.id}" title="Eliminar evento" aria-label="Eliminar evento">🗑</button></div>`;
  const untimedEvents = dayEvents.filter(event => eventHour(event) === null);
  document.querySelector('#day-events-title').textContent = new Intl.DateTimeFormat('es-ES', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(date);
  dayEventsList.innerHTML = (dayEvents.length ? '' : '<p class="day-events-empty">No hay eventos este día.</p>') +
    (untimedEvents.length ? `<div class="day-event-row"><span class="day-event-time">Sin hora</span><div class="day-event-slot">${untimedEvents.map(renderEvent).join('')}</div></div>` : '') +
    Array.from({ length: 24 }, (_, hour) => {
      const eventMarkup = dayEvents.filter(event => eventHour(event) === hour).map(renderEvent).join('');
      return `<div class="day-event-row"><span class="day-event-time">${String(hour).padStart(2, '0')}:00</span><div class="day-event-slot">${eventMarkup}</div></div>`;
    }).join('');
  dayEventsList.querySelectorAll('[data-day-event-id]').forEach(button => button.addEventListener('click', () => { closeDayEventsModal(); openModal(button.dataset.dayEventId); }));
  dayEventsList.querySelectorAll('[data-day-event-delete-id]').forEach(button => button.addEventListener('click', () => deleteEvent(button.dataset.dayEventDeleteId, closeDayEventsModal)));
  dayEventsModal.classList.add('open');
  dayEventsModal.setAttribute('aria-hidden', 'false');
  dayEventsList.scrollTop = 0;
  const firstEvent = dayEventsList.querySelector('[data-day-event-id]');
  if (firstEvent) dayEventsList.scrollTop = firstEvent.getBoundingClientRect().top - dayEventsList.getBoundingClientRect().top;
}
function closeDayEventsModal() { dayEventsModal.classList.remove('open'); dayEventsModal.setAttribute('aria-hidden', 'true'); }
function openNextEventModal(event = getNextEvent()) {
  if (!event) return;
  const member = getMember(event.member);
  const memberName = member.name === event.member ? (memberNames[event.member] || member.name) : member.name;
  document.querySelector('#next-event-category').textContent = event.category || 'Post-it';
  document.querySelector('#next-event-member').innerHTML = `${memberDot(event.member)} ${memberName}`;
  document.querySelector('#next-event-modal-title').textContent = event.name;
  document.querySelector('#next-event-date-time').textContent = `${new Intl.DateTimeFormat('es-ES', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(`${event.date}T12:00:00`))} · ${event.time || 'Sin hora'}`;
  document.querySelector('#next-event-place').textContent = event.place || 'Sin lugar indicado';
  document.querySelector('#next-event-description').textContent = event.description || 'Sin descripción';
  nextEventModal.dataset.id = event.id;
  nextEventModal.classList.add('open');
  nextEventModal.setAttribute('aria-hidden', 'false');
}
function closeNextEventModal() { nextEventModal.classList.remove('open'); nextEventModal.setAttribute('aria-hidden', 'true'); }
document.querySelector('#member-filters').addEventListener('click', event => {
  const button = event.target.closest('.member-filter');
  if (!button) return;
  document.querySelector('.member-filter.selected')?.classList.remove('selected');
  button.classList.add('selected');
  renderEvents(button.dataset.filter);
});
renderMemberFilters();
document.querySelector('.modal-close').addEventListener('click', closeModal);
modal.addEventListener('click', event => { if (event.target === modal) closeModal(); });
document.querySelector('.modal-done').addEventListener('click', () => { toggleDone(modal.dataset.id); closeModal(); });
document.querySelector('#event-delete').addEventListener('click', () => deleteEvent(modal.dataset.id, closeModal));
document.querySelector('.modal-edit').addEventListener('click', () => showForm(events.find(item => item.id === Number(modal.dataset.id))));
document.querySelector('.modal-cancel').addEventListener('click', closeModal);
document.querySelector('#event-reminder-trigger').addEventListener('change', event => { if (event.target.value === 'configure') openReminderModal(); });
document.querySelector('#event-repeat-trigger').addEventListener('change', event => { if (event.target.value === 'configure') openRepeatModal(); });
eventForm.elements.date.addEventListener('change', () => { eventForm.elements.endDate.min = eventForm.elements.date.value; if (eventForm.elements.endDate.value && eventForm.elements.endDate.value < eventForm.elements.date.value) eventForm.elements.endDate.value = eventForm.elements.date.value; });
document.querySelector('#reminder-modal-close').addEventListener('click', closeReminderModal);
document.querySelector('#repeat-modal-close').addEventListener('click', closeRepeatModal);
reminderModal.addEventListener('click', event => { if (event.target === reminderModal) closeReminderModal(); });
repeatModal.addEventListener('click', event => { if (event.target === repeatModal) closeRepeatModal(); });
document.querySelector('#event-reminder-enabled').addEventListener('change', event => {
  eventForm.elements.reminderEnabled.value = String(event.target.checked);
  document.querySelectorAll('[name="reminder-choice"]').forEach(option => { option.disabled = !event.target.checked; });
  if (!event.target.checked) closeReminderModal();
});
document.querySelectorAll('[name="reminder-choice"]').forEach(option => option.addEventListener('change', event => { eventForm.elements.reminderMinutesBefore.value = event.target.value; eventForm.elements.reminderEnabled.value = 'true'; closeReminderModal(); }));
document.querySelectorAll('[name="repeat-choice"]').forEach(option => option.addEventListener('change', event => { eventForm.elements.repeatFrequency.value = event.target.value; closeRepeatModal(); }));
nextEventButton.addEventListener('click', openNextEventModal);
document.querySelector('#day-events-close').addEventListener('click', closeDayEventsModal);
document.querySelector('#next-event-modal-dismiss').addEventListener('click', closeNextEventModal);
document.querySelector('#next-event-delete').addEventListener('click', () => deleteEvent(nextEventModal.dataset.id, closeNextEventModal));
nextEventModal.addEventListener('click', event => { if (event.target === nextEventModal) closeNextEventModal(); });
eventForm.addEventListener('submit', async event => {
  event.preventDefault();
  if (!eventForm.checkValidity()) { document.querySelector('.form-error').textContent = 'Completa los campos obligatorios.'; return; }
  const data = Object.fromEntries(new FormData(eventForm));
  if (data.endDate && data.endDate < data.date) { document.querySelector('.form-error').textContent = 'La fecha final no puede ser anterior a la fecha de inicio.'; return; }
  data.reminderEnabled = data.reminderEnabled === 'true';
  data.reminderMinutesBefore = Number(data.reminderMinutesBefore || 0);
  data.repeatFrequency = data.repeatFrequency || 'none';
  const existing = events.find(item => String(item.id) === String(modal.dataset.id));
  const savedEvent = existing || { ...data, id: Date.now(), done: false };
  if (existing) Object.assign(existing, data); else events.push(savedEvent);
  renderEvents(getActiveFilter()); closeModal();
  await saveEvent(savedEvent); await refreshFromSheets(); renderEvents(getActiveFilter());
});
document.querySelector('#add-recipe').addEventListener('click', openRecipeModal);
document.querySelectorAll('.recipe-modal-close').forEach(button => button.addEventListener('click', closeRecipeModal));
recipeModal.addEventListener('click', event => { if (event.target === recipeModal) closeRecipeModal(); });
recipeImageInputs.forEach(input => input.addEventListener('change', event => readRecipeImage(event.target.files[0])));
document.querySelector('#remove-recipe-image').addEventListener('click', resetRecipeImage);
recipeForm.addEventListener('submit', async event => {
  event.preventDefault();
  if (!recipeForm.checkValidity()) { document.querySelector('#recipe-form-error').textContent = 'Completa el nombre, los ingredientes y la elaboración.'; return; }
  const data = Object.fromEntries(new FormData(recipeForm));
  const existing = recipes.find(recipe => String(recipe.id || recipe.recipeId) === String(recipeForm.dataset.id || ''));
  const savedRecipe = existing ? Object.assign(existing, { ...data, image: recipeForm.dataset.image || existing.image || '', coverUrl: recipeForm.dataset.coverUrl || existing.coverUrl || '' }) : { ...data, id: Date.now(), image: recipeForm.dataset.image || '' };
  if (!existing) recipes.push(savedRecipe);
  const response = await apiRequest('recipeUpsert', { data: recipePayload(savedRecipe, savedRecipe.image) });
  if (response?.ok && response.data) Object.assign(savedRecipe, { coverUrl: response.data.coverUrl || '', coverFileId: response.data.coverFileId || '' });
  localStorage.setItem('my-family-recipes', JSON.stringify(recipes));
  renderRecipes(document.querySelector('#recipe-search').value); closeRecipeModal();
});
document.querySelector('#recipe-search').addEventListener('input', event => { renderRecipes(event.target.value); renderRecipeResult(event.target.value); });
document.querySelector('#close-recipe-result').addEventListener('click', () => hideRecipeResult(true));
document.querySelector('#upload-document')?.addEventListener('click', openDocumentModal);
document.querySelectorAll('.document-modal-close').forEach(button => button.addEventListener('click', closeDocumentModal));
documentModal.addEventListener('click', event => { if (event.target === documentModal) closeDocumentModal(); });
document.querySelector('#folder-grid')?.addEventListener('click', event => {
  const folder = event.target.closest('.folder');
  if (!folder) return;
  event.preventDefault();
  const category = folder.dataset.category || folder.querySelector('strong')?.textContent.trim();
  if (category) openCategoryDocumentsModal(category);
});
document.querySelectorAll('.category-documents-close').forEach(button => button.addEventListener('click', closeCategoryDocumentsModal));
document.querySelector('#category-documents-modal')?.addEventListener('click', event => { if (event.target.id === 'category-documents-modal') closeCategoryDocumentsModal(); });
document.querySelectorAll('.document-detail-close').forEach(button => button.addEventListener('click', closeDocumentDetailModal));
document.querySelector('#document-detail-modal')?.addEventListener('click', event => { if (event.target.id === 'document-detail-modal') closeDocumentDetailModal(); });
document.querySelectorAll('.doc-viewer-close').forEach(button => button.addEventListener('click', closeDocViewerModal));
document.querySelector('#doc-viewer-modal')?.addEventListener('click', event => { if (event.target.id === 'doc-viewer-modal') closeDocViewerModal(); });
document.querySelector('#view-document-file-btn')?.addEventListener('click', async () => {
  if (currentDetailDocument) await openDocumentFile(currentDetailDocument);
});
document.querySelector('#delete-document-file-btn')?.addEventListener('click', () => {
  if (currentDetailDocument) deleteDocument(currentDetailDocument);
});
documentFile.addEventListener('change', () => { document.querySelector('#document-file-name').textContent = documentFile.files[0]?.name || 'Ningún archivo seleccionado'; });
documentForm.addEventListener('submit', event => {
  event.preventDefault();
  if (!documentForm.checkValidity()) { document.querySelector('#document-form-error').textContent = 'Selecciona un archivo y completa la fecha de subida.'; return; }
  const data = Object.fromEntries(new FormData(documentForm));
  const file = documentFile.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.addEventListener('load', async () => {
    const fileData = reader.result;
    const docId = Date.now();
    const savedDocument = { ...data, id: docId, documentId: String(docId), name: file.name, type: file.type, size: file.size, data: fileData || '' };
    documents.push(savedDocument);
    await setDocFile(docId, fileData);
    saveDocuments();
    renderDocuments();
    closeDocumentModal();
    const res = await apiRequest('documentCreate', { data: documentPayload(savedDocument, fileData) });
    if (res?.ok && res.data) {
      if (res.data.driveUrl) savedDocument.driveUrl = res.data.driveUrl;
      if (res.data.driveFileId) savedDocument.driveFileId = res.data.driveFileId;
      saveDocuments();
      renderDocuments();
    }
  });
  reader.readAsDataURL(file);
});
document.querySelector('#add-member').addEventListener('click', () => openMemberModal());
document.querySelectorAll('.member-modal-close').forEach(button => button.addEventListener('click', closeMemberModal));
memberModal.addEventListener('click', event => { if (event.target === memberModal) closeMemberModal(); });
memberForm.addEventListener('submit', event => {
  event.preventDefault();
  if (!memberForm.checkValidity()) { document.querySelector('#member-form-error').textContent = 'Completa el nombre y el parentesco o rol.'; return; }
  const data = Object.fromEntries(new FormData(memberForm));
  const existing = members.find(member => member.id === Number(memberForm.dataset.id));
  if (existing) Object.assign(existing, data); else members.push({ ...data, key: data.name.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-'), id: Date.now() });
  saveMembers(); renderMembers(); renderMemberFilters(); renderEventMemberOptions(); renderEvents(getActiveFilter()); buildCalendar(); closeMemberModal();
});
document.querySelector('#notifications-button').addEventListener('click', openNotificationsModal);
document.querySelector('.notifications-close').addEventListener('click', closeNotificationsModal);
notificationsModal.addEventListener('click', event => { if (event.target === notificationsModal) closeNotificationsModal(); });
document.querySelector('#mark-all-read').addEventListener('click', () => {
  const unreadNotifications = todayNotifications().filter(notification => !notification.read);
  markNotificationsRead(unreadNotifications);
});
document.querySelector('#enable-device-notifications').addEventListener('click', enableDeviceNotifications);
document.querySelector('#notifications-setting').addEventListener('change', async event => { settings.notifications = event.target.checked; saveSettings(); renderSettings(); if (!settings.notifications) { closeNotificationsModal(); await disablePushDevice(); } });
document.querySelector('#sync-setting').addEventListener('change', event => { settings.sync = event.target.checked; saveSettings(); renderSettings(); });
document.querySelector('#event-reminders-setting').addEventListener('change', event => { settings.eventReminders = event.target.checked; saveSettings(); renderSettings(); });
document.querySelector('#document-reminders-setting').addEventListener('change', event => { settings.documentReminders = event.target.checked; saveSettings(); renderSettings(); });
document.querySelector('#default-calendar-view').addEventListener('change', event => { settings.defaultView = event.target.value; saveSettings(); });
document.querySelector('#time-format').addEventListener('change', event => { settings.timeFormat = event.target.value; saveSettings(); });
document.querySelector('#appearance-setting').addEventListener('change', event => { settings.appearance = event.target.value; saveSettings(); renderSettings(); });
const familyProfileModal = document.querySelector('#family-profile-modal');
const familyProfileForm = document.querySelector('#family-profile-form');
const pinModal = document.querySelector('#pin-modal');
const pinForm = document.querySelector('#pin-form');
const appLockModal = document.querySelector('#app-lock-modal');
const appLockForm = document.querySelector('#app-lock-form');
function closeFamilyProfile() { familyProfileModal.classList.remove('open'); familyProfileModal.setAttribute('aria-hidden', 'true'); }
function closePinModal() { pinModal.classList.remove('open'); pinModal.setAttribute('aria-hidden', 'true'); }
function checkPinLock() { if (settings.pinEnabled && localStorage.getItem('my-family-pin')) { appLockModal.classList.add('open'); appLockModal.setAttribute('aria-hidden', 'false'); } }
document.querySelector('#open-family-profile').addEventListener('click', () => { familyProfileForm.elements.name.value = settings.familyName; familyProfileForm.elements.avatar.value = settings.familyAvatar; familyProfileModal.classList.add('open'); familyProfileModal.setAttribute('aria-hidden', 'false'); });
document.querySelectorAll('.family-profile-close').forEach(button => button.addEventListener('click', closeFamilyProfile));
familyProfileModal.addEventListener('click', event => { if (event.target === familyProfileModal) closeFamilyProfile(); });
familyProfileForm.addEventListener('submit', event => { event.preventDefault(); const data = Object.fromEntries(new FormData(familyProfileForm)); settings.familyName = data.name; settings.familyAvatar = data.avatar || '🏡'; saveSettings(); renderSettings(); closeFamilyProfile(); });
document.querySelector('#pin-setting').addEventListener('change', event => { if (event.target.checked) { pinModal.classList.add('open'); pinModal.setAttribute('aria-hidden', 'false'); } else { settings.pinEnabled = false; localStorage.removeItem('my-family-pin'); saveSettings(); renderSettings(); } });
document.querySelectorAll('.pin-modal-close').forEach(button => button.addEventListener('click', () => { closePinModal(); if (!settings.pinEnabled) { document.querySelector('#pin-setting').checked = false; } }));
pinModal.addEventListener('click', event => { if (event.target === pinModal) closePinModal(); });
pinForm.addEventListener('submit', event => { event.preventDefault(); if (!pinForm.checkValidity()) { document.querySelector('#pin-form-error').textContent = 'El PIN debe tener 4 dígitos.'; return; } localStorage.setItem('my-family-pin', pinForm.elements.pin.value); settings.pinEnabled = true; saveSettings(); renderSettings(); closePinModal(); });
appLockForm.addEventListener('submit', event => { event.preventDefault(); if (appLockForm.elements.pin.value === localStorage.getItem('my-family-pin')) { appLockModal.classList.remove('open'); appLockModal.setAttribute('aria-hidden', 'true'); appLockForm.reset(); } else document.querySelector('#app-lock-error').textContent = 'PIN incorrecto.'; });
document.querySelector('#export-data').addEventListener('click', () => { const backup = { version: currentAppVersion || FALLBACK_APP_VERSION, exportedAt: new Date().toISOString(), events, notifications, recipes, documents, members, settings }; const link = document.createElement('a'); link.href = URL.createObjectURL(new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' })); link.download = 'my-family-backup.json'; link.click(); URL.revokeObjectURL(link.href); });
document.querySelector('#import-data').addEventListener('click', () => document.querySelector('#import-data-file').click());
document.querySelector('#import-data-file').addEventListener('change', event => { const file = event.target.files[0]; if (!file) return; const reader = new FileReader(); reader.addEventListener('load', () => { try { const backup = JSON.parse(reader.result); ['events', 'notifications', 'recipes', 'documents', 'members', 'settings'].forEach(key => { if (backup[key]) localStorage.setItem(`my-family-${key}`, JSON.stringify(backup[key])); }); location.reload(); } catch (error) { document.querySelector('#storage-setting-status').textContent = 'Archivo de copia no válido'; } }); reader.readAsText(file); });
document.querySelector('#update-later').addEventListener('click', closeUpdateModal);
document.querySelector('#update-app').addEventListener('click', async () => {
  localStorage.setItem('my-family-update-version', currentAppVersion);
  if ('serviceWorker' in navigator) {
    const registration = await navigator.serviceWorker.getRegistration();
    if (registration) await registration.update();
  }
  window.location.reload();
});
document.addEventListener('keydown', event => { if (event.key === 'Escape') { closeModal(); closeDayEventsModal(); closeNextEventModal(); closeNotificationsModal(); closeRecipeModal(); closeDocumentModal(); closeCategoryDocumentsModal(); closeDocumentDetailModal(); closeDocViewerModal(); closeMemberModal(); closeReminderModal(); closeRepeatModal(); } });

let calendarDate = new Date(today.getFullYear(), today.getMonth(), today.getDate());
let calendarMode = 'month';
function getWeekStart(date) {
  const weekStart = new Date(date);
  weekStart.setDate(weekStart.getDate() - ((weekStart.getDay() + 6) % 7));
  weekStart.setHours(0, 0, 0, 0);
  return weekStart;
}
function dateKey(date) { return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-'); }
function renderUpcoming() {
  const summary = document.querySelector('#agenda-upcoming');
  const summaryPeriod = document.querySelector('#summary-period');
  const weekStart = getWeekStart(calendarDate);
  const weekEnd = new Date(weekStart);
  weekEnd.setDate(weekEnd.getDate() + 6);
  const startKey = dateKey(weekStart);
  const endKey = dateKey(weekEnd);
  const upcoming = eventsForRange(startKey, endKey).filter(event => event?.date >= todayKey).sort((a, b) => `${a?.date || ''}T${a?.time || ''}`.localeCompare(`${b?.date || ''}T${b?.time || ''}`));
  summaryPeriod.textContent = `${weekStart.getDate()}-${weekEnd.getDate()} ${new Intl.DateTimeFormat('es-ES', { month: 'short' }).format(weekEnd)}`;
  summary.innerHTML = upcoming.length ? upcoming.slice(0, 6).map(event => `<div class="mini-event ${event.done ? 'done' : ''}" data-upcoming-event-id="${event.occurrenceId}" tabindex="0" role="button"><b>${event.time}</b>${memberDot(event.member)}<div><strong>${event.name}</strong><small>${getMember(event.member).name} · ${event.place}</small></div></div>`).join('') : '<p class="week-empty">No hay eventos esta semana.</p>';
  summary.querySelectorAll('[data-upcoming-event-id]').forEach(item => {
    const open = () => openNextEventModal(upcoming.find(event => String(event.occurrenceId) === item.dataset.upcomingEventId));
    item.addEventListener('click', open);
    item.addEventListener('keydown', event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); open(); } });
  });
}
function getWeekNumber(date) {
  const target = new Date(date);
  target.setHours(0, 0, 0, 0);
  target.setDate(target.getDate() + 3 - ((target.getDay() + 6) % 7));
  const firstThursday = new Date(target.getFullYear(), 0, 4);
  return 1 + Math.round(((target - firstThursday) / 86400000 - 3 + ((firstThursday.getDay() + 6) % 7)) / 7);
}
function renderWeek(calendar) {
  const weekStart = getWeekStart(calendarDate);
  const weekEnd = new Date(weekStart);
  weekEnd.setDate(weekEnd.getDate() + 6);
  const formatter = new Intl.DateTimeFormat('es-ES', { month: 'long' });
  document.querySelector('.calendar-toolbar h2').innerHTML = `${formatter.format(weekStart).toUpperCase()} ${weekStart.getFullYear()} <span class="week-number">SEMANA ${getWeekNumber(weekStart)} DEL AÑO</span>`;
  calendar.classList.add('week-view');
  calendar.innerHTML = Array.from({ length: 7 }, (_, index) => {
    const day = new Date(weekStart);
    day.setDate(day.getDate() + index);
    const key = dateKey(day);
    const dayEvents = eventsForRange(key, key).sort((a, b) => String(a.time || '').localeCompare(String(b.time || '')));
    const eventMarkup = dayEvents.length ? dayEvents.map(event => `<button class="week-event ${event.done ? 'done' : ''}" type="button" data-week-event-id="${event.id}" style="--member-color:${getMember(event.member).color}" title="${event.name}"><span class="week-event-time">${event.time}</span><span class="week-event-name">${event.name}</span><small class="week-event-member">${getMember(event.member).name}</small></button>`).join('') : '<span class="week-empty">Sin eventos</span>';
    return `<div class="week-day ${key === todayKey ? 'today' : ''}"><div class="week-day-label">${new Intl.DateTimeFormat('es-ES', { weekday: 'short' }).format(day).toUpperCase()}</div><div class="week-day-number">${day.getDate()}</div>${eventMarkup}</div>`;
  }).join('');
  calendar.querySelectorAll('[data-week-event-id]').forEach(item => {
    const open = () => openModal(Number(item.dataset.weekEventId));
    item.addEventListener('click', event => { event.stopPropagation(); open(); });
    item.addEventListener('keydown', event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); event.stopPropagation(); open(); } });
  });
}
function buildCalendar() {
  const calendar = document.querySelector('#calendar');
  renderUpcoming();
  if (calendarMode === 'week') { renderWeek(calendar); return; }
  calendar.classList.remove('week-view');
  const headings = ['LUN', 'MAR', 'MIÉ', 'JUE', 'VIE', 'SÁB', 'DOM'];
  const year = calendarDate.getFullYear();
  const month = calendarDate.getMonth();
  const firstDay = (new Date(year, month, 1).getDay() + 6) % 7;
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const previousMonthDays = new Date(year, month, 0).getDate();
  const totalCells = Math.ceil((firstDay + daysInMonth) / 7) * 7;
  const monthLabel = new Intl.DateTimeFormat('es-ES', { month: 'long' }).format(calendarDate).toUpperCase();
  document.querySelector('.calendar-toolbar h2').innerHTML = `${monthLabel} <span>${year}</span>`;
  calendar.innerHTML = headings.map(day => `<div class="cal-head">${day}</div>`).join('') + Array.from({ length: totalCells }, (_, index) => {
    const dayNumber = index - firstDay + 1;
    const isCurrentMonth = dayNumber > 0 && dayNumber <= daysInMonth;
    const displayedDay = dayNumber <= 0 ? previousMonthDays + dayNumber : dayNumber > daysInMonth ? dayNumber - daysInMonth : dayNumber;
    const cellDate = new Date(year, month, dayNumber);
    const cellDateKey = dateKey(cellDate);
    const rowStart = getWeekStart(cellDate);
    const rowStartKey = dateKey(rowStart);
    const rowEndDate = new Date(rowStart);
    rowEndDate.setDate(rowEndDate.getDate() + 6);
    const rowEndKey = dateKey(rowEndDate);
    const dayEvents = eventsForRange(cellDateKey, cellDateKey);
    const isToday = isCurrentMonth && cellDateKey === todayKey;
    const eventSpan = event => { const startKey = event.rangeStartKey || eventDateKey(event); return { startKey, endKey: event.rangeEndKey || startKey }; };
    const rangeEvents = dayEvents.filter(event => { const span = eventSpan(event); return span.endKey > span.startKey; });
    const normalEvents = dayEvents.filter(event => { const span = eventSpan(event); return span.endKey <= span.startKey; });
    const renderRangePill = event => {
      const { startKey, endKey } = eventSpan(event);
      const segStart = startKey > rowStartKey ? startKey : rowStartKey;
      const segEnd = endKey < rowEndKey ? endKey : rowEndKey;
      const rangeClass = segStart === segEnd ? '' : cellDateKey === segStart ? 'range-start' : cellDateKey === segEnd ? 'range-end' : 'range-middle';
      const showLabel = rangeClass !== 'range-middle';
      return `<span class="cal-event-pill ${rangeClass} ${event.done ? 'done' : ''}" style="--member-color:${getMember(event.member).color}" title="${event.name}">${showLabel ? `${event.time || ''} ${event.name}` : ''}</span>`;
    };
    const renderNormalPill = event => `<span class="cal-event-pill ${event.done ? 'done' : ''}" style="--member-color:${getMember(event.member).color}" title="${event.name}">${event.time || ''} ${event.name}</span>`;
    const maxNormalVisible = Math.max(0, 3 - rangeEvents.length);
    const visibleNormalEvents = normalEvents.slice(0, maxNormalVisible);
    const visibleEvents = rangeEvents.map(renderRangePill).join('') + visibleNormalEvents.map(renderNormalPill).join('');
    const hiddenCount = normalEvents.length - visibleNormalEvents.length;
    const moreEvents = hiddenCount > 0 ? `<span class="cal-event-more">+${hiddenCount} más</span>` : '';
    return `<div class="cal-day ${isToday ? 'today' : ''} ${isCurrentMonth ? '' : 'outside-month'}" data-calendar-date="${cellDateKey}" tabindex="0" role="button"><span class="cal-day-number">${displayedDay}</span><div class="cal-day-events">${visibleEvents}${moreEvents}</div></div>`;
  }).join('');
  calendar.querySelectorAll('[data-calendar-date]').forEach(day => {
    const open = () => openDayEventsModal(day.dataset.calendarDate);
    day.addEventListener('click', open);
    day.addEventListener('keydown', event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); open(); } });
  });
}
document.querySelectorAll('[data-view]').forEach(link => link.addEventListener('click', event => { event.preventDefault(); const view = link.dataset.view; document.querySelectorAll('.view').forEach(item => item.classList.remove('active-view')); document.querySelector(`#view-${view}`).classList.add('active-view'); document.querySelectorAll('.nav-item').forEach(item => item.classList.toggle('active', item.dataset.view === view)); if (view === 'agenda') { calendarMode = settings.defaultView; calendarDate = new Date(today); document.querySelectorAll('[data-calendar-view]').forEach(item => item.classList.toggle('active', item.dataset.calendarView === calendarMode)); buildCalendar(); } document.querySelector('.sidebar').classList.remove('open'); }));
document.querySelectorAll('#add-event, #add-event-agenda').forEach(button => button.addEventListener('click', openCreateModal));
document.querySelector('.menu-button').addEventListener('click', () => document.querySelector('.sidebar').classList.toggle('open'));
document.querySelector('#prev-month').addEventListener('click', () => { calendarDate.setDate(calendarDate.getDate() + (calendarMode === 'week' ? -7 : 0)); if (calendarMode === 'month') calendarDate.setMonth(calendarDate.getMonth() - 1); buildCalendar(); });
document.querySelector('#next-month').addEventListener('click', () => { calendarDate.setDate(calendarDate.getDate() + (calendarMode === 'week' ? 7 : 0)); if (calendarMode === 'month') calendarDate.setMonth(calendarDate.getMonth() + 1); buildCalendar(); });
document.querySelectorAll('[data-calendar-view]').forEach(button => button.addEventListener('click', () => {
  if (button.dataset.calendarView === 'week' && calendarMode === 'month') calendarDate = new Date(today);
  calendarMode = button.dataset.calendarView;
  document.querySelectorAll('[data-calendar-view]').forEach(item => item.classList.toggle('active', item === button));
  renderNotifications();
  buildCalendar();
}));
document.querySelectorAll('.agenda-summary .member-dot').forEach((dot, index) => { dot.className = `member-dot ${['papa', 'mama', 'diego'][index]}`; });
document.querySelector('#current-date-label').textContent = formatCurrentDate();
async function startApp() {
  await connectSheets();
  renderMemberFilters(); renderEvents(); renderNotifications(); renderRecipes(); renderDocuments(); renderMembers(); renderSettings(); buildCalendar(); checkPublishedVersion(); checkPinLock();
  if (settings.notifications && 'Notification' in window && Notification.permission === 'granted' && firebaseMessagingReady()) registerPushDevice().catch(() => {});
}
startApp();
setInterval(checkPublishedVersion, 60000);
setInterval(refreshFromSheets, 2000);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') refreshFromSheets(); });
window.addEventListener('focus', refreshFromSheets);
setTimeout(() => window.location.reload(), new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1).getTime() - Date.now() + 1000);