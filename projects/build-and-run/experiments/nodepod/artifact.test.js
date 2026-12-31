import test from "node:test";
import assert from "node:assert/strict";
import { resolveArtifactPath } from "./artifact.js";

test("normal Vite root/relative and exact Nodepod missing-slash forms resolve to the same built asset", () => {
  for (const prefix of ["./assets/", "assets/", ".assets/", "/assets/"]) {
    assert.equal(
      resolveArtifactPath(prefix + "index-CM0A9NKk.css", "css"),
      "/home/project/dist/assets/index-CM0A9NKk.css",
    );
    assert.equal(
      resolveArtifactPath(prefix + "index-BX_Op4oQ.js", "js"),
      "/home/project/dist/assets/index-BX_Op4oQ.js",
    );
  }
});
test("artifact resolver refuses unrelated, external, traversing and encoded paths", () => {
  for (const path of [
    "/other/index.js",
    "//assets/index.js",
    "/assets/../index.js",
    "/assets/sub/index.js",
    "/assets/%2e%2e/index.js",
    "/assets/index.js?x=1",
    "/assets/index.js#hash",
    "/assets\\index.js",
    "/home/project/dist/assets/index.js",
    "../assets/index.js",
    ".assets/../index.js",
    "./assets/../../index.js",
    "./assets/sub/index.js",
    "./assets/%2e%2e/index.js",
    "https://evil.example/assets/index.js",
    "//evil.example/assets/index.js",
    "data:text/javascript,foo",
    "assets/index.js?x=1",
    "assets/index.js#hash",
    "./assets/index.css",
    " .assets/index.js",
    "..assets/index.js",
    ".assets\\index.js",
    null,
  ])
    assert.throws(
      () => resolveArtifactPath(path, "js"),
      /Unsupported artifact path/,
    );
  assert.throws(
    () => resolveArtifactPath("assets/index.svg", "svg"),
    /Unsupported artifact extension/,
  );
});
