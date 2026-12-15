import React from "react";
import ReactDOM from "react-dom/client";
import { preload } from "react-dom";
import { readerCover } from "./lib/reader-cover";
// Keep web font URLs out of the standalone, offline weekly export.
import "./press/type/fonts.css";
import "./reading.css";
import { LoadingPage } from "./components/EditionLoading";
import { readingHref, readingLanguageHref } from "./lib/reading";
import { atEditionTop } from "./lib/reader-location";
import { storedAccent, storedTheme } from "./lib/reading-preferences";

const params = new URLSearchParams(window.location.search);
const reading = params.get("view") !== "classic";
const weekly = reading && params.has("weekly");
const english = !weekly && params.get("lang") === "en";
document.documentElement.lang = english ? "en" : "zh-CN";

// A new Pages release can retire a split chunk after a tab has loaded the
// previous entry point. The recovery page must live in the entry itself.
function alternativeReader() {
  const edition = params.get("edition") || undefined;
  if (weekly) {
    const toEnglish = params.get("backLang") === "en" || params.get("lang") === "en";
    return {
      href: edition || toEnglish ? readingHref(edition, undefined, toEnglish) : import.meta.env.BASE_URL,
      label: toEnglish ? "返回英文日报" : "返回日报",
    };
  }
  // Keep the original issue, filters and fragment on a failed daily route.
  // A weekly fragment has a different meaning in the daily reader.
  const url = new URL(window.location.href);
  url.searchParams.delete("weekly");
  url.searchParams.delete("backLang");
  if (reading) {
    url.searchParams.set("view", "classic");
    return { href: url.pathname + url.search + url.hash, label: english ? "Classic reader" : "打开经典版" };
  }
  return { href: readingLanguageHref(url, edition, english), label: english ? "Daily reader" : "返回头版" };
}

function RouteRecovery() {
  const { href, label } = alternativeReader();
  return (
    <div className="reading-app r-loading-page" data-theme={storedTheme()} data-accent={storedAccent()}>
      <main className="r-recovery" role="alert">
        <h1>{weekly ? "周刊暂时无法读取" : english ? "The reader could not be loaded" : "暂时无法打开简报"}</h1>
        <div className="r-recovery-actions">
          <button className="r-button" onClick={() => window.location.reload()}>
            {english ? "Try again" : "重试"}
          </button>
          <a href={href}>{label}</a>
        </div>
      </main>
    </div>
  );
}

const failedImport = () => ({ default: RouteRecovery });
const WeeklyApp = React.lazy(() => import("./weekly/WeeklyApp").catch(failedImport));
const ReadingApp = React.lazy(() => {
  const reader = import("./ReadingApp");
  // Give the reader code a head start, then overlap the cover with the
  // remaining modules. Other routes need their own issue or section first.
  const home = !english && !params.has("edition") && !params.has("catchup") && !params.has("q");
  if (readerCover && home && atEditionTop(window.location)) {
    preload(readerCover.href, {
      as: "image",
      fetchPriority: "low",
      imageSrcSet: readerCover.sources?.srcSet,
      imageSizes: readerCover.sources?.sizes,
    });
  }
  return reader.catch(failedImport);
});
const App = React.lazy(() => import("./App").catch(failedImport));
const EnglishApp = React.lazy(() => import("./EnglishApp").catch(failedImport));

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <React.Suspense fallback={<LoadingPage english={english} />}>
      {weekly ? <WeeklyApp /> : reading ? <ReadingApp english={english} /> : english ? <EnglishApp /> : <App />}
    </React.Suspense>
  </React.StrictMode>
);
