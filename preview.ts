// Isolated sample mode. No server requests, passwords or real mail.
import {offlineContest} from "./contest-preview";
import { examples } from "./examples";
const key = "panglima.preview.v3";
const iso = (n = 0) =>
  new Date(Date.now() + 8 * 3600000 - n * 86400000).toISOString().slice(0, 10);
const sample = (
  id: string,
  name: string,
  mentor = false,
  status = "active",
) => ({
  id,
  mentor,
  status,
  email: name.split(" ")[0].toLowerCase() + "@example.test",
  since: iso(),
  info: {
    name,
    username: name.split(" ")[0].toLowerCase(),
    state: "Selangor",
    phone: "0123456789",
    currency: "USD",
    kind: "Demo",
    broker: "Panglima",
    capital: 5000,
    source: "Telegram",
  },
});
const initial = (student: string, admin: string) => ({
  members: [
    sample(student, "Sihat Minders"),
    sample(admin, "Mentor", true),
    sample("maya", "Maya Tan"),
    sample("alya", "Alya Zain", false, "pending"),
  ],
  entries: [
    ...examples(student),
    // A second student, so the combined dashboard has something to combine.
    ...examples("maya")
      .slice(0, 20)
      .map((x) => ({
        ...x,
        id: "maya-" + x.id,
        pnl: Math.round(x.pnl * 50) / 100,
        withdrawal: null,
      })),
  ],
  rules: { reminder: 3, warning: 4, blockday: 5, weekdays: false, rest: false },
  mail: [
    {
      id: "demo",
      recipient: "ADMIN",
      event: "submitted",
      created: new Date().toISOString(),
    },
  ],
});
export function previewApi(
  id: string,
  op: string,
  p: any,
  student: string,
  admin: string,
) {
  const db =
    JSON.parse(sessionStorage.getItem(key) || "null") ??
    initial(student, admin);
  const save = (v: any) => {
    sessionStorage.setItem(key, JSON.stringify(db));
    return v;
  };
  const page = (items: any[]) => items.slice(p.page * 25, p.page * 25 + 26);
  const member = (uid: string) => db.members.find((m: any) => m.id === uid);
  const me = member(id);
  const notify = (event: string, recipient = "ADMIN") =>
    db.mail.unshift({
      id: crypto.randomUUID(),
      event,
      recipient,
      created: new Date().toISOString(),
    });
  if (op === "signup") {
    if (
      db.members.some(
        (m: any) =>
          m.email === p.email ||
          m.info.username.toLowerCase() === p.info.username.toLowerCase(),
      )
    )
      throw Error("duplicate");
    const uid = crypto.randomUUID();
    db.members.unshift({
      id: uid,
      info: p.info,
      email: p.email,
      mentor: false,
      status: "verify",
      since: iso(),
    });
    notify("submitted");
    return save(uid);
  }
  if (!me) throw Error("session");
  const gapOf = (m: any) => {
    const all = db.entries.filter((e: any) => e.owner === m.id);
    let gap = 0;
    for (let i = 1; i <= 140 && iso(i) >= m.since; i++) {
      if (
        all.some(
          (e: any) => e.day === iso(i) && (e.side !== "Rest" || db.rules.rest),
        )
      )
        break;
      if (!db.rules.weekdays || ![0, 6].includes(new Date(iso(i)).getUTCDay()))
        gap++;
    }
    return gap;
  };
  if (op === "me")
    return save({
      ...me,
      today: iso(),
      restActive: db.rules.rest,
      events: db.mail.filter((x: any) => x.recipient === (me.mentor ? "ADMIN" : me.email)),
      reminder: db.rules.reminder,
      blockday: db.rules.blockday,
      gap: me.status === "active" && !me.mentor ? gapOf(me) : null,
      inactive: me.mentor
        ? db.members
            .filter((m: any) => m.status === "suspended" && m.reason === "Inactive")
            .map((m: any) => ({ id: m.id, email: m.email, name: m.info.name, ts: m.since }))
        : null,
    });
  if (op === "profile") {
    me.info = {
      ...me.info,
      name: p.name,
      broker: p.broker,
      account: p.account,
    };
    return save(true);
  }
  if (op === "verify" && me.status === "verify") {
    me.status = "pending";
    return save(true);
  }
  if (me.status !== "active") throw Error("inactive");
  if (op === "language") {
    if (!["en", "ms"].includes(p.language)) throw Error("language");
    me.info = { ...me.info, language: p.language };
    return save(true);
  }
  if (op === "overall") {
    if (!me.mentor) throw Error("mentor");
    const members = db.members.filter(
      (m: any) => !m.mentor && ["active", "suspended"].includes(m.status),
    );
    return {
      members: members.map((m: any) => ({
        id: m.id,
        name: m.info.name,
        currency: m.info.currency,
        capital: m.info.capital,
      })),
      rows: db.entries
        .filter((e: any) => members.some((m: any) => m.id === e.owner))
        .sort((a: any, b: any) => b.day.localeCompare(a.day)),
    };
  }
  if(op==="contest")return save(offlineContest(db,me,p,iso()));
  // The preview has no server, so the browser keeps the subscription itself.
  if (op === "subscribe" || op === "unsubscribe") return save(true);
  if (op === "library") {
    const links = db.library ??= {};
    if (p.resource !== undefined || p.url !== undefined) {
      const {resource, url} = p;
      if (!me.mentor || !["telegram","ebook","video","zoom"].includes(resource)) throw Error("Not allowed");
      if (url === "") delete links[resource];
      else {
        if (typeof url !== "string" || !/^https:\/\/[a-z0-9.-]+([/?#]\S*)?$/i.test(url) || url.length > 2048) throw Error("Invalid link");
        links[resource] = url;
      }
    }
    return save({...links});
  }
  if (me.mentor) {
    if (op === "inbox") return db.mail;
    if (op === "members") {
      const q = (p.q || "").toLowerCase();
      return page(
        db.members
          .filter(
            (m: any) =>
              !m.mentor &&
              (!p.status || m.status === p.status) &&
              [m.info.name, m.email, m.info.broker, m.info.state]
                .join(" ")
                .toLowerCase()
                .includes(q),
          )
          .map((m: any) => {
            const all = db.entries.filter((e: any) => e.owner === m.id);
            let gap = 0;
            for (let i = 1; i <= 140 && iso(i) >= m.since; i++) {
              if (
                all.some(
                  (e: any) =>
                    e.day === iso(i) && (e.side !== "Rest" || db.rules.rest),
                )
              )
                break;
              if (
                !db.rules.weekdays ||
                ![0, 6].includes(new Date(iso(i)).getUTCDay())
              )
                gap++;
            }
            return {
              ...m,
              gap,
              total: all.filter((e: any) => e.side !== "Rest").length,
            };
          })
          .filter(
            (m: any) =>
              m.total >= Number(p.min || 0) &&
              m.total <= Number(p.max ?? Infinity),
          ),
      );
    }
    if (op === "decide") {
      const m = member(p.id);
      if (!m || m.mentor || m.status === "verify") throw Error("status");
      m.status = p.status;
      m.reason = p.reason || "";
      m.since = iso();
      notify(m.status, m.email);
      return save(true);
    }
    if (op === "rules") {
      if (p.reminder != null) {
        const a = +p.reminder,
          b = +p.warning,
          c = +p.blockday;
        if (!(0 < a && a < b && b < c && c <= 90)) throw Error("rules");
        db.rules = {
          reminder: a,
          warning: b,
          blockday: c,
          rest: p.rest,
          weekdays: p.weekdays,
        };
      }
      return save(db.rules);
    }
  }
  const owner = me.mentor ? p.id : id;
  const mine = db.entries.filter((e: any) => e.owner === owner);
  if (op === "journal") {
    const rows = mine
      .filter((e: any) => !p.from || e.day >= p.from)
      .sort((a: any, b: any) => b.day.localeCompare(a.day));
    const trades = rows.filter((e: any) => e.side !== "Rest");
    const daily = new Map<string, number>();
    let volume = 0,
      net = 0,
      wins = 0,
      losses = 0;
    for (const e of trades) {
      volume += e.lot * e.layers;
      net += e.pnl;
      if (e.pnl > 0) wins++;
      if (e.pnl < 0) losses++;
      daily.set(e.day, (daily.get(e.day) || 0) + e.pnl);
    }
    return {
      total: trades.length,
      wins,
      losses,
      volume,
      net,
      rows: p.full ? rows : page(rows),
      series: [...daily].slice(0, 90).map(([day, net]) => ({ day, net })),
    };
  }
  if (me.mentor) throw Error("mentor");
  if (op === "save" || op === "remove") {
    db.entries = db.entries.filter(
      (e: any) => e.owner !== owner || e.id !== p.key,
    );
    if (op === "save") {
      const rest = p.side === "Rest";
      if (
        mine.some(
          (e: any) =>
            e.day === p.day && e.id !== p.key && (rest || e.side === "Rest"),
        )
      )
        throw Error("No Trade");
      if (
        p.day > iso() ||
        (!rest &&
          !(
            +p.lot > 0 &&
            +p.layers > 0 &&
            Number.isInteger(+p.layers) &&
            +p.layers <= 10000 &&
            +p.capital > 0 &&
            +p.balance >= 0 &&
            +(p.withdrawal || 0) <= +p.balance &&
            [p.capital, p.balance, p.withdrawal || 0].every((v) =>
              /^\d{1,12}(\.\d{1,2})?$/.test(String(v)),
            )
          ))
      )
        throw Error("invalid");
      db.entries.unshift({
        id: p.key,
        owner,
        day: p.day,
        side: p.side,
        symbol: p.symbol.toUpperCase(),
        lot: rest ? null : +p.lot,
        layers: rest ? null : +p.layers,
        capital: rest ? null : +p.capital,
        balance: rest ? null : +p.balance,
        withdrawal: rest ? null : +p.withdrawal || null,
        pnl: rest
          ? null
          : (Math.round(p.balance * 100) - Math.round(p.capital * 100)) / 100,
        note: p.note,
        time: p.time,
        entry: p.entry ? +p.entry : null,
        exit: p.exit ? +p.exit : null,
        rr: p.rr ? +p.rr : null,
      });
    }
    return save(true);
  }
  throw Error("Unknown operation");
}
