import { locales, preferredLocale, translator, type Locale } from "./i18n";
import { useEffect, useState } from "react";
import {
  Eye,
  Moon,
  Sun,
  RotateCcw,
  CheckCheck,
  Pause,
  Play,
  Sparkles,
  X,
  Send,
  Maximize2,
  Minimize2,
} from "lucide-react";
import { initial, restore, serialize, split } from "./model";
import { Controls } from "./components/Controls";
import { Tile } from "./components/Tile";
import { keyboard } from "./telegram";

const staticOnly = location.hostname.endsWith(".tgcloud.ai");
const tg = window.Telegram?.WebApp;
const app = keyboard(tg, window.location);
export function App() {
  const [locale, setLocale] = useState(preferredLocale);
  const t = translator(locale);
  const [data, set] = useState(() => ({
    ...restore(),
    ...(staticOnly ? { animation: initial.animation } : {}),
    text: t("You got this!"),
  }));
  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);
  function chooseLanguage(next: Locale) {
    setLocale(next);
    try {
      localStorage.setItem("popglyph-language", next);
    } catch {
      /* Optional storage */
    }
  }
  const [dark, theme] = useState<boolean | null>(null);
  const [scheme, setScheme] = useState(tg?.colorScheme);
  const [large, zoom] = useState(false);
  const [paused, pause] = useState(false);
  const [failure, fail] = useState(false);
  const { style, animation, text } = data;
  const words = split(text);
  let raw = "",
    error = "";
  try {
    raw = serialize(data, t);
  } catch (e) {
    error = (e as Error).message;
  }
  useEffect(() => {
    tg?.ready();
    app?.expand();
    const changed = () => setScheme(tg?.colorScheme);
    tg?.onEvent?.("themeChanged", changed);
    return () => tg?.offEvent?.("themeChanged", changed);
  }, []);
  useEffect(() => {
    try {
      localStorage.setItem("editor-v1", JSON.stringify({ style, animation }));
    } catch {
      /* Storage may be disabled in WebViews. */
    }
  }, [style, animation]);
  function send() {
    if (!app || !raw) return;
    try {
      app.sendData(raw);
    } catch {
      fail(true);
    }
  }
  const tiles =
    !error &&
    words.map((word, i) => (
      <Tile key={i} {...{ word, style, animation, paused }} />
    ));
  return (
    <div
      className={
        dark === null
          ? scheme === "dark"
            ? "page dark telegram"
            : "page"
          : "page " + (dark ? "dark" : "light")
      }
    >
      <header>
        <div className="brand">
          <img src={new URL("./vinyl.png", import.meta.url).href} alt="" />
          PopGlyph
        </div>
        {!app && (
          <small className="badge">
            <Eye size={15} />
            {t("Preview")}
          </small>
        )}
        <select
          className="language"
          aria-label={t("Language")}
          value={locale}
          onChange={(e) => chooseLanguage(e.target.value as Locale)}
        >
          {locales.map((code) => (
            <option key={code} value={code}>
              {code.toUpperCase()}
            </option>
          ))}
        </select>
        <button
          className="icon theme"
          aria-label={t("Switch theme")}
          onClick={() => theme(!(dark ?? scheme === "dark"))}
        >
          <Moon size={19} />
          <Sun size={19} />
        </button>
      </header>
      <main>
        <section className="editor">
          <div className="row">
            <h2>{t("Your phrase")}</h2>
            <small>{[...text].length} / 240</small>
          </div>
          <div className="entry">
            <textarea
              rows={1}
              placeholder={t("Enter a phrase…")}
              aria-label={t("Your phrase")}
              value={text}
              onChange={(e) => set({ ...data, text: e.target.value })}
            />
            {text && (
              <button
                aria-label={t("Clear")}
                onClick={() => set({ ...data, text: "" })}
              >
                <X size={18} />
              </button>
            )}
          </div>
          {error && <p role="alert">{error}</p>}
          <div className="row previewTitle">
            <h2>{t("Preview")}</h2>
            <span className="count">
              {error ? 0 : words.length} {t("emoji")}
            </span>
          </div>
          <div className={"stage" + (large ? " large" : "")}>
            <div className="tools">
              {animation.type !== "none" && (
                <button
                  className="icon"
                  aria-label={paused ? t("Resume") : t("Pause")}
                  onClick={() => pause(!paused)}
                >
                  {paused ? <Play size={16} /> : <Pause size={16} />}
                </button>
              )}
              <button
                className="icon"
                aria-label={t("Toggle zoom")}
                onClick={() => zoom(!large)}
              >
                {large ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
              </button>
            </div>
            <div className="tiles">
              {tiles || <small>{t("Your emoji will appear here")}</small>}
            </div>
          </div>
          <div className="chat">
            <small>
              <Send size={15} />
              {t("In chat")}
            </small>
            <div className="bubble">
              {tiles}
              <time>
                12:34 <CheckCheck size={16} />
              </time>
            </div>
          </div>
        </section>
        <section className="panel">
          <div className="row">
            <h2>{t("Design")}</h2>
            <button
              className="reset"
              onClick={() => {
                set({ ...initial, text });
                pause(false);
              }}
            >
              <RotateCcw size={15} />
              {t("Reset")}
            </button>
          </div>
          <Controls
            staticOnly={staticOnly}
            t={t}
            s={style}
            a={animation}
            update={(v) => set({ ...data, style: { ...style, ...v } })}
            motion={(v) => {
              pause(false);
              set({ ...data, animation: { ...animation, ...v } });
            }}
          />
          <footer>
            <button
              className="create"
              disabled={!app || !!error}
              onClick={send}
            >
              <Sparkles size={20} />
              {t("Create emoji")}
            </button>
            {!app && (
              <small>
                {t(
                  "To publish, tap “Create emoji” on the keyboard in your chat with the bot.",
                )}
              </small>
            )}
            {failure && (
              <p role="alert">
                {t(
                  "Telegram couldn't send your request. Reopen the editor with /start.",
                )}
              </p>
            )}
          </footer>
        </section>
      </main>
    </div>
  );
}
