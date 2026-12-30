// Run after npm run build:pages. Verify the independently built release layout.
import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import { join, resolve } from "node:path";
import { unzipSync } from "fflate";
import { discover } from "../server/catalog.js";

const catalog = JSON.parse(await readFile("dist/projects.json", "utf8"));
const runner = catalog.find((item) => item.id === "build-and-run");
assert.equal(runner.url, "./projects/build-and-run/");
assert.ok(runner.tags.includes("Required"));
const source = await readFile("dist/build-and-run.zip");
const reviewed = (await discover(undefined, { published: true })).find(
  ({ meta }) => meta.id === "build-and-run",
);
assert.deepEqual(
  source,
  reviewed.zip,
  "Pages source must match the reviewed archive",
);
const sourceFiles = unzipSync(source);
for (const entry of [
  "package.json",
  "package-lock.json",
  "vite.config.js",
  "src/main.js",
  "tests/runner.test.js",
])
  assert.ok(sourceFiles[entry], entry);

const output = resolve("dist/projects/build-and-run");
const built = unzipSync(await readFile("dist/build-and-run-build.zip"));
const paths = (await readdir(output, { recursive: true, withFileTypes: true }))
  .filter((entry) => entry.isFile())
  .map((entry) =>
    join(entry.parentPath, entry.name)
      .slice(output.length + 1)
      .replaceAll("\\", "/"),
  )
  .sort();
assert.deepEqual(Object.keys(built).sort(), paths);
for (const path of paths)
  assert.deepEqual(
    Buffer.from(built[path]),
    await readFile(join(output, path)),
    path,
  );
assert.ok(
  paths.some((path) => path.endsWith(".wasm")),
  "WebAssembly compiler asset missing",
);
for (const name of [...Object.keys(sourceFiles), ...paths])
  assert.ok(!name.split("/").includes("node_modules"), name);
const html = await readFile(join(output, "index.html"), "utf8");
const refs = [...html.matchAll(/(?:src|href)="([^"]+)"/g)].map(
  (match) => match[1],
);
assert.ok(refs.length >= 2, "Expected compiled script and stylesheet");
const base = new URL(
  "https://example.test/mini-project-hub/projects/build-and-run/",
);
for (const ref of refs) {
  const url = new URL(ref, base);
  assert.ok(url.href.startsWith(base.href), "Asset escapes runner URL: " + ref);
  assert.ok(
    built[decodeURIComponent(url.pathname.slice(base.pathname.length))],
    ref,
  );
}
console.log(
  "Required runner source/build ZIPs, nested asset URLs and catalog verified.",
);
