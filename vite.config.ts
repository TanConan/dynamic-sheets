import { fileURLToPath, URL } from "node:url";

import vue from "@vitejs/plugin-vue";
import Icons from "unplugin-icons/vite";
import { defineConfig } from "vite";
import vueDevTools from "vite-plugin-vue-devtools";

export default defineConfig({
  base: "/dynamic-sheets/",
  plugins: [
    vue({ template: { compilerOptions: { isCustomElement: (tag) => tag === "selectedcontent" } } }),
    vueDevTools(),
    Icons({ compiler: "vue3" }),
  ],
  define: {
    __VUE_I18N_FULL_INSTALL__: true,
    __VUE_I18N_LEGACY_API__: false,
    __INTLIFY_PROD_DEVTOOLS__: false,
  },
  build: {
    target: "esnext",
    cssTarget: ["chrome135", "safari26", "ios26"],
  },
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },
  css: {
    preprocessorOptions: {
      scss: {
        additionalData: `
          @use "@/assets/styles/variables" as *;
          @use "@/assets/styles/mixins" as *;`,
      },
    },
  },
});
