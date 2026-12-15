import { useState, type CSSProperties } from "react";
import { ArrowUpRight, ImageSquare } from "@phosphor-icons/react";
import type { ImageAsset } from "../types";

const mediaUrl = (url: string) => (/^https?:/.test(url) ? url : import.meta.env.BASE_URL + url.replace(/^\/+/, ""));

type PhotoProps = {
  asset?: ImageAsset;
  localSource?: string;
  lead?: boolean;
  cover?: boolean;
  english: boolean;
  preview?: boolean;
  thumbnail?: string;
  sources?: { srcSet: string; sizes: string };
};

export function Photo({ asset, localSource, thumbnail, ...options }: PhotoProps) {
  if (!asset || asset.placeholder) return null;
  // Offline weekly exports may replace the URL for an unchanged asset. Scope
  // load/error state to the actual request, including A → B → A retries.
  const src = localSource ?? mediaUrl(asset.url);
  return <PhotoRequest key={`${src}|${thumbnail ?? ""}`} asset={asset} src={src} thumbnail={thumbnail} {...options} />;
}

function PhotoRequest({
  asset,
  src,
  lead,
  cover,
  english,
  preview,
  thumbnail,
  sources,
}: Omit<PhotoProps, "localSource"> & { asset: ImageAsset; src: string }) {
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [fallback, setFallback] = useState(false);
  const imageUrl = !fallback && thumbnail ? thumbnail : src;
  if (state === "error" && cover)
    return (
      <figure className="r-photo r-photo--cover r-cover-unavailable">
        <ImageSquare />
        <span role="status">{english ? "Cover unavailable" : "封面暂不可用"}</span>
      </figure>
    );
  if (state === "error")
    return (
      <span className="r-photo-error" role="status">
        {english ? "Image temporarily unavailable" : "图片暂时无法加载"}
      </span>
    );
  const aspect = cover ? (asset.aspect ?? "portrait") : "landscape";
  const [width, height] = !cover ? [800, 450] : aspect === "square" ? [160, 160] : aspect === "portrait" ? [114, 160] : [160, 90];
  return (
    <figure className={`r-photo${cover ? " r-photo--cover" : ""}`}>
      <span className="r-photo-frame" style={{ "--r-photo-aspect": `${width} / ${height}` } as CSSProperties}>
        <img
          sizes={fallback ? undefined : sources?.sizes}
          srcSet={fallback ? undefined : sources?.srcSet}
          src={imageUrl}
          alt={asset.alt}
          width={width}
          height={height}
          decoding="async"
          data-loaded={state === "ready"}
          loading={lead ? "eager" : "lazy"}
          fetchPriority={lead ? "high" : "auto"}
          onLoad={() => setState("ready")}
          onError={({ currentTarget }) => {
            const failedVariant = sources && !fallback && currentTarget.currentSrc !== currentTarget.src;
            if (imageUrl !== src || failedVariant) setFallback(true);
            else setState("error");
          }}
        />
      </span>
      {!cover && !preview && (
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
