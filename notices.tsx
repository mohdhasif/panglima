import React, { useState as S, useEffect as E } from "react";
const key = import.meta.env.VITE_VAPID_PUBLIC_KEY;
const labels: Record<string, string> = {
  submitted: "New application received",
  active: "Registration approved",
  rejected: "Application not approved",
  suspended: "Account suspended",
  reactivated: "Access restored",
  contest_open: "New contest",
  contest_won: "You won a contest",
  streak: "3 losing trades in a row. Review your plan",
};
const textOf = ({ event, data: d }: any) =>
  event === "dayloss" && d
    ? `Daily loss of ${d.percent}% (${d.net} ${d.currency})`
    : event === "weekly" && d
      ? `Week ${d.from} to ${d.to}: ${d.trades} trades, ${d.wins} wins, net ${d.net} ${d.currency}`
      : labels[event] || event;
export const inactiveText = (user: any) =>
  user.gap != null && user.gap >= user.reminder
    ? `No journal entry for ${user.gap} day${user.gap === 1 ? "" : "s"}. Your access will be blocked on day ${user.blockday} without a trade.`
    : "";
// The live inactivity notice replaces queued reminder and warning events.
export function alertsOf(user: any): { id: string; text: string }[] {
  const now = inactiveText(user);
  return [
    ...(now ? [{ id: "inactive", text: now }] : []),
    ...(user.events || [])
      .filter((e: any) => !["reminder", "warning"].includes(e.event))
      .map((e: any) => ({
        id: String(e.id),
        text: textOf(e) + " · " + e.created.slice(0, 10),
      })),
  ];
}
const supported = () =>
  "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
const current = async () =>
  (await (await navigator.serviceWorker.getRegistration("/sw.js"))?.pushManager.getSubscription()) || null;
const bytes = (s: string) =>
  Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));

export function PushControl({ api, cloud }: any) {
  const [on, setOn] = S(false),
    [busy, setBusy] = S(false),
    [note, tell] = S("");
  E(() => {
    if (key && !cloud && supported())
      current().then((s) => setOn(!!s && Notification.permission === "granted"));
  }, []);
  if (!key || cloud) return null;
  if (!supported())
    return (
      <p className="push-note">
        This browser cannot receive notifications. On iPhone, add the app to your Home Screen first.
      </p>
    );
  const act = (fn: () => Promise<void>) => async () => {
    setBusy(true);
    tell("");
    try {
      await fn();
    } catch {
      tell("Could not update notifications. Try again.");
    } finally {
      setBusy(false);
    }
  };
  const enable = act(async () => {
    if ((await Notification.requestPermission()) !== "granted") {
      tell("Notifications are blocked. Allow them in your browser's site settings.");
      return;
    }
    await navigator.serviceWorker.register("/sw.js");
    const reg = await navigator.serviceWorker.ready;
    const sub =
      (await reg.pushManager.getSubscription()) ||
      (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes(key) }));
    const { endpoint, keys } = sub.toJSON();
    await api("subscribe", { endpoint, keys });
    setOn(true);
    tell("Notifications are on for this device.");
  });
  const disable = act(async () => {
    const sub = await current();
    if (sub) {
      await api("unsubscribe", { endpoint: sub.endpoint });
      await sub.unsubscribe();
    }
    setOn(false);
    tell("Notifications are off for this device.");
  });
  // Development only: the local server sends a real push after ten seconds.
  const test = act(async () => {
    const r = await fetch("/_push", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify((await current())?.toJSON()),
    });
    if (!r.ok) throw Error();
    tell("Arrives in 10 seconds. You can close this tab now.");
  });
  return (
    <div className="push" onClick={(e) => e.stopPropagation()}>
      <button type="button" disabled={busy} onClick={on ? disable : enable}>
        {on ? "Turn off notifications" : "Allow notifications"}
      </button>
      {import.meta.env.DEV && on && (
        <button type="button" disabled={busy} onClick={test}>
          Send test (10 s)
        </button>
      )}
      {note && <p className="push-note" role="status">{note}</p>}
    </div>
  );
}
