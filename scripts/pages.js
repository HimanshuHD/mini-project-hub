import { buildProject } from "./gallery.js";
import { buildRequiredRunner } from "./required-runner.js";
import { build } from "vite";
import { mkdir, writeFile, mkdtemp, rm, access } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { unzipSync } from "fflate";
import { discover } from "../server/catalog.js";
import { pack } from "../server/archive.js";

const catalog = await discover(undefined, { published: true });
if (
  !catalog.some(
    ({ meta }) => meta.id === "build-and-run" && meta.runtime === "vite",
  )
)
  throw Error("Required Build and Run must be listed as a Vite project.");
await build({ base: "./", mode: "pages" });
const projects = [];
const work = await mkdtemp(resolve(".pages-"));
try {
  for (const { meta, zip } of catalog) {
    const { id } = meta;
    const outDir = resolve("dist/projects", id);
    if (id === "build-and-run") {
      await buildRequiredRunner(zip, outDir);
    } else {
      // Existing consumer publication stays during the on-demand launch migration.
      const root = meta.runtime === "static" ? outDir : resolve(work, id);
      await mkdir(root, { recursive: true });
      for (const [path, data] of Object.entries(unzipSync(zip))) {
        await mkdir(dirname(resolve(root, path)), { recursive: true });
        await writeFile(resolve(root, path), data);
      }
      if (meta.runtime === "vite") await buildProject(root, outDir);
    }
    await access(resolve(outDir, "index.html"));
    await writeFile("dist/" + id + ".zip", zip);
    await writeFile("dist/" + id + "-build.zip", await pack(outDir));
    projects.push({
      ...meta,
      url: "./projects/" + id + "/",
      status: "Ready",
      created: projects.length,
    });
  }
  await writeFile("dist/projects.json", JSON.stringify(projects));
} finally {
  await rm(work, { recursive: true, force: true });
}
