import React, { useState as S, useEffect as E } from "react";
import { PushControl, alertsOf } from "./notices";
import { Working } from "./progress";
import { useBack } from "./back";
import { brokers } from "./options";
import watermarkURL from "./pdf-watermark.jpg";
import { PasswordForm, PrivacyNotice } from "./account";
import {
  ChartNoAxesCombined,
  ChartColumnIncreasing,
  FileChartColumn,
  BookOpen,
  Settings,
  LibraryBig,
  Coins,
  Trophy,
  TrendingUp,
  TriangleAlert,
  Target,
  Wallet,
  ChevronDown,
  CalendarDays,
  Bell,
  RefreshCw,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Plus,
  LogOut,
  X,
  Menu,
  Download,
  Search,
  CircleUserRound,
  Mail,
  Check,
  ShieldCheck,
  LineChart,
  Layers,
  Activity,
  ChartPie,
  Clock3,
  ArrowUpRight,
  ArrowDownToLine,
  ArrowUpFromLine,
  BellRing,
  Languages,
  LockKeyhole,
  Moon,
  Palette,
  SlidersHorizontal,
} from "lucide-react";
import { language, t } from "./i18n";
import Contest from "./Contest";
import Library from "./Library";
const pages = [
  "Dashboard",
  "Analytics",
  "Reports",
  "Trade Journal",
  "Settings",
  "Contest",
  "Library",
];
const icons = [
  ChartColumnIncreasing,
  ChartNoAxesCombined,
  FileChartColumn,
  BookOpen,
  Settings,
  Trophy,
  LibraryBig,
];
const monthNames = "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split(" ");
const monthName = (i: number) => t(monthNames[i]);
// Malay names that are too long for the phone's bottom bar.
const shortNames: Record<string, string> = {
  Dashboard: "Utama",
  "Trade Journal": "Jurnal",
};
const shortName = (name: string) =>
  (language() === "ms" && shortNames[name]) || t(name);
const fmt = (v: number, d = 2) =>
  Number(v).toLocaleString("en-US", {
    minimumFractionDigits: d,
    maximumFractionDigits: d,
  });
// Whole cents, so a rounding residue or negative zero shows as plain 0.00.
const cents = (v: number) => Math.round(v * 100) / 100 || 0;
const money = (v: number) => (cents(v) > 0 ? "+" : "") + fmt(cents(v));
const tone = (n: number) =>
  cents(n) < 0 ? "negative" : cents(n) > 0 ? "positive" : "";
const lotFormat = new Intl.NumberFormat("en-US", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 4,
});
const totalLots = (trade: { side: string; lot: number; layers: number }) =>
  trade.side === "Rest" || trade.lot == null || trade.layers == null
    ? null
    : Number(trade.lot) * Number(trade.layers);
const dec = (v: number) => (v == null ? "—" : fmt(v, v < 10 ? 4 : 2));
const pad = (n: number) => String(n).padStart(2, "0");
const label = (d: string) =>
  monthName(+d.slice(5, 7) - 1) + " " + Number(d.slice(8));
const shift = (d: string, n: number) =>
  new Date(+new Date(d) + 86400000 * n).toISOString().slice(0, 10);
const sum = (a: any[]) => a.reduce((s, x) => s + x.pnl, 0);
const unique = (a: string[]) => [...new Set(a)];
const stat = (a: any[]) => {
  let net = 0,
    peak = 0,
    dd = 0,
    maxLoss = 0,
    win = 0,
    lose = 0;
  for (const x of [...a].reverse()) {
    net += x.pnl;
    peak = Math.max(net, peak);
    dd = Math.max(dd, peak - net);
    if (x.pnl > 0) win++;
    if (x.pnl < 0) lose++;
    maxLoss = Math.min(x.pnl, maxLoss);
  }
  const gross = sum(a.filter((x) => x.pnl > 0)),
    loss = sum(a.filter((x) => x.pnl < 0));
  const rr = a.filter((x) => x.rr != null);
  return {
    total: a.length,
    win,
    lose,
    flat: a.length - win - lose,
    net,
    rate: a.length ? ((100 * win) / a.length).toFixed(1) + "%" : "—",
    gross,
    loss,
    dd,
    maxLoss,
    rr: rr.length ? fmt(rr.reduce((s, x) => s + x.rr, 0) / rr.length) : "—",
    pf: loss ? fmt(-gross / loss) : "—",
  };
};
function Tabs({ items, value, set }: any) {
  return (
    <div className="pl-tabs">
      {items.map((x: string) => (
        <button
          type="button"
          aria-pressed={x === value}
          key={x}
          onClick={() => set(x)}
        >
          {t(x)}
        </button>
      ))}
    </div>
  );
}
const toggleIcons: any = {
  "Email Notifications": Mail,
  "Performance Alerts": BellRing,
  "Weekly Report": FileChartColumn,
  "Dark Mode": Moon,
};
function Panel({ title, icon: Icon, extra, children, style = "" }: any) {
  return (
    <section className={"pl-box " + style}>
      <div className="pl-between">
        <h2>
          {Icon && <Icon />}
          {t(title)}
        </h2>
        {extra}
      </div>
      {children}
    </section>
  );
}
function Mini({ n, values = [] }: any) {
  if (values.length < 2) return null;
  const low = Math.min(...values),
    span = Math.max(...values) - low || 1;
  const path = values
    .map(
      (v: number, i: number) =>
        (i ? "L" : "M") +
        (i * 160) / (values.length - 1) +
        " " +
        (53 - ((v - low) * 48) / span),
    )
    .join(" ");
  return (
    <svg className="mini" viewBox="0 0 160 56" preserveAspectRatio="none">
      <defs>
        <linearGradient id={"fade" + n} x2="0" y2="1">
          <stop stopColor="currentColor" stopOpacity=".47" />
          <stop offset="1" stopColor="currentColor" stopOpacity="0" />
        </linearGradient>
      </defs>
      {(() => {
        const l = path;
        return (
          <>
            <path d={l + "V56H0Z"} fill={"url(#fade" + n + ")"} />
            <path d={l} stroke="currentColor" strokeWidth="1.7" fill="none" />
          </>
        );
      })()}
    </svg>
  );
}
function Metric({
  values,
  icon: Icon,
  title,
  value,
  sub,
  n,
  cls,
  detail,
}: any) {
  return (
    <div className={"pl-metric m" + n} title={detail && t(detail)}>
      <Icon />
      <div>
        <span>{t(title)}</span>
        <strong className={cls}>{value}</strong>
        {sub && <small className="positive">{sub}</small>}
      </div>
      <Mini n={n} values={values} />
    </div>
  );
}
function Equity({ list, currency }: any) {
  let acc = 0;
  const a = [0, ...list.map((x: any) => (acc += x.pnl))],
    lo = Math.min(...a),
    hi = Math.max(...a),
    y = (n: number) => 165 - (145 * (n - lo)) / (hi - lo || 1),
    x = (i: number) => (i * 600) / (a.length - 1 || 1);
  const path = a.map((p, i) => (i ? "L" : "M") + x(i) + "," + y(p)).join(" ");
  const [hover, set] = S<number | null>(null);
  if (!list.length) return <p className="blank">{t("No trades in this period")}</p>;
  const i = hover === null || hover >= a.length ? a.length - 1 : hover;
  return (
    <div className="pl-equity graph">
      <div>
        {[
          hi,
          (hi - lo) * 0.75 + lo,
          (hi + lo) / 2,
          (hi - lo) * 0.25 + lo,
          lo,
        ].map((n, k) => (
          <small key={k}>{fmt(n, 0)}</small>
        ))}
      </div>
      <div className="pl-plot">
        <svg
          viewBox="0 0 600 180"
          preserveAspectRatio="none"
          onPointerLeave={() => set(null)}
          onPointerMove={(e) => {
            const r = e.currentTarget.getBoundingClientRect();
            set(
              Math.max(
                1,
                Math.round(((e.clientX - r.left) / r.width) * (a.length - 1)),
              ),
            );
          }}
        >
          <defs>
            <linearGradient id="plfill" x2="0" y2="1">
              <stop stopColor="#fb1019" stopOpacity=".7" />
              <stop offset="1" stopColor="#d5001a" stopOpacity=".03" />
            </linearGradient>
          </defs>
          {[20, 56, 92, 128, 164].map((k) => (
            <path key={k} d={"M0 " + k + "H600"} stroke="#ffffff14" />
          ))}
          <path d={path + "V180H0Z"} fill="url(#plfill)" />
          <path
            d={path}
            stroke="#ff2935"
            strokeWidth="2.4"
            fill="none"
            vectorEffect="non-scaling-stroke"
            style={{ filter: "drop-shadow(0px 0px 4px red)" }}
          />
          <path
            d={"M" + x(i) + " " + y(a[i]) + "V180"}
            stroke="#ed4452"
            strokeDasharray="3 4"
          />
          <circle
            cx={x(i)}
            cy={y(a[i])}
            r={4}
            fill="white"
            stroke="#ff2732"
            strokeWidth="3"
          />
        </svg>
        <b
          style={{
            left: Math.min(100, Math.max(0, x(i) / 6)) + "%",
            top: y(a[i]) / 1.8 + "%",
            transform:
              "translate(" +
              (i / (a.length - 1) > 0.55 ? "-100%" : "0") +
              ",-135%)",
          }}
        >
          {hover !== null && label(list[i - 1].day) + " · "}
          {money(a[i])} {currency}
        </b>
        <div className="pl-axis">
          {unique(
            [0, 0.24, 0.49, 0.73, 1].map((f) =>
              label(list[Math.round(f * (list.length - 1))].day),
            ),
          ).map((d) => (
            <span key={d}>{d}</span>
          ))}
        </div>
      </div>
    </div>
  );
}
function Ring({ items, value }: any) {
  const colors = ["#11c592", "#fe2337", "#898388", "#fabd65", "#859cdb"];
  let a = 0;
  const total = items.reduce((s: number, x: any) => s + x[1], 0);
  return (
    <div className="pl-ringwrap">
      <div
        className="pl-ring"
        style={{
          background: total
            ? "conic-gradient(" +
              items
                .map((o: any, i: number) => {
                  const st = a;
                  a += (o[1] * 100) / total;
                  return colors[i % 5] + " " + st + "% " + a + "%";
                })
                .join(",") +
              ")"
            : "#332c2c",
        }}
      >
        <b>{value}</b>
      </div>
      <div>
        {items.map(([k, n, str]: any, i: number) => (
          <div key={k} className="pl-key">
            <i style={{ background: colors[i % 5] }} />
            {t(k)}
            <b>{str || n}</b>
          </div>
        ))}
      </div>
    </div>
  );
}
function Bars({ list, big = false, small = false }: any) {
  const low = Math.min(0, ...list.map((v: any) => v.net)),
    hi = Math.max(0, ...list.map((v: any) => v.net)),
    span = hi - low || 1,
    zero = (100 * hi) / span;
  return (
    <div className={"pl-bars " + (big ? "big" : "") + (small ? " small" : "")}>
      {!small && (
        <div className="pl-scale">
          {[hi, (hi + low) / 2, low].map((v, i) => (
            <small key={i}>{fmt(Math.round(v) || 0, 0)}</small>
          ))}
        </div>
      )}
      <div className="pl-cols">
        <div style={{ top: zero + "%" }} className="pl-base" />
        {list.map(({ key, net }: any, i: number) => (
          <div key={i} className="pl-col">
            <i
              title={key + " · " + money(net)}
              className={net < 0 ? "down" : ""}
              style={{
                height: (Math.abs(net) * 100) / span + "%",
                top: zero - (Math.max(0, net) * 100) / span + "%",
              }}
            />
            {(list.length <= 8 ||
              i === list.length - 1 ||
              (i % Math.ceil(list.length / 4) === 0 &&
                i < list.length - 3)) && <small>{key}</small>}
          </div>
        ))}
      </div>
    </div>
  );
}
// Binary string of the watermark; a failed load is retried on the next use.
let watermark: Promise<string> | null = null;
const loadWatermark = () =>
  (watermark ??= fetch(watermarkURL)
    .then((r) => {
      if (!r.ok) throw Error();
      return r.arrayBuffer();
    })
    .then((b) =>
      Array.from(new Uint8Array(b), (x) => String.fromCharCode(x)).join(""),
    )
    .catch(() => {
      watermark = null;
      return "";
    }));
// Helvetica widths (per 1000) of the characters used in figures.
const glyph: Record<string, number> = {
  ".": 278, ",": 278, " ": 278, "-": 333, "+": 584, "%": 889,
};
const textWidth = (v: string, size: number) =>
  ([...v].reduce((n, c) => n + (glyph[c] ?? 556), 0) * size) / 1000;
async function reportPDF(
  title: string,
  period: string,
  details: string[][],
  tables: { head: string[]; rows: string[][] }[],
  note: string,
) {
  const logo = await loadWatermark();
  const esc = (x: string) =>
    x.replace(/—/g, "-").replace(/[^ -~]/g, " ").replace(/[()\\]/g, "\\$&");
  const text = (font: string, color: string, x: number, y: number, v: string) =>
    "BT /" + font + " Tf " + color + " rg " + x + " " + y + " Td (" + esc(v) + ") Tj ET\n";
  const box = (color: string, x: number, y: number, w: number, h: number) =>
    color + " rg " + [x, y, w, h].join(" ") + " re f\n";
  const white = "1 1 1",
    gold = "0.93 0.75 0.45",
    ink = "0.1 0.08 0.08",
    grey = "0.45 0.42 0.42",
    dark = "0.06 0.04 0.05",
    left = 40,
    width = 515,
    right = left + width,
    row = 23;
  // Fills go under the watermark and words above it, so both stay clear.
  let fills = "",
    words = "";
  details.forEach(([k, v], i) => {
    const x = left + 12 + [0, 245, 430][i];
    const max = [34, 28, 8][i];
    words += text("F 8.5", grey, x, 705, t(k));
    words += text("B 11", ink, x, 689, v.length > max ? v.slice(0, max - 3) + "..." : v);
  });
  fills += box("0.965 0.95 0.94", left, 678, width, 42);
  let y = 654;
  for (const { head, rows } of tables) {
    // The first column is wide and left-aligned; figures align on the right.
    const edge = (i: number) => right - 12 - (head.length - 1 - i) * 130;
    const put = (font: string, size: number, color: string, v: string, i: number) =>
      text(font + " " + size, color, i ? +(edge(i) - textWidth(v, size)).toFixed(2) : left + 12, y + 7.5, v);
    y -= row;
    fills += box(dark, left, y, width, row) + box("0.72 0.04 0.09", left, y, 4, row);
    head.forEach((h, i) => (words += put("B", 10.5, white, t(h), i)));
    rows.forEach((cells, n) => {
      y -= row;
      if (n % 2) fills += box("0.975 0.965 0.96", left, y, width, row);
      fills += box("0.86 0.83 0.82", left, y, width, 0.6);
      cells.forEach((v, i) => {
        const color = !i ? ink : v[0] === "+" ? "0.02 0.48 0.3" : /^-\d/.test(v) ? "0.75 0.04 0.1" : ink;
        words += put(i === 1 ? "B" : "F", 10.5, color, i ? v : t(v), i);
      });
    });
    y -= 26;
  }
  if (note) words += text("F 9", grey, left, 30, t(note));
  const content =
    fills +
    (logo ? "q /G gs 500 0 0 333 47.5 205 cm /W Do Q\n" : "") +
    // Header: dark band, slanted red panel, gold rule.
    box(dark, 0, 742, 595, 100) +
    "0.36 0.02 0.05 rg 322 742 m 362 842 l 380 842 l 340 742 l f\n" +
    "0.72 0.04 0.09 rg 340 742 m 380 842 l 595 842 l 595 742 l f\n" +
    box(gold, 0, 739, 595, 3) +
    "-0.8 Tc " +
    text("B 30", white, 40, 790, "PANGLIMA") +
    "2.2 Tc " +
    text("F 8.5", gold, 41, 771, "TRADING JOURNAL") +
    "0 Tc " +
    text("B 17", white, 398, 793, t(title)) +
    text("F 9.5", white, 398, 773, period) +
    words;
  const objs = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Count 1 /Kids [3 0 R] >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F 5 0 R /B 6 0 R >>" +
      (logo
        ? " /XObject << /W 7 0 R >> /ExtGState << /G << /ca 0.13 /BM /Multiply >> >>"
        : "") +
      " >> >>",
    "<< /Length " + content.length + " >>\nstream\n" + content + "\nendstream",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>",
  ];
  if (logo)
    objs.push(
      "<< /Type /XObject /Subtype /Image /Width 1080 /Height 720 /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length " +
        logo.length +
        " >>\nstream\n" +
        logo +
        "\nendstream",
    );
  const size = objs.length + 1;
  let doc = "%PDF-1.4\n",
    refs = "0000000000 65535 f \n";
  objs.forEach((o, i) => {
    refs += String(doc.length).padStart(10, "0") + " 00000 n \n";
    doc += i + 1 + " 0 obj\n" + o + "\nendobj\n";
  });
  const pos = doc.length;
  doc +=
    "xref\n0 " +
    size +
    "\n" +
    refs +
    "trailer\n<< /Size " +
    size +
    " /Root 1 0 R >>\nstartxref\n" +
    pos +
    "\n%%EOF";
  // One byte per character, so the image survives and the offsets stay right.
  const bytes = Uint8Array.from(doc, (c) => c.charCodeAt(0));
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([bytes], { type: "application/pdf" }));
  a.download = "Panglima-Report.pdf";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 3000);
}
export default function Terminal({
  user,
  cloud,
  live,
  changePassword,
  today,
  rows: feed,
  students,
  links = [],
  language,
  changeLanguage,
  demo,
  admin,
  back,
  edit,
  add,
  logout,
  error,
  api,
  reload,
}: any) {
  const pk = "pl.preferences." + user.id;
  // The mentor's combined dashboard: one journal made of every student's rows.
  // Amounts in different currencies cannot be added, so one is shown at a time.
  const overall = !!students;
  const people = React.useMemo(
    () => new Map<string, any>((students || []).map((x: any) => [x.id, x])),
    [students],
  );
  const currencyOf = (owner: string) => people.get(owner)?.currency || "USD";
  const held = React.useMemo(() => {
    const count = new Map<string, number>();
    if (overall)
      for (const r of feed) {
        const c = currencyOf(r.owner);
        count.set(c, (count.get(c) || 0) + 1);
      }
    return [...count].sort((a, b) => b[1] - a[1]).map(([c]) => c);
  }, [feed, people]);
  const [wanted, want] = S("");
  const shown = held.includes(wanted) ? wanted : held[0] || "USD";
  const rows = React.useMemo(
    () => (overall ? feed.filter((r: any) => currencyOf(r.owner) === shown) : feed),
    [feed, people, shown],
  );
  const [page, go] = S(0),
    [side, show] = S(false),
    [pop, menu] = S(""),
    [period, periodSet] = S("Monthly"),
    [date, select] = S(""),
    [analysis, choose] = S("Performance"),
    [report, reportSet] = S("Monthly Report"),
    [from, setFrom] = S((rows[0]?.day || today).slice(0, 7) + "-01"),
    [to, setTo] = S(rows[0]?.day || today),
    [query, search] = S(""),
    [result, filter] = S("All Trades"),
    [idx, paginate] = S(0),
    [pref, settings] = S(overall ? "Appearance" : "Profile"),
    [notice, tell] = S(""),
    [options, setOptions] = S<any>(() =>
      JSON.parse(
        (cloud || live
          ? JSON.stringify(user.info.options)
          : sessionStorage.getItem(pk)) ||
          '{"Email Notifications":true,"Performance Alerts":true,"Weekly Report":true,"Dark Mode":true}',
      ),
    );
  const alerts = alertsOf(user);
  // True while Settings holds changes that have not been saved.
  const unsaved = React.useRef(false);
  useBack(page !== 0, () => jump(0), () => unsaved.current);
  useBack(side, () => show(false));
  E(() => {
    if (page === 2) loadWatermark();
  }, [page]);
  const info = user.info,
    currency = overall ? shown : info.currency || "USD",
    current = date || rows[0]?.day || today;
  const [previous, remember] = S("");
  E(() => {
    if (!rows.length) return;
    if (
      previous &&
      rows[0].id !== previous &&
      !rows.some((x: any) => x.id === previous && x.day === rows[0].day)
    ) {
      select(rows[0].day);
      paginate(0);
    }
    remember(rows[0].id);
  }, [rows]);
  const m = current.slice(0, 7),
    md = monthName(+m.slice(5) - 1) + " " + m.slice(0, 4);
  const frames = ["Monthly", "Weekly", "Daily"],
    analytics = [
      "Performance",
      "Risk Analysis",
      "Trading Patterns",
      "Profit Factor",
    ],
    reports = [
      "Monthly Report",
      "Weekly Report",
      "Daily Report",
      "Custom Range",
    ],
    prefs = overall
      ? ["Appearance"]
      : ["Profile", "Trading Account", "Notifications", "Appearance"];
  if (live && !admin) prefs.push("Security");
  const frame =
    page === 2 ? report.split(" ")[0] : page === 3 ? "Monthly" : period;
  const start =
    frame === "Custom"
      ? from
      : frame === "Monthly"
        ? m + "-01"
        : frame === "Weekly"
          ? shift(current, -6)
          : current;
  const end =
    frame === "Custom"
      ? to
      : frame === "Monthly"
        ? shift(
            new Date(Date.UTC(+m.slice(0, 4), +m.slice(5), 1))
              .toISOString()
              .slice(0, 10),
            -1,
          )
        : current;
  const sorted = [...rows].sort(
    (a, b) =>
      b.day.localeCompare(a.day) || (b.time || "").localeCompare(a.time || ""),
  );
  // Only legacy records rely on the old account starting balance.
  // Each student's money is followed separately.
  const legacy = new Map<string, number>();
  for (const x of overall ? people.values() : [{ id: "", ...info }])
    if (x.capital != null) legacy.set(x.id, Math.round(Number(x.capital) * 100));
  const ownerOf = (r: any) => (overall ? r.owner : "");
  const ledger = new Map<string, number>();
  for (let i = sorted.length - 1; i >= 0; i--) {
    const row = sorted[i];
    if (row.side === "Rest") continue;
    if (row.capital != null) ledger.set(row.id, Math.round(row.capital * 100));
    else {
      const own = legacy.get(ownerOf(row));
      if (own == null) continue;
      ledger.set(row.id, own);
      legacy.set(
        ownerOf(row),
        own + Math.round((row.pnl - (row.withdrawal || 0)) * 100),
      );
    }
  }
  const before = (r: any) =>
    ledger.has(r.id) ? ledger.get(r.id)! / 100 : null;
  const after = (r: any) =>
    r.balance ??
    (ledger.has(r.id) && r.pnl != null
      ? (ledger.get(r.id)! + Math.round(r.pnl * 100)) / 100
      : null);
  const editTrade = (r: any) =>
    edit({ ...r, capital: before(r), balance: after(r) });
  const all = sorted.filter((r) => r.side !== "Rest");
  // Deposits come from Capital: the first one counts in full, later ones only
  // by the amount above what the previous trade left after its withdrawal.
  const deposits = new Map<string, number>();
  const funds = new Map<string, number>();
  for (const r of [...all].reverse()) {
    const owner = ownerOf(r),
      left = funds.get(owner),
      opening = ledger.get(r.id),
      closing = after(r);
    if (opening != null && (left == null || r.capital != null))
      deposits.set(r.id, Math.max(0, opening - (left ?? 0)));
    if (closing != null)
      funds.set(
        owner,
        Math.round(closing * 100) - Math.round((r.withdrawal || 0) * 100),
      );
  }
  const entries = sorted.filter((r) => r.day >= start && r.day <= end);
  const trades = entries.filter((r) => r.side !== "Rest"),
    list = [...trades].reverse(),
    s = stat(trades),
    deposited =
      trades.reduce((n, r) => n + (deposits.get(r.id) || 0), 0) / 100,
    withdrawn =
      trades.reduce((n, r) => n + Math.round((r.withdrawal || 0) * 100), 0) /
      100;
  const monthly = Array.from({ length: +m.slice(5) }, (_, i) => ({
    key: monthName(i),
    net: sum(all.filter((r) => r.day.startsWith(m.slice(0, 5) + pad(i + 1)))),
  }));
  const daily =
    frame === "Daily"
      ? list.map((e) => ({ key: e.time || "—", net: e.pnl }))
      : unique(list.map((r) => r.day)).map((day) => ({
          key: label(day),
          net: sum(list.filter((r) => r.day === day)),
        }));
  const best = [...daily].sort((a, b) => b.net - a.net)[0];
  let balance = 0,
    top = 0;
  const underwater = list.map((x) => {
    balance += x.pnl;
    top = Math.max(top, balance);
    return { key: label(x.day), net: balance - top };
  });
  const sparks: number[][] = [[], [], [], []];
  let wins = 0,
    profit = 0,
    high = 0;
  list.forEach((r, i) => {
    wins += Number(r.pnl > 0);
    profit += r.pnl;
    high = Math.max(high, profit);
    if (
      i % Math.max(1, Math.ceil(list.length / 50)) === 0 ||
      i === list.length - 1
    ) {
      sparks[0].push(i + 1);
      sparks[1].push(wins / (i + 1));
      sparks[2].push(profit);
      sparks[3].push(profit - high);
    }
  });
  const assets = unique(trades.map((t) => t.symbol))
    .map((sym) => {
      const n = trades.filter((r) => r.symbol === sym).length;
      return [sym, n, fmt((n * 100) / s.total, 1) + "%"];
    })
    .sort((a, b) => Number(b[1]) - Number(a[1]));
  const stats = [
    ["Total Trades", s.total],
    ["Winning Trades", s.win],
    ["Losing Trades", s.lose],
    ["Breakeven", s.flat],
  ];
  const performance = [
    ["Total Profit", s.gross],
    ["Total Loss", s.loss],
    ["Net P&L", s.net],
  ];
  const display = entries.filter(
    (e) =>
      (result === "All Trades" ||
        (e.side !== "Rest" &&
          (result === "Wins"
            ? e.pnl > 0
            : result === "Losses"
              ? e.pnl < 0
              : e.pnl === 0))) &&
      [e.symbol, e.side, t(e.side), e.note, e.day, people.get(e.owner)?.name]
        .join(" ")
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
  );
  const size = 10,
    count = Math.ceil(display.length / size) || 1,
    at = Math.min(idx, count - 1);
  const jump = (i: number) => {
    unsaved.current = false;
    go(i);
    menu("");
    show(false);
    tell("");
    window.scrollTo(0, 0);
  };
  const [saving, setSaving] = S(false);
  const saveOptions = async (e: any) => {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    tell("");
    const f = Object.fromEntries(new FormData(e.currentTarget));
    try {
      await api("profile", {
        name: f.name || info.name,
        account: f.account || info.account,
        broker: f.broker || info.broker,
        options,
      });
      unsaved.current = false;
      if (!cloud && !live) sessionStorage.setItem(pk, JSON.stringify(options));
      tell(
        live
          ? "Saved."
          : cloud
            ? "Saved to your demo workspace."
            : "Saved in this tab.",
      );
      reload();
    } catch {
      tell("Could not save your changes.");
    } finally {
      setSaving(false);
    }
  };
  // Saved to the account at once, so every device follows.
  const [switching, setSwitching] = S(false);
  const pickLanguage = async (k: string) => {
    if (k === language) return;
    setSwitching(true);
    tell("");
    try {
      await changeLanguage(k);
    } catch {
      tell("Could not change the language. Try again.");
    } finally {
      setSwitching(false);
    }
  };
  const toggles = (names: string[]) => (
    <>
      {names.map((k) => {
        const Icon = toggleIcons[k];
        return (
        <button
          type="button"
          key={k}
          className="pl-toggle"
          aria-pressed={options[k]}
          onClick={() => {
            unsaved.current = true;
            setOptions({ ...options, [k]: !options[k] });
          }}
        >
          <Icon />
          {t(k)}
          <i />
        </button>
        );
      })}
    </>
  );
  const menuOf = (list: number[], short = false) => list.map((i) => {
    const name = pages[i],
      Icon = icons[i];
    return (
      <button
        key={name}
        aria-current={page === i ? "page" : undefined}
        onClick={() => jump(i)}
      >
        <Icon />
        <span>{short ? shortName(name) : t(name)}</span>
      </button>
    );
  });
  const linkOf = ({ k, Icon, title, open }: any) => (
    <button key={k} onClick={open}>
      <Icon />
      <span>{t(title)}</span>
    </button>
  );
  const nav = overall ? (
    <>
      {menuOf([0, 1, 2, 3])}
      {links.map(linkOf)}
      {menuOf([4])}
    </>
  ) : (
    menuOf([0, 1, 2, 3, 4, 5, 6])
  );
  // The phone's bottom bar has room for the main pages only.
  const dock = overall ? (
    <>
      {menuOf([0, 1, 2, 3], true)}
      {links.filter((x: any) => x.k === "members").map(linkOf)}
      {menuOf([4])}
    </>
  ) : (
    menuOf([0, 1, 2, 3, 4, 5, 6], true)
  );
  const moneyPicker = held.length > 1 && (
    <Tabs
      items={held}
      value={shown}
      set={(v: string) => {
        want(v);
        select("");
        paginate(0);
      }}
    />
  );
  const picker = (
    <>
    {moneyPicker}
    <div className="pl-picker">
      <CalendarDays />
      {frame === "Monthly"
        ? md
        : frame === "Custom"
          ? t("Custom")
          : label(current)}
      <ChevronDown />
      <input
        aria-label={t("Select date")}
        type={frame === "Monthly" ? "month" : "date"}
        value={frame === "Monthly" ? m : current}
        onClick={(e) => {
          try {
            e.currentTarget.showPicker();
          } catch {}
        }}
        onChange={(e) => {
          let v = e.target.value;
          if (!v) return;
          select(
            v.length === 7
              ? shift(
                  new Date(Date.UTC(+v.slice(0, 4), +v.slice(5), 1))
                    .toISOString()
                    .slice(0, 10),
                  -1,
                )
              : v,
          );
          paginate(0);
        }}
      />
    </div>
    </>
  );
  const download = () => {
    const span = start === end ? start : start + " " + t("to") + " " + end;
    return reportPDF(
      report,
      span,
      [
        overall
          ? ["Students", String(people.size)]
          : ["Name", info.name],
        ["Period", span],
        ["Currency", currency],
      ],
      [
        {
          head: ["Performance Summary", "Value"],
          rows: [
            ["Net P&L", money(s.net)],
            ["Win Rate", s.rate],
            ...stats.map(([k, v]) => [String(k), String(v)]),
            ["Total Profit", money(s.gross)],
            ["Total Loss", money(s.loss)],
            ["Max Drawdown", money(-s.dd)],
            ["Average R:R", s.rr],
            ["Profit Factor", s.pf],
            ["Total Deposit", fmt(deposited)],
            ["Total Withdrawal", fmt(withdrawn)],
          ],
        },
        {
          head: ["Performance by Asset", "Trades", "Share"],
          rows: assets.slice(0, 7).map((a) => a.map(String)),
        },
      ].filter((t) => t.rows.length),
      live ? "" : "Demo data only",
    );
  };
  const breakdown = (arr: any[]) =>
    arr.map(([key, v]) => (
      <div className="pl-pair" key={key}>
        <span>{t(key)}</span>
        <b className={tone(v)}>
          {money(v)} {currency}
        </b>
      </div>
    ));
  const account = (
    <div>
      <h3>{t("Personal Details")}</h3>
      {[
        ["Name", info.name],
        ["Username", info.username],
        ["Phone", info.phone],
        ["State", info.state],
        ["Source", info.source && t(info.source)],
      ].map(([k, v]) => (
        <div className="pl-pair" key={k}>
          <span>{t(k)}</span>
          <b>{v || "—"}</b>
        </div>
      ))}
      <h3>{t("Trading Account")}</h3>
      <div className="pl-pair">
        <span>{t("MT5 Account ID")}</span>
        <b>{info.account || "—"}</b>
      </div>
      <div className="pl-pair">
        <span>{t("Broker")}</span>
        <b>{info.broker}</b>
      </div>
      <div className="pl-pair">
        <span>{t("Currency")}</span>
        <b>{currency}</b>
      </div>
      <div className="pl-pair">
        <span>{t("Connection")}</span>
        <b>{t("Manual journal")}</b>
      </div>
    </div>
  );
  const logo = (
    <div className="pl-logo">
      <div />
      <b>PANGLIMA</b>
      <small>TRADING JOURNAL</small>
    </div>
  );
  const refresh = () => {
    tell("");
    reload();
  };
  const cardTitle = page === 0 ? "Dashboard" : pages[page];
  const trend = (n: number) => (n < 0 ? "negative" : "positive");
  const chartLegend = (
    <div className="pl-legend">
      <i />
      {t("Profit")}
      <i />
      {t("Loss")}
    </div>
  );
  return (
    <div
      className={
        "pl " +
        (!options["Dark Mode"] ? "light" : "") +
        (overall ? " pl-overall" : "")
      }
      onClick={() => pop && menu("")}
    >
      <aside className={side ? "visible" : ""}>
        {logo}
        <nav>{nav}</nav>
        <div className="pl-foot">
          {admin ? (overall ? demo : <button onClick={back}>{t("Back to students")}</button>) : demo}
          <button onClick={() => jump(4)}>
            <CircleUserRound />
            <div>
              {info.name}
              <small>
                {live
                  ? user.email
                  : cloud
                    ? t("● Database demo")
                    : t("● Local demo")}
              </small>
            </div>
          </button>
          <button className="pl-signout" onClick={logout}>
            <LogOut />
            {t("Sign out")}
          </button>
        </div>
      </aside>
      {side && (
        <button
          className="pl-screen"
          aria-label={t("Close menu")}
          onClick={() => show(false)}
        />
      )}
      <div className="pl-content">
        <div className="pl-top">
          <div className="pl-mobile">{logo}</div>
          <span className="pl-title">{t(cardTitle)}</span>
          <div className="pl-topend">
            {(cloud || live) && (
              <button
                aria-label={t("Refresh from database")}
                title={t("Refresh from database")}
                onClick={refresh}
              >
                <RefreshCw />
              </button>
            )}
            <button
              className={alerts.length ? "pl-bell" : ""}
              aria-label={t("Notifications")}
              onClick={(e) => {
                e.stopPropagation();
                menu(pop === "alerts" ? "" : "alerts");
              }}
            >
              <Bell />
            </button>
            <button
              onClick={(e) => {
                e.stopPropagation();
                menu(pop === "account" ? "" : "account");
              }}
            >
              <CircleUserRound />
              {info.name}
              <ChevronDown />
            </button>
            <button
              className="pl-menu"
              aria-label={t("Menu")}
              onClick={() => show(!side)}
            >
              <Menu />
            </button>
          </div>
          {pop && (
            <div className="pl-pop">
              {pop === "alerts" ? (
                <>
                  <h3>{t("Notifications")}</h3>
                  {alerts.length ? (
                    alerts.map((x) => (
                      <p key={x.id} className="pl-alert">
                        {x.text}
                      </p>
                    ))
                  ) : (
                    <p>{t("No new alerts.")}</p>
                  )}
                  {!admin && <PushControl api={api} cloud={cloud} />}
                  {!overall && (
                    <button
                      onClick={() => {
                        jump(4);
                        settings("Notifications");
                      }}
                    >
                      {t("Notification settings")}
                    </button>
                  )}
                </>
              ) : (
                <>
                  <button onClick={() => jump(4)}>{t(overall ? "Settings" : "Edit Profile")}</button>
                  {admin && !overall ? (
                    <button onClick={back}>{t("Back to students")}</button>
                  ) : (
                    demo
                  )}
                  <button onClick={logout}>
                    <LogOut />
                    {t("Sign out")}
                  </button>
                </>
              )}
            </div>
          )}
        </div>
        {admin && (
          <p className="pl-viewer">
            <ShieldCheck />
            <b>{t("Admin · View only")}</b>
            <span>{overall ? t("All students") : info.name}</span>
          </p>
        )}
        {error}
        {page === 0 && (
          <>
            <div className="pl-hero">
              <div>
                <h1>{t("Welcome back, {name}!", { name: info.name })}</h1>
                <span>
                  {overall
                    ? t("Combined performance of all students ({n}).", {
                        n: people.size,
                      })
                    : t("Track your trading performance and keep improving.")}
                </span>
              </div>
              <div className="pl-tools">
                {picker}
                <Tabs items={frames} value={period} set={periodSet} />
                <button
                  aria-label={t("Next period")}
                  onClick={() => {
                    const d = new Date(current);
                    if (frame === "Monthly") {
                      d.setUTCDate(1);
                      d.setUTCMonth(d.getUTCMonth() + 2);
                      d.setUTCDate(0);
                    } else
                      d.setUTCDate(
                        d.getUTCDate() + (frame === "Weekly" ? 7 : 1),
                      );
                    select(d.toISOString().slice(0, 10));
                  }}
                >
                  <ChevronRight />
                </button>
              </div>
            </div>
            <div className="pl-metrics">
              <Metric
                icon={Coins}
                values={sparks[0]}
                n={1}
                title={t("Total Trades")}
                value={s.total}
                sub={t("{n} wins", { n: s.win })}
              />
              <Metric
                icon={Trophy}
                values={sparks[1]}
                n={2}
                title={t("Win Rate")}
                value={s.rate}
                sub={t("{n} losses", { n: s.lose })}
              />
              <Metric
                icon={Wallet}
                values={sparks[2]}
                n={3}
                title={t("Total Profit / Loss")}
                value={money(s.net) + " " + currency}
                cls={trend(s.net)}
              />
              <Metric
                icon={ArrowDownToLine}
                n={4}
                title={t("Total Deposit")}
                value={fmt(deposited) + " " + currency}
              />
              <Metric
                icon={ArrowUpFromLine}
                n={6}
                title={t("Total Withdrawal")}
                value={fmt(withdrawn) + " " + currency}
              />
              <Metric
                icon={TriangleAlert}
                values={sparks[3]}
                n={5}
                title={t("Max Drawdown")}
                value={money(-s.dd) + " " + currency}
                cls="negative"
              />
            </div>
            <div className="pl-mid">
              <Panel title={t("Equity Curve")} icon={ChartNoAxesCombined}>
                <Equity list={list} currency={currency} />
              </Panel>
              <Panel title={t("Daily Performance")} icon={Target}>
                <Ring items={stats.slice(1)} value={s.rate} />
              </Panel>
            </div>
            <div className="pl-bottom">
              <Panel
                title={t("Daily Performance")}
                icon={Activity}
                extra={<Tabs items={frames} value={period} set={periodSet} />}
              >
                <Bars list={daily} small />
              </Panel>
              <Panel title={t("Performance Summary")} icon={Layers}>
                {breakdown(performance)}
              </Panel>
              <Panel
                title={t("Recent Trades")}
                icon={Coins}
                extra={
                  <button onClick={() => jump(3)}>
                    {t("View All")} <ArrowRight />
                  </button>
                }
              >
                {trades.slice(0, 5).map((r) => (
                  <button
                    className="pl-last"
                    key={r.id}
                    onClick={() => (admin ? jump(3) : editTrade(r))}
                  >
                    <i />
                    {r.symbol}
                    <span>{t(r.side)}</span>
                    <span>
                      {overall
                        ? people.get(r.owner)?.name
                        : before(r) == null
                          ? "—"
                          : fmt(before(r)!)}
                    </span>
                    <b className={tone(r.pnl)}>{money(r.pnl)}</b>
                  </button>
                ))}
                {!trades.length && <p>{t("No trades")}</p>}
              </Panel>
            </div>
          </>
        )}
        {page === 1 && (
          <>
            <div className="pl-tools line">
              <Tabs items={analytics} value={analysis} set={choose} />
              {picker}
            </div>
            <div className="pl-metrics three">
              {[
                [
                  TrendingUp,
                  "Profit Factor",
                  s.pf,
                  "Gross profit divided by gross loss",
                ],
                [
                  ArrowDownToLine,
                  "Total Deposit",
                  fmt(deposited) + " " + currency,
                  "First capital plus later top-ups, from the Trade Journal",
                ],
                [
                  ArrowUpFromLine,
                  "Total Withdrawal",
                  fmt(withdrawn) + " " + currency,
                  "Money taken out, from the Trade Journal. Not a trading loss.",
                ],
              ].map(([Icon, title, v, desc]: any, n) => (
                <Metric
                  key={title}
                  title={title}
                  icon={Icon}
                  n={n + 1}
                  value={v}
                  detail={desc}
                />
              ))}
            </div>
            <Panel
              title={
                [
                  "Performance Overview",
                  "Drawdown by Trade",
                  "Trades by Asset",
                  "Gross Profit and Loss",
                ][analytics.indexOf(analysis)]
              }
              extra={analysis === "Trading Patterns" ? null : chartLegend}
            >
              {analysis === "Risk Analysis" ? (
                <Bars big list={underwater} />
              ) : (
                <Bars
                  big
                  list={
                    analysis === "Trading Patterns"
                      ? assets.map((x) => ({ key: x[0], net: x[1] }))
                      : analysis === "Profit Factor"
                        ? [
                            { key: t("Gross profit"), net: s.gross },
                            { key: t("Gross loss"), net: s.loss },
                          ]
                        : daily
                  }
                />
              )}
            </Panel>
            <div className="pl-two">
              <Panel
                title={t("Monthly Performance")}
                extra={
                  <strong className="gold">
                    {money(s.net)} {currency}
                  </strong>
                }
              >
                <Bars list={monthly} />
              </Panel>
              <Panel title={t("Asset Performance")} icon={ChartPie}>
                <Ring items={assets} value={assets[0]?.[2] || "—"} />
              </Panel>
            </div>
          </>
        )}
        {page === 2 && (
          <>
            <div className="pl-tools line">
              <Tabs items={reports} value={report} set={reportSet} />
              {frame === "Custom" ? (
                <>
                  {moneyPicker}
                  <input
                    aria-label={t("Start date")}
                    type="date"
                    value={from}
                    max={to}
                    onChange={(e) => setFrom(e.target.value)}
                  />
                  <input
                    aria-label={t("End date")}
                    type="date"
                    value={to}
                    min={from}
                    onChange={(e) => setTo(e.target.value)}
                  />
                </>
              ) : (
                picker
              )}
              <button className="cta" onClick={download}>
                <Download />
                {t("Download PDF")}
              </button>
            </div>
            <Panel title={frame + " Performance Summary"}>
              <div className="pl-summary">
                <div>
                  <strong className={tone(s.net)}>
                    {money(s.net)} {currency}
                  </strong>
                  <h3>{s.rate} {t("Win Rate")}</h3>
                  {stats.map(([k, n]) => (
                    <div className="pl-pair" key={k}>
                      <span>{t(String(k))}</span>
                      <b>{n}</b>
                    </div>
                  ))}
                  {[
                    ["Total Deposit", deposited],
                    ["Total Withdrawal", withdrawn],
                  ].map(([k, n]) => (
                    <div className="pl-pair" key={k}>
                      <span>{t(String(k))}</span>
                      <b>
                        {fmt(Number(n))} {currency}
                      </b>
                    </div>
                  ))}
                </div>
                <Bars big list={frame === "Monthly" ? monthly : daily} />
              </div>
            </Panel>
            <Panel
              title={t("Key Insights")}
              icon={Target}
              extra={
                <button className="cta" onClick={download}>
                  {t("Download Report")}
                </button>
              }
            >
              <ul>
                <li>
                  {t("{win} winning trades out of {total} · {rate} win rate", s)}
                </li>
                <li>
                  {t("Largest drawdown")}: {money(-s.dd)} {currency}
                </li>
                <li>
                  {t(frame === "Daily" ? "Best trade" : "Best day")}:{" "}
                  {best
                    ? money(best.net) + " " + currency + " (" + best.key + ")"
                    : "—"}
                </li>
              </ul>
            </Panel>
          </>
        )}
        {page === 3 && (
          <>
            <div className="pl-tools line">
              <Tabs
                items={["All Trades", "Wins", "Losses", "Breakeven"]}
                value={result}
                set={(v: string) => {
                  filter(v);
                  paginate(0);
                }}
              />
              <label className="pl-search">
                <Search />
                <input
                  placeholder={t("Search symbol...")}
                  value={query}
                  onChange={(e) => {
                    search(e.target.value);
                    paginate(0);
                  }}
                />
              </label>
              {picker}
            </div>
            <Panel
              title={t("Trade Journal")}
              extra={
                !admin && (
                  <div className="pl-tools">
                    <button onClick={() => add(true)}>{t("No Trade Day")}</button>
                    <button className="cta" onClick={() => add()}>
                      <Plus />
                      {t("Add trade")}
                    </button>
                  </div>
                )
              }
            >
              <div className="scroll">
                <table>
                  <thead>
                    <tr>
                      {[
                        "#",
                        "Date & Time",
                        ...(overall ? ["Student"] : []),
                        "Symbol",
                        "Type",
                        "Capital",
                        "Lot Size",
                        "Layers",
                        "Total Lot Size",
                        "Balance",
                        "P&L",
                        "Growth",
                        "Result",
                        "Withdrawal",
                        "Notes",
                        "",
                      ].map((k) => (
                        <th key={k}>{t(k)}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {display.slice(at * size, (at + 1) * size).map((e, i) => (
                      <tr key={e.id}>
                        <td>{at * size + i + 1}</td>
                        <td>
                          {Number(e.day.slice(8))}{" "}
                          {monthName(+e.day.slice(5, 7) - 1)}{" "}
                          {e.day.slice(0, 4)} {e.time}
                        </td>
                        {overall && <td>{people.get(e.owner)?.name}</td>}
                        <td>{e.symbol || "—"}</td>
                        <td>{t(e.side === "Rest" ? "No Trade" : e.side)}</td>
                        <td title={t("Before trade") + " (" + currency + ")"}>
                          {ledger.has(e.id)
                            ? fmt(ledger.get(e.id)! / 100)
                            : "—"}
                        </td>
                        <td>
                          {e.side === "Rest" || e.lot == null
                            ? "—"
                            : lotFormat.format(e.lot)}
                        </td>
                        <td>{e.side === "Rest" ? "—" : (e.layers ?? "—")}</td>
                        <td>
                          {totalLots(e) == null
                            ? "—"
                            : lotFormat.format(totalLots(e)!)}
                        </td>
                        <td title={t("After trade") + " (" + currency + ")"}>
                          {after(e) == null ? "—" : fmt(after(e))}
                        </td>
                        <td className={tone(e.pnl)}>
                          {e.pnl == null ? "—" : money(e.pnl)}
                        </td>
                        <td>
                          {before(e)! > 0 && e.pnl != null
                            ? money((100 * e.pnl) / before(e)!) + "%"
                            : "—"}
                        </td>
                        <td>
                          <em className={tone(e.pnl)}>
                            {e.pnl == null
                              ? "—"
                              : e.pnl > 0
                                ? t("Win")
                                : e.pnl < 0
                                  ? t("Loss")
                                  : t("Breakeven")}
                          </em>
                        </td>
                        <td>{e.withdrawal ? fmt(e.withdrawal) : "—"}</td>
                        <td className="note">{e.note || "—"}</td>
                        <td>
                          {!admin && (
                            <button onClick={() => editTrade(e)}>{t("Edit")}</button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {!display.length && (
                <p>{t("No matching entries. Try another month or filter.")}</p>
              )}
              <div className="pl-pager">
                <span>
                  {t("{n} entries", { n: display.length })} ·{" "}
                  {lotFormat.format(
                    display.reduce((n, x) => n + (totalLots(x) ?? 0), 0),
                  )}{" "}
                  {t(frame === "Monthly" ? "lots this month" : "lots")}
                </span>
                <button disabled={!at} onClick={() => paginate(at - 1)}>
                  <ChevronLeft />
                </button>
                {Array.from({ length: count }, (_, i) => i)
                  .filter((i) => Math.abs(i - at) < 3)
                  .map((i) => (
                    <button
                      aria-pressed={at === i}
                      key={i}
                      onClick={() => paginate(i)}
                    >
                      {i + 1}
                    </button>
                  ))}
                <button
                  disabled={at >= count - 1}
                  onClick={() => paginate(at + 1)}
                >
                  <ChevronRight />
                </button>
              </div>
            </Panel>
          </>
        )}
        {page === 6 && <Library api={api} />}
        {page === 5 && <Contest api={api} demo={!!demo} username={info.username} />}
        {page === 4 && (
          <>
            <div className="pl-tools line">
              <Tabs
                items={prefs}
                value={pref}
                set={(v: string) => {
                  settings(v);
                  tell("");
                }}
              />
            </div>
            {pref === "Security" && (
              <div className="pl-settings">
                <div className="pl-two">
                  <Panel title={t("Change password")} icon={LockKeyhole}>
                    <PasswordForm change={changePassword} />
                  </Panel>
                  <Panel title={t("Your data")} icon={ShieldCheck}>
                    <p>{t("How Panglima collects, uses and shares your data.")}</p>
                    <PrivacyNotice />
                  </Panel>
                </div>
              </div>
            )}
            <form
              onSubmit={saveOptions}
              onInput={() => {
                unsaved.current = true;
              }}
              className="pl-settings"
              hidden={pref === "Security"}
            >
              <div className="pl-two">
                {pref === "Profile" && (
                  <>
                    <Panel title={t("Profile")} icon={CircleUserRound}>
                      <div className="pl-user">
                        <CircleUserRound />
                        <div>
                          <h2>{info.name}</h2>
                          <p>{user.email}</p>
                          <em className="positive">{t(user.status === "active" ? "Active" : user.status)}</em>
                        </div>
                      </div>
                      {!admin && (
                        <button
                          type="button"
                          onClick={() => settings("Edit Profile")}
                        >
                          {t("Edit Profile")}
                        </button>
                      )}
                    </Panel>
                    <Panel title={t("Account Details")} icon={ShieldCheck}>
                      {account}
                    </Panel>
                  </>
                )}
                {pref === "Edit Profile" && (
                  <Panel title={t("Edit Profile")} icon={CircleUserRound}>
                    <label>
                      {t("Full name")}
                      <input
                        required
                        name="name"
                        defaultValue={info.name}
                        minLength={2}
                        maxLength={80}
                      />
                    </label>
                    <p>{user.email}</p>
                  </Panel>
                )}
                {pref === "Trading Account" && (
                  <Panel title={t("Trading Account")} icon={Wallet}>
                    <label>
                      {t("MT5 Account ID")}
                      <input name="account" defaultValue={info.account || ""} />
                    </label>
                    <label>
                      {t("Broker")}
                      <select name="broker" defaultValue={info.broker}>
                        {unique([info.broker, ...brokers])
                          .filter(Boolean)
                          .map((k) => (
                            <option key={k}>{k}</option>
                          ))}
                      </select>
                    </label>
                    <p>{t("Currency")} · {currency}</p>
                  </Panel>
                )}
                {(pref === "Notifications" || pref === "Profile") && (
                  <Panel title={t("Preferences")} icon={SlidersHorizontal}>
                    {toggles([
                      "Email Notifications",
                      "Performance Alerts",
                      "Weekly Report",
                    ])}
                    {live && (
                      <p className="push-note">
                        {t("Performance alerts: 3 losses in a row, or a daily loss of 5%. Weekly report: Mondays. With email off, notices still appear in the app; account decisions are always emailed.")}
                      </p>
                    )}
                    {!admin && <PushControl api={api} cloud={cloud} />}
                  </Panel>
                )}
                {(pref === "Appearance" || pref === "Profile") && (
                  <Panel title={t("Appearance")} icon={Palette}>
                    {!overall && toggles(["Dark Mode"])}
                    {language && (
                      <div className="pl-pair pl-language">
                        <span className="pl-label">
                          <Languages />
                          {t("Language")}
                        </span>
                        <div className="pl-tabs" role="group" aria-label={t("Language")}>
                          {[
                            ["en", "English"],
                            ["ms", "Bahasa Melayu"],
                          ].map(([k, name]) => (
                            <button
                              type="button"
                              key={k}
                              lang={k}
                              aria-pressed={language === k}
                              disabled={switching}
                              onClick={() => pickLanguage(k)}
                            >
                              {name}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                    {overall && notice && <p role="alert">{t(notice)}</p>}
                  </Panel>
                )}
              </div>
              {!admin && (
                <div className="pl-tools line">
                  <span role="status">
                    {t(notice) ||
                      (live
                        ? ""
                        : t("Demo preferences only. No emails are sent."))}
                  </span>
                  <button className="cta" disabled={saving}>
                    <Working on={saving} text="Saving…">
                      <Check />
                      {t("Save Changes")}
                    </Working>
                  </button>
                </div>
              )}
            </form>
          </>
        )}
      </div>
      <nav className="pl-dock">{dock}</nav>
    </div>
  );
}
