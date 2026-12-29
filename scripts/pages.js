import { gallery } from "./gallery.js";
import { build } from "vite";
import { mkdir, writeFile, mkdtemp, rm, access } from "node:fs/promises";
import { resolve } from "node:path";
import { unzipSync } from "fflate";
import { sampleZip } from "../server/samples.js";
import { pack } from "../server/archive.js";

await build({ base: "./", mode: "pages" });
const projects = [];
const work = await mkdtemp(resolve(".pages-"));
try {
  for (const [name, stack] of [
    ["Solar Drift", "HTML"],
    ["Orbit Lab", "JavaScript"],
    ["Focus Timer", "Vue"],
  ]) {
    const id = name.split(" ")[0].toLowerCase();
    const root = resolve(work, id);
    const outDir = resolve("dist/projects", id);
    await mkdir(root);
    const zip = await sampleZip(name);
    for (const [path, data] of Object.entries(unzipSync(zip))) {
      await writeFile(resolve(root, path), data);
    }
    if (stack === "HTML") {
      await mkdir(outDir, { recursive: true });
      for (const [path, data] of Object.entries(unzipSync(zip)))
        await writeFile(resolve(outDir, path), data);
    } else {
      await build({
        root,
        base: "./",
        configFile: false,
        build: { outDir, emptyOutDir: true },
      });
    }
    await access(resolve(outDir, "index.html"));
    await writeFile("dist/" + id + ".zip", zip);
    await writeFile("dist/" + id + "-build.zip", await pack(outDir));
    projects.push({
      id,
      name,
      stack,
      url: "./projects/" + id + "/",
      sample: true,
      status: "Ready",
      created: projects.length,
    });
  }
  await gallery(projects);
  await writeFile("dist/projects.json", JSON.stringify(projects));
} finally {
  await rm(work, { recursive: true, force: true });
}
