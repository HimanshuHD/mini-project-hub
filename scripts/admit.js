import { execFile } from "node:child_process";
import { promisify } from "node:util";
import {
  mkdir,
  writeFile,
  mkdtemp,
  rm,
  readdir,
  rename,
  access,
} from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { unzipSync, strFromU8 } from "fflate";
import { discover } from "../server/catalog.js";
import { buildProject } from "./gallery.js";

const strict = (message) => {
  throw Error(message);
};
const [slug, ...options] = process.argv.slice(2);
const check = slug === "--check-listed";
if (!check && !/^[a-z][a-z0-9-]{0,62}$/.test(slug || ""))
  throw Error("Use npm run admit -- <folder-name>");
const skipRunner =
  check && options.length === 1 && options[0] === "--skip-required-runner";
if (options.length && !skipRunner) throw Error("Unknown admission options");
const source = resolve(check ? "projects" : ".hub-pending");
const candidates = await discover(source, {
  published: check,
  only: check ? undefined : slug,
  report: strict,
});
if (!candidates.length) throw Error("No matching project found.");
async function materialize(dir, files) {
  for (const [path, data] of Object.entries(files)) {
    const target = resolve(dir, path);
    await mkdir(dirname(target), { recursive: true });
    await writeFile(target, data, { flag: "wx" });
  }
}
for (const { meta, zip } of candidates) {
  if (skipRunner && meta.id === "build-and-run") continue;
  const files = unzipSync(zip);
  if (!strFromU8(files["index.html"]).trim())
    throw Error(meta.id + ": empty index.html");
  if (!check) {
    if ((await discover()).some((p) => p.meta.id === meta.id))
      throw Error("Duplicate project ID");
    if ((await readdir("projects")).some((s) => s.toLowerCase() === slug))
      throw Error("Project already exists");
    if (!files["package.json"])
      throw Error("Staged projects must include package.json in the manifest.");
  }
  const work = await mkdtemp(resolve(".hub-check-"));
  const root = resolve(work, "source");
  try {
    await materialize(root, files);
    if (!check && meta.runtime === "vite") {
      const out = resolve(work, "build");
      await buildProject(root, out);
      await access(resolve(out, "index.html"));
    }
    const script =
      files["package.json"] &&
      JSON.parse(strFromU8(files["package.json"])).scripts?.test;
    if (script !== undefined) {
      if (typeof script !== "string" || !script.trim())
        throw Error("Invalid test script");
      const npm = async (args) => {
        const result = await promisify(execFile)(
          process.execPath,
          [process.env.npm_execpath, ...args],
          { cwd: root, timeout: 120000 },
        );
        console.log(result.stdout);
      };
      if (files["package-lock.json"])
        await npm(["ci", "--ignore-scripts", "--no-audit", "--no-fund"]);
      await npm(["test"]);
    } else if (!check) throw Error("Missing npm test script.");
    if (!check) {
      // Only copy the reviewed input, never test output or installed dependencies.
      const clean = resolve(work, "approved");
      await materialize(clean, files);
      await rename(clean, resolve("projects", slug));
    }
    console.log(meta.id + ": " + (check ? "checked" : "added"));
  } finally {
    await rm(work, { recursive: true, force: true });
  }
}
