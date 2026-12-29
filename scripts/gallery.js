import { readdir, readFile, writeFile, mkdir } from "node:fs/promises";
import { resolve } from "node:path";
import { build } from "vite";
import vue from "@vitejs/plugin-vue";
import { pack } from "../server/archive.js";
import { unpack, slugFor } from "../src/runner/files.js";
import { zipSync } from "fflate";
export async function gallery(projects) {
  for (const dir of await readdir("projects", { withFileTypes: true })) {
    if (!dir.isDirectory() || dir.name.startsWith(".")) continue;
    const id = slugFor(dir.name);
    if (dir.name !== id)
      throw Error("Use lowercase project slugs: " + dir.name);
    const root = resolve("projects", id),
      outDir = resolve("dist/projects", id);
    const files = unpack(await pack(root));
    const html = await readFile(resolve(root, "index.html"), "utf8");
    const module = /<script\b[^>]*\btype\s*=\s*["']?module\b/i.test(html);
    if (module) {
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
    } else {
      for (const [path, bytes] of Object.entries(files)) {
        const dest = resolve(outDir, path);
        await mkdir(resolve(dest, ".."), { recursive: true });
        await writeFile(dest, bytes);
      }
    }
    await writeFile("dist/" + id + ".zip", zipSync(files));
    await writeFile("dist/" + id + "-build.zip", await pack(outDir));
    projects.push({
      id,
      name: id.replaceAll("-", " "),
      stack: Object.keys(files).some((f) => f.endsWith(".vue"))
        ? "Vue"
        : module
          ? "JavaScript"
          : "HTML",
      url: "./projects/" + id + "/",
      status: "Ready",
      created: projects.length,
    });
  }
}
