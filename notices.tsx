import { t } from "./i18n";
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
export const eventLabel = (event: string) => labels[event] || event;
const textOf = ({ event, data: d }: any) =>
  event === "dayloss" && d
    ? t("Daily loss of {percent}% ({net} {currency})", d)
    : event === "weekly" && d
      ? t("Week {from} to {to}: {trades} trades, {wins} wins, net {net} {currency}", d)
      : t(eventLabel(event));
export const inactiveText = (user: any) =>
  user.gap != null && user.gap >= user.reminder
    ? t(
        user.gap === 1
          ? "No journal entry for {gap} day. Your access will be blocked on day {blockday} without a trade."
          : "No journal entry for {gap} days. Your access will be blocked on day {blockday} without a trade.",
        user,
      )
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

export async function clearPush(api:any) {
  if(!supported())return;
  try{
    const sub=await current();
    if(sub){
      try{await api("unsubscribe",{endpoint:sub.endpoint})}
      finally{await sub.unsubscribe()}
    }
  }catch{}
}
export function PushControl({ api, cloud }: any) {
  const [on, setOn] = S(false),
    [busy, setBusy] = S(false),
    [note, tell] = S("");
  E(() => {
    if(!key || !supported())return;
    let mounted=true;
    current().then(async sub=>{
      if(!sub || Notification.permission!=="granted")return;
      const registered=import.meta.env.DEV || await api("status",{endpoint:sub.endpoint});
      if(mounted)setOn(registered===true);
    }).catch(()=>{});
    return ()=>{mounted=false};
  }, []);
  if (!key) return null;
  if (!supported())
    return (
      <p className="push-note">
        {t("This browser cannot receive notifications. On iPhone, add the app to your Home Screen first.")}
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
    const previous=await reg.pushManager.getSubscription();
    const priorKey=previous?.options.applicationServerKey;
    if(previous && (!priorKey || String(new Uint8Array(priorKey))!==String(bytes(key)))) await previous.unsubscribe();
    const sub = (await reg.pushManager.getSubscription()) ||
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
    if(!import.meta.env.DEV){
      const sub=await current();
      if(!sub){setOn(false);return}
      const queued=await api("test",{endpoint:sub.endpoint});
      tell(queued ? "Test queued for this device. Allow up to two minutes." : "Please wait one minute before testing again.");
      return;
    }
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
        {on ? t("Turn off notifications") : t("Allow notifications")}
      </button>
      {on && (
        <button type="button" disabled={busy} onClick={test}>
          {import.meta.env.DEV ? t("Send test (10 s)") : t("Send test notification")}
        </button>
      )}
      {cloud && <p className="push-note">{t("Demo alerts expire with this session.")}</p>}
      {note && <p className="push-note" role="status">{t(note)}</p>}
    </div>
  );
}
