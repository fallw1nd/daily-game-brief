import { lazy, Suspense, type MouseEvent, type Ref } from "react";
import type { BriefSearchIndex } from "../types";
import "./catchup-header.css";

export interface TopicProps {
  index?: BriefSearchIndex;
  english: boolean;
  error: boolean;
  onRetry: () => void;
  onLocationChange?: (search: string) => void;
  departureRef?: Ref<() => void>;
  onRead?: (event: MouseEvent<HTMLAnchorElement>) => void;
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

// The global navigation stays available even when this lazy bundle fails.
export function Catchup(props: TopicProps) {
  const t = (zh: string, en: string) => (props.english ? en : zh);
  return (
    <section className="cu" id="catchup" tabIndex={-1} aria-labelledby="cu-title">
      <header className="cu-intro">
        <h1 id="cu-title" tabIndex={-1}>
          {t("主题追踪", "Topics")}
        </h1>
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
