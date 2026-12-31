import test from "node:test";
import assert from "node:assert/strict";
import {
  reconcileReact,
  lockedReact,
  parsePackageTar,
} from "./dependencies.js";
import { readFile } from "node:fs/promises";
const lock = await readFile(
  new URL("../fixtures/locks/react-jsx.json", import.meta.url),
);
const files = { "package-lock.json": lock };
const root = "/home/project/node_modules/";
const enc = (s) => new TextEncoder().encode(s);
const manifest = (name, version) => enc(JSON.stringify({ name, version }));
function mock(react = "19.3.1", dom = "19.2.0", nested) {
  const data = new Map([
    [root + "react/package.json", manifest("react", react)],
    [root + "react-dom/package.json", manifest("react-dom", dom)],
  ]);
  if (nested)
    data.set(
      root + "react-dom/node_modules/react/package.json",
      manifest("react", nested),
    );
  return {
    data,
    async readFile(p) {
      if (!data.has(p)) throw Error("missing");
      return data.get(p);
    },
    async mkdir() {},
    async rm(p) {
      for (const key of data.keys())
        if (key.startsWith(p + "/")) data.delete(key);
    },
    async writeFile(p, b) {
      data.set(p, b);
    },
  };
}
test("repair React mismatch from original lock, not latest", async () => {
  const fs = mock();
  const calls = [],
    reports = [];
  await reconcileReact(fs, files, {
    report: (m) => reports.push(m),
    fetchPackage: async (name, entry) => {
      calls.push([name, entry.version]);
      return new Map([
        ["package.json", manifest(name, entry.version)],
        ["index.js", enc("locked")],
      ]);
    },
  });
  assert.deepEqual(calls, [["react", "19.2.0"]]);
  assert.match(reports[0], /19.3.1/);
  assert.equal(
    JSON.parse(
      new TextDecoder().decode(fs.data.get(root + "react/package.json")),
    ).version,
    "19.2.0",
  );
});
test("nested peer mismatch repaired, matching pair untouched", async () => {
  const fs = mock("19.2.0", "19.2.0", "19.3.1");
  const calls = [];
  await reconcileReact(fs, files, {
    fetchPackage: async (name, e) => {
      calls.push(name);
      return new Map([["package.json", manifest(name, e.version)]]);
    },
  });
  assert.deepEqual(calls, ["react-dom"]);
  assert.equal(
    fs.data.has(root + "react-dom/node_modules/react/package.json"),
    false,
  );
  await reconcileReact(fs, files, {
    fetchPackage: () => {
      throw Error("unexpected");
    },
  });
});
test("invalid lock or recovery package fails rather than marking pass", async () => {
  const bad = JSON.parse(lock);
  bad.packages["node_modules/react"].version = "19.3.1";
  assert.throws(
    () => lockedReact({ "package-lock.json": enc(JSON.stringify(bad)) }),
    /must match/,
  );
  await assert.rejects(
    reconcileReact(mock(), files, {
      fetchPackage: async () =>
        new Map([["package.json", manifest("react", "19.3.1")]]),
    }),
    /identity mismatch/,
  );
});
test("package archive parser rejects traversal", () => {
  const block = new Uint8Array(1024);
  block.set(enc("package/../escape"));
  block.set(enc("00000000000"), 124);
  block[156] = 48;
  assert.throws(() => parsePackageTar(block), /Unsafe/);
});

test("unlocked React mismatches fail explicitly without rewriting dependencies", async () => {
  const source = {
    "package.json": enc(
      JSON.stringify({
        dependencies: { react: "^19.2.0", "react-dom": "^19.2.0" },
      }),
    ),
  };
  await assert.rejects(
    reconcileReact(mock(), source),
    /React version mismatch without a matching lockfile/,
  );
  await reconcileReact(mock("19.2.0", "19.2.0"), source, {
    fetchPackage: () => {
      throw Error("must not fetch");
    },
  });
});
