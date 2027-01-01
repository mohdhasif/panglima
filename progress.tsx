import React, { useEffect as E, useState as S } from "react";
import { t } from "./i18n";
import { hasUnsaved, mayDiscard } from "./back";

// Button text that turns into a spinner while its request is running.
export function Working({ on, text, children }: any) {
  return on ? (
    <>
      <i className="spin" aria-hidden="true" />
      {t(text)}
    </>
  ) : (
    children
  );
}
// Says what is happening next to a form, and again when it takes longer.
export function WorkingNote({ on, text }: { on: boolean; text: string }) {
  const [slow, setSlow] = S(false);
  E(() => {
    setSlow(false);
    if (!on) return;
    const id = setTimeout(() => setSlow(true), 8000);
    return () => clearTimeout(id);
  }, [on]);
  return (
    <p className="working" role="status">
      {on && t(slow ? "Still working. Please keep this page open." : text)}
    </p>
  );
}

const script = /\/assets\/index-[\w-]+\.js/;
const running = [...document.scripts].map((s) => s.src.match(script)?.[0]).find(Boolean);
// A tab left open keeps the old version after a release. Returning to the tab
// loads the new one, unless that would lose something typed: then it is offered.
export function NewVersion() {
  const [ready, setReady] = S(false);
  E(() => {
    if (!running) return;
    let last = Date.now(),
      found = false;
    const check = async (returning: boolean) => {
      if (document.hidden) return;
      if (!found) {
        if (Date.now() - last < 60000) return;
        last = Date.now();
        try {
          const page = await (await fetch("/", { cache: "no-store" })).text();
          const latest = page.match(script)?.[0];
          if (!latest || latest === running) return;
          found = true;
        } catch {
          return;
        }
      }
      const busy =
        hasUnsaved() ||
        !!document.querySelector(".overlay, .popup-backdrop, .spin") ||
        [...document.querySelectorAll<HTMLInputElement>("input[type=password]")].some(
          (x) => x.value,
        );
      if (returning && !busy) location.reload();
      else setReady(true);
    };
    const back = () => check(true);
    document.addEventListener("visibilitychange", back);
    const id = setInterval(() => check(false), 15 * 60000);
    return () => {
      document.removeEventListener("visibilitychange", back);
      clearInterval(id);
    };
  }, []);
  return ready ? (
    <div className="notice new-version" role="status">
      {t("A new version is ready.")}
      <button type="button" onClick={() => mayDiscard(hasUnsaved()) && location.reload()}>
        {t("Update")}
      </button>
    </div>
  ) : null;
}
