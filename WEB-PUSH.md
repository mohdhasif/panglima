# Pang Lima Web Push

The production app and database demo use separate browser origins and subscriptions. The contest-only static showcase is outside this deployment. The public key is in .env.app and .env.preview. No private credentials belong in the client.

- Apply migrations/push-cloud.sql after production.sql and the demo schema. Replace PUSH_TOKEN_HASH with the lowercase SHA-256 hex digest of a fresh random 32-byte token encoded as a hex string. Hash the UTF-8 token text. Keep the original token private.
- Deploy push-cloud.mjs with wrangler deploy --config wrangler.push.json. Bind TOKEN, PUBLIC and PRIVATE as Cloudflare secrets. PUBLIC and PRIVATE are the paired VAPID keys. Changing the public key requires browsers to subscribe again.
- Deploy dist-app on panglima-app without the demo functions. Deploy dist-preview on panglima-journal with functions/api. The demo proxy hashes the anonymous session cookie and only accepts same-origin requests. The app uses authenticated RPC.
- The cron runs every minute. It processes up to 15 notifications per run and runs inactivity checks roughly every 15 minutes. The demo only checks subscribed workspaces until session expiry. The production inactivity check applies to every active student, regardless of notification permission. Email and weekly report scheduling remain separate. Do not run a second VAPID delivery worker against the same queue.
- The same cron starts the email workflow (.github/workflows/worker.yml) every ten minutes, because GitHub runs its own schedule hours late. Bind GITHUB_TOKEN as a Cloudflare secret: a fine-grained token limited to this repository with only Actions read and write. Renew it before it expires. Without it only GitHub's late schedule runs.
- Check panglima.push_clock for tick and checked. A completed push job means the service accepted the message or the subscription expired. Verify actual receipt with Send test notification on a subscribed device. Chrome Incognito does not support push.
- Test with node push-cloud-test.mjs and node push-test.mjs. Both use only local fixtures.
