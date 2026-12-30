import test from "node:test";
import assert from "node:assert/strict";
import {
  createNodepodEngine,
  fixtureFiles,
  reducedOptions,
} from "./adapter.js";
import {
  createExecutionRun,
  createRunInput,
} from "../../src/services/runtimeContract.js";
const b = (s) => new TextEncoder().encode(s);
const files = {
  "package.json": b(
    JSON.stringify({
      name: "fixture",
      scripts: { test: "node --test", build: "vite build" },
    }),
  ),
  "package-lock.json": b("{}"),
  "index.html": b("<main>fixture</main>"),
};
test("mount only locked source and reject traversals", () => {
  assert.ok(fixtureFiles(files)["/home/project/index.html"]);
  assert.throws(() => fixtureFiles({ ...files, "../bad": b("x") }), /Unsafe/);
  assert.throws(() => fixtureFiles({ "index.html": b("x") }), /Locked/);
  assert.equal(reducedOptions.enableSharedArrayBuffer, false);
  assert.equal(reducedOptions.serviceWorker, false);
});
for (const failure of [null, "ci", "build", "test", "startup"]) {
  test("run outcome: " + (failure || "success"), async () => {
    const commands = [];
    let disposed = 0;
    const pod = {
      fs: {},
      async spawn(cmd, args) {
        const label = args.includes("build") ? "build" : args[0];
        commands.push([cmd, ...args].join(" "));
        return {
          on() {},
          kill() {},
          completion: Promise.resolve({ exitCode: label === failure ? 1 : 0 }),
        };
      },
      async teardown() {
        disposed++;
      },
    };
    const engine = createNodepodEngine({
      boot: async (opts) => {
        assert.equal(opts.serviceWorker, false);
        return pod;
      },
      artifact: async () => "<html>ready</html>",
      probe: async () => {
        if (failure === "startup") throw Error("Not ready");
      },
    });
    const run = createExecutionRun(await createRunInput(files), engine);
    const result = await run.start();
    assert.equal(result.state, failure ? "failed" : "passed");
    assert.equal(disposed, 1);
    assert.equal(Boolean(result.preview), !failure);
    assert.ok(
      commands.includes("npm ci --ignore-scripts --no-audit --no-fund"),
    );
    await run.dispose();
    assert.equal(disposed, 1);
  });
}
test("admission is rejected before boot", async () => {
  const run = createExecutionRun(
    await createRunInput(files, { operation: "admission" }),
    createNodepodEngine({
      boot: () => {
        throw Error("Should not boot");
      },
    }),
  );
  assert.match((await run.start()).error, /cannot admit/);
});
