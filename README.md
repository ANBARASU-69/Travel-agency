# Wayfarer Holidays

Your travel site with a real back end: a Node.js server, an SQLite database and a staff panel.
No `npm install` is needed. The server has zero dependencies and uses the database built into Node.

## Run it on your computer

1. Install Node.js 22.13 or newer from https://nodejs.org (check with `node -v`).
2. In this folder run:  `npm start`
3. Open http://localhost:3000 (the site) and http://localhost:3000/admin (staff panel).

On the very first start a staff login is created and the password is printed in the terminal **once**.
To choose your own instead, start with:
`ADMIN_USER=anbu ADMIN_PASSWORD='a-long-password' npm start` (Windows PowerShell: set `$env:ADMIN_PASSWORD='...'` first).
Change it any time in the panel (Account tab) or with `npm run set-password -- anbu 'new-long-password'`.

Run `npm test` to check everything still works after you change something.

## What it does

- **Customers:** browse trips, book (price is always calculated on the server), look up or cancel a booking
  with the reference + email, send enquiries, post reviews (hidden until you approve them).
- **Staff panel (/admin):** dashboard, all bookings (search, change status, notes, CSV export), enquiries,
  review approval, trip prices and discounts, change password.
- **Data** lives in `data/wayfarer.db`. Back this file up. Confirmation emails are written to `data/outbox.log`.

## Before you go live (please read)

- **Email is not wired to a provider yet.** `lib/mailer.js` logs emails instead of sending. Put your provider
  (Resend, SES, SendGrid, SMTP) inside `sendMail()` and nothing else needs to change.
- **There are no online payments.** Bookings are "Confirmed" and your team arranges payment. Adding Razorpay means
  creating an order when booking and marking it paid from a webhook. This needs your Razorpay keys.
- **Contact details and footer** in `public/index.html` are still the sample ones. Replace them with real details.
- Ratings, reviews and trip content are sample content. Edit trips in `data/trips.json` before the first run,
  or use the Trips tab for prices and discounts.
- Use HTTPS in production (hosts like Render/Railway give you this) and set `NODE_ENV=production`
  (marks the login cookie Secure). Behind a host's proxy also set `TRUST_PROXY=1` so rate limits see real visitor IPs.

## Deploying (Render, Railway, Fly.io, a VPS)

Start command `node server.js`. Set environment variables `NODE_ENV=production`, `TRUST_PROXY=1`, `ADMIN_USER`,
`ADMIN_PASSWORD`, and `DATA_DIR` pointing to a **persistent disk** (otherwise the database resets on every deploy).
SQLite is perfect for one server; if you ever need several servers, move to Postgres/Supabase.

## Layout

    server.js        HTTP server and all API routes
    lib/db.js        schema + seeding     lib/auth.js   staff login, sessions
    lib/mailer.js    email hook           data/trips.json   starting trip data
    public/          index.html (site), admin.html (staff panel), photos/
    test.js          end-to-end tests

