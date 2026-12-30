import pg from "pg";
import nodemailer from "nodemailer";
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
  ssl: { rejectUnauthorized: true },
});
const port = Number(env.SMTP_PORT || 587);
const mail = nodemailer.createTransport({
  host: env.SMTP_HOST,
  port,
  secure: port === 465,
  requireTLS: true,
  auth: { user: env.SMTP_USER, pass: env.SMTP_PASS },
});
const templates = {
  submitted: [
    "New application",
    "Check the student's email verification status before approval.",
  ],
  active: [
    "Registration successful",
    "Your application has been approved. Sign in to open your journal.",
  ],
  rejected: [
    "Application status",
    "Your application was not approved. Contact your mentor for details.",
  ],
  reminder: [
    "Journal reminder",
    "No recent trades were logged. Review your records or contact your mentor.",
  ],
  warning: [
    "Final reminder",
    "Contact your mentor if you need an exception before account suspension.",
  ],
  suspended: [
    "Account suspended",
    "Access has been suspended. Contact your mentor for a review.",
  ],
  contest_open: ["New contest", "Open Contest to see the dates, rules and prize."],
  contest_won: ["You won a contest", "Open Past Winners in Contest for the result. Contact your mentor to claim your prize."],
  reactivated: ["Access restored", "You can sign in again."],
};
await sql.connect();
try {
  await sql.query("select panglima.check_days()");
  for (let i = 0; i < 50; i++) {
    const {
      rows: [r],
    } = await sql.query(
      `update panglima.mail set due=now()+interval '10 minutes' where id=(select id from panglima.mail where sent is null and attempt<4 and due<=now() order by id limit 1 for update skip locked) returning *`,
    );
    if (!r) break;
    const admin = r.recipient === "ADMIN";
    const [subject, body] = templates[r.event];
    try {
      await mail.sendMail({
        from: env.MAIL_FROM,
        to: admin ? env.ADMIN_EMAIL : r.recipient,
        subject: "Pang Lima | " + subject,
        text:
          "Hello,\n\n" +
          body +
          (admin ? "\nStudent reference " + r.member : "") +
          "\n\n" +
          env.APP_URL +
          "\nTeam Pang Lima",
        messageId: "<pl-" + r.id + "@" + new URL(env.APP_URL).hostname + ">",
      });
    } catch (e) {
      await sql.query(
        "update panglima.mail set attempt=attempt+1,due=now()+make_interval(mins=>$2) where id=$1",
        [r.id, [1, 5, 30, 60][r.attempt]],
      );
      console.error("SMTP failed", r.id, e.code);
      continue;
    }
    await sql.query("update panglima.mail set sent=now() where id=$1", [r.id]);
  }
} finally {
  await sql.end();
}
