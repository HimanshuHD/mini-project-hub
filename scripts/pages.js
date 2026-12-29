import { build } from "vite";
import { mkdir, writeFile, mkdtemp, rm, access } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { unzipSync } from "fflate";
import { discover } from "../server/catalog.js";
import { pack } from "../server/archive.js";

await build({ base: "./", mode: "pages" });
const projects = [];
const work = await mkdtemp(resolve(".pages-"));
try {
  for (const { meta, zip } of await discover(undefined, { published: true })) {
    const { id } = meta;
    const root =
      meta.runtime === "static"
        ? resolve("dist/projects", id)
        : resolve(work, id);
    const outDir = resolve("dist/projects", id);
    await mkdir(root, { recursive: true });

    for (const [path, data] of Object.entries(unzipSync(zip))) {
      await mkdir(dirname(resolve(root, path)), { recursive: true });
      await writeFile(resolve(root, path), data);
    }
    if (meta.runtime === "vite") {
      await build({
        root,
        base: "./",
        configFile: false,
        envFile: false,
        build: { outDir, emptyOutDir: true },
      });
    }
    await access(resolve(outDir, "index.html"));
    await writeFile("dist/" + id + ".zip", zip);
    await writeFile("dist/" + id + "-build.zip", await pack(outDir));
    projects.push({
      ...meta,
      url: "./projects/" + id + "/",
      sample: true,
      status: "Ready",
      created: projects.length,
    });
  }
  await writeFile("dist/projects.json", JSON.stringify(projects));
} finally {
  await rm(work, { recursive: true, force: true });
}
