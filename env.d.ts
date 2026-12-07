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
