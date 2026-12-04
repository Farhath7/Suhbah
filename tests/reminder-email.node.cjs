const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { createStore } = require('../storage');
const { createConfirmationSender, reminderIsDue, sendReminders } = require('../registration-email');

const event = { id: 'event-test', number: 'Suhbah 04', theme: 'Reflection & company', date: '2026-12-06', time: '3:00 - 5:00 PM', location: 'Bengaluru', status: 'upcoming', communityGroupLink: 'https://chat.whatsapp.com/example' };
const registration = { id: 'registration-test', eventId: event.id, name: 'Preview attendee', email: 'preview@example.test', registrationStatus: 'Open' };
const dayBefore = Date.parse('2026-12-05T17:00:00+05:30');
const eventDay = Date.parse('2026-12-06T09:00:00+05:30');

function fixture(db = { events: [event], registrations: [registration] }) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'suhbah-reminders-'));
  const file = path.join(directory, 'db.json');
  fs.writeFileSync(file, JSON.stringify(db));
  // Explicitly isolate tests from any database credentials in the environment.
  function open() {
    const keys = ['POSTGRES_URL', 'DATABASE_URL', 'VERCEL'];
    const saved = keys.map((key) => process.env[key]);
    try {
      keys.forEach((key) => delete process.env[key]);
      return createStore({ filePath: file, seed: {} });
    } finally {
      keys.forEach((key, index) => { if (saved[index] === undefined) delete process.env[key]; else process.env[key] = saved[index]; });
    }
  }
  return { store: open(), open, read: () => JSON.parse(fs.readFileSync(file, 'utf8')), close: () => fs.rmSync(directory, { recursive: true, force: true }) };
}

test('IST boundaries, month/year rollover, and invalid or past events', () => {
  for (const [kind, due] of [['day-before', dayBefore], ['event-day', eventDay]]) {
    assert.equal(reminderIsDue(event, kind, due - 1), false);
    assert.equal(reminderIsDue(event, kind, due), true);
    assert.equal(reminderIsDue(event, kind, due + 3600000), true);
    assert.equal(reminderIsDue(event, kind, Date.parse(kind === 'day-before' ? '2026-12-06T00:00:00+05:30' : '2026-12-07T00:00:00+05:30')), false);
    assert.equal(reminderIsDue({ ...event, status: 'past' }, kind, due), false);
  }
  assert.equal(reminderIsDue({ ...event, date: '2027-01-01' }, 'day-before', Date.parse('2026-12-31T17:00:00+05:30')), true);
  for (const date of ['', 'TBA', '2026-02-30', '2026-13-01']) assert.equal(reminderIsDue({ ...event, date }, 'day-before', dayBefore), false);
});

test('reminder emails contain correct copy, escaped content, details, and waitlist status', async () => {
  let message;
  const send = createConfirmationSender({}, { sendMail: async (mail) => {
    message = mail;
    return { accepted: [registration.email], messageId: 'test-id' };
  } });
  for (const [kind, subject, heading] of [['day-before', 'One more sleep! Suhbah is tomorrow', 'Tomorrow, we gather.'], ['event-day', 'Today’s the day! See you at Suhbah', 'Today’s the day!']]) {
    await send({ ...registration, name: '<attendee>' }, { ...event, number: 'Suhbah #04' }, kind);
    assert.ok(message.subject.startsWith(subject));
    assert.ok(message.html.includes(heading));
    assert.ok(message.subject.includes('Suhbah 04'));
    assert.ok(!message.subject.includes('Suhbah #04'));
    assert.ok(message.html.includes('Suhbah 04'));
    assert.match(message.html, /&lt;attendee&gt;/);
    for (const value of [event.date, event.time, event.location, event.communityGroupLink]) assert.ok(message.text.includes(value));
    assert.match(message.html, /Google Maps/);
    assert.match(message.html, /Reflection &amp; company/);
    await send({ ...registration, registrationStatus: 'Waitlist' }, event, kind);
    assert.match(message.text, /still on the waitlist/);
    assert.doesNotMatch(message.text, /Your spot is reserved/);
  }
});

test('existing and new registrations receive each reminder once across overlapping runs and restarts', async () => {
  const f = fixture();
  try {
    const deliveries = [];
    const send = async (reg, ev, kind) => { deliveries.push(`${reg.id}:${kind}`); return 'accepted'; };
    const run = (kind, time) => sendReminders({ store: f.store, send, kind, now: () => time });
    await Promise.all([run('day-before', dayBefore), run('day-before', dayBefore)]);
    await run('day-before', dayBefore + 60000);
    assert.equal(deliveries.length, 1);
    await f.store.withDb((db) => db.registrations.push({ ...registration, id: 'new', email: 'new@example.test' }));
    await run('event-day', eventDay);
    assert.deepEqual(deliveries.sort(), ['new:event-day', 'registration-test:day-before', 'registration-test:event-day']);
    assert.equal(f.read().registrations[0].reminderEmails['2026-12-06:event-day'].status, 'sent');
    await sendReminders({ store: f.open(), send, kind: 'event-day', now: () => eventDay + 60000 });
    assert.equal(deliveries.length, 3);
  } finally { f.close(); }
});

test('reminder MIME includes the inline logo without fetching an external image', async () => {
  const transport = require('nodemailer').createTransport({ streamTransport: true, buffer: true, newline: 'unix' });
  let raw;
  const send = createConfirmationSender({}, { sendMail: async (mail) => {
    const result = await transport.sendMail(mail);
    raw = result.message.toString();
    return { accepted: [registration.email], messageId: result.messageId };
  } });
  await send(registration, event, 'day-before');
  assert.match(raw, /Content-ID: <suhbah-logo>/);
  assert.match(raw, /Content-Type: image\/png/);
  assert.match(raw, /Content-Disposition: inline/);
  assert.match(raw, /cid:suhbah-logo/);
  const logoPath = path.join(__dirname, '../assets/suhbah-logo-email.png');
  assert.equal(fs.readFileSync(logoPath).subarray(1, 4).toString(), 'PNG');
});

test('cron routes authenticate, fail closed without configuration, and persist successful delivery', { timeout: 20000 }, async () => {
  const root = path.resolve(__dirname, '..');
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'suhbah-cron-http-'));
  const children = [];
  try {
    for (const file of ['server.js', 'storage.js', 'registration-email.js']) fs.copyFileSync(path.join(root, file), path.join(directory, file));
    fs.mkdirSync(path.join(directory, 'data'));
    const dbFile = path.join(directory, 'data', 'suhbah-db.json');
    fs.writeFileSync(dbFile, JSON.stringify({ adminUsers: [], events: [event], registrations: [registration], testimonials: [], communityStats: {}, socialLinks: {} }));
    const start = async (secret, password) => {
      const bootstrap = `Date.now = () => ${eventDay};
        require('nodemailer').createTransport = () => ({ sendMail: async () => ({ accepted: ['preview@example.test'], messageId: 'fake-smtp-id' }) });
        const http = require('http'); const listen = http.Server.prototype.listen;
        http.Server.prototype.listen = function (...args) { this.once('listening', () => console.log('TEST_PORT=' + this.address().port)); return listen.apply(this, args); }; require('./server');`;
      const child = spawn(process.execPath, ['-e', bootstrap], { cwd: directory, windowsHide: true,
        env: { ...process.env, NODE_PATH: path.join(root, 'node_modules'), PORT: '0', SUHBAH_DATA_DIR: path.join(directory, 'data'), POSTGRES_URL: '', DATABASE_URL: '', VERCEL: '', GMAIL_APP_PASSWORD: password, CRON_SECRET: secret, ADMIN_EMAIL: '', ADMIN_PASSWORD: '' }, stdio: ['ignore', 'pipe', 'pipe'] });
      children.push(child);
      return new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error('Server startup timed out')), 7000);
        child.once('error', (error) => { clearTimeout(timer); reject(error); });
        child.once('exit', (code) => { clearTimeout(timer); reject(new Error(`Server exited: ${code}`)); });
        child.stdout.on('data', (chunk) => { const port = String(chunk).match(/TEST_PORT=(\d+)/); if (port) { clearTimeout(timer); resolve(`http://127.0.0.1:${port[1]}`); } });
      });
    };
    const route = '/api/cron/reminders/event-day';
    const unconfigured = await start('', '');
    assert.equal((await fetch(unconfigured + route)).status, 503);
    const noMail = await start('test-secret', '');
    assert.equal((await fetch(noMail + route, { headers: { Authorization: 'Bearer test-secret' } })).status, 503);
    const base = await start('test-secret', 'test-only-fake-transport');
    for (const token of ['', 'Bearer wrong', 'Bearer same-length']) assert.equal((await fetch(base + route, { headers: { Authorization: token } })).status, 401);
    const headers = { Authorization: 'Bearer test-secret' };
    assert.equal((await fetch(base + route, { method: 'POST', headers })).status, 405);
    assert.equal((await fetch(base + '/api/cron/reminders/unknown', { headers })).status, 404);
    const first = await fetch(base + route, { headers });
    assert.equal(first.status, 200);
    assert.equal(first.headers.get('cache-control'), 'no-store');
    assert.equal((await first.json()).sent, 1);
    assert.equal((await (await fetch(base + route, { headers })).json()).sent, 0);
    assert.equal(JSON.parse(fs.readFileSync(dbFile)).registrations[0].reminderEmails['2026-12-06:event-day'].messageId, 'fake-smtp-id');
    const publicResponse = await (await fetch(base + '/api/public')).text();
    assert.ok(!publicResponse.includes('reminderEmails') && !publicResponse.includes(registration.email));
    const config = require('../vercel.json');
    assert.deepEqual(config.crons.map((job) => [job.path, job.schedule]), [['/api/cron/reminders/day-before', '30 11 * * *'], [route, '30 3 * * *']]);
  } finally {
    await Promise.all(children.map((child) => new Promise((resolve) => { if (child.exitCode !== null) return resolve(); child.once('exit', resolve); child.kill(); })));
    fs.rmSync(directory, { recursive: true, force: true });
  }
});

test('failed mail can retry, active leases skip, abandoned leases recover, rescheduling gets a new delivery', async () => {
  const f = fixture();
  try {
    const run = (send, time = dayBefore) => sendReminders({ store: f.store, send, kind: 'day-before', now: () => time });
    assert.equal((await run(async () => { throw new Error('Gmail unavailable'); })).failed, 1);
    assert.equal(f.read().registrations[0].reminderEmails['2026-12-06:day-before'].status, 'failed');
    assert.equal((await run(async () => 'accepted')).sent, 1);
    await f.store.withDb((db) => {
      db.registrations[0].reminderEmails['2026-12-06:day-before'] = { status: 'sending', claimedAt: dayBefore, token: 'old-process' };
    });
    assert.equal((await run(async () => 'accepted')).skipped, 1);
    assert.equal((await run(async () => 'accepted', dayBefore + 600001)).sent, 1);
    await f.store.withDb((db) => { db.events[0].date = '2026-12-07'; });
    assert.equal((await run(async () => 'accepted', dayBefore + 86400000)).sent, 1);
  } finally { f.close(); }
});

test('deleted, cancelled, malformed and unrelated registrations are excluded; waitlist is preserved', async () => {
  const f = fixture({ events: [event, { ...event, id: 'past', status: 'past' }], registrations: [
    registration,
    { ...registration, id: 'waitlist', registrationStatus: 'Waitlist' },
    { ...registration, id: 'cancelled', registrationStatus: 'Cancelled' },
    { ...registration, id: 'bad-email', email: 'invalid' },
    { ...registration, id: 'other', eventId: 'deleted-event' },
    { ...registration, id: 'past', eventId: 'past' },
  ] });
  try {
    const sent = [];
    const counts = await sendReminders({ store: f.store, send: async (reg) => { sent.push(reg.id); }, kind: 'event-day', now: () => eventDay });
    assert.equal(counts.sent, 2);
    assert.deepEqual(sent.sort(), ['registration-test', 'waitlist']);
    const bounded = await sendReminders({ store: f.store, send: async () => assert.fail('budget exhausted'), kind: 'event-day', now: () => eventDay, budgetMs: 0 });
    assert.equal(bounded.remaining, 4);
  } finally { f.close(); }
});
