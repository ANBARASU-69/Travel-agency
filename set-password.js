'use strict';
// usage: node set-password.js <username> <new password>
const { setAdmin } = require('./lib/auth');
const [u, p] = process.argv.slice(2);
if (!u || !p || p.length < 10) { console.error('usage: node set-password.js <username> <password of 10+ characters>'); process.exit(1); }
setAdmin(u, p); console.log('Password set for ' + u);
