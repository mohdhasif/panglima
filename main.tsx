import React, { useState as S, useEffect as E } from "react";
import { createRoot } from "react-dom/client";
import {
  LayoutDashboard,
  BookOpen,
  Users,
  Trophy, SlidersHorizontal,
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
import { mayDiscard, useBack } from "./back";
import { brokers, currencies, sources } from "./options";
import "./style.css";
import Contest from "./Contest";
import Library from "./Library";
import { LibraryBig } from "lucide-react";
import "./trade-summary.css";
import "./notices.css";
import Terminal from "./Terminal";
import { PushControl, inactiveText, clearPush } from "./notices";
import { PasswordForm, PrivacyNotice } from "./account";
import "./terminal.css";
import { previewApi } from "./preview";
const preview =
  import.meta.env.MODE === "preview" ||
  (import.meta.env.DEV &&
    !import.meta.env.VITE_SUPABASE_URL &&
    import.meta.env.VITE_LOCAL_DB !== "true");
const cloud = preview && location.protocol === "https:";
const env = import.meta.env,
  demo = preview || (env.DEV && !env.VITE_SUPABASE_URL);
// Supabase is loaded only when a real backend is configured, so the demo
// bundle does not download it.
const db =
  demo || !env.VITE_SUPABASE_URL
    ? null
    : (await import("@supabase/supabase-js")).createClient(
        env.VITE_SUPABASE_URL,
        env.VITE_SUPABASE_PUBLISHABLE_KEY,
      );
const student = "11111111-1111-4111-8111-111111111111",
  admin = "22222222-2222-4222-8222-222222222222";
const fmt = (n: number) =>
    Number(n).toLocaleString("en-US", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }),
  signed = (n: number) => (n > 0 ? "+" : "") + fmt(n);
const form = (e: any) => Object.fromEntries(new FormData(e.currentTarget));
const loadError = "Unable to load data. Refresh to retry.";

const states: any = {
  verify: "Verify email",
  pending: "Awaiting approval",
  active: "Active",
  rejected: "Rejected",
  suspended: "Suspended",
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
        PANGLIMA<small>TRADING JOURNAL</small>
      </div>
    </div>
  );
}
function TradeSummary({ values, currency }: any) {
  const { capital, balance, lot, layers } = values;
  const ready =
    Number(capital) > 0 &&
    balance != null &&
    balance !== "" &&
    Number(balance) >= 0;
  const start = Math.round(Number(capital) * 100);
  const diff = Math.round(Number(balance) * 100) - start;
  const signed = (n: number) => (n > 0 ? "+" : "") + n.toFixed(2);
  const total =
    Number(lot) > 0 && Number.isInteger(+layers) && +layers > 0
      ? (+lot * +layers).toLocaleString("en-US", {
          minimumFractionDigits: 2,
          maximumFractionDigits: 4,
        })
      : "—";
  return (
    <div className="trade-summary" aria-live="polite">
      <span>
        Total Lot<strong>{total}</strong>
      </span>
      <span>
        Net P&L ({currency})<strong>{ready ? signed(diff / 100) : "—"}</strong>
      </span>
      <span>
        Growth
        <strong>{ready ? signed((diff * 100) / start) + "%" : "—"}</strong>
      </span>
      <span>
        Result
        <strong
          style={{
            color:
              ready && diff ? (diff > 0 ? "#21dda3" : "#ff6b77") : undefined,
          }}
        >
          {ready ? (diff > 0 ? "Win" : diff < 0 ? "Loss" : "Breakeven") : "—"}
        </strong>
      </span>
    </div>
  );
}
function App() {
  const [tradeInput, setTradeInput] = S<any>(null);
  const openModal = (record: any) => {
    setTradeInput(null);
    H(record);
  };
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
    [msg, G] = S(""),
    [noticeClosed, setNoticeClosed] = S(false);
  // The user the auth events last reported, to tell a new login from a repeat.
  const signedIn = React.useRef("");
  // Profile for the current user and reload counter; reused across tab changes.
  const meCache = React.useRef<{ key: string; m: any } | null>(null);
  // What the loaded data belongs to, and when an active account last loaded.
  const shown = React.useRef("");
  const loadedAt = React.useRef(0);
  const mentor = me?.mentor,
    who = chosen || me;
  // True while a form holds input that has not been submitted.
  const typed = React.useRef(false);
  E(() => {
    typed.current = false;
  }, [modal]);
  const closeModal = () => {
    H(null);
    A("");
  };
  useBack(!id && !["home", "reset"].includes(tab), () => go("home"), () => typed.current);
  useBack(
    !!id && !!mentor && tab !== "members" && (tab !== "home" || !!chosen),
    () => go("members"),
    () => typed.current,
  );
  useBack(open, () => O(false));
  useBack(!!modal, closeModal, () => typed.current);
  function go(k: string, c: any = null) {
    typed.current = false;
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
    signedIn.current = k;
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
        /invalid login credentials/i.test(e.message)
          ? "Wrong email or password."
          : /email not confirmed/i.test(e.message)
            ? "Confirm your email first. Use Resend email if you did not receive it."
            : /unique|already|duplicate|saving new user/i.test(e.message)
          ? "Check your username or try signing in."
          : e.message?.includes("No Trade")
            ? "A conflicting entry exists for this date."
            : "Request failed. Check details or connection and retry.",
      );
    } finally {
      B(false);
    }
  }
  async function api(op: string, p: any = {}) {
    const deviceOp = ["subscribe","unsubscribe","status","test"].includes(op);
    if (deviceOp && db) {
      const {data,error}=await db.rpc("pang_push_device",{action:op,device:p});
      if(error) throw error;
      return data;
    }
    if (cloud) {
      const r = await fetch(deviceOp ? "/api/push" : "/api/journal", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ op, id, p }),
        cache: "no-store",
      });
      const data = await r.json();
      if (!r.ok) throw Error(data.error);
      return data;
    }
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
          signedIn.current = s?.user.id || "";
          I("");
          T("reset");
          return;
        }
        // Supabase repeats SIGNED_IN whenever the tab regains focus. Resetting
        // then would discard a half-typed trade.
        const next = s?.user.id || "";
        if (next !== signedIn.current) session(next);
      });
      return () => sub.data.subscription.unsubscribe();
    }
  }, []);
  E(() => {
    if (!id) return;
    let live = true;
    const view = JSON.stringify([id, tab, page, filter, chosen?.id]);
    const loaded = () => {
      shown.current = view;
      loadedAt.current = Date.now();
      A((x) => (x === loadError ? "" : x));
    };
    (async () => {
      const key = id + ":" + rev;
      const known = meCache.current?.key === key ? meCache.current.m : null;
      const journal = () =>
        api("journal", { id: chosen?.id, page: 0, full: true });
      // A returning student's journal is requested together with the profile.
      const early =
        !known && tab === "home" && (chosen || localStorage.getItem("pl-home") === id)
          ? journal().catch(() => null)
          : null;
      const m = known ?? (await api("me"));
      meCache.current = { key, m };
      if (!live) return;
      M(m);
      if (m.status !== "active") {
        // Keep checking on every return to the tab until access is granted.
        loaded();
        loadedAt.current = 0;
        return;
      }
      if (m.mentor && tab === "home" && !chosen) {
        go("members");
        return;
      }
      if (tab === "home") {
        const feed = (await early) ?? (await journal());
        if (!live) return;
        D(feed);
        if (!m.mentor) localStorage.setItem("pl-home", id);
        loaded();
      } else {
        if (["contest", "library", "password"].includes(tab)) return loaded();
        const res = await api(tab, { ...filter, page });
        if (!live) return;
        D(res);
        loaded();
      }
    })().catch(() => {
      if (live) {
        // A failed refresh keeps the data on screen; only a new view is emptied.
        if (shown.current !== view) D(null);
        loadedAt.current = 0;
        A(loadError);
      }
    });
    return () => {
      live = false;
    };
  }, [id, tab, page, rev, filter, range, chosen]);
  E(() => {
    if ((!cloud && !db) || !id) return;
    const update = () => {
      if (!document.hidden && Date.now() - loadedAt.current > 60000)
        V((v) => v + 1);
    };
    document.addEventListener("visibilitychange", update);
    return () => document.removeEventListener("visibilitychange", update);
  }, [id]);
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
  const pick = (
    name: string,
    label: string,
    items: (string | [string, string])[],
    def?: string,
  ) => (
    <label>
      {label}
      <select name={name} defaultValue={def}>
        {items.map((o) => {
          const [value, text] = typeof o === "string" ? [o, o] : o;
          return (
            <option key={value} value={value}>
              {text}
            </option>
          );
        })}
      </select>
    </label>
  );
  const demos = demo && (
    <div className="demo">
      <b>DEMO</b>
      {preview && <small>{"Use fictional details only."}</small>}
      <button onClick={() => session(student)}>{"Student"}</button>
      <button onClick={() => session(admin)}>Admin</button>
      <button
        onClick={() => {
          session("");
          go("signup");
        }}
      >
        {"Sign up"}
      </button>
    </div>
  );
  const logout = async (everywhere: any = false) => {
    if (db) {
      // A slow connection must not hold up signing out.
      await Promise.race([clearPush(api), new Promise((r) => setTimeout(r, 3000))]);
      if (everywhere === true) await db.auth.signOut();
      // "local" always removes this device's session, even without a connection.
      await db.auth.signOut({ scope: "local" });
    }
    session("");
  };
  // Signing in again proves the current password; the session stays the same.
  const changePassword = async (current: string, next: string) => {
    const check = await db!.auth.signInWithPassword({
      email: me.email,
      password: current,
    });
    if (check.error) throw check.error;
    const { error } = await db!.auth.updateUser({ password: next });
    if (error) throw error;
  };
  const alert = err && <p role="alert">{err}</p>;
  const signup = tab === "signup";
  async function auth(e: any) {
    e.preventDefault();
    const x: any = form(e);
    run(async () => {
      const { email, password, confirm, ...info } = x;
      if (password !== confirm && (signup || tab === "reset")) {
        A("Passwords do not match.");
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
              ? await db!.auth.resend({
                  type: "signup",
                  email,
                  options: { emailRedirectTo: url },
                })
              : await db!.auth.signInWithPassword({ email, password });
      if (error) throw error;
      if (tab === "reset") await logout(true);
      if (tab !== "home") {
        go("home");
        G(
          tab === "reset"
            ? "Password updated."
            : "If eligible, check your inbox and spam for the next step.",
        );
      }
    });
  }
  if (!demo && !db)
    return <p>Production access requires a Panglima database.</p>;
  if (!id)
    return (
      <div className="auth">
        <div className="top">
          <Brand />
        </div>
        <section>
          <h1>
            {signup
              ? "Student registration"
              : tab === "forgot" || tab === "reset"
                ? "Reset password"
                : tab === "resend"
                  ? "Resend confirmation"
                  : "Sign in"}
          </h1>
          {demos}
          {demo && (
            <p>
              {
                "Use fictional information only. Online demo data is stored for up to seven days. No email will be sent."
              }
            </p>
          )}
          {msg && <p>{msg}</p>}
          {(!demo || signup) && (
            <form
              key={tab}
              onSubmit={auth}
              onInput={() => {
                typed.current = true;
              }}
            >
              <div className="fields">
                {signup && (
                  <>
                    {field("name", "Full name", "text", "", {
                      minLength: 2,
                      maxLength: 80,
                    })}
                    {field("username", "Username", "text", "", {
                      pattern: "[A-Za-z0-9_]{3,30}",
                    })}
                    {field("phone", "Phone", "tel", "", {
                      pattern: "[+]?[0-9]{8,15}",
                    })}
                    {pick(
                      "state",
                      "State",
                      "Johor|Kedah|Kelantan|Melaka|Negeri Sembilan|Pahang|Perak|Perlis|Pulau Pinang|Sabah|Sarawak|Selangor|Terengganu|Kuala Lumpur|Labuan|Putrajaya".split(
                        "|",
                      ),
                    )}
                    {pick("broker", "Broker", brokers)}
                    {pick("currency", "Currency", currencies)}
                    {pick("source", "Source", sources)}
                    {field("referral", "Referral (optional)", "text", "", {
                      required: false,
                    })}
                  </>
                )}
                {tab !== "reset" && field("email", "Email", "email")}
                {!demo &&
                  !["resend", "forgot"].includes(tab) &&
                  field("password", "Password", "password", "", {
                    minLength: 8,
                  })}
                {!demo &&
                  (signup || tab === "reset") &&
                  field("confirm", "Confirm password", "password")}
              </div>
              {signup && (
                <label>
                  <input type="checkbox" required />
                  {demo
                    ? "I agree that my mentor can review my profile and journal."
                    : "I have read the privacy notice and agree that my mentor can review my profile and journal."}
                </label>
              )}
              <button className="primary" disabled={busy}>
                {signup
                  ? "Submit application"
                  : tab === "home"
                    ? "Sign in"
                    : "Continue"}
              </button>
            </form>
          )}
          {alert}
          {!demo && (signup || tab === "home") && <PrivacyNotice />}
          <footer>
            <button
              onClick={() =>
                // Leaving a password reset also ends its temporary login.
                tab === "reset"
                  ? logout()
                  : go(signup || tab !== "home" ? "home" : "signup")
              }
            >
              {tab === "home" ? "Register" : "Back"}
            </button>
            {!demo && tab === "home" && (
              <>
                <button onClick={() => go("forgot")}>
                  {"Forgot password"}
                </button>
                <button onClick={() => go("resend")}>{"Resend email"}</button>
              </>
            )}
          </footer>
        </section>
      </div>
    );
  if (!me || (tab === "home" && me.status === "active" && !data))
    return (
      <div className="auth">
        <Brand />
        {alert || <p>{"Loading journal…"}</p>}
        {err && (
          <button
            onClick={() => {
              A("");
              reload();
            }}
          >
            Retry
          </button>
        )}
        {demos}
        <button onClick={logout}>{"Exit"}</button>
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
              ? "Application received. Verify your email for mentor review."
              : me.status === "pending"
                ? "Your mentor will review the application."
                : me.reason + " · " + "Contact your mentor for review."}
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
              {"Simulate email verification"}
            </button>
          )}
          {alert}
          <footer>
            <button onClick={reload}>{"Refresh"}</button>
            <button onClick={logout}>{"Exit"}</button>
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
        ["members", Users, "Students"],
        ["contest", Trophy, "Contest"],
        ["library", LibraryBig, "Library"],
        ["rules", SlidersHorizontal, "Rules"],
        demo
          ? ["inbox", Mail, "Simulated mail"]
          : ["password", ShieldCheck, "Security"],
      ]
    : [];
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
    openModal({
      side: rest ? "Rest" : "Buy",
      key: crypto.randomUUID(),
      day: me.today,
    });
  const rest = modal?.side === "Rest";
  function save(e: any) {
    e.preventDefault();
    const x: any = form(e);
    if (Number(x.withdrawal) > Number(x.balance)) {
      A("Withdrawal cannot be more than Balance.");
      return;
    }
    run(async () => {
      if (modal.action)
        await api("decide", { ...x, id: modal.user.id, status: modal.action });
      else if (modal.remove) await api("remove", { key: modal.id });
      else
        await api("save", {
          symbol: "",
          ...x,
          ...(modal.id ? { entry: modal.entry, exit: modal.exit } : {}),
          key: modal.id || modal.key,
          side: rest ? "Rest" : x.side,
        });
      P(0);
      reload();
    });
  }
  // Admin popup: students suspended for inactivity that this browser has not
  // seen yet. The newest timestamp is remembered in localStorage.
  const inactiveSeen = localStorage.getItem("pl-inactive-seen") || "";
  const newInactive = mentor
    ? (me.inactive || []).filter((x: any) => x.ts > inactiveSeen)
    : [];
  const showInactive = newInactive.length > 0 && !noticeClosed;
  function closeInactive() {
    const newest = (me.inactive || []).reduce(
      (t: string, x: any) => (x.ts > t ? x.ts : t),
      inactiveSeen,
    );
    if (newest) localStorage.setItem("pl-inactive-seen", newest);
    setNoticeClosed(true);
  }
  return (
    <>
      {!mentor && inactiveText(me) && (
        <div className="notice" role="status">
          {inactiveText(me)}
        </div>
      )}
      {showInactive && (
        <div className="popup-backdrop">
          <section className="popup" role="dialog" aria-modal="true" aria-labelledby="inactive-title">
            <h2 id="inactive-title">{"Suspended for inactivity"}</h2>
            <p>{`These students had no trade for ${me.blockday} days and were blocked:`}</p>
            <ul>
              {newInactive.map((x: any) => (
                <li key={x.id}>
                  {x.name} · {x.email}
                </li>
              ))}
            </ul>
            <button className="primary" onClick={closeInactive}>
              {"Close"}
            </button>
          </section>
        </div>
      )}
      {tab === "home" && (!mentor || chosen) ? (
        <Terminal
          key={who.id}
          cloud={cloud}
          live={!!db}
          changePassword={changePassword}
          user={who}
          today={me.today}
          rows={data?.rows || []}
          demo={demos}
          admin={mentor}
          back={() => go("members")}
          edit={openModal}
          add={add}
          logout={logout}
          error={alert}
          api={api}
          reload={reload}
        />
      ) : (
        <div className="shell">
          <aside className={open ? "open" : ""}>
            <Brand />
            <small>{mentor ? "MENTOR" : "STUDENT"}</small>
            {mentor && <PushControl api={api} cloud={cloud} />}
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
                {"Sign out"}
              </button>
            </div>
          </aside>
          <main
            onInput={(e) => {
              if ((e.target as HTMLInputElement).form) typed.current = true;
            }}
            onSubmit={() => {
              typed.current = false;
            }}
          >
            <header>
              <button className="hamb" onClick={() => O(!open)}>
                {open ? <X /> : <Menu />}
              </button>
              <span>{nav.find((a) => a[0] === tab)?.[2]}</span>
              <div className="right">
                <CalendarDays />
                {me.today}

                <b className="avatar">{me.info.name[0]}</b>
              </div>
            </header>
            {alert}
            {tab==="contest" && <Contest api={api} manager demo={demo}/>}
            {tab === "password" && (
              <section>
                <h2>{"Change password"}</h2>
                <PasswordForm change={changePassword} />
                <PrivacyNotice />
              </section>
            )}
            {tab==="library" && <Library api={api} manager demo={demo}/>}
            {members && (
              <>
                <div className="row">
                  <h1>{"Student monitoring"}</h1>
                  <button onClick={reload}>{"Refresh"}</button>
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
                      placeholder={"Name, email, state, broker"}
                    />
                    <select name="status">
                      <option value="">{"All statuses"}</option>
                      {Object.keys(states).map((k) => (
                        <option key={k} value={k}>
                          {states[k]}
                        </option>
                      ))}
                    </select>
                    <select name="bucket">
                      <option value="">{"All trades"}</option>
                      {["0-0", "1-7", "8-15", "16-35", "36"].map((x) => (
                        <option key={x} value={x}>
                          {x === "36" ? "36+" : x}
                        </option>
                      ))}
                    </select>
                    <button className="primary">{"Filter"}</button>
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
                            {u.total} trade · {u.gap} {"days inactive"}
                          </p>
                        </div>
                        <div className="actions">
                          <button onClick={() => go("home", u)}>
                            {"View"}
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
                                  ? "Approve"
                                  : k === "rejected"
                                    ? "Reject"
                                    : "Suspend"}
                              </button>
                            ))}
                        </div>
                      </article>
                    ))}
                  {!data?.length && <p>{"No students."}</p>}
                  {pager(data?.length || 0)}
                </section>
              </>
            )}
            {tab === "inbox" && (
              <section>
                <h2>{"Notification preview"}</h2>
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
                <h2>{"Inactivity rules"}</h2>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const x: any = form(e);
                    if (+x.reminder >= +x.warning || +x.warning >= +x.blockday) {
                      G("");
                      A("Reminder must be lower than Warning, and Warning lower than Block.");
                      return;
                    }
                    run(async () => {
                      await api("rules", {
                        ...x,
                        weekdays: !!x.weekdays,
                        rest: !!x.rest,
                      });
                      reload();
                      G("Saved");
                    });
                  }}
                >
                  <div className="fields">
                    {["reminder", "warning", "blockday"].map((k, i) => (
                      <div key={k}>
                        {field(
                          k,
                          ["Reminder", "Warning", "Block"][i],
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
                    {"Monday to Friday only"}
                  </label>
                  <label>
                    <input
                      type="checkbox"
                      name="rest"
                      defaultChecked={data.rest}
                    />
                    {"Count No Trade Day as active"}
                  </label>
                  <button className="primary" disabled={busy}>
                    {"Save"}
                  </button>
                  {msg}
                </form>
              </section>
            )}
          </main>
        </div>
      )}
      {modal && (
        <div className="overlay">
          <section>
            <div className="row">
              <h2>
                {modal.action
                  ? states[modal.action] + " · " + modal.user.info.name
                  : modal.remove
                    ? "Remove entry?"
                    : rest
                      ? "No Trade Day"
                      : "Trade entry"}
              </h2>
              <button
                aria-label="Close"
                onClick={() => mayDiscard(typed.current) && closeModal()}
              >
                <X />
              </button>
            </div>
            <form
              onSubmit={save}
              onInput={(e) => {
                typed.current = true;
                if (!rest && !modal.action && !modal.remove)
                  setTradeInput(form(e));
              }}
            >
              {rest && !me.restActive && (
                <p>{"This note does not count as trading activity."}</p>
              )}
              {modal.action ? (
                <>
                  {modal.user.email}
                  <p>
                    {modal.user.info.source} · {modal.user.info.phone} ·{" "}
                    {modal.user.info.referral}
                  </p>
                  {modal.action !== "active" && field("reason", "Reason")}
                </>
              ) : (
                !modal.remove && (
                  <>
                    <div className="fields">
                      {field("day", "Date", "date", modal.day, {
                        max: me.today,
                      })}
                      {!rest && (
                        <>
                          {field("symbol", "Symbol", "text", modal.symbol, {
                            maxLength: 20,
                          })}
                          {pick("side", "Type", ["Buy", "Sell"], modal.side)}
                          {field("time", "Time", "time", modal.time || "12:00")}
                          {field(
                            "capital",
                            "Capital (" + me.info.currency + ")",
                            "number",
                            modal.capital,
                            { min: 0.01, max: 999999999999.99, step: 0.01 },
                          )}
                          {field(
                            "balance",
                            "Balance (" + me.info.currency + ")",
                            "number",
                            modal.balance,
                            { min: 0, max: 999999999999.99, step: 0.01 },
                          )}
                          {field(
                            "rr",
                            "Risk/reward ratio (optional)",
                            "number",
                            modal.rr,
                            { min: 0, step: "any", required: false },
                          )}
                          {field(
                            "lot",
                            "Lot Size (per layer)",
                            "number",
                            modal.lot || 0.01,
                            { min: 0.0001, max: 99999999.9999, step: 0.0001 },
                          )}
                          {field(
                            "layers",
                            "Layers",
                            "number",
                            modal.layers || 1,
                            { min: 1, max: 10000 },
                          )}
                          {field(
                            "withdrawal",
                            "Withdrawal (" + me.info.currency + ", optional)",
                            "number",
                            modal.withdrawal || "",
                            {
                              min: 0,
                              max: 999999999999.99,
                              step: 0.01,
                              required: false,
                            },
                          )}
                        </>
                      )}
                    </div>
                    {!rest && (
                      <TradeSummary
                        values={
                          tradeInput ?? { lot: 0.01, layers: 1, ...modal }
                        }
                        currency={me.info.currency}
                      />
                    )}
                    {field(
                      "note",
                      rest ? "Reason" : "Notes",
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
                    {"Remove"}
                  </button>
                )}
                <button className="primary" disabled={busy}>
                  {"Confirm"}
                </button>
              </footer>
            </form>
          </section>
        </div>
      )}
    </>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
