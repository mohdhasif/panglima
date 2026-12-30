// Web Push delivery for rows queued in panglima.mail. Used by worker.mjs.
export const messages = (event, rules, data) =>
  ({
    submitted: ["New application", "A student is waiting for your review."],
    active: ["Registration approved", "Sign in to open your journal."],
    rejected: ["Application status", "Your application was not approved. Contact your mentor."],
    reminder: [
      `Inactive for ${rules.reminder} days`,
      `You have not logged a trade for ${rules.reminder} days. Access will be blocked on day ${rules.blockday}.`,
    ],
    warning: [
      "Final reminder",
      `You have not logged a trade for ${rules.warning} days. Access will be blocked on day ${rules.blockday}.`,
    ],
    suspended: ["Account suspended", "Your access was blocked for inactivity or by your mentor. Contact your mentor."],
    reactivated: ["Access restored", "You can sign in again."],
    contest_open: ["New contest", "Open Contest to see the dates, rules and prize."],
    contest_won: ["You won a contest", "Open Past Winners in Contest for the result."],
    streak: ["3 losing trades in a row", "Consider a break and review your plan before the next trade."],
    dayloss: ["Daily loss alert", `Your trades on ${data?.day} are down ${data?.percent}%. Review your risk.`],
    weekly: ["Weekly report ready", `${data?.trades} trades, net ${data?.net} ${data?.currency}. Open the app for details.`],
  })[event];
const adminSuspended = ["Student suspended", "A student was blocked for inactivity. Open the app to review."];

// Each row is claimed first, so overlapping runs cannot send it twice. If every
// device fails for a temporary reason, the row is released for the next run.
export async function deliver(query, send) {
  const {
    rows: [rules],
  } = await query("select reminder,warning,blockday from panglima.rules");
  const { rows } = await query(
    "update panglima.mail set pushed=now() where pushed is null and created>now()-interval '1 day' returning id,recipient,event,member,data",
  );
  let sent = 0;
  for (const row of rows) {
    const admin = row.recipient === "ADMIN";
    const text = admin && row.event === "suspended" ? adminSuspended : messages(row.event, rules, row.data);
    if (!text) continue;
    const { rows: devices } = await query(
      "select p.endpoint,p.keys from panglima.push p join panglima.member m on m.id=p.member where case when $1 then m.mentor and m.status='active' else m.id=$2 end",
      [admin, row.member],
    );
    let ok = 0,
      retry = 0;
    for (const device of devices) {
      try {
        await send(device, JSON.stringify({ title: text[0], body: text[1], tag: "pl-" + row.id }));
        ok++;
      } catch (e) {
        // The browser has dropped this subscription.
        if (e.statusCode === 404 || e.statusCode === 410)
          await query("delete from panglima.push where endpoint=$1", [device.endpoint]);
        else {
          retry++;
          console.error("Push failed", row.id, e.statusCode || e.code || e.message);
        }
      }
    }
    if (!ok && retry) await query("update panglima.mail set pushed=null where id=$1", [row.id]);
    sent += ok;
  }
  return sent;
}
