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
import { setLang, t } from "./i18n";
import { NewVersion, Working, WorkingNote } from "./progress";
import { brokers, currencies, sources } from "./options";
import "./style.css";
import Contest from "./Contest";
import Library from "./Library";
import { LibraryBig } from "lucide-react";
import "./trade-summary.css";
import "./notices.css";
import Terminal from "./Terminal";
import { PushControl, inactiveText, clearPush, eventLabel } from "./notices";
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
const otherAccount =
  "This browser is now signed in to another account. Check the name before you continue.";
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
      <i />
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
        {t("Total Lot")}<strong>{total}</strong>
      </span>
      <span>
        {t("Net P&L")} ({currency})<strong>{ready ? signed(diff / 100) : "—"}</strong>
      </span>
      <span>
        {t("Growth")}
        <strong>{ready ? signed((diff * 100) / start) + "%" : "—"}</strong>
      </span>
      <span>
        {t("Result")}
        <strong
          style={{
            color:
              ready && diff ? (diff > 0 ? "#21dda3" : "#ff6b77") : undefined,
          }}
        >
          {ready ? (diff > 0 ? t("Win") : diff < 0 ? t("Loss") : t("Breakeven")) : "—"}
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
  // The account decides the language. Before signing in, the last one used on
  // this device applies; English is the default.
  const lang = me
    ? me.info.language === "ms" ? "ms" : "en"
    : localStorage.getItem("pl-lang") === "ms" ? "ms" : "en";
  setLang(lang);
  E(() => {
    document.documentElement.lang = lang;
    if (me) localStorage.setItem("pl-lang", lang);
  }, [lang, !me]);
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
  // A mentor steps back from a student to the list, then to the dashboard.
  useBack(
    !!id && !!mentor && tab !== "overall" && (tab !== "home" || !!chosen),
    () => go("overall"),
    () => typed.current,
  );
  useBack(!!id && !!mentor && !!chosen, () => go("members"));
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
        e.message === otherAccount
          ? otherAccount
          : /invalid login credentials/i.test(e.message)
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
  // Another tab can sign in to a different account, and this tab may miss it.
  // Show that account instead of mixing its access with the old screen.
  async function sameAccount() {
    if (!db || !signedIn.current) return true;
    const { data } = await db.auth.getSession();
    const now = data.session?.user.id;
    if (!now || now === signedIn.current) return true;
    session(now);
    return false;
  }
  async function api(op: string, p: any = {}) {
    if (!(await sameAccount())) throw Error(otherAccount);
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
        go("overall");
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
    })().catch((e) => {
      if (live && e?.message !== otherAccount) {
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
    const update = async () => {
      if (document.hidden) return;
      if ((await sameAccount()) && Date.now() - loadedAt.current > 60000)
        V((v) => v + 1);
    };
    document.addEventListener("visibilitychange", update);
    return () => document.removeEventListener("visibilitychange", update);
  }, [id]);
  function reload() {
    H(null);
    V((x) => x + 1);
  }
  async function changeLanguage(language: string) {
    await api("language", { language });
    const m = { ...me, info: { ...me.info, language } };
    if (meCache.current) meCache.current.m = m;
    M(m);
  }
  const field = (
    name: string,
    label: string,
    type = "text",
    val: any = "",
    props: any = {},
  ) => (
    <label>
      {t(label)}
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
      {t(label)}
      <select name={name} defaultValue={def}>
        {items.map((o) => {
          const [value, text] = typeof o === "string" ? [o, o] : o;
          return (
            <option key={value} value={value}>
              {t(text)}
            </option>
          );
        })}
      </select>
    </label>
  );
  const demos = demo && (
    <div className="demo">
      <b>{t("DEMO")}</b>
      {preview && <small>{t("Use fictional details only.")}</small>}
      <button onClick={() => session(student)}>{t("Student")}</button>
      <button onClick={() => session(admin)}>{t("Admin")}</button>
      <button
        onClick={() => {
          session("");
          go("signup");
        }}
      >
        {t("Sign up")}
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
  const alert = err && <p role="alert">{t(err)}</p>;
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
            : signup
              ? "Submitted. If eligible, check your inbox and spam for the next step."
              : "If eligible, check your inbox and spam for the next step.",
        );
      }
    });
  }
  if (!demo && !db)
    return <p>{t("Production access requires a Panglima database.")}</p>;
  if (!id)
    return (
      <div className="auth">
        <div className="top">
          <Brand />
        </div>
        <section>
          <h1>
            {signup
              ? t("Student registration")
              : tab === "forgot" || tab === "reset"
                ? t("Reset password")
                : tab === "resend"
                  ? t("Resend confirmation")
                  : t("Sign in")}
          </h1>
          {demos}
          {demo && (
            <p>
              {
                t("Use fictional information only. Online demo data is stored for up to seven days. No email will be sent.")
              }
            </p>
          )}
          {msg && (
            <p className="working done" role="status">
              {t(msg)}
            </p>
          )}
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
                    ? t("I agree that my mentor can review my profile and journal.")
                    : t("I have read the privacy notice and agree that my mentor can review my profile and journal.")}
                </label>
              )}
              <button className="primary" disabled={busy}>
                <Working
                  on={busy}
                  text={
                    signup
                      ? "Submitting…"
                      : tab === "home"
                        ? "Signing in…"
                        : "Processing…"
                  }
                >
                  {signup
                    ? t("Submit application")
                    : tab === "home"
                      ? t("Sign in")
                      : t("Continue")}
                </Working>
              </button>
              {signup && (
                <WorkingNote
                  on={busy}
                  text="Sending your application. This can take about 10 seconds."
                />
              )}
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
              {tab === "home" ? t("Register") : t("Back")}
            </button>
            {!demo && tab === "home" && (
              <>
                <button onClick={() => go("forgot")}>
                  {t("Forgot password")}
                </button>
                <button onClick={() => go("resend")}>{t("Resend email")}</button>
              </>
            )}
          </footer>
        </section>
      </div>
    );
  if (!me || (["home", "overall"].includes(tab) && me.status === "active" && !data))
    return (
      <div className="auth">
        <Brand />
        {alert || (
          <p className="working">
            <Working on text="Loading journal…" />
          </p>
        )}
        {err && (
          <button
            onClick={() => {
              A("");
              reload();
            }}
          >
            {t("Retry")}
          </button>
        )}
        {demos}
        <button onClick={logout}>{t("Exit")}</button>
      </div>
    );
  if (me.status !== "active")
    return (
      <div className="auth">
        <Brand />
        <section>
          <ShieldCheck />
          <h1>{t(states[me.status])}</h1>
          <p>
            {me.info.name} · {me.email}
          </p>
          <p>
            {me.status === "verify"
              ? t("Application received. Verify your email for mentor review.")
              : me.status === "pending"
                ? t("Your mentor will review the application.")
                : t(me.reason) + " · " + t("Contact your mentor for review.")}
          </p>
          {demo && me.status === "verify" && (
            <button
              className="primary"
              disabled={busy}
              onClick={() =>
                run(async () => {
                  await api("verify");
                  reload();
                })
              }
            >
              <Working on={busy} text="Processing…">
                {t("Simulate email verification")}
              </Working>
            </button>
          )}
          {alert}
          <footer>
            <button onClick={reload}>{t("Refresh")}</button>
            <button onClick={logout}>{t("Exit")}</button>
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
        ["overall", LayoutDashboard, "Dashboard"],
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
            <h2 id="inactive-title">{t("Suspended for inactivity")}</h2>
            <p>{t("These students had no trade for {n} days and were blocked:", { n: me.blockday })}</p>
            <ul>
              {newInactive.map((x: any) => (
                <li key={x.id}>
                  {x.name} · {x.email}
                </li>
              ))}
            </ul>
            <button className="primary" onClick={closeInactive}>
              {t("Close")}
            </button>
          </section>
        </div>
      )}
      {tab === "overall" || (tab === "home" && (!mentor || chosen)) ? (
        <Terminal
          key={who.id}
          students={tab === "overall" ? data?.members || [] : null}
          links={nav.slice(1).map(([k, Icon, title]) => ({ k, Icon, title, open: () => go(k) }))}
          language={chosen ? "" : lang}
          changeLanguage={changeLanguage}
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
            <small>{mentor ? t("MENTOR") : t("STUDENT")}</small>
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
                {t(title)}
              </button>
            ))}
            <div className="bottom">
              {demos}
              <button onClick={logout}>
                <LogOut />
                {t("Sign out")}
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
              <span>{nav.find((a) => a[0] === tab)?.[2] && t(nav.find((a) => a[0] === tab)[2])}</span>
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
                <h2>{t("Change password")}</h2>
                <PasswordForm change={changePassword} />
                <PrivacyNotice />
              </section>
            )}
            {tab==="library" && <Library api={api} manager demo={demo}/>}
            {members && (
              <>
                <div className="row">
                  <h1>{t("Student monitoring")}</h1>
                  <button onClick={reload}>{t("Refresh")}</button>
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
                      placeholder={t("Name, email, state, broker")}
                    />
                    <select name="status">
                      <option value="">{t("All statuses")}</option>
                      {Object.keys(states).map((k) => (
                        <option key={k} value={k}>
                          {t(states[k])}
                        </option>
                      ))}
                    </select>
                    <select name="bucket">
                      <option value="">{t("All trades")}</option>
                      {["0-0", "1-7", "8-15", "16-35", "36"].map((x) => (
                        <option key={x} value={x}>
                          {x === "36" ? "36+" : x}
                        </option>
                      ))}
                    </select>
                    <button className="primary">{t("Filter")}</button>
                  </form>
                  {Array.isArray(data) &&
                    data.slice(0, 25).map((u: any) => (
                      <article key={u.id}>
                        <div>
                          <h3>
                            {u.info.name} <em>{t(states[u.status])}</em>
                          </h3>
                          <span>
                            {u.email} · {u.info.state} · {u.info.broker}
                          </span>
                          <p>
                            {t(u.total === 1 ? "{n} trade" : "{n} trades", { n: u.total })} ·{" "}
                            {t(u.gap === 1 ? "{n} day inactive" : "{n} days inactive", { n: u.gap })}
                          </p>
                        </div>
                        <div className="actions">
                          <button onClick={() => go("home", u)}>
                            {t("View")}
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
                                  ? t("Approve")
                                  : k === "rejected"
                                    ? t("Reject")
                                    : t("Suspend")}
                              </button>
                            ))}
                        </div>
                      </article>
                    ))}
                  {!data && !err ? (
                    <p className="working">
                      <Working on text="Loading…" />
                    </p>
                  ) : (
                    !data?.length && <p>{t("No students.")}</p>
                  )}
                  {pager(data?.length || 0)}
                </section>
              </>
            )}
            {tab === "inbox" && (
              <section>
                <h2>{t("Notification preview")}</h2>
                {data?.map((x: any) => (
                  <article key={x.id}>
                    <b>{t(eventLabel(x.event))}</b>
                    <span>{x.recipient}</span>
                    {x.created.slice(0, 16)}
                  </article>
                ))}
              </section>
            )}
            {tab === "rules" && data && (
              <section>
                <h2>{t("Inactivity rules")}</h2>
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
                    {t("Monday to Friday only")}
                  </label>
                  <label>
                    <input
                      type="checkbox"
                      name="rest"
                      defaultChecked={data.rest}
                    />
                    {t("Count No Trade Day as active")}
                  </label>
                  <button className="primary" disabled={busy}>
                    <Working on={busy} text="Saving…">{t("Save")}</Working>
                  </button>
                  {t(msg)}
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
                  ? t(states[modal.action]) + " · " + modal.user.info.name
                  : modal.remove
                    ? t("Remove entry?")
                    : rest
                      ? t("No Trade Day")
                      : t("Trade entry")}
              </h2>
              <button
                aria-label={t("Close")}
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
                <p>{t("This note does not count as trading activity.")}</p>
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
                            t("Capital") + " (" + me.info.currency + ")",
                            "number",
                            modal.capital,
                            { min: 0.01, max: 999999999999.99, step: 0.01 },
                          )}
                          {field(
                            "balance",
                            t("Balance") + " (" + me.info.currency + ")",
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
                            t("Withdrawal") + " (" + me.info.currency + ", " + t("optional") + ")",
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
                    {t("Remove")}
                  </button>
                )}
                <button className="primary" disabled={busy}>
                  <Working on={busy} text={modal.action ? "Processing…" : modal.remove ? "Removing…" : "Saving…"}>
                    {t("Confirm")}
                  </Working>
                </button>
              </footer>
            </form>
          </section>
        </div>
      )}
    </>
  );
}
createRoot(document.getElementById("root")!).render(
  <>
    <NewVersion />
    <App />
  </>,
);
