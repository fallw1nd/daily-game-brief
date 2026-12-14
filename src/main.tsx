import React from "react";
import { createPortal } from "react-dom";
import ReactDOM from "react-dom/client";
// Keep web font URLs out of the standalone, offline weekly export.
import "./press/type/fonts.css";
import "./reading.css";
import { LoadingPage } from "./components/EditionLoading";
import { readingHref } from "./lib/reading";
import { storedAccent, storedTheme } from "./lib/reading-preferences";

function LocaleSwitch({ english }: { english: boolean }) {
  const [target, setTarget] = React.useState<HTMLElement | null>(null);

  React.useEffect(() => {
    const resolveTarget = () => setTarget(document.querySelector<HTMLElement>(".topbar"));
    resolveTarget();
    const observer = new MutationObserver(resolveTarget);
    observer.observe(document.body, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, []);

  if (!target) return null;
  const params = new URLSearchParams(window.location.search);
  if (english) params.delete("lang");
  else params.set("lang", "en");
  const query = params.toString();
  const href = import.meta.env.BASE_URL + (query ? `?${query}` : "") + window.location.hash;

  return createPortal(
    <a
      className="locale-toggle theme-toggle interaction-state"
      href={href}
      aria-label={english ? "切换到简体中文" : "Switch to English"}
      title={english ? "简体中文" : "English"}
    >
      <span>{english ? "中文" : "EN"}</span>
    </a>,
    target,
  );
}

const reading = new URLSearchParams(window.location.search).get("view") !== "classic";
const weekly = reading && new URLSearchParams(window.location.search).has("weekly");
function WeeklyRecovery() {
  const params = new URLSearchParams(window.location.search);
  const edition = params.get("edition") || undefined;
  const backToEnglish = params.get("backLang") === "en";
  const daily = edition || backToEnglish ? readingHref(edition, undefined, backToEnglish) : import.meta.env.BASE_URL;
  return <div className="reading-app r-loading-page" data-theme={storedTheme()} data-accent={storedAccent()}>
    <main className="r-recovery" role="alert">
      <h1>周刊暂时无法读取</h1>
      <div className="r-recovery-actions">
        <button className="r-button" onClick={() => window.location.reload()}>重试</button>
        <a href={daily}>{backToEnglish ? "返回英文日报" : "返回日报"}</a>
      </div>
    </main>
  </div>;
}
const WeeklyApp = React.lazy(() => import("./weekly/WeeklyApp").catch(() => ({ default: WeeklyRecovery })));
const ReadingApp = React.lazy(() => import("./ReadingApp"));
const App = React.lazy(() => import("./App"));
const EnglishApp = React.lazy(() => import("./EnglishApp"));
const english = !weekly && new URLSearchParams(window.location.search).get("lang") === "en";
document.documentElement.lang = english ? "en" : "zh-CN";

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <React.Suspense fallback={<LoadingPage english={english} />}>
      {weekly ? <WeeklyApp /> : reading ? <ReadingApp english={english} /> : english ? <EnglishApp /> : <App />}
    </React.Suspense>
    {!reading && <LocaleSwitch english={english} />}
  </React.StrictMode>,
);
