'use strict';
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const db = require('./lib/db');
const auth = require('./lib/auth');
const { sendMail } = require('./lib/mailer');

const PORT = +process.env.PORT || 3000;
const PUBLIC = path.join(__dirname, 'public');
const COOKIE = 'wf_staff';
const MIME = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.jpg': 'image/jpeg',
  '.png': 'image/png', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.json': 'application/json' };

/* ---------- helpers ---------- */
class HttpError extends Error { constructor(code, msg) { super(msg); this.code = code; } }
const bad = m => new HttpError(400, m);
const fmt = n => '₹' + Number(n).toLocaleString('en-IN');
const iso = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const str = (v, max) => String(v ?? '').trim().slice(0, max);
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const hits = new Map();                       // tiny in-memory rate limiter
function limit(key, max, ms) {
  const now = Date.now(), h = (hits.get(key) || []).filter(t => now - t < ms);
  if (h.length >= max) throw new HttpError(429, 'Too many attempts. Please wait a few minutes and try again.');
  h.push(now); hits.set(key, h);
}
setInterval(() => { const now = Date.now(); for (const [k, v] of hits) if (!v.some(t => now - t < 900000)) hits.delete(k); }, 600000).unref();

const dealPrice = t => t.deal ? Math.round(t.price * (1 - t.deal / 100) / 100) * 100 : t.price;
const tripOut = t => ({ id: t.id, name: t.name, place: t.place, region: t.region, cat: t.cat, days: t.days, rating: t.rating,
  scene: t.scene, best: t.best, blurb: t.blurb, inc: JSON.parse(t.inc), it: JSON.parse(t.it), orig: t.price, deal: t.deal, price: dealPrice(t) });
function calc(unit, a, c) { const base = a * unit + Math.round(c * unit * 0.7), gst = Math.round(base * 0.05); return { base, gst, total: base + gst }; }
const newRef = () => 'WH-' + crypto.randomBytes(4).toString('hex').slice(0, 6).toUpperCase();
const bookingOut = b => ({ id: b.id, pkg: b.trip_id, name: b.name, email: b.email, date: b.date, adults: b.adults, kids: b.kids,
  total: b.total, status: b.status, created: b.created });

/* ---------- public API ---------- */
const routes = [];
const route = (method, pattern, fn, opts = {}) => routes.push({ method, re: new RegExp('^' + pattern.replace(/:(\w+)/g, '(?<$1>[^/]+)') + '$'), fn, ...opts });

route('GET', '/api/trips', () => db.prepare('SELECT * FROM trips WHERE active=1').all().map(tripOut));

route('POST', '/api/bookings', async ({ body, ip }) => {
  limit('book:' + ip, 10, 600000);
  const trip = db.prepare('SELECT * FROM trips WHERE id=? AND active=1').get(str(body.pkg, 40));
  if (!trip) throw bad('That trip is not available.');
  const name = str(body.name, 100), email = str(body.email, 150).toLowerCase(), phone = str(body.phone, 30), date = str(body.date, 10);
  const a = parseInt(body.adults), c = parseInt(body.kids) || 0, digits = phone.replace(/\D/g, '');
  const min = new Date(); min.setDate(min.getDate() + 7);
  if (name.length < 2) throw bad('Enter the lead traveller’s name.');
  if (!EMAIL.test(email)) throw bad('Enter a valid email.');
  if (digits.length < 10 || digits.length > 13) throw bad('Enter a mobile number with at least 10 digits.');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || isNaN(new Date(date)) || date < iso(min)) throw bad('Pick a date at least 7 days from today.');
  if (!(a >= 1 && a <= 10) || !(c >= 0 && c <= 6)) throw bad('Choose 1 to 10 adults and 0 to 6 children.');
  const t = calc(dealPrice(trip), a, c);        // price is always computed here, never trusted from the browser
  let id;
  for (let i = 0; i < 5; i++) {
    id = newRef();
    try { db.prepare('INSERT INTO bookings(id,trip_id,name,email,phone,date,adults,kids,total,created) VALUES(?,?,?,?,?,?,?,?,?,?)')
      .run(id, trip.id, name, email, phone, date, a, c, t.total, new Date().toISOString()); break; }
    catch (e) { if (i === 4) throw e; }
  }
  sendMail(email, `Booking ${id} confirmed: ${trip.name}`,
    `Hi ${name},\n\nYour booking is confirmed.\n\nReference: ${id}\nTrip: ${trip.name}\nTravel date: ${date}\nTravellers: ${a} adult(s), ${c} child(ren)\nTotal: ${fmt(t.total)} (incl. 5% GST)\n\nOur team will contact you on ${phone} about payment and documents.\n\nWayfarer Holidays`).catch(console.error);
  return { id, total: t.total, base: t.base, gst: t.gst };
}, { status: 201 });

// "My bookings": no customer accounts, so a booking is looked up by reference + the email used to book it
route('POST', '/api/bookings/lookup', ({ body, ip }) => {
  limit('look:' + ip, 30, 600000);
  const rows = (Array.isArray(body.items) ? body.items : []).slice(0, 20).map(i =>
    db.prepare('SELECT * FROM bookings WHERE id=? AND email=?').get(str(i.id, 20).toUpperCase(), str(i.email, 150).toLowerCase())).filter(Boolean);
  return rows.map(bookingOut);
});
route('POST', '/api/bookings/cancel', ({ body, ip }) => {
  limit('cancel:' + ip, 10, 600000);
  const id = str(body.id, 20).toUpperCase(), email = str(body.email, 150).toLowerCase();
  const b = db.prepare('SELECT * FROM bookings WHERE id=? AND email=?').get(id, email);
  if (!b) throw new HttpError(404, 'Booking not found.');
  if (b.status !== 'Confirmed') throw bad('This booking is already ' + b.status.toLowerCase() + '.');
  db.prepare("UPDATE bookings SET status='Cancelled' WHERE id=?").run(id);
  sendMail(email, `Booking ${id} cancelled`, `Hi ${b.name},\n\nBooking ${id} has been cancelled.\n\nWayfarer Holidays`).catch(console.error);
  return { ok: true };
});

route('POST', '/api/enquiries', ({ body, ip }) => {
  limit('enq:' + ip, 5, 600000);
  const name = str(body.name, 100), email = str(body.email, 150), msg = str(body.msg, 2000), trip = str(body.trip, 40) || null;
  if (name.length < 2) throw bad('Enter your name.');
  if (!EMAIL.test(email)) throw bad('Enter a valid email.');
  if (msg.length < 5) throw bad('Write a short message so we know how to help.');
  db.prepare('INSERT INTO enquiries(name,email,trip_id,message,created) VALUES(?,?,?,?,?)').run(name, email, trip, msg, new Date().toISOString());
  return { ok: true };
}, { status: 201 });

route('GET', '/api/reviews', () => db.prepare('SELECT name,trip_id trip,rate,msg,created FROM reviews WHERE approved=1 ORDER BY id DESC LIMIT 50').all());
route('POST', '/api/reviews', ({ body, ip }) => {
  limit('rev:' + ip, 3, 600000);
  const name = str(body.name, 100), msg = str(body.msg, 1500), rate = parseInt(body.rate) || 5, trip = str(body.trip, 40) || null;
  if (name.length < 2) throw bad('Enter your name.');
  if (msg.length < 10) throw bad('Write at least a sentence so others know what to expect.');
  if (rate < 1 || rate > 5) throw bad('Rating must be 1 to 5.');
  db.prepare('INSERT INTO reviews(name,trip_id,rate,msg,created) VALUES(?,?,?,?,?)').run(name, trip, rate, msg, new Date().toISOString());
  return { ok: true, pending: true };
}, { status: 201 });

/* ---------- staff API ---------- */
route('POST', '/api/admin/login', ({ body, ip, res }) => {
  limit('login:' + ip, 8, 900000);
  if (!auth.checkLogin(body.username, body.password)) throw new HttpError(401, 'Wrong username or password.');
  const token = auth.newSession(str(body.username, 60));
  res.setHeader('Set-Cookie', `${COOKIE}=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${auth.TTL / 1000}${process.env.NODE_ENV === 'production' ? '; Secure' : ''}`);
  return { ok: true };
});
route('POST', '/api/admin/logout', ({ token, res }) => {
  auth.endSession(token); res.setHeader('Set-Cookie', `${COOKIE}=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0`); return { ok: true };
});
const A = { admin: true };
route('GET', '/api/admin/me', ({ user }) => ({ user }), A);
route('GET', '/api/admin/stats', () => {
  const one = q => db.prepare(q).get();
  return { bookings: one("SELECT COUNT(*) n FROM bookings").n, confirmed: one("SELECT COUNT(*) n FROM bookings WHERE status='Confirmed'").n,
    revenue: one("SELECT COALESCE(SUM(total),0) n FROM bookings WHERE status='Confirmed'").n,
    newEnquiries: one('SELECT COUNT(*) n FROM enquiries WHERE handled=0').n, pendingReviews: one('SELECT COUNT(*) n FROM reviews WHERE approved=0').n,
    byTrip: db.prepare("SELECT t.name, COUNT(*) bookings, SUM(b.total) revenue FROM bookings b JOIN trips t ON t.id=b.trip_id WHERE b.status='Confirmed' GROUP BY t.id ORDER BY bookings DESC LIMIT 5").all() };
}, A);
route('GET', '/api/admin/bookings', () => db.prepare('SELECT b.*, t.name trip FROM bookings b JOIN trips t ON t.id=b.trip_id ORDER BY b.created DESC LIMIT 500').all(), A);
route('POST', '/api/admin/bookings/:id', ({ params, body }) => {
  const st = ['Confirmed', 'Cancelled', 'Completed'];
  if (body.status !== undefined && !st.includes(body.status)) throw bad('Invalid status.');
  const b = db.prepare('SELECT id FROM bookings WHERE id=?').get(params.id);
  if (!b) throw new HttpError(404, 'Not found.');
  if (body.status !== undefined) db.prepare('UPDATE bookings SET status=? WHERE id=?').run(body.status, params.id);
  if (body.note !== undefined) db.prepare('UPDATE bookings SET note=? WHERE id=?').run(str(body.note, 1000), params.id);
  return { ok: true };
}, A);
route('GET', '/api/admin/enquiries', () => db.prepare('SELECT e.*, t.name trip FROM enquiries e LEFT JOIN trips t ON t.id=e.trip_id ORDER BY e.id DESC LIMIT 500').all(), A);
route('POST', '/api/admin/enquiries/:id', ({ params, body }) => { db.prepare('UPDATE enquiries SET handled=? WHERE id=?').run(body.handled ? 1 : 0, +params.id); return { ok: true }; }, A);
route('GET', '/api/admin/reviews', () => db.prepare('SELECT r.*, t.name trip FROM reviews r LEFT JOIN trips t ON t.id=r.trip_id ORDER BY r.id DESC LIMIT 500').all(), A);
route('POST', '/api/admin/reviews/:id', ({ params, body }) => {
  if (body.delete) db.prepare('DELETE FROM reviews WHERE id=?').run(+params.id);
  else db.prepare('UPDATE reviews SET approved=? WHERE id=?').run(body.approved ? 1 : 0, +params.id);
  return { ok: true };
}, A);
route('GET', '/api/admin/trips', () => db.prepare('SELECT id,name,price,deal,active,days,cat FROM trips ORDER BY name').all(), A);
route('POST', '/api/admin/trips/:id', ({ params, body }) => {
  const t = db.prepare('SELECT * FROM trips WHERE id=?').get(params.id);
  if (!t) throw new HttpError(404, 'Not found.');
  const price = body.price === undefined ? t.price : parseInt(body.price), deal = body.deal === undefined ? t.deal : parseInt(body.deal);
  if (!(price >= 1000 && price <= 2000000)) throw bad('Price must be between ₹1,000 and ₹20,00,000.');
  if (!(deal >= 0 && deal <= 90)) throw bad('Discount must be 0 to 90.');
  db.prepare('UPDATE trips SET price=?,deal=?,active=? WHERE id=?').run(price, deal, body.active === undefined ? t.active : (body.active ? 1 : 0), params.id);
  return { ok: true };
}, A);
route('POST', '/api/admin/password', ({ user, body }) => {
  if (!auth.checkLogin(user, body.current)) throw new HttpError(403, 'Current password is wrong.');
  if (str(body.next, 200).length < 10) throw bad('New password must be at least 10 characters.');
  auth.setAdmin(user, String(body.next)); return { ok: true };
}, A);

/* ---------- plumbing ---------- */
const parseCookies = h => Object.fromEntries((h || '').split(/;\s*/).filter(Boolean).map(c => { const i = c.indexOf('='); return [c.slice(0, i), c.slice(i + 1)]; }));
function readBody(req) {
  return new Promise((resolve, reject) => {
    if (req.method === 'GET') return resolve({});
    if (!/^application\/json/.test(req.headers['content-type'] || '')) return reject(new HttpError(415, 'Send JSON.'));
    let n = 0; const chunks = [];
    req.on('data', c => { n += c.length; if (n > 30000) { reject(new HttpError(413, 'Request too large.')); req.destroy(); } else chunks.push(c); });
    req.on('end', () => { try { const b = JSON.parse(Buffer.concat(chunks).toString() || '{}'); resolve(b && typeof b === 'object' ? b : {}); } catch { reject(bad('Invalid JSON.')); } });
    req.on('error', reject);
  });
}
function send(res, code, data, headers = {}) {
  const body = typeof data === 'string' || Buffer.isBuffer(data) ? data : JSON.stringify(data);
  res.writeHead(code, { 'Content-Type': typeof data === 'object' && !Buffer.isBuffer(data) ? 'application/json' : 'text/plain', ...headers });
  res.end(body);
}
const SEC = { 'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'same-origin',
  'Content-Security-Policy': "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; script-src 'self' 'unsafe-inline'; frame-ancestors 'none'" };

function serveStatic(req, res, pathname) {
  if (pathname === '/admin') pathname = '/admin.html';
  if (pathname === '/') pathname = '/index.html';
  const file = path.normalize(path.join(PUBLIC, decodeURIComponent(pathname)));
  if (!file.startsWith(PUBLIC + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) return send(res, 404, 'Not found', SEC);
  const ext = path.extname(file);
  const h = { ...SEC, 'Content-Type': MIME[ext] || 'application/octet-stream', 'Cache-Control': ext === '.jpg' ? 'public, max-age=86400' : 'no-cache' };
  res.writeHead(200, h); fs.createReadStream(file).pipe(res);
}

const server = http.createServer(async (req, res) => {
  const { pathname } = new URL(req.url, 'http://x');
  try {
    if (!pathname.startsWith('/api/')) {
      if (req.method !== 'GET' && req.method !== 'HEAD') throw new HttpError(405, 'Method not allowed.');
      return serveStatic(req, res, pathname);
    }
    const r = routes.find(r => r.method === req.method && r.re.test(pathname));
    if (!r) throw new HttpError(404, 'Not found.');
    const token = parseCookies(req.headers.cookie)[COOKIE], user = auth.sessionUser(token);
    if (r.admin && !user) throw new HttpError(401, 'Please sign in.');
    const body = await readBody(req);
    const ip = (process.env.TRUST_PROXY && String(req.headers['x-forwarded-for'] || '').split(',')[0].trim()) || req.socket.remoteAddress || '';
    const out = await r.fn({ params: r.re.exec(pathname).groups || {}, body, user, token, ip, res });
    send(res, r.status || 200, out, { ...SEC, 'Cache-Control': 'no-store' });
  } catch (e) {
    if (!(e instanceof HttpError)) console.error(e);
    send(res, e.code || 500, { error: e instanceof HttpError ? e.message : 'Something went wrong on our side.' }, { ...SEC, 'Cache-Control': 'no-store' });
  }
});

if (require.main === module) {
  auth.ensureAdmin();
  server.listen(PORT, () => console.log(`Wayfarer Holidays running at http://localhost:${PORT}  (staff panel: /admin)`));
}
module.exports = { server };
