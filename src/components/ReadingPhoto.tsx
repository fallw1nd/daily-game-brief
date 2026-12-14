import { useState, type CSSProperties } from "react";
import { ArrowUpRight, ImageSquare } from "@phosphor-icons/react";
import type { ImageAsset } from "../types";

const mediaUrl = (url: string) => (/^https?:/.test(url) ? url : import.meta.env.BASE_URL + url.replace(/^\/+/, ""));

export function Photo({
  asset,
  localSource,
  lead = false,
  cover = false,
  english,
  preview = false,
}: {
  asset?: ImageAsset;
  localSource?: string;
  lead?: boolean;
  cover?: boolean;
  english: boolean;
  preview?: boolean;
}) {
  const [failedUrl, setFailedUrl] = useState("");
  const [loadedUrl, setLoadedUrl] = useState("");
  if (!asset || asset.placeholder) return null;
  if (failedUrl === asset.url && cover)
    return (
      <figure className="r-photo r-photo--cover r-cover-unavailable">
        <ImageSquare />
        <span role="status">{english ? "Cover unavailable" : "封面暂不可用"}</span>
      </figure>
    );
  if (failedUrl === asset.url)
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
          key={asset.url}
          src={localSource ?? mediaUrl(asset.url)}
          alt={asset.alt}
          width={width}
          height={height}
          decoding="async"
          data-loaded={loadedUrl === asset.url}
          loading={lead ? "eager" : "lazy"}
          fetchPriority={lead ? "high" : "auto"}
          onLoad={() => setLoadedUrl(asset.url)}
          onError={() => setFailedUrl(asset.url)}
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
