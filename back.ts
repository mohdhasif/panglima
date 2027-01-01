import { t } from "./i18n";
import { useEffect, useRef } from "react";
// Each open layer (a page, menu or form) owns one browser history entry, so the
// phone's Back button closes the top layer instead of leaving the app.
type Layer = { close: () => void; dirty: () => boolean };
const layers: Layer[] = [];
let depth = Number(history.state?.pl) || 0,
  moving = false,
  queued = false;
export const hasUnsaved = () => layers.some((x) => x.dirty());
export const mayDiscard = (dirty: boolean) =>
  !dirty || confirm(t("Discard unsaved changes?"));
function sync() {
  queued = false;
  if (moving) return;
  while (depth < layers.length) history.pushState({ pl: ++depth }, "");
  if (depth > layers.length) {
    moving = true;
    history.go(layers.length - depth);
  }
}
// Waits for the render to finish, so replacing one layer with another is a no-op.
function schedule() {
  if (queued) return;
  queued = true;
  setTimeout(sync);
}
history.scrollRestoration = "manual";
schedule(); // A reload keeps old entries although every layer is closed.
addEventListener("popstate", (e) => {
  depth = Number(e.state?.pl) || 0;
  if (moving) moving = false;
  else
    while (layers.length > depth) {
      const top = layers[layers.length - 1];
      if (!mayDiscard(top.dirty())) break;
      layers.pop();
      top.close();
    }
  schedule();
});
addEventListener("beforeunload", (e) => {
  if (layers.some((x) => x.dirty())) e.preventDefault();
});
export function useBack(
  open: boolean,
  close: () => void,
  dirty: () => boolean = () => false,
) {
  const latest = useRef({ close, dirty });
  latest.current = { close, dirty };
  useEffect(() => {
    if (!open) return;
    const layer = {
      close: () => latest.current.close(),
      dirty: () => latest.current.dirty(),
    };
    layers.push(layer);
    schedule();
    return () => {
      const i = layers.indexOf(layer);
      if (i >= 0) layers.splice(i, 1);
      schedule();
    };
  }, [open]);
}
