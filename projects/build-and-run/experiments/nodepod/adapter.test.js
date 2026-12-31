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
test("mount npm source with optional lock and reject traversals", () => {
  assert.ok(fixtureFiles(files)["/home/project/index.html"]);
  assert.throws(() => fixtureFiles({ ...files, "../bad": b("x") }), /Unsafe/);
  assert.throws(
    () => fixtureFiles({ "index.html": b("x") }),
    /package.json required/,
  );
  assert.equal(reducedOptions.enableSharedArrayBuffer, false);
  assert.equal(reducedOptions.serviceWorker, false);
});
for (const failure of [null, "ci", "build", "test", "startup"]) {
  test("run outcome: " + (failure || "success"), async () => {
    const commands = [];
    let disposed = 0;
    const pod = {
      fs: {},
      async spawn(cmd, args, options) {
        assert.deepEqual(
          options?.env,
          args[0] === "run" && args[1] === "build"
            ? { NODE_ENV: "production" }
            : undefined,
        );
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
    if (failure === "startup") {
      assert.equal(
        result.checks.find((c) => c.name === "startup").diagnostic,
        "Not ready",
      );
    }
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

test("nonzero command records actual completion and streamed output", async () => {
  const records = [];
  const engine = createNodepodEngine({
    boot: async () => ({
      async spawn(cmd) {
        const fail = cmd === "npm";
        return {
          on(name, fn) {
            if (name === "error" && fail) fn("streamed error");
          },
          kill() {},
          completion: Promise.resolve({
            exitCode: fail ? 7 : 0,
            stderr: fail ? "provider stack\n at resolve" : "",
          }),
        };
      },
      async teardown() {},
    }),
    artifact: async () => "",
    probe: async () => {},
    onDiagnostic: (r) => records.push(r),
  });
  const result = await createExecutionRun(
    await createRunInput(files),
    engine,
  ).start();
  assert.equal(result.state, "failed");
  const d = records.find((r) => r.exitCode === 7);
  assert.match(d.command, /npm ci/);
  assert.match(d.stderr, /at resolve/);
  assert.equal(d.streamedStderr, "streamed error");
  assert.match(d.error.stack, /failed with exit 7/);
});
test("boot rejection captures provider stack/cause", async () => {
  const records = [];
  const engine = createNodepodEngine({
    boot: async () => {
      throw Error("Boot denied", { cause: new Error("Network") });
    },
    onDiagnostic: (r) => records.push(r),
  });
  const result = await createExecutionRun(
    await createRunInput(files),
    engine,
  ).start();
  assert.equal(result.state, "failed");
  assert.match(records[0].error.stack, /Boot denied/);
  assert.match(records[0].error.cause.message, /Network/);
});

test("automatic unlocked install uses npm install and does not mutate source", async () => {
  const source = { ...files };
  delete source["package-lock.json"];
  const commands = [],
    records = [];
  const generated = b(
    JSON.stringify({ lockfileVersion: 3, packages: { "": {} } }),
  );
  const engine = createNodepodEngine({
    boot: async (options) => {
      assert.equal(
        Object.hasOwn(options.files, "/home/project/package-lock.json"),
        false,
      );
      return {
        fs: {
          async readFile() {
            return generated;
          },
        },
        async spawn(cmd, args) {
          commands.push([cmd, ...args].join(" "));
          return {
            on() {},
            kill() {},
            completion: Promise.resolve({ exitCode: 0 }),
          };
        },
        async teardown() {},
      };
    },
    artifact: async () => "<html>ready</html>",
    probe: async () => {},
    onDiagnostic: (r) => records.push(r),
  });
  const result = await createExecutionRun(
    await createRunInput(source),
    engine,
  ).start();
  assert.equal(result.state, "passed");
  assert.ok(
    commands.includes("npm install --ignore-scripts --no-audit --no-fund"),
  );
  assert.ok(!commands.some((c) => c.startsWith("npm ci")));
  assert.equal(Object.hasOwn(source, "package-lock.json"), false);
  assert.ok(
    records.some(
      (r) => r.stage === "Runtime lockfile" && /generated/.test(r.stdout),
    ),
  );
});
