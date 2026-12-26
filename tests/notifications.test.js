const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

function backend(tables) {
  const context = vm.createContext({
    console,
    Session: { getScriptTimeZone: () => 'UTC' },
    Utilities: {
      parseDate: value => new Date(value.replace(' ', 'T') + ':00Z'),
      formatDate: (date, zone, pattern) => {
        const iso = date.toISOString();
        if (pattern === 'yyyy-MM-dd') return iso.slice(0, 10);
        if (pattern === 'HH:mm') return iso.slice(11, 16);
        if (pattern === 'dd-MM-yyyy') return `${iso.slice(8, 10)}-${iso.slice(5, 7)}-${iso.slice(0, 4)}`;
        return iso;
      }
    }
  });
  vm.runInContext(fs.readFileSync('Codigo.gs', 'utf8'), context);
  context.rows_ = (table, familyId) => tables[table].filter(row => !familyId || row.familyId === familyId).map(row => ({ ...row }));
  context.now_ = () => '2026-10-06T12:00:30Z';
  context.upsert_ = (table, data) => {
    const idField = { notificaciones: 'notificationId', dispositivos_push: 'deviceId', envios_push: 'pushDeliveryId' }[table];
    if (!data[idField]) data[idField] = `delivery-${tables[table].length}`;
    const existing = tables[table].find(row => row[idField] === data[idField]);
    if (existing) Object.assign(existing, data);
    else tables[table].push({ ...data });
    return { ...data };
  };
  return context;
}

function reminderTables() {
  return {
    notificaciones: [{
      notificationId: 'event-reminder-1-2026-10-06-0',
      familyId: 'family', entityType: 'event', entityId: '1',
      scheduledAt: '2026-10-06T12:00:00Z', sentAt: '', expiresAt: ''
    }],
    miembros: [], eventos: [], dispositivos_push: [], envios_push: [], notificaciones_lecturas: []
  };
}

function event() {
  return {
    eventId: '1', familyId: 'family', status: 'pending', eventDate: '2026-10-06',
    eventTime: '12:00', reminderEnabled: true, reminderMinutesBefore: 0, repeatFrequency: 'none'
  };
}

test('preserves a due reminder when the trigger runs after the event time', () => {
  const tables = reminderTables();
  const script = backend(tables);
  script.syncEventReminder_(event(), new Date('2026-10-06T12:00:30Z'));
  assert.equal(tables.notificaciones[0].expiresAt, '');
});

test('the scheduled job sends a zero-minute reminder after its scheduled time', () => {
  const tables = reminderTables();
  tables.eventos.push(event());
  tables.dispositivos_push.push({ deviceId: 'a', familyId: 'family', active: true, fcmToken: 'a' });
  const script = backend(tables);
  const currentTime = new Date('2026-10-06T12:00:30Z').getTime();
  script.Date = class extends Date {
    constructor(...args) { super(...(args.length ? args : [currentTime])); }
    static now() { return currentTime; }
  };
  script.LockService = { getScriptLock: () => ({ tryLock: () => true, releaseLock: () => {} }) };
  script.ensureSchema_ = () => {};
  script.sendFcm_ = () => ({ code: 200, body: '{}' });
  script.processScheduledNotifications();
  assert.notEqual(tables.notificaciones[0].sentAt, '');
  assert.equal(tables.notificaciones[0].expiresAt, '');
  assert.equal(tables.envios_push[0].status, 'sent');
});

test('expires a reminder that is more than one hour late', () => {
  const tables = reminderTables();
  const script = backend(tables);
  script.syncEventReminder_(event(), new Date('2026-10-06T13:00:01Z'));
  assert.notEqual(tables.notificaciones[0].expiresAt, '');
});

test('reschedules a reminder if its event time changed', () => {
  const tables = reminderTables();
  const script = backend(tables);
  script.syncEventReminder_({ ...event(), eventTime: '13:00' }, new Date('2026-10-06T12:00:30Z'));
  assert.equal(new Date(tables.notificaciones[0].scheduledAt).toISOString(), '2026-10-06T13:00:00.000Z');
});

test('expires a due reminder if its reminder setting or event status changed', () => {
  for (const change of [{ reminderEnabled: false }, { status: 'done' }]) {
    const tables = reminderTables();
    const script = backend(tables);
    script.syncEventReminder_({ ...event(), ...change }, new Date('2026-10-06T12:00:30Z'));
    assert.notEqual(tables.notificaciones[0].expiresAt, '');
  }
});

test('preserves a due reminder across midnight while scheduling the next occurrence', () => {
  const tables = reminderTables();
  Object.assign(tables.notificaciones[0], {
    notificationId: 'event-reminder-1-2026-10-06-0',
    scheduledAt: '2026-10-06T23:59:00Z'
  });
  const script = backend(tables);
  script.syncEventReminder_({ ...event(), eventTime: '23:59', repeatFrequency: 'daily' }, new Date('2026-10-07T00:00:30Z'));
  assert.equal(tables.notificaciones[0].expiresAt, '');
  assert.ok(tables.notificaciones.some(row => row.notificationId === 'event-reminder-1-2026-10-07-0'));
});

test('retries only failed devices before marking a notification as sent', () => {
  const tables = reminderTables();
  Object.assign(tables.notificaciones[0], { title: 'Aviso', message: 'Mensaje' });
  tables.dispositivos_push.push(
    { deviceId: 'a', familyId: 'family', active: true, fcmToken: 'a' },
    { deviceId: 'b', familyId: 'family', active: true, fcmToken: 'b' }
  );
  const script = backend(tables);
  const calls = [];
  script.sendFcm_ = token => {
    calls.push(token);
    return token === 'b' && calls.length === 2 ? { code: 503, body: 'unavailable' } : { code: 200, body: '{}' };
  };
  script.sendNotification_(tables.notificaciones[0]);
  assert.equal(tables.notificaciones[0].sentAt, '');
  script.sendNotification_(tables.notificaciones[0]);
  assert.deepEqual(calls, ['a', 'b', 'b']);
  assert.notEqual(tables.notificaciones[0].sentAt, '');
});

test('the background message handler waits for the notification to be shown', () => {
  let handler;
  const shown = Promise.resolve();
  const context = {
    importScripts: () => {},
    firebase: {
      initializeApp: () => {},
      messaging: () => ({ onBackgroundMessage: callback => { handler = callback; } })
    },
    self: {
      MY_FAMILY_FIREBASE: { config: { projectId: 'project' } },
      registration: { showNotification: () => shown },
      addEventListener: () => {}
    }
  };
  vm.runInNewContext(fs.readFileSync('sw.js', 'utf8'), context);
  assert.equal(handler({ data: {} }), shown);
});

test('a failed token renewal preserves the existing push subscription', async () => {
  const source = fs.readFileSync('app.js', 'utf8');
  const context = vm.createContext({ self: { MY_FAMILY_FIREBASE: { vapidKey: 'public-key' } } });
  vm.runInContext(source.slice(source.indexOf('async function getFcmToken_('), source.indexOf('async function registerPushDevice(')), context);
  let unsubscribed = false;
  let deleted = false;
  const registration = { pushManager: { getSubscription: async () => ({ unsubscribe: async () => { unsubscribed = true; } }) } };
  const messaging = {
    getToken: async () => { throw new Error('red no disponible'); },
    deleteToken: async () => { deleted = true; }
  };
  await assert.rejects(context.getFcmToken_(messaging, registration), /red no disponible/);
  assert.equal(unsubscribed, false);
  assert.equal(deleted, false);
});

test('automatic registration failures are shown in the notification center', () => {
  const source = fs.readFileSync('app.js', 'utf8');
  const status = {};
  const errors = [];
  const context = vm.createContext({
    document: { querySelector: () => status },
    console: { error: (...args) => errors.push(args) }
  });
  vm.runInContext(source.slice(source.indexOf('function reportPushRegistrationError('), source.indexOf('function renderEvents(')), context);
  context.reportPushRegistrationError(new Error('red no disponible'));
  assert.match(status.textContent, /red no disponible/);
  assert.match(status.textContent, /Activar avisos/);
  assert.equal(errors.length, 1);
});
