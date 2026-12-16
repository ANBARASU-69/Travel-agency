'use strict';
const crypto = require('node:crypto');
const db = require('./db');

const hashPw = (pw, salt) => crypto.scryptSync(pw, salt, 64).toString('hex');
function setAdmin(username, password) {
  const salt = crypto.randomBytes(16).toString('hex');
  db.prepare('INSERT OR REPLACE INTO admins(username,salt,hash) VALUES(?,?,?)').run(username, salt, hashPw(password, salt));
}
function ensureAdmin() {
  if (db.prepare('SELECT COUNT(*) c FROM admins').get().c) return;
  const user = process.env.ADMIN_USER || 'admin';
  let pw = process.env.ADMIN_PASSWORD, generated = false;
  if (!pw) { pw = crypto.randomBytes(9).toString('base64url'); generated = true; }
  setAdmin(user, pw);
  console.log('\n  Staff login created');
  console.log('    username: ' + user);
  console.log('    password: ' + (generated ? pw + '   (shown once, change it with: npm run set-password)' : '(from ADMIN_PASSWORD)') + '\n');
}
function checkLogin(username, password) {
  const row = db.prepare('SELECT salt,hash FROM admins WHERE username=?').get(String(username));
  const salt = row ? row.salt : '00'.repeat(16);          // same work whether or not the user exists
  const h = Buffer.from(hashPw(String(password), salt), 'hex');
  return !!row && crypto.timingSafeEqual(h, Buffer.from(row.hash, 'hex'));
}
const TTL = 8 * 3600 * 1000;
function newSession(username) {
  const token = crypto.randomBytes(32).toString('base64url');
  db.prepare('DELETE FROM sessions WHERE expires<?').run(Date.now());
  db.prepare('INSERT INTO sessions VALUES(?,?,?)').run(token, username, Date.now() + TTL);
  return token;
}
function sessionUser(token) {
  if (!token) return null;
  const r = db.prepare('SELECT username,expires FROM sessions WHERE token=?').get(token);
  return r && r.expires > Date.now() ? r.username : null;
}
const endSession = t => db.prepare('DELETE FROM sessions WHERE token=?').run(t);
module.exports = { ensureAdmin, setAdmin, checkLogin, newSession, sessionUser, endSession, TTL };
