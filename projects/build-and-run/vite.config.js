import { fileURLToPath, URL } from "node:url";
import { defineConfig } from "vite";
import vue from "@vitejs/plugin-vue";

export default defineConfig({
  base: "./",
  plugins: [vue()],
  build: {
    rollupOptions: {
      output: {
        assetFileNames: (asset) =>
          asset.names.includes("LICENSE")
            ? "assets/nodepod-LICENSE-[hash].txt"
            : "assets/[name]-[hash][extname]",
      },
    },
  },
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
});
