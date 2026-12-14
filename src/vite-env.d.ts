/// <reference types="vite/client" />

declare module "virtual:reader-thumbnails" {
  const thumbnails: Readonly<Record<string, string | undefined>>;
  export default thumbnails;
}
