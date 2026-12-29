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
    "Permohonan baharu",
    "Permohonan diterima. Semak pengesahan e-mel sebelum meluluskan.",
  ],
  active: [
    "Pendaftaran berjaya",
    "Akaun anda telah diluluskan. Anda boleh log masuk sekarang.",
  ],
  rejected: [
    "Status permohonan",
    "Permohonan belum diluluskan. Semak sebab dalam akaun atau hubungi mentor.",
  ],
  reminder: [
    "Peringatan jurnal",
    "Tiada catatan terkini. Semak rekod anda atau hubungi mentor jika anda tidak berdagang.",
  ],
  warning: [
    "Peringatan akhir",
    "Semak jurnal sebelum akses digantung. Hubungi mentor jika anda memerlukan pengecualian.",
  ],
  suspended: [
    "Akses digantung",
    "Akaun digantung. Hubungi mentor untuk semakan.",
  ],
  reactivated: ["Akses dipulihkan", "Akaun anda telah diaktifkan semula."],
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
          "Salam,\n\n" +
          body +
          (admin ? "\nRujukan pelajar " + r.member : "") +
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
