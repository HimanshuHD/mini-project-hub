// Run after npm run build:pages. Verify the independently built release layout.
import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import { join, resolve } from "node:path";
import { unzipSync } from "fflate";
import { analyzeProject } from "../projects/build-and-run/src/services/projectAnalyzer.js";
import { readZip } from "../projects/build-and-run/src/utils/files.js";
import { discover } from "../server/catalog.js";

const catalog = JSON.parse(await readFile("dist/projects.json", "utf8"));
const runner = catalog.find((item) => item.id === "build-and-run");
assert.equal(runner.url, "./projects/build-and-run/");
assert.ok(runner.tags.includes("Required"));
const source = await readFile("dist/build-and-run.zip");
const reviewed = (await discover(undefined, { published: true })).find(
  ({ meta }) => meta.id === "build-and-run",
);
assert.ok(
  source.equals(reviewed.zip),
  "Pages source must match the reviewed archive",
);
const sourceFiles = unzipSync(source);
for (const entry of [
  "package.json",
  "package-lock.json",
  "vite.config.js",
  "src/main.js",
  "src/services/projectAnalyzer.js",
  "src/services/runtimeContract.js",
  "src/services/browserEngine.js",
  "src/services/nodepod/boot.js",
  "src/services/nodepod/adapter.js",
  "tests/nodepod.test.js",
  "src/components/ReadOnlyCodeViewer.vue",
  "src/components/OutputTabs.vue",
  "src/components/RuntimeLogs.vue",
  "src/composables/usePreviewFocus.js",
  "src/utils/outputWorkspace.js",
  "tests/outputWorkspace.test.js",
  "src/services/sourceExplorer.js",
  "tests/sourceExplorer.test.js",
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
  assert.ok(
    Buffer.from(built[path]).equals(await readFile(join(output, path))),
    path,
  );
assert.ok(
  paths.some((path) => path.endsWith(".wasm")),
  "WebAssembly compiler asset missing",
);
assert.ok(
  paths.some((path) => /__worker__-.*\.js$/.test(path)),
  "Nodepod worker missing",
);
const license = paths.find((path) => /nodepod-LICENSE-.*\.txt$/.test(path));
assert.ok(license, "Nodepod license missing");
assert.match(
  Buffer.from(built[license]).toString(),
  /Commons Clause License Condition/,
);
assert.ok(
  paths.some((path) => /ReadOnlyCodeViewer-.*\.js$/.test(path)),
  "Lazy viewer chunk missing",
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

// Exercise the real reviewed catalog source archives through the same analyzer.
for (const [id, candidate] of [
  ["solar", "lightweight-browser"],
  ["orbit", "lightweight-browser"],
  ["focus", "lightweight-browser"],
  ["nearby", "host-review"],
]) {
  const files = readZip(await readFile("dist/" + id + ".zip"));
  const report = analyzeProject(files);
  assert.equal(report.previewCandidate, candidate, id);
  assert.equal(report.launchPolicy, "not-selected");
  if (id === "nearby") {
    assert.equal(report.publishingRuntime.declared, "static");
    assert.ok(report.requiredCapabilities.includes("host-review"));
  }
}
console.log("Reviewed consumer archives passed shared capability analysis.");
