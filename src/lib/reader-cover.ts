import lead from "virtual:reader-lead";

// Use the same candidates for preload and display. An older build must
// still show the image from the actual issue after a new publication.
function currentCover(image: NonNullable<typeof lead>) {
  const { url, preview } = image;
  const href = import.meta.env.BASE_URL + url;
  const sources = preview && {
    srcSet: `${preview.src} ${preview.width}w, ${href} ${preview.sourceWidth}w`,
    // Short landscape screens keep the image next to the headline.
    sizes: "(min-width: 39em) and (max-width: 58em) and (max-height: 480px) 40vw, " +
      "(max-width: 58em) 91vw, (max-width: 72em) 49vw, min(54vw, 734px)",
  };
  return { key: image.key, href, sources };
}

export const readerCover = lead && currentCover(lead);
