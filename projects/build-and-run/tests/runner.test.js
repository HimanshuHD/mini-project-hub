import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { zipSync, strToU8 } from "fflate";
import {
  unpack,
  slugFor,
  saveFolder,
  withManifest,
} from "../src/runner/files.js";
import { bundle } from "../src/runner/bundle.js";
import { build } from "esbuild-wasm";
const zip = (entries) =>
  zipSync(Object.fromEntries(entries.map((k) => [k, strToU8(k)])));
test("unwrap once, omit hidden files and dependencies, reject ambiguous or unsafe paths", () => {
  assert.deepEqual(
    Object.keys(
      unpack(
        zip([
          "a/index.html",
          "a/.env",
          "a/.git/config",
          "a/node_modules/foo",
          "a/src/App.vue",
        ]),
      ),
    ),
    ["index.html", "src/App.vue"],
  );
  for (const keys of [
    ["../index.html"],
    ["a/index.html", "b/index.html"],
    ["index.html", "x/../../bad"],
    ["index.html", "A", "a"],
  ])
    assert.throws(() => unpack(zip(keys)));
  assert.equal(slugFor("My App"), "my-app");
  assert.throws(() => slugFor("Focus"));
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
test("bundle Vue, Pinia, TS, scoped styles and nested imports with WebAssembly", async () => {
  const vue = await readFile(
    "node_modules/vue/dist/vue.esm-browser.prod.js",
    "utf8",
  );
  const pinia = await readFile("node_modules/pinia/dist/pinia.mjs", "utf8");
  const result = await bundle(
    build,
    {
      "src/main.ts": strToU8(
        'import {createApp} from "vue";import {createPinia} from "pinia";import App from "@/App.vue";createApp(App).use(createPinia()).mount("#app")',
      ),
      "src/App.vue": strToU8(
        '<script setup lang="ts">const msg:string="runner-test"</script><template><h1>{{msg}}</h1></template><style scoped>h1{color:red}</style>',
      ),
    },
    "/src/main.ts",
    {
      vue,
      pinia,
      "@vue/devtools-api": "export function setupDevtoolsPlugin(){}",
    },
  );
  assert.match(result.js, /runner-test/);
  assert.match(result.js, /data-v-/);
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

import { declaresTests, probe } from "../src/runner/checks.js";
import vm from "node:vm";
test("plain HTML needs no npm command, npm projects stage when tests exist", () => {
  assert.equal(declaresTests({}), false);
  const pkg = (test) => ({
    "package.json": strToU8(JSON.stringify({ scripts: { test } })),
  });
  assert.equal(declaresTests(pkg("node --test")), true);
  assert.equal(declaresTests(pkg(undefined)), false);
  assert.throws(() => declaresTests(pkg("  ")));
});
test("startup probe reports rendered content, blank output, errors and rejections", () => {
  const listeners = {},
    results = [];
  const body = { innerText: "OK", querySelector: () => null };
  vm.runInNewContext("(" + probe.toString() + ')("test")', {
    document: { body },
    addEventListener: (type, fn) => (listeners[type] = fn),
    parent: { postMessage: (m) => results.push(m.error) },
    setTimeout: (fn) => fn(),
  });
  listeners.load();
  body.innerText = "";
  listeners.load();
  listeners.error({ message: "broken script" });
  listeners.unhandledrejection({ reason: "failed promise" });
  assert.deepEqual(results, [
    null,
    "No visible content after startup.",
    "broken script",
    "failed promise",
  ]);
});
