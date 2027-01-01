import { language, t } from "./i18n";
import { Working } from "./progress";
import React, { useState, useEffect, useRef } from "react";
import { Trophy, Gift, Plus, RefreshCw, Medal, Clock3 } from "lucide-react";
import "./contest.css";

const metrics: Record<string, string> = {
  Growth:
    "Total net P&L divided by total recorded capital. Only trades with recorded capital count.",
  "Win rate":
    "Winning trades divided by all trades, including breakeven trades.",
  Consistency: "Number of distinct trading days.",
  "Total lots": "Sum of lot size multiplied by layers across all trades.",
  "Lucky draw":
    "One chance per eligible student. The mentor draws once after the contest ends.",
};
const date = (s: string) =>
  new Date(s + "T00:00:00+08:00").toLocaleDateString(language() === "ms" ? "ms-MY" : "en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Kuala_Lumpur",
  });
const shift = (s: string, n: number) =>
  new Date(Date.parse(s) + n * 86400000).toISOString().slice(0, 10);
function Countdown({ end }: { end: string }) {
  const [now, tick] = useState(Date.now());
  useEffect(() => {
    const id = setInterval(() => tick(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);
  const left = Math.max(
    0,
    Math.ceil((Date.parse(end + "T00:00:00+08:00") - now) / 1000),
  );
  return (
    <b>
      {Math.floor(left / 86400)}{t("d")} {Math.floor(left / 3600) % 24}{t("h")}{" "}
      {Math.floor(left / 60) % 60}{t("m")} {left % 60}{t("s")}
    </b>
  );
}
const place = (n: number) =>
  language() === "ms"
    ? "ke-" + n
    : String(n) + (["", "st", "nd", "rd"][n] ?? "th");
async function posterFile(file: File) {
  if (
    !["image/png", "image/jpeg", "image/webp"].includes(file.type) ||
    file.size > 5000000
  )
    throw Error();
  const img = await createImageBitmap(file);
  try {
    for (const size of [1500, 1200, 960, 768, 600, 480]) {
      const canvas = document.createElement("canvas");
      const s = Math.min(1, size / Math.max(img.width, img.height));
      canvas.width = Math.max(1, Math.round(img.width * s));
      canvas.height = Math.max(1, Math.round(img.height * s));
      const ctx = canvas.getContext("2d")!;
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      const src = canvas.toDataURL("image/jpeg", size >= 960 ? 0.84 : 0.72);
      if (src.length <= 128000) return src;
    }
    throw Error();
  } finally {
    img.close();
  }
}
function Poster({ src }: { src: string }) {
  const dialog = useRef<HTMLDialogElement>(null);
  return (
    <div className="a-poster">
      <button
        type="button"
        aria-label={t("Open full contest poster")}
        onClick={() => dialog.current?.showModal()}
      >
        <img className="a-fill" src={src} alt="" aria-hidden="true" />
        <img src={src} alt={t("Contest poster")} />
        <span>{t("View full poster ↗")}</span>
      </button>
      <dialog
        ref={dialog}
        aria-label={t("Full contest poster")}
        onClick={(e) => {
          if (e.target === dialog.current) dialog.current?.close();
        }}
      >
        <button
          type="button"
          aria-label={t("Close poster")}
          onClick={() => dialog.current?.close()}
        >
          {t("Close ×")}
        </button>
        <img alt={t("Full contest poster")} src={src} />
      </dialog>
    </div>
  );
}
export default function Contest({
  api,
  manager = false,
  username,
  demo = false,
}: {
  api: any;
  manager?: boolean;
  username?: string;
  demo?: boolean;
}) {
  const [data, set] = useState<any>(),
    [busy, wait] = useState(false),
    [error, fail] = useState(""),
    [tab, choose] = useState("Contests"),
    [selected, select] = useState(""),
    [form, edit] = useState<any>(),
    [pic, image] = useState(""),
    [loading, load] = useState(false);
  const [prizes, changePrizes] = useState([""]);
  const [loadedPoster, setPoster] = useState({ key: "", src: "" });
  const [progress, report] = useState("");
  const lock = useRef(false);
  async function request(p: any = {}, silent = false) {
    if (lock.current) return;
    lock.current = true;
    if (!silent) wait(true);
    try {
      if (p.picture) {
        const token = crypto.randomUUID();
        const bytes = p.picture.length;
        for (let offset = 0; offset < bytes; offset += 8000) {
          report(t("Uploading") + " " + Math.floor((offset * 100) / bytes) + "%");
          const ack = await api("contest", {
            action: "upload",
            offset,
            token,
            chunk: p.picture.slice(offset, offset + 8000),
          });
          if (!ack?.uploaded) throw Error();
        }
        report("Saving…");
        p = { ...p, picture: undefined, upload: token, bytes };
      }
      const result = await api("contest", p);
      if (!result?.items) throw Error();
      set(result);
      fail("");
      if (p.action) {
        edit(null);
        choose(p.action === "finish" ? "Past Winners" : "Contests");
        select(p.action === "create" ? result.items[0].id : p.id);
      }
    } catch {
      fail(
        "Could not update contests. Check your connection and refresh. Up to 10 unpublished contests are allowed.",
      );
    } finally {
      report("");
      lock.current = false;
      wait(false);
    }
  }
  useEffect(() => {
    request();
  }, []);
  useEffect(() => {
    if (form) return;
    const id = setInterval(() => {
      if (!document.hidden) request({}, true);
    }, 30000);
    return () => clearInterval(id);
  }, [form]);
  const today = data?.today;
  const past = tab === "Past Winners";
  const items = data?.items.filter((x: any) => !!x.winner === past) ?? [];
  const c =
    items.find((x: any) => x.id === selected) ??
    items.find((x: any) => !past && x.starts <= today && x.ends >= today) ??
    items[0];
  const key = c?.posterKey;
  const poster =
    c?.picture || (key && loadedPoster.key === key ? loadedPoster.src : "");
  useEffect(() => {
    if (!key || key === loadedPoster.key) return;
    let active = true;
    api("contest", { action: "poster", id: c.id })
      .then((r: any) => {
        if (active) setPoster({ key, src: r.picture });
      })
      .catch(() => {
        if (active)
          fail("Poster could not be loaded. Reload the page to retry.");
      });
    return () => {
      active = false;
    };
  }, [key, c?.id, loadedPoster.key]);
  const awards: string[] = c?.prizes ?? [c?.prize];
  const winners: any[] = c?.winners ?? (c?.winner ? [c.winner] : []);
  const myIndex = c?.board.findIndex((r: any) => r.handle === username) ?? -1;
  const myWin = winners.findIndex((r) => r.handle === username);
  const upcoming = c?.starts > today,
    ended = c?.ends < today,
    lucky = c?.category === "Lucky draw";
  const start = (
    x: any = {
      starts: today,
      ends: shift(today, 29),
      category: "Win rate",
      minimum: 1,
    },
  ) => {
    edit(x);
    changePrizes(x.prizes ?? [x.prize ?? ""]);
    image(x.id ? poster : "");
    fail("");
  };
  const save = (e: any) => {
    e.preventDefault();
    const p: any = Object.fromEntries(new FormData(e.currentTarget));
    p.prizes = prizes.map((v) => v.trim());
    p.prize = p.prizes[0];
    if (p.prizes.some((v: string) => !v))
      return fail("Enter a prize for each place.");
    if (!p.title.trim() || p.title.trim().length < 2 || !p.prize.trim())
      return fail("Enter a contest name and prize.");
    if (p.starts > p.ends || p.ends > shift(p.starts, 366))
      return fail(
        "Choose an end date from the start date through the following 366 days.",
      );
    request({
      ...p,
      action: form.id ? "edit" : "create",
      id: form.id,
      picture: form.id && pic === poster ? undefined : pic,
      keepPoster: !!form.id && !!poster && pic === poster,
    });
  };
  const score = (r: any) =>
    lucky
      ? t("Eligible")
      : c.category === "Consistency"
        ? r.score + " " + t("days")
        : Number(r.score).toLocaleString("en-US", {
            minimumFractionDigits: 2,
            maximumFractionDigits: 4,
          }) + (c.category === "Total lots" ? " " + t("lots") : "%");
  return (
    <div className="arena">
      <div className="a-tools">
        {["Contests", "Past Winners"].map((v) => (
          <button
            key={v}
            disabled={busy || !!form}
            aria-pressed={v === tab}
            onClick={() => {
              choose(v);
              select("");
            }}
          >
            {t(v)}
          </button>
        ))}
        <button
          title={t("Refresh leaderboard")}
          aria-label={t("Refresh leaderboard")}
          disabled={busy || !!form}
          onClick={() => request()}
        >
          <RefreshCw size={16} />
        </button>
        {manager && !form && today && (
          <button className="a-main" disabled={busy} onClick={() => start()}>
            <Plus size={16} />
            {t("Create contest")}
          </button>
        )}
      </div>
      {error && <p role="alert">{t(error)}</p>}
      {form ? (
        <form className="a-panel" onSubmit={save}>
          <h2>{form.id ? t("Edit contest") : t("Create contest")}</h2>
          <fieldset disabled={busy} className="a-inputs">
            <div className="fields">
              <label>
                {t("Contest name")}
                <input
                  required
                  name="title"
                  minLength={2}
                  maxLength={65}
                  defaultValue={form.title}
                />
              </label>
              <label>
                {t("Category")}
                <select name="category" defaultValue={form.category}>
                  {Object.keys(metrics).map((x) => (
                    <option key={x} value={x}>{t(x)}</option>
                  ))}
                </select>
              </label>
              <label>
                {t("Start date")}
                <input
                  required
                  name="starts"
                  type="date"
                  defaultValue={form.starts}
                />
              </label>
              <label>
                {t("End date")}
                <input
                  required
                  name="ends"
                  type="date"
                  defaultValue={form.ends}
                />
              </label>
              <label>
                {t("Minimum trades")}
                <input
                  name="minimum"
                  required
                  type="number"
                  min={1}
                  max={10000}
                  defaultValue={form.minimum}
                />
              </label>
            </div>
            <div className="a-awards">
              <h3>
                <Gift size={18} />
                {t("Prize pool")} · {prizes.length}{" "}
                {prizes.length === 1 ? t("place") : t("places")}
              </h3>
              {prizes.map((v, i) => (
                <div key={i} className="a-award">
                  <label htmlFor={"award" + i}>{t("{rank} place", { rank: place(i + 1) })}</label>
                  <input
                    id={"award" + i}
                    name={i === 0 ? "prize" : "prize" + (i + 1)}
                    maxLength={90}
                    placeholder={t("Enter prize")}
                    required
                    value={v}
                    onChange={(e) =>
                      changePrizes(
                        prizes.map((x, j) => (j === i ? e.target.value : x)),
                      )
                    }
                  />
                  {prizes.length > 1 && (
                    <button
                      type="button"
                      aria-label={t("Remove prize {n}", { n: i + 1 })}
                      onClick={() =>
                        changePrizes(prizes.filter((_, j) => j !== i))
                      }
                    >
                      ×
                    </button>
                  )}
                </div>
              ))}
              <div className="a-tools">
                <button
                  type="button"
                  disabled={prizes.length >= 20}
                  onClick={() => changePrizes([...prizes, ""])}
                >
                  <Plus size={15} /> {t("Add prize")}
                </button>
              </div>
            </div>
            <label>
              {t("Rules and prize details")}
              <textarea
                name="rules"
                maxLength={600}
                defaultValue={form.rules}
                rows={3}
              />
            </label>
            <label>
              {t("Contest poster (1:1 recommended, optional, up to 5 MB)")}
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                disabled={loading}
                onChange={async (e) => {
                  const file = e.currentTarget.files?.[0];
                  if (!file) return;
                  e.currentTarget.value = "";
                  load(true);
                  fail("");
                  try {
                    image(await posterFile(file));
                  } catch {
                    fail("Choose a JPG, PNG or WebP under 5 MB.");
                  } finally {
                    load(false);
                  }
                }}
              />
            </label>
            {pic && (
              <div className="a-tools">
                <Poster src={pic} />
                <button type="button" onClick={() => image("")}>
                  {t("Remove poster")}
                </button>
              </div>
            )}
            <p>
              {t("Dates include the full day in Malaysia.")}{" "}
              {demo
                ? t("Email notifications are simulated.")
                : t("Creating a contest queues a student announcement.")}
            </p>
            <div className="a-tools">
              <button
                type="button"
                disabled={busy || loading}
                onClick={() => {
                  edit(null);
                  fail("");
                }}
              >
                {t("Cancel")}
              </button>
              <button className="a-main" disabled={busy || loading}>
                <Working on={busy} text={progress || "Saving…"}>
                  {t("Save contest")}
                </Working>
              </button>
            </div>
          </fieldset>
        </form>
      ) : !data ? (
        <p>{busy ? t("Loading contests…") : ""}</p>
      ) : !c ? (
        <div className="a-panel a-empty">
          <Trophy size={46} />
          <h2>{past ? t("No winners yet.") : t("No contest at the moment.")}</h2>
          <p>
            {past
              ? t("Published results will appear here.")
              : manager
                ? t("Create a contest to invite active students.")
                : t("Your mentor will announce the next contest here.")}
          </p>
        </div>
      ) : (
        <>
          {items.length > 1 && (
            <label>
              {t("Choose contest")}
              <select value={c.id} onChange={(e) => select(e.target.value)}>
                {items.map((x: any) => (
                  <option value={x.id} key={x.id}>
                    {x.title} · {date(x.starts)}
                  </option>
                ))}
              </select>
            </label>
          )}
          <div className="a-hero">
            <div className="a-tag">
              <Trophy size={18} />
              {past
                ? t("Official result")
                : ended
                  ? t("Closed")
                  : upcoming
                    ? t("Upcoming")
                    : t("Active contest")}{" "}
              · {t(c.category)}
            </div>
            <h2>{c.title}</h2>
            <div>
              {date(c.starts)} – {date(c.ends)} · MYT
            </div>
            {!past && !ended && (
              <div className="a-clock">
                <Clock3 size={16} />
                {upcoming ? t("Starts in") : t("Ends in")}{" "}
                <Countdown end={upcoming ? c.starts : shift(c.ends, 1)} />
              </div>
            )}
          </div>
          <div className="a-panel a-standing">
            <div className="a-overview">
              <div>
                <h3>
                  <Medal size={20} />
                  {lucky
                    ? t("Eligible students")
                    : past
                      ? t("Final ranking")
                      : ended
                        ? t("Ranking")
                        : t("Live ranking")}
                </h3>
                <span>
                  {c.board.length}{" "}
                  {c.board.length === 1 ? t("participant") : t("participants")} ·{" "}
                  {awards.length} {awards.length === 1 ? t("prize") : t("prizes")}
                </span>
              </div>
              {!manager && username && (
                <div className="a-mine">
                  <span>{lucky ? t("My entry") : t("My ranking")}</span>
                  <b>
                    {myIndex === -1
                      ? t("Not qualified")
                      : lucky
                        ? past
                          ? myWin >= 0
                            ? t("{rank} prize", { rank: place(myWin + 1) })
                            : t("Not drawn")
                          : t("Eligible")
                        : "#" + (myIndex + 1)}
                  </b>
                </div>
              )}
            </div>
            {!c.board.length ? (
              <p>
                {upcoming
                  ? t("Results appear when the contest starts.")
                  : t("No eligible trades yet.")}
              </p>
            ) : (
              <div className="scroll">
                <table aria-label={t("Contest standings")}>
                  <thead>
                    <tr>
                      {!lucky && <th>{t("Rank")}</th>}
                      <th>{t("Student")}</th>
                      <th>{t("Trades")}</th>
                      <th>{lucky ? t("Status") : t(c.category)}</th>
                      {(!lucky || past) && <th>{t("Prize")}</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {c.board.map((r: any, i: number) => {
                      const index = past
                        ? winners.findIndex((x) => x.handle === r.handle)
                        : i;
                      const mine = !manager && r.handle === username;
                      return (
                        <tr key={r.handle} className={mine ? "a-self" : ""}>
                          {!lucky && (
                            <td>
                              <b className={"a-rank a-rank" + (i + 1)}>
                                {i + 1}
                              </b>
                            </td>
                          )}
                          <td>
                            {r.handle}
                            {mine && <small> {t("You")}</small>}
                          </td>
                          <td>{r.trades}</td>
                          <td>
                            {lucky && past
                              ? index < 0
                                ? t("Not drawn")
                                : t("{rank} prize", { rank: place(index + 1) })
                              : score(r)}
                          </td>
                          {(!lucky || past) && <td>{awards[index] ?? "—"}</td>}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
            <p>
              {past
                ? t("Final results · Locked")
                : ended
                  ? t("Awaiting mentor review.")
                  : lucky
                    ? t("Each eligible student has one chance. The order shown is not a ranking.")
                    : t("Provisional results · Refreshes every 30 seconds")}
            </p>
          </div>
          {poster && <Poster src={poster} />}
          <div className="a-cards">
            <div className="a-panel">
              <h3>
                <Gift size={18} />
                {past ? t("Past winners") : t("Prize pool")}
              </h3>
              {awards.map((v, i) => (
                <div className="a-tier" key={i}>
                  <b className={"a-rank a-rank" + (i + 1)}>{place(i + 1)}</b>
                  <div>
                    {past && (
                      <strong>{winners[i]?.handle ?? t("Unawarded")}</strong>
                    )}
                    <span>{v}</span>
                  </div>
                </div>
              ))}
            </div>
            <div className="a-panel">
              <h3>{t("Contest rules")}</h3>
              <p>
                {t(
                  Number(c.minimum) === 1
                    ? "Active students qualify automatically with at least {n} trade during the contest."
                    : "Active students qualify automatically with at least {n} trades during the contest.",
                  { n: c.minimum },
                )}{" "}
                {t(metrics[c.category])}{" "}
                {!lucky &&
                  t("Ties go to more trades, then alphabetical username.")}
              </p>
              {c.rules && <p style={{ whiteSpace: "pre-wrap" }}>{c.rules}</p>}
            </div>
          </div>
          {manager && !past && (
            <div className="a-tools">
              <button
                disabled={busy || (!!key && !poster)}
                onClick={() => start(c)}
              >
                {t("Edit contest")}
              </button>
              <button
                disabled={busy}
                onClick={() =>
                  confirm(t("Delete this contest permanently?")) &&
                  request({ action: "delete", id: c.id })
                }
              >
                {t("Delete contest")}
              </button>
              {ended && c.board.length > 0 && (
                <button
                  className="a-main"
                  disabled={busy}
                  onClick={() =>
                    confirm(
                      t("Publish {n} winner(s) and lock the results?", {
                        n: Math.min(c.board.length, awards.length),
                      }) +
                        " " +
                        (awards.length > c.board.length
                          ? t("Remaining prizes will be unawarded.") + " "
                          : "") +
                        t("This cannot be undone."),
                    ) && request({ action: "finish", id: c.id })
                  }
                >
                  {t(
                    (lucky ? "Draw winner" : "Publish winner") +
                      (awards.length > 1 ? "s" : ""),
                  )}
                </button>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}
