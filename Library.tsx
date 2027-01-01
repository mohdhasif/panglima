import { t } from "./i18n";
import { Working } from "./progress";
import React, { useState, useEffect, useRef } from "react";
import {
  Send,
  BookOpen,
  Clapperboard,
  Video,
  LibraryBig,
  ArrowUpRight,
  RefreshCw,
  Link2,
} from "lucide-react";
import "./library.css";

const resources = [
  {
    id: "telegram",
    title: "Telegram Panglima",
    icon: Send,
    description: "Follow community updates and announcements.",
    action: "Open Telegram",
  },
  {
    id: "ebook",
    title: "E-book",
    icon: BookOpen,
    description: "Read the study material at your own pace.",
    action: "Read e-book",
  },
  {
    id: "video",
    title: "E-video",
    icon: Clapperboard,
    description: "Watch recorded lessons from your mentor.",
    action: "Watch video",
  },
  {
    id: "zoom",
    title: "Zoom",
    icon: Video,
    description: "Join the next live session with your mentor.",
    action: "Join Zoom",
  },
];
type Links = Record<string, string>;
function safeLink(value: string) {
  try {
    const url = new URL(value.trim());
    if (
      url.protocol !== "https:" ||
      url.username ||
      url.password ||
      url.port ||
      url.href.length > 2048 ||
      !/^https:\/\/[a-z0-9.-]+([/?#]\S*)?$/i.test(url.href)
    )
      return "";
    return url.href;
  } catch {
    return "";
  }
}
export default function Library({
  api,
  manager = false,
  demo = false,
}: {
  api: any;
  manager?: boolean;
  demo?: boolean;
}) {
  const [links, setLinks] = useState<Links | null>(null),
    [editing, edit] = useState(""),
    [draft, change] = useState(""),
    [busy, setBusy] = useState(false),
    [msg, say] = useState(""),
    [err, fail] = useState("");
  const guard = useRef(false);
  async function sync(p?: { resource: string; url: string }, silent = false) {
    if (guard.current) return;
    guard.current = true;
    if (!silent) {
      setBusy(true);
      say("");
      fail("");
    }
    try {
      const result = await api("library", p ?? {});
      if (!result || typeof result !== "object" || Array.isArray(result))
        throw Error();
      setLinks(result);
      fail("");
      if (p) {
        edit("");
        say(p.url ? "Link saved." : "Link removed.");
      }
    } catch {
      if (!p) setLinks(null);
      fail(
        p
          ? "Could not save. Check the link and try again."
          : "Library unavailable. Refresh to try again.",
      );
    } finally {
      guard.current = false;
      setBusy(false);
    }
  }
  useEffect(() => {
    sync();
    if (manager) return;
    function update() {
      if (!document.hidden) sync(undefined, true);
    }
    const timer = setInterval(update, 30000);
    window.addEventListener("focus", update);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", update);
    };
  }, []);
  function save(id: string) {
    const url = safeLink(draft);
    if (!url)
      return fail("Enter a valid HTTPS link without a username or password.");
    sync({ resource: id, url });
  }
  return (
    <div className="pl-library">
      <div className="lib-head">
        <div>
          <h2>
            <LibraryBig size={21} />
            {t("Library")}
          </h2>
          <p>
            {manager
              ? t("Add, update or remove links anytime. Students see changes within 30 seconds.")
              : t("Study resources and live sessions from your mentor.")}
          </p>
          {manager && demo && (
            <p className="lib-hint">
              {t("Demo only. Use sample links. Changes stay in your demo session.")}
            </p>
          )}
        </div>
        <button
          type="button"
          title={t("Refresh library")}
          aria-label={t("Refresh library")}
          disabled={busy || !!editing}
          onClick={() => sync()}
        >
          <RefreshCw size={16} />
        </button>
      </div>
      {err && <p role="alert">{t(err)}</p>}
      {msg && <p role="status">{t(msg)}</p>}
      {!links && !err && <p>{t("Loading library…")}</p>}
      {links && (
        <div className="lib-grid">
          {resources.map(({ id, title, icon: Icon, description, action }) => {
            const href = safeLink(links[id] || "");
            return (
              <div key={id} className="lib-box" data-library={id}>
                <div className="lib-row">
                  <div className="lib-icon">
                    <Icon size={23} />
                  </div>
                </div>
                <h3>{t(title)}</h3>
                <p>{t(description)}</p>
                {manager && href && (
                  <div className="lib-address" title={href}>
                    {href}
                  </div>
                )}
                {manager && editing === id ? (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      save(id);
                    }}
                  >
                    <label>
                      {t("{title} link", { title: t(title) })}
                      <input
                        type="url"
                        autoFocus
                        autoComplete="off"
                        required
                        maxLength={2048}
                        value={draft}
                        onChange={(e) => change(e.target.value)}
                        placeholder={t("https://…")}
                      />
                    </label>
                    <div className="lib-row">
                      <button className="lib-cta" disabled={busy}>
                        <Working on={busy} text="Saving…">
                          {t("Save link")}
                        </Working>
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => {
                          edit("");
                          fail("");
                        }}
                      >
                        {t("Cancel")}
                      </button>
                    </div>
                  </form>
                ) : (
                  <div className="lib-row lib-bottom">
                    {href ? (
                      <a
                        className="lib-cta"
                        href={href}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        {t(action)}
                        <ArrowUpRight size={15} />
                      </a>
                    ) : (
                      !manager && <small>{t("Coming soon")}</small>
                    )}
                    {manager && (
                      <button
                        type="button"
                        disabled={busy || !!editing}
                        onClick={() => {
                          edit(id);
                          change(href);
                          fail("");
                          say("");
                        }}
                      >
                        <Link2 size={15} />
                        {href ? t("Edit link") : t("Add link")}
                      </button>
                    )}
                    {manager && href && (
                      <button
                        type="button"
                        disabled={busy || !!editing}
                        onClick={() =>
                          confirm(t("Remove the {title} link for students?", { title: t(title) })) &&
                          sync({ resource: id, url: "" })
                        }
                      >
                        {t("Remove")}
                      </button>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
