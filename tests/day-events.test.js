const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

function dayModal(events) {
  const source = fs.readFileSync('app.js', 'utf8');
  const section = (start, end) => source.slice(source.indexOf(start), source.indexOf(end));
  const list = {
    innerHTML: '',
    scrollTop: 300,
    querySelectorAll: () => [],
    querySelector: function () {
      return this.innerHTML.includes('data-day-event-id=') ? { getBoundingClientRect: () => ({ top: 460 }) } : null;
    },
    getBoundingClientRect: () => ({ top: 100 })
  };
  const title = {};
  const modal = { classList: { add() {} }, setAttribute() {} };
  const context = vm.createContext({
    events, dayEventsList: list, dayEventsModal: modal,
    document: { querySelector: () => title },
    getMember: () => ({ name: 'Familia' })
  });
  vm.runInContext(
    section('function eventDateKey(', 'function todayEvents(') +
    section('function openDayEventsModal(', 'function closeDayEventsModal(') +
    section('function dateKey(', 'function renderUpcoming('),
    context
  );
  return { context, list, title };
}

test('shows every event of the selected date, including events without a valid time', () => {
  const { context, list } = dayModal([
    { id: 1, date: '2026-10-10', time: '18:30', name: 'Tarde' },
    { id: 2, date: '2026-10-10', time: '', name: 'Sin hora' },
    { id: 3, date: '2026-10-10', time: '9:15', name: 'Mañana' },
    { id: 4, date: '2026-10-10', time: 'desconocida', name: 'Hora desconocida' },
    { id: 5, date: '2026-10-09', endDate: '2026-10-11', time: '12:00', name: 'Varios días' },
    { id: 6, date: '2026-10-11', time: '12:00', name: 'Otro día' }
  ]);
  context.openDayEventsModal('2026-10-10');
  for (const id of [1, 2, 3, 4, 5]) {
    assert.equal((list.innerHTML.match(new RegExp(`data-day-event-id="${id}"`, 'g')) || []).length, 1);
  }
  assert.doesNotMatch(list.innerHTML, /Otro día/);
  assert.match(list.innerHTML, /Sin hora/);
  assert.ok(list.innerHTML.indexOf('Mañana') < list.innerHTML.indexOf('Tarde'));
  assert.equal(list.scrollTop, 360);
});

test('repositions the list on reopening and reports an empty day', () => {
  const { context, list, title } = dayModal([{ id: 1, date: '2026-10-10', time: '23:00', name: 'Noche' }]);
  context.openDayEventsModal('2026-10-10');
  assert.equal(list.scrollTop, 360);
  context.openDayEventsModal('2026-10-11');
  assert.equal(list.scrollTop, 0);
  assert.match(list.innerHTML, /No hay eventos este día/);
  assert.doesNotMatch(list.innerHTML, /Noche/);
  assert.match(title.textContent, /11/);
});
