// Read-only admin preview with synthetic attendees and no database connection.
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
function createPreviewServer() {
  return http.createServer((req, res) => {
    const pathname = new URL(req.url, 'http://localhost').pathname;
    res.setHeader('Cache-Control', 'no-store');
    if (req.method !== 'GET') { res.writeHead(405); return res.end(); }
    if (pathname === '/api/admin') {
      res.setHeader('Content-Type', 'application/json');
      return res.end(JSON.stringify({ events, registrations, testimonials: [], communityStats: {}, socialLinks: {} }));
    }
    const file = pathname === '/admin' ? 'admin/index.html' : pathname.slice(1);
    if (!['admin/index.html', 'suhbah.js', 'suhbah.css', 'assets/suhbah-logo-display.webp', 'assets/suhbah-symbol-favicon.png'].includes(file)) {
      res.writeHead(404); return res.end();
    }
    res.setHeader('Content-Type', ({ '.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp' })[path.extname(file)]);
    res.end(fs.readFileSync(path.join(root, file)));
  });
}
module.exports = { createPreviewServer };
if (require.main === module) createPreviewServer().listen(4181, '127.0.0.1', () => console.log('Registration filters preview: http://127.0.0.1:4181/admin'));
