'use strict';
const { DatabaseSync } = require('node:sqlite');
const fs = require('node:fs');
const path = require('node:path');

const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, '..', 'data');
fs.mkdirSync(DATA_DIR, { recursive: true });
const db = new DatabaseSync(path.join(DATA_DIR, 'wayfarer.db'));
db.exec(`
PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON;
CREATE TABLE IF NOT EXISTS trips(
  id TEXT PRIMARY KEY, name TEXT NOT NULL, place TEXT, region TEXT, cat TEXT, days INTEGER NOT NULL,
  price INTEGER NOT NULL, deal INTEGER NOT NULL DEFAULT 0, rating REAL, scene TEXT, best TEXT, blurb TEXT,
  inc TEXT, it TEXT, active INTEGER NOT NULL DEFAULT 1);
CREATE TABLE IF NOT EXISTS bookings(
  id TEXT PRIMARY KEY, trip_id TEXT NOT NULL REFERENCES trips(id), name TEXT NOT NULL, email TEXT NOT NULL,
  phone TEXT NOT NULL, date TEXT NOT NULL, adults INTEGER NOT NULL, kids INTEGER NOT NULL, total INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'Confirmed', note TEXT DEFAULT '', created TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS enquiries(
  id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, email TEXT NOT NULL, trip_id TEXT, message TEXT NOT NULL,
  handled INTEGER NOT NULL DEFAULT 0, created TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS reviews(
  id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, trip_id TEXT, rate INTEGER NOT NULL, msg TEXT NOT NULL,
  approved INTEGER NOT NULL DEFAULT 0, created TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS admins(username TEXT PRIMARY KEY, salt TEXT NOT NULL, hash TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY, username TEXT NOT NULL, expires INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS bk_email ON bookings(email);
`);

// seed trips once
if (db.prepare('SELECT COUNT(*) c FROM trips').get().c === 0) {
  const seed = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'data', 'trips.json'), 'utf8'));
  const ins = db.prepare(`INSERT INTO trips(id,name,place,region,cat,days,price,deal,rating,scene,best,blurb,inc,it)
    VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)`);
  db.exec('BEGIN');
  for (const t of seed) ins.run(t.id, t.name, t.place, t.region, t.cat, t.days, t.price, t.deal || 0, t.rating,
    t.scene, t.best, t.blurb, JSON.stringify(t.inc), JSON.stringify(t.it));
  db.exec('COMMIT');
}
db.tx = fn => { db.exec('BEGIN IMMEDIATE'); try { const r = fn(); db.exec('COMMIT'); return r; } catch (e) { db.exec('ROLLBACK'); throw e; } };
module.exports = db;
