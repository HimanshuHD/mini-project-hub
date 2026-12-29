import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { strToU8, zipSync } from "fflate";
import {
  atRoot,
  readSource,
  roots,
  prepare,
  suggestions,
} from "../projects/build-and-run/src/importProject.js";
import { discover } from "../server/catalog.js";
import { saveFolder } from "../projects/build-and-run/src/runner/files.js";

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
