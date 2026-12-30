import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { strToU8, zipSync } from "fflate";
import {
  atRoot,
  configFields,
  verifyImport,
  readSource,
  roots,
  prepare,
  suggestions,
} from "../src/importProject.js";
import { discover } from "../server/catalog.js";
import { saveFolder, withManifest } from "../src/checkout.js";

test("HTML folder without npm is discoverable after save and reload", async (t) => {
  const input = ["index.html", ".env"].map((name) =>
    Object.assign(new File(["ok"], name), {
      webkitRelativePath: "demo/" + name,
    }),
  );
  const files = atRoot(await readSource(input), "demo/");
  assert.deepEqual(Object.keys(files), ["index.html"]);
  const { fields } = suggestions(files, "demo");
  const output = prepare(files, {
    ...fields,
    title: "Custom",
    description: "My demo",
  });
  const root = await mkdtemp(join(tmpdir(), "import-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  await mkdir(join(root, "demo"));
  for (const [path, bytes] of Object.entries(output))
    await writeFile(join(root, "demo", path), bytes);
  const [{ meta }] = await discover(root, { published: true });
  assert.equal(meta.name, "Custom");
  assert.equal(meta.description, "My demo");
  assert.equal(meta.id, "demo");
  assert.equal(meta.runtime, "static");
  assert.equal(prepare(output, fields), output);
  assert.throws(() => prepare(output, fields, ["demo"]), /already exists/);
});
test("nested ZIP roots, suggestions and original package bytes", async () => {
  const pkg = strToU8(
    JSON.stringify({
      name: "@team/sample",
      keywords: ["demo"],
      scripts: { dev: "vite", build: "vite build" },
    }),
  );
  const raw = await readSource(
    new Blob([
      zipSync({
        "one/index.html": strToU8("ok"),
        "two/index.html": strToU8("ok"),
        "two/package.json": pkg,
      }),
    ]),
  );
  assert.deepEqual(roots(raw), ["one/", "two/"]);
  const files = atRoot(raw, "two/");
  const { fields } = suggestions(files, "fallback");
  assert.equal(fields.folder, "sample");
  assert.equal(fields.runCommand, "npm run dev");
  assert.equal(fields.buildCommand, "npm run build");
  assert.deepEqual(prepare(files, fields)["package.json"], pkg);
  assert.ok(
    suggestions({ ...files, "package.json": strToU8("bad") }, "manual").warning,
  );
  assert.throws(
    () => suggestions({ ...files, "project.json": strToU8("{}") }, "manual"),
    /Invalid/,
  );
});
test("checkout refuses an ID already stored under a different folder", async () => {
  const handle = (text) => ({
    getFile: async () => ({ text: async () => text }),
  });
  const parent = new Map([
    [
      "other",
      { kind: "directory", getFileHandle: async () => handle('{"id":"demo"}') },
    ],
  ]);
  const root = {
    getFileHandle: async () => handle('{"name":"mini-project-hub"}'),
    getDirectoryHandle: async () => parent,
  };
  await assert.rejects(
    saveFolder(root, "demo", { "project.json": strToU8('{"id":"demo"}') }),
    /ID already exists/,
  );
});

test("checkout rejects an existing project before writing", async () => {
  const root = {
    getFileHandle: async () => ({
      getFile: async () => ({
        text: async () => '{"name":"mini-project-hub"}',
      }),
    }),
    getDirectoryHandle: async () => new Map([["old", 1]]),
  };
  await assert.rejects(saveFolder(root, "old", {}), /already exists/);
});

test("checkout adds catalog metadata without requiring npm and preserves existing manifests", () => {
  const files = withManifest(
    { "index.html": strToU8("<h1>Hi</h1>") },
    "Hello World",
  );
  const meta = JSON.parse(new TextDecoder().decode(files["project.json"]));
  assert.equal(meta.id, "hello-world");
  assert.equal(meta.runtime, "static");
  assert.deepEqual(meta.files, ["index.html"]);
  assert.equal(withManifest(files, "New folder"), files);
  assert.throws(() => withManifest({}, "demo-build"));
});

const html = { "index.html": strToU8("<p>Demo</p>") };
const { fields } = suggestions(html, "demo");
const compile = async (files) => new TextDecoder().decode(files["index.html"]);
const pass = async (page) => assert.equal(page, "<p>Demo</p>");
test("failed startup prevents checkout", async () => {
  await assert.rejects(
    verifyImport(html, fields, compile, async () => {
      throw Error("startup failed");
    }),
    /startup failed/,
  );
});
test("HTML goes to projects and a separate package with tests requires admission", async () => {
  const direct = await verifyImport(html, fields, compile, pass);
  assert.equal(direct.base, "projects/");
  const source = {
    ...html,
    "package.json": strToU8('{"scripts":{"test":"node --test"}}'),
  };
  const pending = await verifyImport(source, fields, compile, pass);
  assert.equal(pending.base, ".hub-pending/");
  assert.equal(pending.staged, true);
  assert.equal(pending.output["package.json"], source["package.json"]);
  await assert.rejects(
    verifyImport({ ...direct.output, ...source }, fields, compile, pass),
    /Include package.json/,
  );
});

test("JSON metadata imports supported fields only", () => {
  const bytes = strToU8(
    JSON.stringify({
      name: "Tool",
      tags: ["daily"],
      runtime: "custom",
      id: "reserved",
      files: ["secret"],
      token: "unrelated",
    }),
  );
  assert.deepEqual(configFields(bytes), { title: "Tool", tags: "daily" });
  assert.throws(() => configFields(strToU8("bad")), /valid JSON/);
  assert.throws(() => configFields(strToU8("[]")), /JSON object/);
});

import { droppedFiles } from "../src/sourceDrop.js";
test("directory drops retain nested paths across reader batches", async () => {
  const file = (name) => ({
    name,
    isFile: true,
    file: (ok) => ok(new File(["hi"], name)),
  });
  function directory(name, ...batches) {
    return {
      name,
      isDirectory: true,
      createReader: () => ({ readEntries: (ok) => ok(batches.shift() || []) }),
    };
  }
  const root = directory(
    "demo",
    [file("index.html")],
    [directory("src", [file("main.js")])],
  );
  const drop = await droppedFiles({
    items: [{ kind: "file", webkitGetAsEntry: () => root }],
  });
  assert.deepEqual(Object.keys(await readSource(drop.files)), [
    "demo/index.html",
    "demo/src/main.js",
  ]);
});
test("module detection drives output despite config and form overrides", async () => {
  for (const [html, runtime] of [
    [
      '<!-- <script type="module"> --><script data-type="module"></script>',
      "static",
    ],
    ['<script type="module" src="./main.js"></script>', "vite"],
  ]) {
    const files = await readSource([
      new File(["<title>Travel Map</title>" + html], "index.html"),
    ]);
    const { fields } = suggestions(files, "demo");
    assert.equal(fields.title, "Travel Map");
    assert.equal(fields.runtime, runtime);
    const config = configFields(strToU8('{"title":"Test","runtime":"vite"}'));
    assert(!("runtime" in config));
    const result = prepare(files, {
      ...fields,
      runtime: runtime === "vite" ? "static" : "vite",
    });
    assert.equal(
      JSON.parse(new TextDecoder().decode(result["project.json"])).runtime,
      runtime,
    );
  }
});

test("Hub suggestions reuse the runner analysis without changing publishing runtime", async () => {
  const { analyzeProject } =
    await import("../projects/build-and-run/src/services/projectAnalyzer.js");
  const files = {
    "index.html": strToU8('<script type="module"></script>'),
    "package.json": strToU8(
      JSON.stringify({
        name: "example",
        dependencies: { react: "19" },
        scripts: { build: "vite build" },
      }),
    ),
  };
  const { analysis, fields } = suggestions(files, "fallback");
  assert.deepEqual(analysis, analyzeProject(files));
  assert.equal(analysis.previewCandidate, "npm-or-host-review");
  assert.equal(fields.runtime, "vite");
  assert.equal(fields.buildCommand, "npm run build");
});

test("both callers share the mock adapter contract, with admission intent and equivalent staging", async () => {
  const { buildAndTest } =
    await import("../projects/build-and-run/src/services/buildService.js");
  const { engineReporter } =
    await import("../projects/build-and-run/src/services/runtimeContract.js");
  const source = {
    "index.html": strToU8("<h1>Hello</h1>"),
    "package.json": strToU8('{"scripts":{"test":"node --test"}}'),
  };
  const { fields } = suggestions(source, "demo");
  const output = prepare(source, fields);
  const plans = [],
    events = [],
    disposed = [];
  const adapter = {
    id: "mock",
    prepare(ctx) {
      plans.push(ctx.plan);
      return engineReporter(ctx);
    },
    start(ctx, report) {
      report.check("build", "passed");
      report.check("startup", "passed");
      report.check("npm-test", "deferred");
      return {
        kind: "html",
        html: "<h1>Hello</h1>",
        dispose() {
          disposed.push("preview");
        },
      };
    },
    stop() {},
    dispose() {
      disposed.push("adapter");
    },
  };
  const options = { adapter, onEvent: (e) => events.push(e) };
  // Admission verifies exactly the manifest allowlist, not generated metadata.
  const selected = Object.fromEntries(
    JSON.parse(new TextDecoder().decode(output["project.json"])).files.map(
      (path) => [path, output[path]],
    ),
  );
  const standalone = await buildAndTest(
    selected,
    undefined,
    undefined,
    undefined,
    options,
  );
  const admission = await verifyImport(
    output,
    fields,
    undefined,
    undefined,
    [],
    options,
  );
  assert.equal(standalone.html, "<h1>Hello</h1>");
  assert.equal(standalone.staged, true);
  assert.equal(admission.staged, true);
  assert.equal(admission.base, ".hub-pending/");
  assert.deepEqual(
    plans.map((p) => p.operation),
    ["preview", "admission"],
  );
  assert.equal(plans[0].revision, plans[1].revision);
  assert.equal(events.filter((e) => e.kind === "terminal").length, 2);
  assert.deepEqual(disposed, ["preview", "adapter", "preview", "adapter"]);
});
