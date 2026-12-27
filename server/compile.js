import { build } from "vite";
import vue from "@vitejs/plugin-vue";
import { join } from "node:path";
import { cp, readFile, symlink } from "node:fs/promises";
import { extract } from "./archive.js";

// Run each build in a disposable directory with the hub's toolchain.
const [source, work, output] = process.argv.slice(2);
const { root, count } = await extract(
  await readFile(source),
  join(work, "source"),
);
console.log("Extracted " + count + " files");
const pkg = await readFile(join(root, "package.json"), "utf8").then(
  JSON.parse,
  (e) => {
    if (e.code !== "ENOENT") throw e;
  },
);
const entry = await readFile(join(root, "index.html"), "utf8");
const isVue = !!(pkg?.dependencies?.vue || pkg?.devDependencies?.vue);
const isModule = /<script\b[^>]*\btype\s*=\s*["']?module\b/i.test(entry);
const stack = isVue ? "Vue" : isModule ? "JavaScript" : "HTML";
console.log("Stack: " + stack);
if (stack === "HTML") {
  console.log("Copying static project");
  await cp(root, output, { recursive: true });
} else {
  await symlink(
    join(process.cwd(), "node_modules"),
    join(work, "node_modules"),
    "junction",
  );
  await build({
    root,
    plugins: [vue()],
    configFile: false,
    envFile: false,
    css: { postcss: { plugins: [] } },
    resolve: { alias: { "@": join(root, "src") } },
    build: { outDir: output, emptyOutDir: false, reportCompressedSize: false },
  });
}
