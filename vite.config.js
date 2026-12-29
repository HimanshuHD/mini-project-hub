import { defineConfig } from "vite";
import vue from "@vitejs/plugin-vue";
import { readFile } from "node:fs/promises";
import { zipSync } from "fflate";

// Explicit export list keeps local files and secrets out of Pages.
async function nearbyAssets() {
  const names = [
    "index.html",
    "server.mjs",
    "package.json",
    "README.md",
    "Start.cmd",
    "check.mjs",
    "transfer-test.mjs",
  ];
  const files = {};
  for (const name of names) {
    files[name] = await readFile(
      new URL("./projects/nearby/" + name, import.meta.url),
    );
  }
  return {
    "projects/nearby/index.html": files["index.html"],
    "nearby.zip": zipSync(files),
  };
}

const nearby = {
  name: "nearby-standalone",
  configureServer(server) {
    server.middlewares.use(async (req, res, next) => {
      if (req.url !== "/nearby.zip") return next();
      try {
        res.setHeader("Content-Type", "application/zip");
        res.end((await nearbyAssets())["nearby.zip"]);
      } catch (error) {
        next(error);
      }
    });
  },
  async generateBundle() {
    for (const [fileName, source] of Object.entries(await nearbyAssets())) {
      this.emitFile({ type: "asset", fileName, source });
    }
  },
};
export default defineConfig({ plugins: [vue(), nearby] });
