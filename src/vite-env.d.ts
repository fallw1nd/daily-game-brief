/// <reference types="vite/client" />

declare module "virtual:reader-lead" {
  const image: {
    key: string;
    url: string;
    preview?: { src: string; width: number; sourceWidth: number };
  } | null;
  export default image;
}

declare module "virtual:reader-thumbnails" {
  const thumbnails: Readonly<Record<string, string | undefined>>;
  export default thumbnails;
}

declare module "virtual:reader-related" {
  export const chineseTopics: ReadonlySet<string>;
  export const englishTopics: ReadonlySet<string>;
}
