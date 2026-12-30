import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, writeFile, mkdir, rm, rename } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { unzipSync } from "fflate";
import { discover } from "../server/catalog.js";
test("discover, rename, edit and exclude private projects and unlisted files", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "catalog-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const save = async (folder, patch = {}) => {
    const dir = join(root, folder);
    await mkdir(dir, { recursive: true });
    await writeFile(join(dir, "index.html"), "ok");
    await writeFile(join(dir, "secret.txt"), "private");
    await writeFile(
      join(dir, "project.json"),
      JSON.stringify({
        id: "demo",
        title: "Demo",
        schemaVersion: 1,
        runtime: "static",
        entry: "index.html",
        visibility: "listed",
        files: ["index.html"],
        ...patch,
      }),
    );
  };
  await save("alpha");
  await save("private", { id: "secret", visibility: "private" });
  assert.equal((await discover(root)).length, 2);
  await rename(join(root, "alpha"), join(root, "beta"));
  await save("beta", { title: "Updated" });
  await save("duplicate");
  await save("wrong", {
    id: "invalid",
    files: ["index.html", "../index.html"],
  });
  await save("broken", { id: "bad" });
  await writeFile(join(root, "broken/project.json"), "{");
  const errors = [];
  const results = await discover(root, {
    published: true,
    report: (e) => errors.push(e),
  });
  assert.equal(results.length, 1);
  assert.equal(results[0].meta.id, "demo");
  assert.equal(results[0].meta.name, "Updated");
  assert.deepEqual(Object.keys(unzipSync(results[0].zip)).sort(), [
    "index.html",
    "project.json",
  ]);
  assert.equal(errors.length, 3);
  assert.match(errors.join(" "), /Duplicate id/);
});

test("Build and Run is a single listed, exportable project in both catalogs", async () => {
  for (const published of [false, true]) {
    const catalog = await discover(undefined, { published });
    const matches = catalog.filter(({ meta }) => meta.id === "build-and-run");
    assert.equal(matches.length, 1);
    const [{ meta, zip }] = matches;
    const files = unzipSync(zip);
    const manifest = JSON.parse(
      new TextDecoder().decode(files["project.json"]),
    );
    assert.ok(!files["src/AddProject.vue"]);
    assert.ok(!files["src/importProject.js"]);
    assert.ok(
      !Object.keys(files).some((path) => path.startsWith("src/runner/")),
    );
    assert.equal(meta.name, manifest.title);
    assert.equal(meta.order, manifest.order);
    assert.equal(meta.description, manifest.description);
    assert.equal(meta.stack, manifest.stack);
    for (const path of [
      "index.html",
      "src/main.js",
      "src/App.vue",
      "src/views/RunnerView.vue",
      "src/components/WorkspaceToolbar.vue",
      "src/components/ConsolePane.vue",
      "src/components/PreviewPane.vue",
      "src/components/WorkspaceFooter.vue",
      "src/stores/workspace.js",
      "src/composables/useSplitPane.js",
      "src/composables/useHubBridge.js",
      "src/services/buildService.js",
      "src/utils/files.js",
      "src/integration/preview.js",
      "src/assets/styles/main.css",
      "package-lock.json",
      "tests/runner.test.js",
    ])
      assert.ok(files[path], path);
  }
});

test("dashboard reads project tags without treating all repository apps as samples", async () => {
  for (const published of [false, true]) {
    const catalog = await discover(undefined, { published });
    const tags = (id) => catalog.find((p) => p.meta.id === id).meta.tags;
    assert.deepEqual(tags("build-and-run"), ["Required"]);
    for (const id of ["focus", "solar", "orbit"])
      assert.deepEqual(tags(id), ["Sample"]);
    assert.ok(tags("nearby").includes("WebRTC"));
    assert.ok(!tags("nearby").includes("Sample"));
  }
});
