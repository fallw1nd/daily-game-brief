import { ArrowUpRight } from "@phosphor-icons/react";
import type { SourceLink } from "../types";

// A joint credit can name several publishers or stores, but the archive
// supplies a single destination. Keep both pieces of information explicit.
function destination({ label, url }: SourceLink) {
  if (!label.includes(" / ")) return;
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return;
  }
}

export function CalendarSource({ source, context, className }: { source: SourceLink; context: string; className?: string }) {
  const host = destination(source);
  return (
    <>
      {host && <span className="calendar-credit">{source.label}</span>}
      <a
        className={className}
        href={source.url}
        target="_blank"
        rel="noreferrer"
        aria-label={[host, source.label, context].filter(Boolean).join(" · ")}
      >
        {host || source.label}
        <ArrowUpRight aria-hidden="true" />
      </a>
    </>
  );
}
