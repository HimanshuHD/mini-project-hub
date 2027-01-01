import test from "node:test";
import assert from "node:assert/strict";
import { strToU8 } from "fflate";
import { selectStandaloneEngine } from "../src/services/engineSelection.js";
import {
  createNodepodEngine,
  installArgs,
} from "../src/services/nodepod/adapter.js";
import { buildAndTest } from "../src/services/buildService.js";
const pkg = (data) => strToU8(JSON.stringify(data));
const source = (extra = {}, scripts = { build: "vite build" }) => ({
  "index.html": strToU8("<main>app</main>"),
  "package.json": pkg({ scripts, devDependencies: { vite: "7.3.8" } }),
  ...extra,
});
test("standalone engine selection preserves plain HTML and routes npm builds", () => {
  assert.equal(
    selectStandaloneEngine({ "index.html": strToU8("<p>Hi</p>") }),
    "lightweight-browser",
  );
  assert.equal(selectStandaloneEngine(source()), "nodepod");
  assert.equal(selectStandaloneEngine(source({}, {})), "lightweight-browser");
  const locked = source({
    "package-lock.json": pkg({ lockfileVersion: 3, packages: {} }),
  });
  assert.equal(selectStandaloneEngine(locked), "nodepod");
  assert.equal(installArgs(locked)[0], "ci");
  assert.equal(installArgs(source())[0], "install");
});
test("reject unsupported manager, native modules, invalid lock, workspace, conflicting paths and budget", () => {
  for (const input of [
    source({ "yarn.lock": strToU8("lock") }),
    source({ "package-lock.json": pkg({ lockfileVersion: 1, packages: {} }) }),
    source({
      "package.json": pkg({
        scripts: { build: "vite build" },
        dependencies: { sharp: "1" },
      }),
    }),
    source({
      "package.json": pkg({
        scripts: { build: "vite build" },
        workspaces: ["apps/*"],
      }),
    }),
    source({ src: strToU8("file"), "src/a.js": strToU8("child") }),
  ])
    assert.throws(() => selectStandaloneEngine(input));
  assert.throws(
    () => selectStandaloneEngine(source(), 21 * 1024 ** 2),
    /limits/,
  );
});
function mockedEngine({ testExit = 0, startupError } = {}) {
  const commands = [],
    events = [];
  let teardown = 0,
    probeCount = 0;
  const engine = createNodepodEngine({
    boot: async () => ({
      fs: {
        readFile: async () => {
          throw Error("missing");
        },
      },
      spawn: async (cmd, args) => {
        commands.push([cmd, ...args].join(" "));
        return {
          on() {},
          kill() {},
          completion: Promise.resolve({
            exitCode: args[0] === "test" ? testExit : 0,
          }),
        };
      },
      teardown: async () => {
        teardown++;
      },
    }),
    artifact: async () => "<html>rendered</html>",
    probe: async () => {
      probeCount++;
      if (startupError) throw Error(startupError);
    },
  });
  return { engine, commands, events, stats: () => ({ teardown, probeCount }) };
}
test("standalone facade runs real adapter contract, ordered build/test and startup, disposes once", async () => {
  const m = mockedEngine();
  const result = await buildAndTest(
    source({}, { build: "vite build", test: "node scripts/test.mjs" }),
    undefined,
    undefined,
    undefined,
    { adapter: m.engine, onEvent: (e) => m.events.push(e) },
  );
  assert.equal(result.html, "<html>rendered</html>");
  assert.equal(result.staged, false);
  assert.deepEqual(
    m.commands.map((c) => c.split(" ").slice(0, 3).join(" ")),
    [
      "node -e console.log('Nodepod",
      "npm install --ignore-scripts",
      "npm run build",
      "npm test",
    ],
  );
  assert.deepEqual(m.stats(), { teardown: 1, probeCount: 1 });
  const terminal = m.events.find((e) => e.kind === "terminal").result;
  assert.equal(terminal.state, "passed");
  assert.deepEqual(
    terminal.checks.map((c) => c.state),
    ["passed", "passed", "passed"],
  );
});
test("failed tests never start preview; startup failure never yields successful facade output", async () => {
  const bad = mockedEngine({ testExit: 1 });
  await assert.rejects(
    buildAndTest(
      source({}, { build: "vite build", test: "node scripts/test.mjs" }),
      undefined,
      undefined,
      undefined,
      { adapter: bad.engine },
    ),
    /npm test failed/,
  );
  assert.deepEqual(bad.stats(), { teardown: 1, probeCount: 0 });
  const startup = mockedEngine({ startupError: "broken startup" });
  await assert.rejects(
    buildAndTest(source(), undefined, undefined, undefined, {
      adapter: startup.engine,
    }),
    /broken startup/,
  );
  assert.deepEqual(startup.stats(), { teardown: 1, probeCount: 1 });
});
test("Nodepod adapter cannot be used for admission", async () => {
  const m = mockedEngine();
  await assert.rejects(
    buildAndTest(source(), undefined, undefined, undefined, {
      adapter: m.engine,
      operation: "admission",
    }),
    /cannot admit/,
  );
  assert.equal(m.commands.length, 0);
});
