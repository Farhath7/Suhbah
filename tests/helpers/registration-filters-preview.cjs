// Synthetic admin preview with no database connection. Optional controls only change memory.
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '../..');
const events = ['past', 'upcoming'].map((status, index) => ({
  id: status, number: `Suhbah #0${index + 3}`, theme: 'Good company, shared purpose',
  date: '2026-12-19', status, registrationStatus: 'Closed',
}));
const registrations = [
  ['Amina Preview', 'past', 'Yes', 'Yes'],
  ['Bilal Preview', 'past', 'Yes', 'No'],
  ['Maryam Preview', 'past', 'No', ''],
  ['Yusuf Preview', 'upcoming', 'Yes', 'No'],
  ['Zain Preview', 'upcoming', '', ''],
].map(([name, eventId, attendedBefore, receivedQuran], index) => ({
  id: `preview-${index}`, name, eventId, attendedBefore, receivedQuran,
  email: `preview-${index}@example.test`, phone: '0000000000', age: '25',
  createdAt: '2026-12-01T12:00:00Z',
}));
function createPreviewServer({ registrationControls = false } = {}) {
  const previewEvents = structuredClone(events);
  return http.createServer(async (req, res) => {
    const pathname = new URL(req.url, 'http://localhost').pathname;
    res.setHeader('Cache-Control', 'no-store');
    if (registrationControls && pathname === '/api/admin/events' && req.method === 'PUT') {
      let input = '';
      for await (const chunk of req) input += chunk;
      const update = JSON.parse(input);
      const event = previewEvents.find((item) => item.id === update.id);
      if (!event || !['Open', 'Closed'].includes(update.registrationStatus)) { res.writeHead(400); return res.end(); }
      event.registrationStatus = update.registrationStatus;
      res.setHeader('Content-Type', 'application/json');
      return res.end(JSON.stringify({ events: previewEvents }));
    }
    if (req.method !== 'GET') { res.writeHead(405); return res.end(); }
    if (pathname === '/api/admin' || (registrationControls && pathname === '/api/public')) {
      res.setHeader('Content-Type', 'application/json');
      return res.end(JSON.stringify({ events: previewEvents, registrations, testimonials: [], communityStats: {}, socialLinks: {} }));
    }
    const file = pathname === '/admin' ? 'admin/index.html' : registrationControls && (pathname === '/' || pathname.startsWith('/register/')) ? 'index.html' : pathname.slice(1);
    if (!['admin/index.html', 'index.html', 'suhbah.js', 'suhbah.css', 'quran-library.js', 'assets/suhbah-logo-display.webp', 'assets/suhbah-symbol-favicon.png'].includes(file)) {
      res.writeHead(404); return res.end();
    }
    res.setHeader('Content-Type', ({ '.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp' })[path.extname(file)]);
    res.end(fs.readFileSync(path.join(root, file)));
  });
}
module.exports = { createPreviewServer };
if (require.main === module) {
  const registrationControls = process.argv.includes('--registration-controls');
  const port = registrationControls ? 4182 : 4181;
  createPreviewServer({ registrationControls: true }).listen(port, '127.0.0.1', () => console.log(`Interactive registration preview: http://127.0.0.1:${port}/admin`));
}
