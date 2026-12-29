import { resolve } from "node:path";
import { build } from "vite";
import vue from "@vitejs/plugin-vue";

export async function buildProject(root, outDir) {
  await build({
    root,
    configFile: false,
    envFile: false,
    base: "./",
    plugins: [vue()],
    resolve: { alias: { "@": resolve(root, "src") } },
    css: { postcss: { plugins: [] } },
    build: { outDir, emptyOutDir: true },
  });
}
