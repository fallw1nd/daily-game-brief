import { useState } from "react";
import { ArrowUpRight } from "@phosphor-icons/react";
import type { BriefEntry, ImageAsset } from "../types";
import { calendarTitle } from "../lib/calendar-title";
import type { CalendarCard } from "../lib/calendar-cards";
import { CalendarSource } from "./CalendarSource";

function mediaUrl(url: string) {
  return /^(https?:|data:|blob:)/.test(url) ? url : import.meta.env.BASE_URL + url.replace(/^\/+/, "");
}

interface ImageProps {
  asset?: ImageAsset;
  kind: "editorial" | "cover";
  presentation?: "lead" | "feature" | "standard" | "cover";
  title: string;
  unavailableNote?: string;
  eager?: boolean;
  english?: boolean;
  creditedBelow?: boolean;
}

export function EditorialImage(props: ImageProps) {
  return <ImageRequest key={props.asset?.url} {...props} />;
}

function ImageRequest({
  asset,
  kind,
  presentation = kind === "cover" ? "cover" : "standard",
  title,
  unavailableNote,
  eager = false,
  english,
  creditedBelow,
}: ImageProps) {
  const fallback = mediaUrl(kind === "cover" ? "media/fallback/cover.svg" : "media/fallback/editorial.svg");
  const requested = asset?.url ? mediaUrl(asset.url) : fallback;
  const [failed, setFailed] = useState(false);
  const placeholder = !asset || asset.placeholder || failed;
  const aspect = asset?.aspect ?? (kind === "cover" ? "portrait" : "landscape");

  return (
    <figure
      className={`media-slot media-slot--${kind} media-slot--role-${presentation} ${placeholder ? "media-slot--placeholder" : ""} media-slot--aspect-${aspect}`}
    >
      <span className="media-slot__visual">
        <img
          src={failed ? fallback : requested}
          alt={placeholder ? title + (english ? ": no verified image available" : "：暂无可核实配图") : asset.alt}
          loading={eager ? "eager" : "lazy"}
          fetchPriority={eager ? "high" : "auto"}
          onError={() => setFailed(true)}
        />
        {placeholder && (
          <span className="media-pending" title={unavailableNote}>
            {english ? "No verified image" : "暂无可核实配图"}
          </span>
        )}
      </span>
      {!placeholder && !creditedBelow && kind === "editorial" && (
        <figcaption>
          <span>{asset.credit}</span>
          <a href={asset.sourceUrl} target="_blank" rel="noreferrer">
            {english ? "Image source" : "图源"}
            <ArrowUpRight aria-hidden="true" />
          </a>
        </figcaption>
      )}
    </figure>
  );
}

const roles = {
  primary: ["一手", "Primary"],
  secondary: ["补充", "Secondary"],
  discovery: ["线索", "Discovery"],
};

interface SupportProps {
  entry: BriefEntry;
  index: number;
  title: string;
  english?: boolean;
}

export function StorySupport({ entry, index, title, english }: SupportProps) {
  const image = entry.images?.[0];
  // Combine a photo and report only when they link to exactly the same page.
  const credit = image && !image.placeholder && entry.sources.find((source) => source.url === image.sourceUrl);
  return (
    <aside className="story-row__support">
      <EditorialImage
        asset={image}
        kind="editorial"
        presentation={index === 0 ? "feature" : "standard"}
        title={title}
        unavailableNote={entry.imageNote}
        english={english}
        creditedBelow={!!credit}
      />
      <div className="story-row__evidence">
        <div className="source-list">
          {entry.sources.map((source) => (
            <a key={source.kind + source.url} href={source.url} target="_blank" rel="noreferrer">
              <span>{roles[source.kind][english ? 1 : 0]}</span>
              <bdi>
                {source.label}
                {image && source === credit && (
                  <>
                    {english ? " · Image" : " · 图源"}
                    {source.label !== image.credit && " · " + image.credit}
                  </>
                )}
              </bdi>
              <ArrowUpRight aria-hidden="true" />
            </a>
          ))}
        </div>
        <details>
          <summary>{english ? "Verification" : "核验说明"}</summary>
          <p>{entry.verification}</p>
        </details>
      </div>
    </aside>
  );
}

export function ClassicRelease({ item, variants, english = false }: CalendarCard & { english?: boolean }) {
  const name = calendarTitle(item.title, english);
  return (
    <article className="upcoming-item">
      <EditorialImage asset={item.cover} kind="cover" title={name.primary} unavailableNote={item.coverNote} english={english} />
      <div className="upcoming-item__body">
        <time>{item.date}</time>
        <h3 lang={name.primaryLang}>{name.primary}</h3>
        {name.original && <p lang={name.originalLang ?? "en"}>{name.original}</p>}
        {variants.map((variant) => (
          <div className="calendar-platform-record" key={variant.id} data-calendar-record={variant.id}>
            <div>
              <span>{variant.platforms.join(" / ")}</span>
              <span>{variant.releaseType}</span>
              <span>{variant.region}</span>
            </div>
            <CalendarSource source={variant.source} context={name.primary + " · " + variant.platforms.join(" / ")} />
          </div>
        ))}
      </div>
    </article>
  );
}
