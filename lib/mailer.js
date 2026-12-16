'use strict';
// Confirmation emails. With no SMTP provider configured, messages are written to data/outbox.log
// so you can see exactly what would be sent. To send real email, replace the body of sendMail()
// with a call to your provider (nodemailer, Resend, SES...), keeping the same signature.
const fs = require('node:fs');
const path = require('node:path');
const file = path.join(process.env.DATA_DIR || path.join(__dirname, '..', 'data'), 'outbox.log');
async function sendMail(to, subject, text) {
  fs.appendFileSync(file, `--- ${new Date().toISOString()}\nTo: ${to}\nSubject: ${subject}\n\n${text}\n\n`);
}
module.exports = { sendMail };
