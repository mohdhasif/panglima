// Email delivery for rows queued in panglima.mail. Used by worker.mjs.
import { escape, layout } from "./email-design.mjs";
const money = (n) =>
  (n > 0 ? "+" : "") +
  Number(n).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const off = "You can turn this off in Settings > Notifications.",
  settings = "\n\n" + off;
const weekly = (d) => [
  ["Trades", d.trades],
  ["Wins / losses", d.wins + " / " + d.losses],
  ["Win rate", Math.round((d.wins * 1000) / d.trades) / 10 + "%"],
  ["Net P&L", money(d.net) + " " + d.currency],
  ["Best trade", money(d.best) + " " + d.currency],
  ["Worst trade", money(d.worst) + " " + d.currency],
];
// Small heading above the title; other events use "YOUR ACCOUNT".
const labels = {
  submitted: "FOR ADMIN",
  reminder: "YOUR JOURNAL",
  warning: "YOUR JOURNAL",
  contest_open: "CONTEST",
  contest_won: "CONTEST",
  streak: "RISK ALERT",
  dayloss: "RISK ALERT",
  weekly: "PERFORMANCE",
};
const templates = {
  submitted: () => [
    "New application",
    "Check the student's email verification status before approval.",
  ],
  active: () => [
    "Registration successful",
    "Your application has been approved. Sign in to open your journal.",
  ],
  rejected: () => [
    "Application status",
    "Your application was not approved. Contact your mentor for details.",
  ],
  reminder: () => [
    "Journal reminder",
    "No recent trades were logged. Review your records or contact your mentor." + settings,
  ],
  warning: () => [
    "Final reminder",
    "Contact your mentor if you need an exception before account suspension." + settings,
  ],
  suspended: () => [
    "Account suspended",
    "Access has been suspended. Contact your mentor for a review.",
  ],
  contest_open: () => ["New contest", "Open Contest to see the dates, rules and prize." + settings],
  contest_won: () => ["You won a contest", "Open Past Winners in Contest for the result. Contact your mentor to claim your prize."],
  reactivated: () => ["Access restored", "You can sign in again."],
  streak: () => [
    "3 losing trades in a row",
    "Your last 3 trades were losses. Consider a break and review your plan before the next trade." + settings,
  ],
  dayloss: (d) => [
    "Daily loss alert",
    `Your trades on ${d.day} are down ${d.percent}% (${money(d.net)} ${d.currency}). Review your risk before the next trade.` + settings,
  ],
  weekly: (d) => [
    "Weekly report",
    [
      `Your trading week, ${d.from} to ${d.to}`,
      "",
      ...weekly(d).map((row) => row.join(": ")),
    ].join("\n") + settings,
  ],
};

export function emailHtml(event, data, { appUrl, member }) {
  const [title, body] = templates[event](data);
  const report = event === "weekly";
  const main = body.replace(settings, "");
  const paragraphs = [report ? main.split("\n")[0] : main];
  if (member) paragraphs.push("Student reference: " + member);
  return layout({
    preview: escape(paragraphs[0]),
    label: labels[event] || "YOUR ACCOUNT",
    title: escape(title),
    paragraphs: paragraphs.map(escape),
    rows: report ? weekly(data).map((row) => row.map(escape)) : [],
    button: member ? "Review applications" : "Open Pang Lima",
    url: escape(appUrl),
    footer: body.endsWith(settings) ? escape(off) : "",
  });
}

// Claims one row at a time, so overlapping runs cannot send it twice. Rows with
// email=false were queued for the app and push only.
export async function sendEmails(query, send, { from, adminEmail, appUrl }) {
  let sent = 0;
  for (let i = 0; i < 200; i++) {
    const {
      rows: [r],
    } = await query(
      `update panglima.mail set due=now()+interval '10 minutes' where id=(select id from panglima.mail where sent is null and email and attempt<4 and due<=now() order by id limit 1 for update skip locked) returning *`,
    );
    if (!r) break;
    const admin = r.recipient === "ADMIN";
    try {
      const [subject, body] = templates[r.event](r.data || {});
      await send({
        from,
        to: admin ? adminEmail : r.recipient,
        subject: "Pang Lima | " + subject,
        text:
          "Hello,\n\n" +
          body +
          (admin ? "\nStudent reference " + r.member : "") +
          "\n\n" +
          appUrl +
          "\nTeam Pang Lima",
        html: emailHtml(r.event, r.data || {}, { appUrl, member: admin && r.member }),
        messageId: "<pl-" + r.id + "@" + new URL(appUrl).hostname + ">",
      });
    } catch (e) {
      await query(
        "update panglima.mail set attempt=attempt+1,due=now()+make_interval(mins=>$2) where id=$1",
        [r.id, [1, 5, 30, 60][r.attempt]],
      );
      console.error("Email failed", r.id, e.code || e.message);
      continue;
    }
    await query("update panglima.mail set sent=now() where id=$1", [r.id]);
    sent++;
  }
  return sent;
}
