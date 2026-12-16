'use strict';
// End-to-end test: starts the server on a temporary database and exercises the real HTTP API.
const os = require('node:os'), fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict');
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'wf-'));
process.env.ADMIN_USER = 'boss'; process.env.ADMIN_PASSWORD = 'correct-horse-battery';
const auth = require('./lib/auth'); auth.ensureAdmin();
const { server } = require('./server');
let base, cookie = '';
async function call(method, url, body, headers = {}) {
  const r = await fetch(base + url, { method, headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...(cookie ? { Cookie: cookie } : {}), ...headers }, body: body ? JSON.stringify(body) : undefined });
  const sc = r.headers.get('set-cookie'); if (sc) cookie = sc.split(';')[0].endsWith('=') ? '' : sc.split(';')[0];
  const t = await r.text(); let j; try { j = JSON.parse(t); } catch { j = t; } return { status: r.status, body: j, headers: r.headers };
}
const future = n => { const d = new Date(); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10); };
const tests = [];
const test = (n, f) => tests.push([n, f]);

test('site and photos are served', async () => {
  assert.equal((await call('GET', '/')).status, 200);
  assert.equal((await call('GET', '/photos/goa.jpg')).status, 200);
  assert.equal((await call('GET', '/admin')).status, 200);
  assert.equal((await call('GET', '/..%2f..%2fserver.js')).status, 404);       // path traversal blocked
  assert.equal((await call('GET', '/lib/db.js')).status, 404);                 // server code is not public
});
test('trips list with discount applied server-side', async () => {
  const r = await call('GET', '/api/trips'); assert.equal(r.body.length, 11);
  const goa = r.body.find(t => t.id === 'goa'); assert.equal(goa.orig, 18500); assert.equal(goa.price, 15700);
});
let ref;
test('booking: validated, priced by the server, ignores client total', async () => {
  const ok = { pkg: 'goa', name: 'Asha Rao', email: 'Asha@Example.com', phone: '98450 12345', date: future(30), adults: 2, kids: 1, total: 1 };
  assert.equal((await call('POST', '/api/bookings', { ...ok, date: future(2) })).status, 400);
  assert.equal((await call('POST', '/api/bookings', { ...ok, pkg: 'nope' })).status, 400);
  assert.equal((await call('POST', '/api/bookings', { ...ok, email: 'bad' })).status, 400);
  assert.equal((await call('POST', '/api/bookings', { ...ok, adults: 0 })).status, 400);
  const r = await call('POST', '/api/bookings', ok); assert.equal(r.status, 201);
  const base = 2 * 15700 + Math.round(15700 * 0.7); assert.equal(r.body.total, base + Math.round(base * 0.05));
  ref = r.body.id; assert.match(ref, /^WH-[0-9A-F]{6}$/);
  assert.match(fs.readFileSync(path.join(process.env.DATA_DIR, 'outbox.log'), 'utf8'), new RegExp(ref));
});
test('my bookings needs reference + the booking email; customer can cancel once', async () => {
  assert.equal((await call('POST', '/api/bookings/lookup', { items: [{ id: ref, email: 'other@x.com' }] })).body.length, 0);
  const r = await call('POST', '/api/bookings/lookup', { items: [{ id: ref, email: 'asha@example.com' }] });
  assert.equal(r.body.length, 1); assert.equal(r.body[0].status, 'Confirmed'); assert.equal(r.body[0].phone, undefined);
  assert.equal((await call('POST', '/api/bookings/cancel', { id: ref, email: 'wrong@x.com' })).status, 404);
  assert.equal((await call('POST', '/api/bookings/cancel', { id: ref, email: 'asha@example.com' })).status, 200);
  assert.equal((await call('POST', '/api/bookings/cancel', { id: ref, email: 'asha@example.com' })).status, 400);
});
test('enquiry and review submission; reviews stay hidden until approved', async () => {
  assert.equal((await call('POST', '/api/enquiries', { name: 'A', email: 'x', msg: '' })).status, 400);
  assert.equal((await call('POST', '/api/enquiries', { name: 'Ravi', email: 'ravi@x.com', msg: 'Do you do honeymoons?', trip: 'bali' })).status, 201);
  assert.equal((await call('POST', '/api/reviews', { name: 'Meera', trip: 'kerala', rate: 5, msg: '<img src=x onerror=alert(1)> Lovely houseboat.' })).status, 201);
  assert.equal((await call('GET', '/api/reviews')).body.length, 0);
});
test('staff API is locked until login; wrong password rejected; JSON required', async () => {
  for (const u of ['/api/admin/me', '/api/admin/bookings', '/api/admin/stats']) assert.equal((await call('GET', u)).status, 401);
  assert.equal((await call('POST', '/api/admin/bookings/' + ref, { status: 'Completed' })).status, 401);
  assert.equal((await call('POST', '/api/admin/login', { username: 'boss', password: 'wrong' })).status, 401);
  assert.equal((await call('POST', '/api/enquiries', null, { 'Content-Type': 'text/plain' })).status, 415);
});
test('staff can log in, manage bookings, enquiries, reviews, prices', async () => {
  const l = await call('POST', '/api/admin/login', { username: 'boss', password: 'correct-horse-battery' });
  assert.equal(l.status, 200); assert.match(l.headers.get('set-cookie'), /HttpOnly/); assert.match(l.headers.get('set-cookie'), /SameSite=Strict/);
  assert.equal((await call('GET', '/api/admin/me')).body.user, 'boss');
  const st = await call('GET', '/api/admin/stats'); assert.equal(st.body.bookings, 1); assert.equal(st.body.newEnquiries, 1); assert.equal(st.body.pendingReviews, 1);
  assert.equal((await call('POST', '/api/admin/bookings/' + ref, { status: 'Bogus' })).status, 400);
  assert.equal((await call('POST', '/api/admin/bookings/' + ref, { status: 'Confirmed', note: 'Called, paying Friday' })).status, 200);
  assert.equal((await call('GET', '/api/admin/bookings')).body[0].note, 'Called, paying Friday');
  const enq = (await call('GET', '/api/admin/enquiries')).body[0]; assert.equal(enq.trip, 'Bali Temples and Terraces');
  assert.equal((await call('POST', '/api/admin/enquiries/' + enq.id, { handled: true })).status, 200);
  const rv = (await call('GET', '/api/admin/reviews')).body[0];
  assert.equal((await call('POST', '/api/admin/reviews/' + rv.id, { approved: true })).status, 200);
  assert.equal((await call('GET', '/api/reviews')).body.length, 1);
  assert.equal((await call('POST', '/api/admin/trips/goa', { price: 20000, deal: 10 })).status, 200);
  assert.equal((await call('POST', '/api/admin/trips/goa', { price: 5, deal: 10 })).status, 400);
  assert.equal((await call('GET', '/api/trips')).body.find(t => t.id === 'goa').price, 18000);
  assert.equal((await call('POST', '/api/admin/trips/goa', { active: false })).status, 200);
  assert.equal((await call('GET', '/api/trips')).body.length, 10);
});
test('password change works and old password stops working; logout ends session', async () => {
  assert.equal((await call('POST', '/api/admin/password', { current: 'nope', next: 'a-new-long-password' })).status, 403);
  assert.equal((await call('POST', '/api/admin/password', { current: 'correct-horse-battery', next: 'short' })).status, 400);
  assert.equal((await call('POST', '/api/admin/password', { current: 'correct-horse-battery', next: 'a-new-long-password' })).status, 200);
  await call('POST', '/api/admin/logout', {}); assert.equal((await call('GET', '/api/admin/me')).status, 401);
  assert.equal((await call('POST', '/api/admin/login', { username: 'boss', password: 'correct-horse-battery' })).status, 401);
  assert.equal((await call('POST', '/api/admin/login', { username: 'boss', password: 'a-new-long-password' })).status, 200);
});
test('login is rate limited', async () => {
  let last; for (let i = 0; i < 10; i++) last = await call('POST', '/api/admin/login', { username: 'boss', password: 'x' + i });
  assert.equal(last.status, 429);
});

server.listen(0, async () => {
  base = 'http://127.0.0.1:' + server.address().port; let failed = 0;
  for (const [n, f] of tests) { try { await f(); console.log('  ok   ' + n); } catch (e) { failed++; console.log('  FAIL ' + n + '\n       ' + e.message.split('\n').slice(0, 4).join('\n       ')); } }
  console.log(failed ? `\n${failed} failed` : `\nall ${tests.length} passed`); server.close(); process.exit(failed ? 1 : 0);
});
