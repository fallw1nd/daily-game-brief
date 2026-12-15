import type { ImageAsset } from "../types";
import type { WeeklySource } from "./catalog";

// Same publisher is not enough. Only merge the picture attribution into
// the exact linked article that also supplies the image.
export function imageReference(image: ImageAsset | undefined, refs: string[], sources: Readonly<Record<string, WeeklySource>>) {
  return image && refs.find((ref) => sources[ref].links.some((link) => link.url === image.sourceUrl));
}

export function sourceLabel(link: WeeklySource["links"][number], image?: ImageAsset) {
  if (!image || link.url !== image.sourceUrl) return link.label;
  return link.label + (image.credit === link.label ? " · 图源" : " · 图源 " + image.credit);
}
