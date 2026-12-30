import test from "node:test";
import assert from "node:assert/strict";
import {
  createRunInput,
  createExecutionRun,
} from "../../src/services/runtimeContract.js";
import { createWebContainerEngine, mountTree } from "./adapter.js";
const bytes = (text) => new TextEncoder().encode(text);
const input = () =>
  createRunInput({
    "index.html": bytes("<h1>Fixture</h1>"),
    "package.json": bytes('{"scripts":{"test":"node --test"}}'),
    "package-lock.json": bytes("{}"),
  });
const env = {
  isSecureContext: true,
  crossOriginIsolated: true,
  SharedArrayBuffer,
};
function fake(fail) {
  let listener,
    stopped = 0,
    commands = [];
  const container = {
    async mount(tree) {
      assert.ok(tree["package.json"].file.contents);
    },
    on(name, cb) {
      assert.equal(name, "server-ready");
      listener = cb;
      return () => (listener = null);
    },
    async spawn(bin, args) {
      commands.push(args.join(" "));
      const isDev = args[1] === "dev";
      if (isDev)
        queueMicrotask(() => listener?.(4173, "https://fixture.example"));
      return {
        output: new ReadableStream({
          start(c) {
            c.close();
          },
        }),
        exit: isDev
          ? new Promise(() => {})
          : Promise.resolve(args[0] === fail ? 7 : 0),
        kill() {},
      };
    },
    teardown() {
      stopped++;
    },
  };
  return { container, commands, stopped: () => stopped };
}
test("mount tree preserves byte files and rejects unsafe/conflicting paths", () => {
  assert.deepEqual(
    mountTree({ "src/main.js": bytes("test") }).src.directory["main.js"].file
      .contents,
    bytes("test"),
  );
  assert.throws(() => mountTree({ "../bad": bytes("") }), /Unsafe/);
  assert.throws(
    () => mountTree({ a: bytes(""), "a/b": bytes("") }),
    /Conflicting/,
  );
});
test("capability denial never boots the provider", async () => {
  let boots = 0;
  const run = createExecutionRun(
    await input(),
    createWebContainerEngine({
      environment: {},
      boot: () => {
        boots++;
      },
    }),
  );
  const result = await run.start();
  assert.equal(result.state, "failed");
  assert.match(result.error, /blocked/);
  assert.equal(boots, 0);
  await run.dispose();
});
test("mock locked install, build, test, render check and cleanup; failed install/test cannot pass", async () => {
  for (const fail of [null, "ci", "test"]) {
    const mock = fake(fail);
    let probes = 0;
    const terminal = [];
    const run = createExecutionRun(
      await input(),
      createWebContainerEngine({
        environment: env,
        boot: async () => mock.container,
        probe: async (url) => {
          assert.equal(url, "https://fixture.example");
          probes++;
        },
        timeout: 1000,
      }),
      (event) => {
        if (event.kind === "terminal") terminal.push(event);
      },
    );
    const result = await run.start();
    assert.equal(result.state, fail ? "failed" : "passed");
    assert.equal(probes, fail ? 0 : 1);
    assert.equal(terminal.length, 1);
    assert.equal(result.preview?.kind, fail ? undefined : "url");
    if (!fail)
      assert.deepEqual(mock.commands, [
        "ci --ignore-scripts --no-audit --no-fund",
        "run build",
        "test",
        "run dev -- --port 4173 --strictPort",
      ]);
    if (fail === "ci") assert.equal(mock.commands.length, 1);
    await run.dispose();
    await run.dispose();
    assert.equal(mock.stopped(), 1);
  }
});
test("server readiness alone cannot pass startup", async () => {
  const mock = fake(null);
  const run = createExecutionRun(
    await input(),
    createWebContainerEngine({
      environment: env,
      boot: async () => mock.container,
      probe: async () => {
        throw Error("render not observed");
      },
      timeout: 1000,
    }),
  );
  const result = await run.start();
  assert.equal(result.state, "failed");
  assert.match(result.error, /render not observed/);
  await run.dispose();
  assert.equal(mock.stopped(), 1);
});
