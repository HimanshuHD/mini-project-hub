import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { zipSync, strToU8 } from "fflate";
import { unpack, slugFor } from "../src/utils/files.js";
import { bundle } from "../src/services/bundle.js";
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
import { declaresTests, probe } from "../src/services/checks.js";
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

import { split } from "../src/utils/layout.js";
import { buildAndTest } from "../src/services/buildService.js";
test("pane bounds, narrow layout and proportional resizing", () => {
  assert.equal(split(673, 0.4), null);
  assert.equal(split(674, 0.4).left, 300);
  assert.equal(split(1000, -1).left, 300);
  assert.equal(split(1000, 2).left, 626);
  assert.equal(split(1014, 0.4).left, 400);
});
test("reports real stages and never reports success after a failed startup", async () => {
  const steps = [];
  const compile = async (files, report) => {
    report("Bundle modules", "main.js");
    return "built";
  };
  const notify = (title) => steps.push(title);
  await assert.rejects(
    buildAndTest(
      {},
      compile,
      async () => {
        throw Error("blank");
      },
      notify,
    ),
    /blank/,
  );
  assert.deepEqual(steps, [
    "Inspect project",
    "Prepare build",
    "Bundle modules",
    "Test startup",
  ]);
  const result = await buildAndTest(
    {},
    compile,
    async (html) => assert.equal(html, "built"),
    notify,
  );
  assert.equal(result.staged, false);
  assert.equal(steps.at(-1), "Startup passed");
});

import { instrument } from "../src/integration/preview.js";
test("preview forwards output without modifying the downloadable build", () => {
  const html = "<html><head></head><body>Ready</body></html>";
  const output = instrument(html);
  const messages = [];
  const context = {
    console: { log() {}, warn() {}, error() {}, info() {} },
    setInterval() {},
    addEventListener() {},
    parent: { postMessage: (m) => messages.push(m) },
  };
  vm.runInNewContext(
    output.split("<script>")[1].split("</script>")[0],
    context,
  );
  context.console.log("App ready", 42);
  assert.equal(messages[0].message, "App ready 42");
  assert.equal(html.includes("runner:console"), false);
});

import { createPinia, storeToRefs } from "pinia";
import { useWorkspaceStore } from "../src/stores/workspace.js";

test("workspace store is scoped to each standalone app and preserves binary source", () => {
  const first = useWorkspaceStore(createPinia());
  const second = useWorkspaceStore(createPinia());
  const state = storeToRefs(first);
  const source = new Blob(["project source"]);
  state.entry.value = { id: "demo", source };
  state.name.value = "Demo";
  state.busy.value = true;
  assert.equal(first.working, true);
  assert.equal(first.entry.source, source);
  assert.equal(second.entry, null);
  assert.equal(second.name, "");
  assert.equal(second.working, false);
  first.busy = false;
  first.loading = true;
  assert.equal(first.working, true);
  first.loading = false;
  assert.equal(first.working, false);
});
