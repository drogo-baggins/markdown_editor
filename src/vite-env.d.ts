/// <reference types="vite/client" />

// Allow importing CSS files as URLs via Vite's `?url` suffix.
declare module "*.css?url" {
  const src: string;
  export default src;
}
