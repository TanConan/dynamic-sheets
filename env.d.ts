/// <reference types="vite/client" />
/// <reference types="unplugin-icons/types/vue" />

declare module "~icons/lucide/*?raw" {
  const svg: string;
  export default svg;
}

declare module "~icons/game-icons/*?raw" {
  const svg: string;
  export default svg;
}

interface ImportMetaEnv {
  readonly VITE_GOOGLE_CLIENT_ID?: string;
  readonly VITE_GOOGLE_API_KEY?: string;
  readonly VITE_GOOGLE_APP_ID?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
