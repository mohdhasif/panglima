import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
export const student = "11111111-1111-4111-8111-111111111111",
  admin = "22222222-2222-4222-8222-222222222222";
export async function setup(path) {
  const db = new PGlite(path);
  if (!(await db.query("select to_regclass('panglima.member') x")).rows[0].x) {
    await db.exec("create role authenticated;create role anon;create role service_role;");
    await db.exec(readFileSync("schema.sql", "utf8")); await db.exec(readFileSync("contest.sql","utf8"));
    for (const [id, name, username] of [
      [admin, "Mentor", "mentor"],
      [student, "Amir Hakimi", "amir"],
      [crypto.randomUUID(), "Alya Zain", "alya"],
    ]) {
      await db.query("insert into panglima.member(id,email,info,status) values($1,$2,$3::jsonb->'student','pending')", [
        id,
        username + "@example.test",
        {
          student: {
            name,
            username,
            broker: "Demo",
            phone: "0123456789",
            state: "Selangor",
            kind: "Demo",
            source: "Telegram",
            capital: 5000,
            currency: "USD",
          },
        },
      ]);
    }
    await db.query(
      "update panglima.member set status='active',mentor=(id=$1) where id in ($1,$2)",
      [admin, student],
    );
    await db.query(
      `insert into panglima.entry(id,owner,day,symbol,side,lot,layers,pnl,note)
 select gen_random_uuid(),$1,panglima.today()-n,(array['XAUUSD','EURUSD','GBPUSD'])[1+n%3],case when n%2=0 then 'Buy' else 'Sell' end,0.1,1+n%3,round((case when n%5 in(2,3) then -38 else 52 end + sin(n*2)*22)::numeric,2),'Demo' from generate_series(0,44) n`,
      [student],
    );
  }
  if (!(await db.query("select to_regclass('panglima.library_links') x")).rows[0].x)
    await db.exec(readFileSync("library.sql","utf8"));
  return db;
}
export async function api(db, id, op, p = {}) {
  return db.transaction(async (t) => {
    return (await t.query("select panglima.api($1,$2,$3) as data", [id, op, p]))
      .rows[0].data;
  });
}
export default function demo() {
  let db;
  return {
    name: "local-demo",
    apply: "serve",
    configureServer(server) {
      // Sends one real push to this browser, so notifications can be tried locally.
      server.middlewares.use("/_push", async (req, res) => {
        try {
          if (
            req.method !== "POST" ||
            req.headers["content-type"] !== "application/json" ||
            req.headers.origin !== "http://" + req.headers.host ||
            !/^localhost:|^127\.0\.0\.1:/.test(req.headers.host)
          )
            throw Error("Local only");
          let s = "";
          for await (const c of req) if ((s += c).length > 4096) throw Error("Size");
          const sub = JSON.parse(s);
          if (!/^https:\/\/(fcm\.googleapis\.com|[a-z0-9.-]+\.(push\.services\.mozilla\.com|push\.apple\.com|notify\.windows\.com))\//.test(sub.endpoint))
            throw Error("Unknown push service");
          const { loadEnv } = await import("vite");
          const env = loadEnv("development", server.config.root, "");
          const { sendNotification } = await import("web-push");
          const { messages } = await import("./push.mjs");
          const [title, body] = messages("reminder", { reminder: 3, blockday: 5 });
          setTimeout(
            () =>
              sendNotification(sub, JSON.stringify({ title, body, tag: "pl-test" }), {
                  vapidDetails: {
                    subject: env.VAPID_SUBJECT,
                    publicKey: env.VAPID_PUBLIC_KEY,
                    privateKey: env.VAPID_PRIVATE_KEY,
                  },
                  TTL: 60,
                })
                .then((r) => console.log("Test push accepted", r.statusCode))
                .catch((e) => console.error("Test push failed", e.statusCode || e.message)),
            10000,
          );
          res.statusCode = 202;
          res.end();
        } catch (e) {
          console.error(e.message);
          res.statusCode = 400;
          res.end();
        }
      });
      server.middlewares.use("/_demo", async (req, res) => {
        res.setHeader("Content-Type", "application/json");
        try {
          if (
            req.method !== "POST" ||
            req.headers["content-type"] !== "application/json" ||
            req.headers.origin !== "http://" + req.headers.host ||
            !/^localhost:|^127\.0\.0\.1:/.test(req.headers.host)
          )
            throw Error("Local only");
          let s = "";
          for await (const c of req) {
            s += c;
            if (s.length > 16384) throw Error("Size");
          }
          const { op, p, id } = JSON.parse(s);
          db ??= setup("./.demo-db-panglima");
          const d = await db;
          let out;
          if (op === "signup") {
            const key = crypto.randomUUID();
            await d.query("insert into panglima.member(id,email,info) values($1,$2,$3::jsonb->'student')", [
              key,
              p.email,
              { student: p.info },
            ]);
            out = key;
          } else if (op === "verify") {
            await d.query(
              "update panglima.member set status='pending' where id=$1 and status='verify'",
              [id],
            );
            out = true;
          } else if (op === "inbox") {
            out = (
              await d.query("select * from panglima.mail order by id desc limit 30")
            ).rows;
          } else out = await api(d, id, op, p);
          res.end(JSON.stringify(out));
        } catch (e) {
          console.error(e.message);
          res.statusCode = 400;
          res.end(JSON.stringify({ error: e.message }));
        }
      });
    },
  };
}