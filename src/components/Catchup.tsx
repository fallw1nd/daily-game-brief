import { lazy, Suspense } from "react";
import { ArrowLeft } from "@phosphor-icons/react";
import type { BriefSearchIndex } from "../types";
import "./catchup-header.css";

export interface TopicProps {
  index?: BriefSearchIndex;
  english: boolean;
  error: boolean;
  onRetry: () => void;
  onLocationChange?: (search: string) => void;
}

function TimelineFailure({ english }: TopicProps) {
  return (
    <div className="cu-empty" role="alert">
      <h2>{english ? "Topics could not be loaded" : "暂时无法打开主题追踪"}</h2>
      <button className="r-button" onClick={() => window.location.reload()}>
        {english ? "Try again" : "重试"}
      </button>
    </div>
  );
}

const Timeline = lazy(() => import("./TopicTimeline").catch(() => ({ default: TimelineFailure })));

// Keep the focus target and the way back available while the filters and
// results load in parallel with the search index, even after a deployment.
export function Catchup({ onClose, ...props }: TopicProps & { onClose: () => void }) {
  const t = (zh: string, en: string) => (props.english ? en : zh);
  return (
    <section className="cu" id="catchup" tabIndex={-1} aria-labelledby="cu-title">
      <header className="cu-intro">
        <h1 id="cu-title" tabIndex={-1}>
          {t("主题追踪", "Topics")}
        </h1>
        <button className="cu-back" onClick={onClose}>
          <ArrowLeft aria-hidden="true" />
          {t("回到日报", "Back to the daily brief")}
        </button>
      </header>
      <Suspense
        fallback={
          <p role="status" className="cu-empty">
            {t("主题加载中…", "Loading indexed stories…")}
          </p>
        }
      >
        <Timeline {...props} />
      </Suspense>
    </section>
  );
}
