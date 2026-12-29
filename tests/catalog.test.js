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
