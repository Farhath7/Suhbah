// Local-only email preview using synthetic details and a fake mail transport.
const http = require('node:http');
const { createPreviewServer, event } = require('./contribution-preview.cjs');
const { createConfirmationSender } = require('../../registration-email');
const site = createPreviewServer();
const messages = {};
const send = createConfirmationSender({}, { sendMail: async (mail) => {
  messages.latest = mail;
  return { accepted: ['preview@example.test'], messageId: 'preview-only' };
} });
const escape = (value) => value.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
http.createServer(async (req, res) => {
  if (new URL(req.url, 'http://localhost').pathname !== '/preview/reminders') return site.emit('request', req, res);
  const cards = [];
  for (const [kind, label] of [['day-before', 'Day before · 5 PM IST'], ['event-day', 'Event day · 9 AM IST']]) {
    await send({ name: 'Preview attendee', email: 'preview@example.test', registrationStatus: 'Open' }, event, kind);
    const previewHtml = messages.latest.html.replace('cid:suhbah-logo', '/assets/suhbah-logo-email.png');
    cards.push(`<section><h2>${label}</h2><p>Subject: ${escape(messages.latest.subject)}</p><iframe title="${label}" srcdoc="${escape(previewHtml)}"></iframe></section>`);
  }
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(`<!doctype html><html lang="en"><meta charset="utf-8"><title>Suhbah email reminder preview</title><style>body{margin:24px;background:#f5f4ef;color:#243d32;font:16px Arial,sans-serif}main{display:grid;grid-template-columns:repeat(auto-fit,minmax(320px,1fr));gap:24px}h1{margin-bottom:8px}h2{font-size:20px}iframe{width:100%;height:780px;border:1px solid #d5ddd2;border-radius:16px;background:white}a{color:#315b41}</style><h1>Suhbah email reminders</h1><p>Local preview · synthetic attendee · no emails sent</p><p><a href="/register/preview?contribution&confirmation">View registration confirmation</a></p><main>${cards.join('')}</main></html>`);
}).listen(4182, '127.0.0.1', () => console.log('Reminder preview: http://127.0.0.1:4182/preview/reminders'));
