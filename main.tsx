import React, { useState as S, useEffect as E } from "react";
import { createRoot } from "react-dom/client";
import { createClient } from "@supabase/supabase-js";
import {
  LayoutDashboard,
  BookOpen,
  Users,
  SlidersHorizontal,
  Mail,
  LogOut,
  Plus,
  ArrowUpRight,
  CalendarDays,
  TrendingUp,
  Target,
  Layers,
  Wallet,
  ChevronRight,
  ChevronLeft,
  Download,
  ShieldCheck,
  Menu,
  X,
} from "lucide-react";
import "./style.css";
import { previewApi } from "./preview";
const preview = import.meta.env.MODE === "preview";
const env = import.meta.env,
  demo = preview || (env.DEV && !env.VITE_SUPABASE_URL);
const db =
  demo ||
  !env.VITE_SUPABASE_URL ||
  env.VITE_SUPABASE_URL.includes("avckysyinlnefzdhnfpg")
    ? null
    : createClient(env.VITE_SUPABASE_URL, env.VITE_SUPABASE_PUBLISHABLE_KEY);
const student = "11111111-1111-4111-8111-111111111111",
  admin = "22222222-2222-4222-8222-222222222222";
const fmt = (n: number) =>
    Number(n).toLocaleString("en-US", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }),
  signed = (n: number) => (n > 0 ? "+" : "") + fmt(n);
const form = (e: any) => Object.fromEntries(new FormData(e.currentTarget));
const t = (bm: string, en: string) => (localStorage.plLang === "en" ? en : bm);
const states: any = {
  verify: t("Sahkan e-mel", "Verify email"),
  pending: t("Menunggu kelulusan", "Awaiting approval"),
  active: t("Aktif", "Active"),
  rejected: t("Ditolak", "Rejected"),
  suspended: t("Digantung", "Suspended"),
};
function Brand() {
  return (
    <div className="brand">
      <svg width="45" height="51" viewBox="0 0 44 50" fill="#edbf74">
        <path
          d="M22 1 3 14 9 40 22 49 35 40 41 14ZM22 4 38 15 33 38 22 46 11 38 6 15Z"
          fillRule="evenodd"
        />
        <path d="m10 19 12-12 8 9-10-4 5 5-15 6zm1 6 24-8-4 10-7 4-2 11-3-13 9-4 1-3-13 6 1 9z" />
      </svg>
      <div>
        PANG LIMA<small>TRADING JOURNAL</small>
      </div>
    </div>
  );
}
function App() {
  const [id, I] = S(demo ? (sessionStorage.plid ?? student) : ""),
    [me, M] = S<any>(),
    [tab, T] = S("home"),
    [data, D] = S<any>(),
    [chosen, C] = S<any>(),
    [modal, H] = S<any>(),
    [page, P] = S(0),
    [filter, F] = S<any>({}),
    [range, R] = S(30),
    [err, A] = S(""),
    [busy, B] = S(false),
    [rev, V] = S(0),
    [open, O] = S(false),
    [msg, G] = S("");
  const mentor = me?.mentor,
    who = chosen || me,
    english = localStorage.plLang === "en";
  function go(k: string, c: any = null) {
    C(c);
    T(k);
    P(0);
    F({});
    D(null);
    H(null);
    A("");
    G("");
    O(false);
  }
  function session(k: string) {
    sessionStorage.plid = k;
    M(null);
    I(k);
    go("home");
    V((x) => x + 1);
  }
  async function run(fn: any) {
    if (busy) return;
    B(true);
    A("");
    G("");
    try {
      await fn();
    } catch (e: any) {
      A(
        /unique|already|duplicate/i.test(e.message)
          ? t(
              "Semak nama pengguna atau cuba log masuk.",
              "Check your username or try signing in.",
            )
          : e.message?.includes("No Trade")
            ? t(
                "Hari ini sudah ada rekod yang bercanggah.",
                "A conflicting entry exists for this date.",
              )
            : t(
                "Permintaan gagal. Semak butiran atau sambungan dan cuba lagi.",
                "Request failed. Check details or connection and retry.",
              ),
      );
    } finally {
      B(false);
    }
  }
  async function api(op: string, p: any = {}) {
    if (preview) return previewApi(id, op, p, student, admin);
    if (demo) {
      const r = await fetch("/_demo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, op, p }),
      });
      let d = await r.json();
      if (!r.ok) throw Error(d.error);
      return d;
    }
    const { data, error } = await db!.rpc("pang_api", { op, p });
    if (error) throw error;
    return data;
  }
  E(() => {
    if (db) {
      const sub = db.auth.onAuthStateChange((ev, s) => {
        if (ev === "PASSWORD_RECOVERY") {
          I("");
          T("reset");
          return;
        }
        if (ev !== "TOKEN_REFRESHED" && ev !== "USER_UPDATED")
          session(s?.user.id || "");
      });
      return () => sub.data.subscription.unsubscribe();
    }
  }, []);
  E(() => {
    if (!id) return;
    let live = true;
    (async () => {
      const m = await api("me");
      if (!live) return;
      M(m);
      if (m.status !== "active") return;
      if (m.mentor && tab === "home") {
        go("members");
        return;
      }
      let from;
      if (range && tab === "home") {
        let date = new Date(m.today);
        date.setUTCDate(date.getUTCDate() - range + 1);
        from = date.toISOString().slice(0, 10);
      }
      const res = await api(
        ["members", "rules", "inbox"].includes(tab) ? tab : "journal",
        { ...filter, page, id: chosen?.id, from },
      );
      if (live) D(res);
    })().catch(() => {
      if (live) {
        D(null);
        A(
          t(
            "Gagal memuat data. Muat semula untuk cuba lagi.",
            "Unable to load data. Refresh to retry.",
          ),
        );
      }
    });
    return () => {
      live = false;
    };
  }, [id, tab, page, rev, filter, range, chosen]);
  function reload() {
    H(null);
    V((x) => x + 1);
  }
  const field = (
    name: string,
    label: string,
    type = "text",
    val: any = "",
    props: any = {},
  ) => (
    <label>
      {label}
      <input name={name} type={type} defaultValue={val} required {...props} />
    </label>
  );
  const pick = (name: string, label: string, items: string[], def?: string) => (
    <label>
      {label}
      <select name={name} defaultValue={def}>
        {items.map((o) => (
          <option key={o}>{o}</option>
        ))}
      </select>
    </label>
  );
  const lang = (
    <button
      className="plain"
      onClick={() => {
        localStorage.plLang = english ? "ms" : "en";
        location.reload();
      }}
    >
      {english ? "BM" : "EN"}
    </button>
  );
  const demos = demo && (
    <div className="demo">
      <b>DEMO</b>
      {preview && (
        <small>
          {t(
            "Data rekaan sahaja. Disimpan dalam tab ini.",
            "Sample data only. Saved in this tab.",
          )}
        </small>
      )}
      <button onClick={() => session(student)}>
        {t("Pelajar", "Student")}
      </button>
      <button onClick={() => session(admin)}>Admin</button>
      <button
        onClick={() => {
          session("");
          go("signup");
        }}
      >
        {t("Daftar", "Sign up")}
      </button>
    </div>
  );
  const logout = async () => {
    if (db) await db.auth.signOut();
    session("");
  };
  const alert = err && <p role="alert">{err}</p>;
  const signup = tab === "signup";
  async function auth(e: any) {
    e.preventDefault();
    const x: any = form(e);
    run(async () => {
      const { email, password, confirm, ...info } = x;
      if (password !== confirm && (signup || tab === "reset")) {
        A(t("Kata laluan tidak sepadan.", "Passwords do not match."));
        return;
      }
      if (demo) {
        session(await api("signup", { email: email.toLowerCase(), info }));
        return;
      }
      const url = location.origin;
      const { error } = signup
        ? await db!.auth.signUp({
            email,
            password,
            options: { data: { student: info }, emailRedirectTo: url },
          })
        : tab === "forgot"
          ? await db!.auth.resetPasswordForEmail(email, { redirectTo: url })
          : tab === "reset"
            ? await db!.auth.updateUser({ password })
            : tab === "resend"
              ? await db!.auth.resend({ type: "signup", email })
              : await db!.auth.signInWithPassword({ email, password });
      if (error) throw error;
      if (tab === "reset") await logout();
      if (tab !== "home") {
        go("home");
        G(
          tab === "reset"
            ? t("Kata laluan dikemas kini.", "Password updated.")
            : t(
                "Jika layak, semak peti masuk dan spam untuk pautan seterusnya.",
                "If eligible, check your inbox and spam for the next step.",
              ),
        );
      }
    });
  }
  if (!demo && !db)
    return <p>Production access requires an isolated Pang Lima backend.</p>;
  if (!id)
    return (
      <div className="auth">
        <div className="top">
          <Brand />
          {lang}
        </div>
        <section>
          <h1>
            {signup
              ? t("Pendaftaran pelajar", "Student registration")
              : tab === "forgot" || tab === "reset"
                ? t("Tetapkan semula kata laluan", "Reset password")
                : tab === "resend"
                  ? t("Hantar semula", "Resend confirmation")
                  : t("Log masuk", "Sign in")}
          </h1>
          {demos}
          {demo && (
            <p>
              {t(
                "Simulasi tempatan. Gunakan maklumat rekaan sahaja.",
                "Local simulation. Use fictional information only.",
              )}
            </p>
          )}
          {msg && <p>{msg}</p>}
          {(!demo || signup) && (
            <form key={tab} onSubmit={auth}>
              <div className="fields">
                {signup && (
                  <>
                    {field("name", t("Nama penuh", "Full name"), "text", "", {
                      minLength: 2,
                      maxLength: 80,
                    })}
                    {field(
                      "username",
                      t("Nama pengguna", "Username"),
                      "text",
                      "",
                      { pattern: "[A-Za-z0-9_]{3,30}" },
                    )}
                    {field("phone", t("Telefon", "Phone"), "tel", "", {
                      pattern: "[+]?[0-9]{8,15}",
                    })}
                    {pick(
                      "state",
                      t("Negeri", "State"),
                      "Johor|Kedah|Kelantan|Melaka|Negeri Sembilan|Pahang|Perak|Perlis|Pulau Pinang|Sabah|Sarawak|Selangor|Terengganu|Kuala Lumpur|Labuan|Putrajaya".split(
                        "|",
                      ),
                    )}
                    {field("broker", "Broker")}
                    {pick("kind", t("Jenis akaun", "Account type"), [
                      "Demo",
                      "Real",
                    ])}
                    {field(
                      "capital",
                      t("Modal awal", "Initial capital"),
                      "number",
                      "",
                      { min: 0.01, step: 0.01 },
                    )}
                    {pick("currency", t("Mata wang", "Currency"), [
                      "USD",
                      "MYR",
                      "EUR",
                      "GBP",
                    ])}
                    {pick("source", t("Sumber", "Source"), [
                      "TikTok",
                      "Facebook",
                      "Instagram",
                      "Telegram",
                      "WhatsApp",
                      "YouTube",
                      "Referral",
                      "Other",
                    ])}
                    {field(
                      "referral",
                      t("Rujukan (pilihan)", "Referral (optional)"),
                      "text",
                      "",
                      { required: false },
                    )}
                  </>
                )}
                {tab !== "reset" && field("email", "Email", "email")}
                {!demo &&
                  !["resend", "forgot"].includes(tab) &&
                  field(
                    "password",
                    t("Kata laluan", "Password"),
                    "password",
                    "",
                    { minLength: 8 },
                  )}
                {!demo &&
                  (signup || tab === "reset") &&
                  field(
                    "confirm",
                    t("Sahkan kata laluan", "Confirm password"),
                    "password",
                  )}
              </div>
              {signup && (
                <label>
                  <input type="checkbox" required />
                  {t(
                    "Saya bersetuju profil dan jurnal saya boleh dilihat oleh mentor untuk pemantauan.",
                    "I agree that my mentor can review my profile and journal.",
                  )}
                </label>
              )}
              <button className="primary" disabled={busy}>
                {signup
                  ? t("Hantar permohonan", "Submit application")
                  : t("Teruskan", "Continue")}
              </button>
            </form>
          )}
          {alert}
          <footer>
            <button
              onClick={() => go(signup || tab !== "home" ? "home" : "signup")}
            >
              {tab === "home" ? t("Daftar", "Register") : t("Kembali", "Back")}
            </button>
            {!demo && tab === "home" && (
              <>
                <button onClick={() => go("forgot")}>
                  {t("Lupa kata laluan", "Forgot password")}
                </button>
                <button onClick={() => go("resend")}>
                  {t("Hantar semula e-mel", "Resend email")}
                </button>
              </>
            )}
          </footer>
        </section>
      </div>
    );
  if (!me)
    return (
      <div className="auth">
        <Brand />
        {alert || <p>{t("Memuatkan…", "Loading…")}</p>}
        {demos}
        <button onClick={logout}>{t("Keluar", "Exit")}</button>
      </div>
    );
  if (me.status !== "active")
    return (
      <div className="auth">
        <Brand />
        <section>
          <ShieldCheck />
          <h1>{states[me.status]}</h1>
          <p>
            {me.info.name} · {me.email}
          </p>
          <p>
            {me.status === "verify"
              ? t(
                  "Permohonan diterima. Sahkan e-mel untuk semakan mentor.",
                  "Application received. Verify your email for mentor review.",
                )
              : me.status === "pending"
                ? t(
                    "Mentor akan menyemak permohonan kau.",
                    "Your mentor will review the application.",
                  )
                : me.reason +
                  " · " +
                  t(
                    "Hubungi mentor untuk semakan.",
                    "Contact your mentor for review.",
                  )}
          </p>
          {demo && me.status === "verify" && (
            <button
              className="primary"
              onClick={() =>
                run(async () => {
                  await api("verify");
                  reload();
                })
              }
            >
              {t("Simulasi sahkan e-mel", "Simulate email verification")}
            </button>
          )}
          {alert}
          <footer>
            <button onClick={reload}>{t("Semak status", "Refresh")}</button>
            <button onClick={logout}>{t("Keluar", "Exit")}</button>
          </footer>
          {demos}
        </section>
      </div>
    );
  const journal = tab === "journal",
    home = tab === "home",
    members = tab === "members";
  const nav: any[] = mentor
    ? [
        ["members", Users, t("Pelajar", "Students")],
        ["rules", SlidersHorizontal, t("Peraturan", "Rules")],
        ...(demo
          ? [["inbox", Mail, t("Peti simulasi", "Simulated mail")]]
          : []),
      ]
    : [];
  if (!mentor || chosen)
    nav.push(
      ["home", LayoutDashboard, t("Ringkasan", "Overview")],
      ["journal", BookOpen, t("Jurnal", "Journal")],
    );
  const rows = data?.rows || [],
    series = [...(data?.series || [])].reverse();
  let sum = 0;
  const pts = [0, ...series.map((x) => (sum += Number(x.net)))],
    lo = Math.min(...pts),
    hi = Math.max(...pts),
    y = (v: number) => 180 - ((v - lo) / (hi - lo || 1)) * 158;
  const line = pts
    .map(
      (v, i) =>
        (i ? "L" : "M") + (i * 800) / (pts.length - 1 || 1) + "," + y(v),
    )
    .join(" ");
  const pager = (n: number) => (
    <footer>
      <button disabled={!page} onClick={() => P(page - 1)}>
        <ChevronLeft />
      </button>
      {page + 1}
      <button disabled={n <= 25} onClick={() => P(page + 1)}>
        <ChevronRight />
      </button>
    </footer>
  );
  const add = (rest = false) =>
    H({ side: rest ? "Rest" : "Buy", key: crypto.randomUUID(), day: me.today });
  const rest = modal?.side === "Rest";
  function save(e: any) {
    e.preventDefault();
    const x: any = form(e);
    run(async () => {
      if (modal.action)
        await api("decide", { ...x, id: modal.user.id, status: modal.action });
      else if (modal.remove) await api("remove", { key: modal.id });
      else
        await api("save", {
          symbol: "",
          ...x,
          key: modal.id || modal.key,
          side: rest ? "Rest" : x.side,
        });
      P(0);
      reload();
    });
  }
  const controls = !mentor && (
    <div className="actions">
      <button onClick={() => add(true)}>No Trade Day</button>
      <button className="primary" onClick={() => add()}>
        <Plus />
        {t("Rekod trade", "Add trade")}
      </button>
    </div>
  );
  const name = who.info.name;
  return (
    <div className="shell">
      <aside className={open ? "open" : ""}>
        <Brand />
        <small>{mentor ? "MENTOR" : t("PELAJAR", "STUDENT")}</small>
        {nav.map(([k, Icon, title]) => (
          <button
            key={k}
            className={tab === k ? "sel" : ""}
            onClick={() =>
              go(k, ["home", "journal"].includes(k) ? chosen : null)
            }
          >
            <Icon />
            {title}
          </button>
        ))}
        <div className="bottom">
          {demos}
          <button onClick={logout}>
            <LogOut />
            {t("Log keluar", "Sign out")}
          </button>
        </div>
      </aside>
      <main>
        <header>
          <button className="hamb" onClick={() => O(!open)}>
            {open ? <X /> : <Menu />}
          </button>
          <span>{nav.find((a) => a[0] === tab)?.[2]}</span>
          <div className="right">
            <CalendarDays />
            {me.today}
            {lang}
            <b className="avatar">{me.info.name[0]}</b>
          </div>
        </header>
        {alert}
        {(home || journal) && (
          <>
            <div className="row">
              <div>
                <small>
                  {mentor
                    ? t("PROFIL PELAJAR", "STUDENT PROFILE")
                    : who.info.broker + "  /  " + who.info.kind}
                </small>
                <h1>
                  {journal
                    ? t("Jurnal trade", "Trade journal")
                    : mentor
                      ? name
                      : t("Salam, ", "Welcome, ") + name.split(" ")[0]}
                </h1>
              </div>
              {controls}
            </div>
            {home && data?.rows && (
              <>
                <div className="metrics">
                  {[
                    [
                      Wallet,
                      t("Untung bersih", "Net P&L"),
                      signed(data.net),
                      who.info.currency,
                    ],
                    [
                      Target,
                      t("Kadar menang", "Win rate"),
                      data.total
                        ? ((100 * data.wins) / data.total).toFixed(1) + "%"
                        : "—",
                      data.wins + " W / " + data.losses + " L",
                    ],
                    [
                      TrendingUp,
                      t("Jumlah trade", "Total trades"),
                      data.total,
                      t("Rekod ditutup", "Closed entries"),
                    ],
                    [
                      Layers,
                      t("Jumlah lot", "Total lots"),
                      Number(data.volume.toFixed(4)),
                      t("Semua lapisan", "All layers"),
                    ],
                  ].map(([Icon, k, v, s]: any, i) => (
                    <section key={k}>
                      <div className="metric">
                        <Icon />
                        {k}
                      </div>
                      <strong
                        className={i ? "" : data.net < 0 ? "red" : "green"}
                      >
                        {v}
                      </strong>
                      <small>{s}</small>
                    </section>
                  ))}
                </div>
                <section className="chart">
                  <div className="row">
                    <div>
                      <h2>{t("Untung rugi terkumpul", "Cumulative P&L")}</h2>
                      <span>
                        {who.info.currency} ·{" "}
                        {t(
                          "Maksimum 90 hari dagangan terakhir",
                          "Up to 90 recent trading days",
                        )}
                      </span>
                    </div>
                    <div className="actions">
                      {[7, 30, 90, 0].map((x) => (
                        <button
                          key={x}
                          className={range === x ? "sel" : ""}
                          onClick={() => R(x)}
                        >
                          {x ? x + (english ? "D" : "H") : t("Semua", "All")}
                        </button>
                      ))}
                    </div>
                  </div>
                  {series.length ? (
                    <>
                      <div className="graph">
                        <div>
                          {[hi, (hi + lo) / 2, lo].map((v, i) => (
                            <small key={i}>{fmt(v)}</small>
                          ))}
                        </div>
                        <svg viewBox="0 0 800 200" preserveAspectRatio="none">
                          <defs>
                            <linearGradient id="red" x2="0" y2="1">
                              <stop stopColor="#f93341" stopOpacity=".55" />
                              <stop
                                offset="1"
                                stopColor="#a60e21"
                                stopOpacity=".02"
                              />
                            </linearGradient>
                          </defs>
                          <path d={line + " L800 200H0Z"} fill="url(#red)" />
                          <path
                            d={line}
                            fill="none"
                            stroke="#ff4851"
                            strokeWidth="3"
                            vectorEffect="non-scaling-stroke"
                          />
                        </svg>
                      </div>
                      <div className="row">
                        <span>{series[0].day}</span>
                        <span>{series.at(-1).day}</span>
                      </div>
                    </>
                  ) : (
                    <p>
                      {t(
                        "Belum ada trade dalam tempoh ini.",
                        "No trades in this period.",
                      )}
                    </p>
                  )}
                </section>
              </>
            )}
            <section>
              <div className="row">
                <h2>
                  {journal
                    ? t("Semua rekod", "All entries")
                    : t("Rekod terkini", "Recent entries")}
                </h2>
                {!journal ? (
                  <button onClick={() => go("journal", chosen)}>
                    {t("Lihat semua", "View all")}
                    <ArrowUpRight />
                  </button>
                ) : (
                  <button onClick={() => window.print()}>
                    <Download /> PDF
                  </button>
                )}
              </div>
              <div className="scroll">
                <table>
                  <thead>
                    <tr>
                      {[
                        t("Tarikh", "Date"),
                        t("Simbol", "Symbol"),
                        t("Jenis", "Type"),
                        "Lot × " + t("Lapisan", "Layers"),
                        "P&L · " + who.info.currency,
                        t("Nota", "Notes"),
                        "",
                      ].map((k) => (
                        <th key={k}>{k}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {rows.slice(0, journal ? 25 : 5).map((r: any) => (
                      <tr key={r.id}>
                        <td>{r.day}</td>
                        <td>
                          <b>{r.symbol || "—"}</b>
                        </td>
                        <td>{r.side}</td>
                        <td>{r.lot ? r.lot + " × " + r.layers : "—"}</td>
                        <td className={r.pnl < 0 ? "red" : "green"}>
                          {r.pnl == null ? "—" : signed(r.pnl)}
                        </td>
                        <td className="note">{r.note}</td>
                        <td>
                          {!mentor && (
                            <button onClick={() => H(r)}>Edit</button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {!rows.length && <p>{t("Tiada rekod.", "No entries.")}</p>}
              {journal && pager(rows.length)}
            </section>
          </>
        )}
        {members && (
          <>
            <div className="row">
              <h1>{t("Pemantauan pelajar", "Student monitoring")}</h1>
              <button onClick={reload}>{t("Muat semula", "Refresh")}</button>
            </div>
            <section>
              <form
                className="filters"
                onSubmit={(e) => {
                  e.preventDefault();
                  let { q, status, bucket }: any = form(e),
                    [min, max] = bucket.split("-");
                  P(0);
                  F({ q, status, min: min || undefined, max });
                }}
              >
                <input
                  name="q"
                  placeholder={t(
                    "Nama, e-mel, negeri, broker",
                    "Name, email, state, broker",
                  )}
                />
                <select name="status">
                  <option value="">{t("Semua status", "All statuses")}</option>
                  {Object.keys(states).map((k) => (
                    <option key={k} value={k}>
                      {states[k]}
                    </option>
                  ))}
                </select>
                <select name="bucket">
                  <option value="">{t("Semua trade", "All trades")}</option>
                  {["0-0", "1-7", "8-15", "16-35", "36"].map((x) => (
                    <option key={x} value={x}>
                      {x === "36" ? "36+" : x}
                    </option>
                  ))}
                </select>
                <button className="primary">{t("Tapis", "Filter")}</button>
              </form>
              {Array.isArray(data) &&
                data.slice(0, 25).map((u: any) => (
                  <article key={u.id}>
                    <div>
                      <h3>
                        {u.info.name} <em>{states[u.status]}</em>
                      </h3>
                      <span>
                        {u.email} · {u.info.state} · {u.info.broker}
                      </span>
                      <p>
                        {u.total} trade · {u.gap}{" "}
                        {t("hari tidak aktif", "days inactive")}
                      </p>
                    </div>
                    <div className="actions">
                      <button onClick={() => go("home", u)}>
                        {t("Lihat", "View")}
                      </button>
                      {u.status !== "verify" &&
                        (u.status === "active"
                          ? ["suspended"]
                          : u.status === "pending"
                            ? ["active", "rejected"]
                            : ["active"]
                        ).map((k) => (
                          <button
                            key={k}
                            className={k === "active" ? "primary" : ""}
                            onClick={() => H({ user: u, action: k })}
                          >
                            {k === "active"
                              ? t("Luluskan", "Approve")
                              : k === "rejected"
                                ? t("Tolak", "Reject")
                                : t("Gantung", "Suspend")}
                          </button>
                        ))}
                    </div>
                  </article>
                ))}
              {!data?.length && <p>{t("Tiada pelajar.", "No students.")}</p>}
              {pager(data?.length || 0)}
            </section>
          </>
        )}
        {tab === "inbox" && (
          <section>
            <h2>{t("Simulasi pemberitahuan", "Notification preview")}</h2>
            {data?.map((x: any) => (
              <article key={x.id}>
                <b>{x.event}</b>
                <span>{x.recipient}</span>
                {x.created.slice(0, 16)}
              </article>
            ))}
          </section>
        )}
        {tab === "rules" && data && (
          <section>
            <h2>{t("Peraturan tidak aktif", "Inactivity rules")}</h2>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const x = form(e);
                run(async () => {
                  await api("rules", {
                    ...x,
                    weekdays: !!x.weekdays,
                    rest: !!x.rest,
                  });
                  reload();
                  G(t("Disimpan", "Saved"));
                });
              }}
            >
              <div className="fields">
                {["reminder", "warning", "blockday"].map((k, i) => (
                  <div key={k}>
                    {field(
                      k,
                      [
                        t("Peringatan", "Reminder"),
                        t("Amaran", "Warning"),
                        t("Sekatan", "Block"),
                      ][i],
                      "number",
                      data[k],
                      { min: 1, max: 90 },
                    )}
                  </div>
                ))}
              </div>
              <label>
                <input
                  type="checkbox"
                  name="weekdays"
                  defaultChecked={data.weekdays}
                />
                {t("Isnin hingga Jumaat sahaja", "Monday to Friday only")}
              </label>
              <label>
                <input type="checkbox" name="rest" defaultChecked={data.rest} />
                {t("No Trade Day dikira aktif", "Count No Trade Day as active")}
              </label>
              <button className="primary" disabled={busy}>
                {t("Simpan", "Save")}
              </button>
              {msg}
            </form>
          </section>
        )}
      </main>
      {modal && (
        <div className="overlay">
          <section>
            <div className="row">
              <h2>
                {modal.action
                  ? states[modal.action] + " · " + modal.user.info.name
                  : modal.remove
                    ? t("Padam rekod?", "Remove entry?")
                    : rest
                      ? "No Trade Day"
                      : t("Rekod trade", "Trade entry")}
              </h2>
              <button
                onClick={() => {
                  H(null);
                  A("");
                }}
              >
                <X />
              </button>
            </div>
            <form onSubmit={save}>
              {rest && !me.restActive && (
                <p>
                  {t(
                    "Catatan ini tidak dikira sebagai aktiviti trade.",
                    "This note does not count as trading activity.",
                  )}
                </p>
              )}
              {modal.action ? (
                <>
                  {modal.user.email}
                  <p>
                    {modal.user.info.source} · {modal.user.info.phone} ·{" "}
                    {modal.user.info.referral}
                  </p>
                  {modal.action !== "active" &&
                    field("reason", t("Sebab", "Reason"))}
                </>
              ) : (
                !modal.remove && (
                  <>
                    <div className="fields">
                      {field("day", t("Tarikh", "Date"), "date", modal.day, {
                        max: me.today,
                      })}
                      {!rest && (
                        <>
                          {field(
                            "symbol",
                            t("Simbol", "Symbol"),
                            "text",
                            modal.symbol,
                            { maxLength: 20 },
                          )}
                          {pick(
                            "side",
                            t("Jenis", "Type"),
                            ["Buy", "Sell"],
                            modal.side,
                          )}
                          {field(
                            "lot",
                            t("Lot setiap lapisan", "Lot per layer"),
                            "number",
                            modal.lot || 0.01,
                            { min: 0.0001, step: 0.0001 },
                          )}
                          {field(
                            "layers",
                            t("Bilangan lapisan", "Layers"),
                            "number",
                            modal.layers || 1,
                            { min: 1, max: 10000 },
                          )}
                          {field(
                            "pnl",
                            "Net P&L (" + me.info.currency + ")",
                            "number",
                            modal.pnl,
                            { step: 0.01 },
                          )}
                        </>
                      )}
                    </div>
                    {field(
                      "note",
                      rest ? t("Sebab", "Reason") : t("Nota", "Notes"),
                      "text",
                      modal.note,
                      { required: rest, maxLength: 500 },
                    )}
                  </>
                )
              )}
              {alert}
              <footer>
                {modal.id && !modal.remove && (
                  <button
                    type="button"
                    onClick={() => H({ ...modal, remove: true })}
                  >
                    {t("Padam", "Remove")}
                  </button>
                )}
                <button className="primary" disabled={busy}>
                  {t("Sahkan", "Confirm")}
                </button>
              </footer>
            </form>
          </section>
        </div>
      )}
    </div>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
