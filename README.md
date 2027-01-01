# Panglima Trading Journal

[Open the interactive preview](https://panglima-preview-c76e032.vercel.app)

This English demo covers the student dashboard, analytics, PDF reports, manual trade journal, profile preferences and mentor approvals. Use fictional details only. No email or broker integration is active.

## Run locally

Use Node.js 22.24 or compatible, then run `npm ci` and `npm run dev`. Open http://127.0.0.1:5182. The local demo keeps data in sessionStorage. The hosted demo uses isolated Supabase workspaces keyed by a seven-day HttpOnly cookie. Do not enter real personal data. To test the older local PostgreSQL simulator separately, set VITE_LOCAL_DB=true for development. That simulator does not support all preview fields and is restricted to localhost.

## Student and mentor flows

- Dashboard opens with July 2026 sample trades. Select a date and a daily, weekly or monthly view. Weekly periods cover the selected date and the preceding six days. Equity Curve shows cumulative net P&L for the selected period.
- Analytics uses closed entries. Profit factor divides gross gains by absolute gross losses. Total Withdrawal sums the Withdrawal column and never affects P&L, results, growth or contests. Total Deposit comes from Capital: the first trade's capital, plus any later capital above the previous balance less its withdrawal. Each amount belongs to the date of its trade. Asset shares use trade counts.
- Reports lets you select periods and download a PDF summary. Trade Journal lets you search, filter and edit entries. Each closed entry counts as one trade. Each entry's volume is the lot size multiplied by its layers.
- Use Sign up to simulate a new application and email verification. Admin reviews verified applicants and can approve, reject or suspend. On mobile, open the menu to switch roles. No Trade Day is a note, not a trade. The default rules use all calendar days in Malaysia with reminders on days 3 and 4, followed by suspension on day 5. The preview does not run background jobs.

## Development and verification

Run `npm test`, `npm run typecheck`, `npm run build` and `npm run build:preview`. To exercise Chrome against the deployed demo set PREVIEW_URL to the URL above and run `node check.mjs`. The browser test checks the metrics, navigation, PDF download, registration, approvals, editing and mobile layout. Screenshots are excluded from Git.

The public GitHub repository mohdhasif/panglima is linked to panglima-preview-c76e032 on Vercel. Changes to main deploy the preview automatically. GitHub Actions runs separately. Do not commit secrets or customer data.

## Database isolation

The panglima schema is already installed in the shared whatsapplink project. Do not reapply schema.sql or historical migrations. The five tables have RLS and no links to legacy tables. Do not expose this schema through the Data API. The new demo-db.sql migration is applied once. demo_workspace, demo_person and demo_trade are separate from all real records. The template contains 96 synthetic trades. Each workspace stores only its changes. The Edge Function uses a private server credential with its SHA-256 digest deployed separately. Never commit the bridge credential. Run node demo-test.mjs to test the SQL in an empty PGlite database. Do not connect this simulated role switcher to production data.

## Production database

Production uses the shared whatsapplink project. Apply migrations/2026-12-30-shared-upgrade.sql, then production.sql, once each, then migrations/2027-01-02-withdrawal.sql and migrations/2027-01-03-overall-language.sql, which also update the demo. A fresh project uses schema.sql, contest.sql, library.sql, then production.sql instead. Never apply demo SQL to production. production.sql turns each signup from the Panglima form into an application, moves it to the mentor queue when the email is confirmed, and adds pang_api, the only Panglima function the browser can call. Logins of the other systems in the project get no Panglima profile. Auth settings such as the site URL, email templates and SMTP are shared, so add the app URL to the allowed redirects instead of replacing the site URL. Keep email confirmation enabled in Auth and do not add panglima to the exposed schemas.

The production app is built with `npm run build:app`, which reads the public settings in .env.app and has no demo controls. Deploy only the dist-app folder to the Cloudflare Pages project panglima-app, from outside this repository so that the demo's wrangler.jsonc and proxy function are not used. That folder needs its own package.json and a wrangler.jsonc naming panglima-app, otherwise Wrangler loses its login halfway. The demo at panglima-journal.pages.dev is separate.

To appoint the first mentor, register in the app, confirm the email, then run `select panglima.make_mentor('name@example.com');` in the SQL editor.

The mentor's Dashboard combines the journals of all active and suspended students (the overall operation). It reuses the student dashboard, follows each student's deposits separately and never adds different currencies together.

Each account has its own language, English by default, kept in info.language. Visible text goes through t() in i18n.ts with the English text as the key, and ms.ts holds the Malay. Emails, push notifications and the browser's own date picker and form messages stay in English or the browser's language.

production-test.mjs checks this setup in PGlite with a stand-in for Supabase Auth. Repeat the signup and login checks on the real project before accepting students.

Students control three settings. Email Notifications stops reminder, alert, report and new contest emails, never emails about approval, suspension or a prize. Performance Alerts reports three losses in a row or a daily loss of 5% of that day's first capital, for trades dated today or yesterday. Weekly Report summarises the previous Monday to Sunday from Monday 8 am Malaysia time, if there were trades. All of them also appear under the bell and by push. The demo does not send them.

The worker connects as panglima_worker, which cannot log in until you set a password privately. Put its connection string, without an sslmode parameter, in PANGLIMA_DATABASE_URL and the project's CA certificate in PANGLIMA_DATABASE_CA. Configure SMTP, sender and admin addresses separately. Review security and load before accepting students.

## Contest

Students open Contest to see the current leaderboard and Past Winners. In Admin, choose Contest and Create contest. Only active students qualify. Dates are inclusive in Malaysia. The numeric minimum and category are enforced automatically. Additional written rules require mentor review. Growth uses total P&L divided by the sum of recorded trade capital and skips trades without capital. Consistency counts distinct trade days. A lucky draw gives each eligible username one chance. Scores update every 30 seconds until the mentor publishes the result after the closing date. Publishing freezes the leaderboard and cannot be repeated. The online demo isolates browser sessions and simulates notifications.

For a fresh production installation apply schema.sql and contest.sql before production.sql. The demo uses contest.sql and demo-contest.sql after demo-capital.sql. Never apply demo migrations to production. The production mail worker handles contest_open and contest_won events. Run node contest-test.mjs to exercise permissions, scoring, notifications and publication in a temporary database.

Email design: edit email-design.mjs, run `node email-design.mjs`, then paste email-templates/confirm.html (Confirm sign up) and email-templates/reset.html (Reset password) into Supabase Authentication > Emails > Templates. The worker uses the same design automatically.
