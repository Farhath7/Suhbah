const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const source = fs.readFileSync(path.join(__dirname, '../server.js'), 'utf8');
const helper = source.slice(source.indexOf('function addSuhbahFive('), source.indexOf('async function handleApiWithDb('));
const add = vm.runInNewContext(`${helper}; addSuhbahFive`);
const dataset = () => ({ events: [
  { id: 'event-7', number: 'Suhbah 03', status: 'past' },
  { id: 'event-suhbah-04', number: 'Suhbah 04', date: '2026-12-06', theme: 'Saved theme', status: 'upcoming', registrationStatus: 'Closed' },
], registrations: [{ id: 'saved', eventId: 'event-suhbah-04' }] });

test('adds Suhbah 05, archives the December gathering and preserves content and attendees', () => {
  const db = dataset();
  const attendees = structuredClone(db.registrations);
  add(db);
  const event = db.events[0];
  assert.equal(event.number, 'Suhbah 05');
  assert.equal(event.theme, 'Theme to be decided');
  assert.equal(event.date, '');
  assert.equal(event.location, 'Venue to be announced soon');
  assert.equal(event.status, 'upcoming');
  assert.equal(db.events[2].status, 'past');
  assert.equal(db.events[2].theme, 'Saved theme');
  assert.deepEqual(db.registrations, attendees);
  event.theme = 'Later title';
  add(db);
  assert.equal(db.events.length, 3);
  assert.equal(event.theme, 'Later title');
  db.events.shift();
  add(db);
  assert.equal(db.events.length, 2, 'Do not recreate deleted events');
});

test('preserves existing fifth events and rescheduled fourth events; ignores unrelated datasets', () => {
  const db = dataset();
  db.events[1].date = '2027-01-01';
  const existing = { id: 'saved-fifth', number: 'Suhbah #05', theme: 'Admin title' };
  db.events.push(existing);
  add(db);
  assert.equal(db.events.length, 3);
  assert.equal(db.events[1].status, 'upcoming');
  assert.equal(db.events[2], existing);
  const unrelated = { events: [] };
  add(unrelated);
  assert.deepEqual(unrelated, { events: [] });
});
