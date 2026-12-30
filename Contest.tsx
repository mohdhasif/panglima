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
  new Date(s + "T00:00:00+08:00").toLocaleDateString("en-GB", {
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
      {Math.floor(left / 86400)}d {Math.floor(left / 3600) % 24}h{" "}
      {Math.floor(left / 60) % 60}m {left % 60}s
    </b>
  );
}
async function thumbnail(file: File) {
  if (
    !["image/png", "image/jpeg", "image/webp"].includes(file.type) ||
    file.size > 5000000
  )
    throw Error();
  const img = await createImageBitmap(file);
  try {
    for (const size of [220, 160, 110, 76]) {
      const canvas = document.createElement("canvas");
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext("2d")!,
        s = size / Math.max(img.width, img.height);
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, size, size);
      ctx.drawImage(
        img,
        (size - img.width * s) / 2,
        (size - img.height * s) / 2,
        img.width * s,
        img.height * s,
      );
      const src = canvas.toDataURL("image/jpeg", 0.73);
      if (src.length <= 6000) return src;
    }
    throw Error();
  } finally {
    img.close();
  }
}
export default function Contest({
  api,
  manager = false,
  demo = false,
}: {
  api: any;
  manager?: boolean;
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
  const lock = useRef(false);
  async function request(p: any = {}, silent = false) {
    if (lock.current) return;
    lock.current = true;
    if (!silent) wait(true);
    try {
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
  const c = items.find((x: any) => x.id === selected) ?? items[0];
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
    image(x.picture || "");
    fail("");
  };
  const save = (e: any) => {
    e.preventDefault();
    const p: any = Object.fromEntries(new FormData(e.currentTarget));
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
      picture: pic,
    });
  };
  const score = (r: any) =>
    lucky
      ? "Eligible"
      : c.category === "Consistency"
        ? r.score + " days"
        : Number(r.score).toLocaleString("en-US", {
            minimumFractionDigits: 2,
            maximumFractionDigits: 4,
          }) + (c.category === "Total lots" ? " lots" : "%");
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
            {v}
          </button>
        ))}
        <button
          title="Refresh leaderboard"
          aria-label="Refresh leaderboard"
          disabled={busy || !!form}
          onClick={() => request()}
        >
          <RefreshCw size={16} />
        </button>
        {manager && !form && today && (
          <button className="a-main" disabled={busy} onClick={() => start()}>
            <Plus size={16} />
            Create contest
          </button>
        )}
      </div>
      {error && <p role="alert">{error}</p>}
      {form ? (
        <form className="a-panel" onSubmit={save}>
          <h2>{form.id ? "Edit contest" : "Create contest"}</h2>
          <div className="fields">
            <label>
              Contest name
              <input
                required
                name="title"
                minLength={2}
                maxLength={65}
                defaultValue={form.title}
              />
            </label>
            <label>
              Category
              <select name="category" defaultValue={form.category}>
                {Object.keys(metrics).map((x) => (
                  <option key={x}>{x}</option>
                ))}
              </select>
            </label>
            <label>
              Start date
              <input
                required
                name="starts"
                type="date"
                defaultValue={form.starts}
              />
            </label>
            <label>
              End date
              <input
                required
                name="ends"
                type="date"
                defaultValue={form.ends}
              />
            </label>
            <label>
              Minimum trades
              <input
                name="minimum"
                required
                type="number"
                min={1}
                max={10000}
                defaultValue={form.minimum}
              />
            </label>
            <label>
              Prize
              <input
                required
                name="prize"
                maxLength={90}
                defaultValue={form.prize}
              />
            </label>
          </div>
          <label>
            Rules and prize details
            <textarea
              name="rules"
              maxLength={600}
              defaultValue={form.rules}
              rows={3}
            />
          </label>
          <label>
            Prize image (optional, up to 5 MB)
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              disabled={loading}
              onChange={async (e) => {
                const file = e.currentTarget.files?.[0];
                if (!file) return;
                load(true);
                fail("");
                try {
                  image(await thumbnail(file));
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
              <img src={pic} alt="Prize" />
              <button type="button" onClick={() => image("")}>
                Remove image
              </button>
            </div>
          )}
          <p>
            Dates include the full day in Malaysia.{" "}
            {demo
              ? "Email notifications are simulated."
              : "Creating a contest queues a student announcement."}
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
              Cancel
            </button>
            <button className="a-main" disabled={busy || loading}>
              Save contest
            </button>
          </div>
        </form>
      ) : !data ? (
        <p>{busy ? "Loading contests…" : ""}</p>
      ) : !c ? (
        <div className="a-panel a-empty">
          <Trophy size={46} />
          <h2>{past ? "No winners yet." : "No contest at the moment."}</h2>
          <p>
            {past
              ? "Published results will appear here."
              : manager
                ? "Create a contest to invite active students."
                : "Your mentor will announce the next contest here."}
          </p>
        </div>
      ) : (
        <>
          {items.length > 1 && (
            <label>
              Choose contest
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
                ? "Official result"
                : ended
                  ? "Closed"
                  : upcoming
                    ? "Upcoming"
                    : "Active contest"}{" "}
              · {c.category}
            </div>
            <h2>{c.title}</h2>
            <div>
              {date(c.starts)} – {date(c.ends)} · MYT
            </div>
            {!past && !ended && (
              <div className="a-clock">
                <Clock3 size={16} />
                {upcoming ? "Starts in" : "Ends in"}{" "}
                <Countdown end={upcoming ? c.starts : shift(c.ends, 1)} />
              </div>
            )}
          </div>
          <div className="a-cards">
            <div className="a-panel">
              <h3>
                <Gift size={18} />
                Prize pool
              </h3>
              <div className="a-prize">
                {c.picture && <img src={c.picture} alt="Prize" />}
                {c.prize}
              </div>
              {past && (
                <div className="a-prize">
                  <Medal />
                  Winner · {c.winner.handle}
                </div>
              )}
            </div>
            <div className="a-panel">
              <h3>Contest rules</h3>
              <p>
                Active students qualify automatically with at least {c.minimum}{" "}
                {Number(c.minimum) === 1 ? "trade" : "trades"} during the
                contest. {metrics[c.category]}{" "}
                {!lucky &&
                  "Ties go to more trades, then alphabetical username."}
              </p>
              {c.rules && <p style={{ whiteSpace: "pre-wrap" }}>{c.rules}</p>}
            </div>
          </div>
          <div className="a-panel">
            <h3>
              {lucky ? "Eligible students" : "Leaderboard"} · {c.board.length}
            </h3>
            {!c.board.length ? (
              <p>
                {upcoming
                  ? "Results appear when the contest starts."
                  : "No eligible trades yet."}
              </p>
            ) : (
              <div className="scroll">
                <table>
                  <thead>
                    <tr>
                      <th>{lucky ? "#" : "Rank"}</th>
                      <th>Student</th>
                      <th>Trades</th>
                      <th>{lucky ? "Status" : c.category}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {c.board.map((r: any, i: number) => (
                      <tr key={r.handle}>
                        <td>{i + 1}</td>
                        <td>{r.handle}</td>
                        <td>{r.trades}</td>
                        <td>{score(r)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <p>
              {past
                ? "Final results · Locked"
                : ended
                  ? "Awaiting mentor review."
                  : "Based on submitted journals · Refreshes every 30 seconds"}
            </p>
          </div>
          {manager && !past && (
            <div className="a-tools">
              <button disabled={busy} onClick={() => start(c)}>
                Edit contest
              </button>
              <button
                disabled={busy}
                onClick={() =>
                  confirm("Delete this contest permanently?") &&
                  request({ action: "delete", id: c.id })
                }
              >
                Delete contest
              </button>
              {ended && c.board.length > 0 && (
                <button
                  className="a-main"
                  disabled={busy}
                  onClick={() =>
                    confirm(
                      "Publish the winner and lock these results? This cannot be undone.",
                    ) && request({ action: "finish", id: c.id })
                  }
                >
                  {lucky ? "Draw winner" : "Publish winner"}
                </button>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}
