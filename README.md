# Pang Lima Trading Journal

[Open the interactive preview](https://panglima-preview-c76e032.vercel.app)

This English demo covers the student dashboard, analytics, PDF reports, manual trade journal, profile preferences and mentor approvals. Use fictional details only. No email or broker integration is active.

## Run locally

Use Node.js 22.24 or compatible, then run `npm ci` and `npm run dev`. Open http://127.0.0.1:5182. The demo keeps data in sessionStorage in the current tab. Closing the tab ends the session. To test the older local PostgreSQL simulator separately, set VITE_LOCAL_DB=true for development. That simulator does not support all preview fields and is restricted to localhost.

## Student and mentor flows

- Dashboard opens with July 2026 sample trades. Select a date and a daily, weekly or monthly view. Weekly periods cover the selected date and the preceding six days. Equity Curve shows cumulative net P&L for the selected period.
- Analytics uses closed entries. Profit factor divides gross gains by absolute gross losses. Recovery factor divides net P&L by maximum peak-to-trough drawdown. Sharpe is an unannualized per-trade ratio assuming constant starting capital and zero risk-free rate. Expectancy is net P&L divided by trade count. Asset shares use trade counts.
- Reports lets you select periods and download a PDF summary. Trade Journal lets you search, filter and edit entries. Each closed entry counts as one trade. Each entry's volume is the lot size multiplied by its layers.
- Use Sign up to simulate a new application and email verification. Admin reviews verified applicants and can approve, reject or suspend. On mobile, open the menu to switch roles. No Trade Day is a note, not a trade. The default rules use all calendar days in Malaysia with reminders on days 3 and 4, followed by suspension on day 5. The preview does not run background jobs.

## Development and verification

Run `npm test`, `npm run typecheck`, `npm run build` and `npm run build:preview`. To exercise Chrome against the deployed demo set PREVIEW_URL to the URL above and run `node check.mjs`. The browser test checks the metrics, navigation, PDF download, registration, approvals, editing and mobile layout. Screenshots are excluded from Git.

The public GitHub repository mohdhasif/panglima is linked to panglima-preview-c76e032 on Vercel. Changes to main deploy the preview automatically. GitHub Actions runs separately. Do not commit secrets or customer data.

## Database isolation

The panglima schema is already installed in the shared whatsapplink project. Do not reapply schema.sql or historical migrations. The five tables have RLS and no links to legacy tables. Do not use shared Auth or expose this schema through the Data API. Production requires an isolated backend that derives the actor UUID from a verified session rather than client input. Do not connect the demo to production data.

The optional worker is not scheduled. PANGLIMA_DATABASE_URL must point to a restricted server connection with only the required permissions in panglima. Configure SMTP, sender and admin addresses separately. Review security and load before accepting students.
