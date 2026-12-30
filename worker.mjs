import pg from "pg";
import nodemailer from "nodemailer";
import { sendNotification } from "web-push";
import { deliver } from "./push.mjs";
import { sendEmails } from "./emails.mjs";
const env = process.env;
for (const k of [
  "PANGLIMA_DATABASE_URL",
  "SMTP_HOST",
  "SMTP_USER",
  "SMTP_PASS",
  "MAIL_FROM",
  "ADMIN_EMAIL",
  "APP_URL",
])
  if (!env[k]) throw Error("Missing " + k);
const sql = new pg.Client({
  connectionString: env.PANGLIMA_DATABASE_URL,
  // Supabase signs its database certificate with its own CA, which Node does not
  // trust by default. Download it from the project's database settings.
  ssl: { rejectUnauthorized: true, ca: env.PANGLIMA_DATABASE_CA || undefined },
});
const port = Number(env.SMTP_PORT || 587);
const mail = nodemailer.createTransport({
  host: env.SMTP_HOST,
  port,
  secure: port === 465,
  requireTLS: true,
  auth: { user: env.SMTP_USER, pass: env.SMTP_PASS },
});
await sql.connect();
try {
  await sql.query("select panglima.run_checks()");
  // Push is optional and must never stop the emails below.
  if (env.VAPID_PUBLIC_KEY && env.VAPID_PRIVATE_KEY && env.VAPID_SUBJECT)
    try {
      const vapidDetails = {
        subject: env.VAPID_SUBJECT,
        publicKey: env.VAPID_PUBLIC_KEY,
        privateKey: env.VAPID_PRIVATE_KEY,
      };
      await deliver(
        (q, p) => sql.query(q, p),
        (device, body) =>
          sendNotification(device, body, { vapidDetails, TTL: 86400, timeout: 10000 }),
      );
    } catch (e) {
      console.error("Push delivery stopped", e.code || e.message);
    }
  await sendEmails(
    (q, p) => sql.query(q, p),
    (message) => mail.sendMail(message),
    { from: env.MAIL_FROM, adminEmail: env.ADMIN_EMAIL, appUrl: env.APP_URL },
  );
} finally {
  await sql.end();
}
