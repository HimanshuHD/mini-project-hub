import test from "node:test";
import assert from "node:assert/strict";
import { zipSync, strToU8 } from "fflate";
import { readProjectZip } from "./upload.js";
const project = {
  "package.json": strToU8(
    JSON.stringify({ name: "test", scripts: { build: "vite build" } }),
  ),
  "package-lock.json": strToU8(
    JSON.stringify({ lockfileVersion: 3, packages: { "": {} } }),
  ),
  "src/main.js": strToU8("hello"),
};
test("ZIP root and wrapped project preserve source bytes", () => {
  for (const prefix of ["", "folder/"]) {
    const result = readProjectZip(
      zipSync(
        Object.fromEntries(
          Object.entries(project).map(([p, b]) => [prefix + p, b]),
        ),
      ),
    );
    assert.equal(result.title, "test");
    assert.deepEqual(result.files, project);
  }
});
test("ZIP rejects traversal, dependency trees, ambiguous roots and missing lock", () => {
  for (const file of [
    "../bad",
    "/bad",
    "node_modules/bad",
    ".git/config",
    "C:/bad",
    "foo\\bar",
  ])
    assert.throws(
      () => readProjectZip(zipSync({ ...project, [file]: strToU8("x") })),
      /Unsafe/,
    );
  assert.throws(
    () => readProjectZip(zipSync({ "package.json": project["package.json"] })),
    /locked npm/,
  );
  assert.throws(
    () =>
      readProjectZip(
        zipSync({
          ...project,
          "nested/package.json": project["package.json"],
          "nested/package-lock.json": project["package-lock.json"],
        }),
      ),
    /one locked/,
  );
});
test("ZIP limits entry count", () => {
  const files = Object.fromEntries(
    Array.from({ length: 1501 }, (_, i) => ["f" + i, strToU8("x")]),
  );
  assert.throws(() => readProjectZip(zipSync(files)), /1,500/);
});
