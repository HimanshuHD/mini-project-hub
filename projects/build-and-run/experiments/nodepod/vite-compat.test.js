import test from "node:test";
import assert from "node:assert/strict";
import { reconcileVite6 } from "./dependencies.js";
import { createNodepodEngine } from "./adapter.js";
import { createManualWorkspace } from "./workspace.js";
import {
  createExecutionRun,
  createRunInput,
} from "../../src/services/runtimeContract.js";
const encode = (s) => new TextEncoder().encode(JSON.stringify(s));
const root = "/home/project/node_modules/";
const vitePath = root + "vite/package.json";
const pluginPath = root + "@vitejs/plugin-vue/package.json";
const project = {
  name: "vue-ts",
  type: "module",
  scripts: { build: "vue-tsc --noEmit && vite build" },
  devDependencies: { vite: "^6.0.3", "@vitejs/plugin-vue": "^5.2.1" },
};
const source = {
  "package.json": encode(project),
  "index.html": new TextEncoder().encode("<main>ready</main>"),
};
const vite = {
  name: "vite",
  version: "6.4.6",
  type: "module",
  exports: {
    ".": {
      "module-sync": "./dist/node/index.js",
      import: "./dist/node/index.js",
      require: "./index.cjs",
    },
    "./package.json": "./package.json",
  },
};
const plugin = {
  name: "@vitejs/plugin-vue",
  version: "5.2.4",
  exports: { ".": { import: "./dist/index.mjs", require: "./dist/index.cjs" } },
};
function makeFS(v = vite, p = plugin) {
  const data = new Map([
    [vitePath, JSON.stringify(v)],
    [pluginPath, JSON.stringify(p)],
    [
      root + "vite/dist/node/index.js",
      "export { parseAst } from 'rollup/parseAst';",
    ],
  ]);
  const writes = [];
  return {
    data,
    writes,
    async readFile(path) {
      if (!data.has(path)) throw Error("missing");
      return data.get(path);
    },
    async writeFile(path, value) {
      writes.push(path);
      data.set(path, value);
    },
  };
}
test("exact Vite 6 synchronous ESM export mapping is temporary and idempotent", async () => {
  const fs = makeFS();
  const reports = [];
  const original = [...source["package.json"]];
  assert.equal(
    await reconcileVite6(fs, source, { report: (s) => reports.push(s) }),
    true,
  );
  assert.deepEqual(fs.writes, [vitePath]);
  assert.equal(
    JSON.parse(fs.data.get(vitePath)).exports["."].require,
    "./dist/node/index.js",
  );
  assert.equal(
    JSON.parse(fs.data.get(vitePath)).exports["./package.json"],
    "./package.json",
  );
  assert.match(reports[0], /Original project and lockfile unchanged/);
  assert.equal(await reconcileVite6(fs, source), false);
  assert.deepEqual(fs.writes, [vitePath]);
  assert.deepEqual([...source["package.json"]], original);
});
test("does not touch other versions, CJS apps, or unexpected entry shapes", async () => {
  for (const [fs, input] of [
    [makeFS({ ...vite, version: "7.3.8" }), source],
    [makeFS(vite, { ...plugin, version: "6.1.2" }), source],
    [
      makeFS(),
      { ...source, "package.json": encode({ ...project, type: "commonjs" }) },
    ],
    [
      makeFS({
        ...vite,
        exports: { ".": { import: "./other.js", require: "./index.cjs" } },
      }),
      source,
    ],
  ]) {
    assert.equal(await reconcileVite6(fs, input), false);
    assert.deepEqual(fs.writes, []);
  }
});
test("does not claim compatibility on missing target or cancellation", async () => {
  const fs = makeFS();
  fs.data.delete(root + "vite/dist/node/index.js");
  await assert.rejects(reconcileVite6(fs, source), /missing/);
  const controller = new AbortController();
  controller.abort();
  await assert.rejects(
    reconcileVite6(makeFS(), source, { signal: controller.signal }),
    /aborted/i,
  );
  assert.deepEqual(fs.writes, []);
});
test("automatic and manual build use same mapping before actual command", async () => {
  for (const mode of ["automatic", "manual"]) {
    const fs = makeFS(),
      records = [];
    let built = 0;
    const pod = {
      fs,
      async spawn(cmd, args) {
        if (cmd === "npm" && args[0] === "run" && args[1] === "build") {
          assert.equal(
            JSON.parse(fs.data.get(vitePath)).exports["."].require,
            "./dist/node/index.js",
          );
          built++;
        }
        return {
          on() {},
          kill() {},
          completion: Promise.resolve({ exitCode: 0 }),
        };
      },
      async teardown() {},
    };
    if (mode === "automatic") {
      const engine = createNodepodEngine({
        boot: async () => pod,
        artifact: async () => "<html>ready</html>",
        probe: async () => {},
        onDiagnostic: (r) => records.push(r),
      });
      const result = await createExecutionRun(
        await createRunInput(source),
        engine,
      ).start();
      assert.equal(result.state, "passed");
    } else {
      const workspace = createManualWorkspace({
        files: source,
        boot: async () => pod,
        onDiagnostic: (r) => records.push(r),
      });
      await workspace.run("npm run build");
      await workspace.dispose();
    }
    assert.equal(built, 1);
    assert.ok(
      records.some(
        (r) =>
          r.stage === "Vite compatibility audit" &&
          /synchronous ESM/.test(r.stdout || ""),
      ),
    );
  }
});
