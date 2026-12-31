import test from "node:test";
import assert from "node:assert/strict";
import {
  createManualWorkspace,
  parseCommand,
  sourceTree,
  liveTree,
  npmSuggestions,
  readWorkspaceFile,
} from "./workspace.js";
const b = (s) => new TextEncoder().encode(s);
const files = {
  "package.json": b(
    JSON.stringify({
      scripts: { build: "vite build", dev: "vite", test: "node --test" },
    }),
  ),
  "package-lock.json": b("{}"),
  "src/main.js": b(""),
  "src/components/App.vue": b(""),
};
test("manual console accepts reviewed scripts and exact safe commands only", () => {
  assert.deepEqual(parseCommand(" npm   ci ", files).args, [
    "ci",
    "--ignore-scripts",
    "--no-audit",
    "--no-fund",
  ]);
  assert.equal(parseCommand("npm run dev", files).dev, true);
  assert.deepEqual(parseCommand("ls -la", files).args, ["-la"]);
  for (const command of [
    "npm install malicious",
    "npm run dev -- --host",
    "npm run build; pwd",
    "node -e foo",
    "npm exec foo",
    "curl example.com",
    "cat ../secret",
    "constructor",
  ])
    assert.throws(() => parseCommand(command, files), /not allowed/);
  assert.throws(
    () => parseCommand("npm run dev", { "package.json": b("{}") }),
    /does not declare/,
  );
});
test("source tree shows actual nested paths and rejects traversal", () => {
  const tree = sourceTree(files);
  const src = tree.children.find((n) => n.name === "src");
  assert.equal(
    src.children.find((n) => n.name === "components").children[0].path,
    "src/components/App.vue",
  );
  assert.throws(() => sourceTree({ "../evil": b("") }), /Unsafe/);
});
test("live tree includes generated directories but never recurses into dependencies", async () => {
  const entries = {
    "/home/project": ["dist", "node_modules", "src"],
    "/home/project/dist": ["index.html"],
    "/home/project/src": ["main.js"],
  };
  const fs = {
    async readdir(path) {
      assert.ok(entries[path]);
      return entries[path];
    },
    async stat(path) {
      return {
        isDirectory: !path.endsWith(".js") && !path.endsWith(".html"),
        isFile: /\.(js|html)$/.test(path),
      };
    },
  };
  const tree = await liveTree(fs);
  assert.equal(
    tree.children.find((n) => n.name === "node_modules").limited,
    true,
  );
  assert.equal(
    tree.children.find((n) => n.name === "dist").children[0].path,
    "dist/index.html",
  );
  assert.equal((await liveTree(fs, 1)).truncated, true);
});
test("manual commands reuse pod; dev can be stopped and subsequent scripts run", async () => {
  let boots = 0,
    teardowns = 0,
    kills = 0,
    spawned = [],
    started;
  const devStarted = new Promise((r) => (started = r));
  const records = [];
  const pod = {
    fs: {},
    async spawn(cmd, args, options) {
      assert.deepEqual(
        options?.env,
        args[0] === "run" && args[1] === "build"
          ? { NODE_ENV: "production" }
          : undefined,
      );
      spawned.push([cmd, ...args].join(" "));
      let resolve;
      const completion = new Promise((r) => (resolve = r));
      if (args.includes("dev")) started();
      else queueMicrotask(() => resolve({ exitCode: 0 }));
      return {
        on() {},
        kill() {
          kills++;
          resolve({ exitCode: 130 });
        },
        completion,
      };
    },
    async teardown() {
      teardowns++;
    },
  };
  const session = createManualWorkspace({
    files,
    boot: async () => {
      boots++;
      return pod;
    },
    onDiagnostic: (r) => records.push(r),
  });
  await session.run("npm ci");
  const dev = session.run("npm run dev");
  await devStarted;
  const rejection = assert.rejects(dev, /Command stopped/);
  await session.stop();
  await rejection;
  await session.run("npm run build");
  assert.equal(boots, 1);
  assert.equal(kills, 1);
  assert.equal(records.length, 3);
  assert.equal(records[2].environment, "NODE_ENV=production");
  assert.equal(records[0].environment, undefined);
  assert.equal(spawned.length, 3);
  await session.dispose();
  await session.dispose();
  assert.equal(teardowns, 1);
});
test("failed command doesn't mark success or dispose healthy workspace", async () => {
  let calls = 0;
  const session = createManualWorkspace({
    files,
    boot: async () => ({
      fs: {},
      async spawn() {
        return {
          on() {},
          kill() {},
          completion: Promise.resolve({ exitCode: ++calls === 1 ? 2 : 0 }),
        };
      },
      async teardown() {},
    }),
  });
  await assert.rejects(session.run("npm ci"), /exit 2/);
  assert.ok(session.fs);
  await session.run("npm test");
  await session.dispose();
});
test("reset during pending boot disposes late instance without spawning", async () => {
  let settled,
    called,
    teardowns = 0;
  const pending = new Promise((r) => (settled = r)),
    bootStarted = new Promise((r) => (called = r));
  const session = createManualWorkspace({
    files,
    boot: () => {
      called();
      return pending;
    },
  });
  const command = session.run("npm ci");
  await bootStarted;
  const rejection = assert.rejects(command, /Workspace reset/);
  await session.dispose();
  await rejection;
  settled({
    async teardown() {
      teardowns++;
    },
    spawn() {
      throw Error("Must not spawn");
    },
  });
  await new Promise((r) => setTimeout(r, 0));
  assert.equal(teardowns, 1);
});

test("suggestions derive npm scripts and lock status, not shell shortcuts", () => {
  const source = {
    "package.json": b(
      JSON.stringify({
        scripts: {
          dev: "vite",
          test: "node script.mjs",
          "test:node": "node --test",
          lint: "eslint .",
          "bad;name": "echo no",
          empty: "",
        },
      }),
    ),
    "package-lock.json": b("{}"),
  };
  assert.deepEqual(
    npmSuggestions(source).map((s) => s.command),
    ["npm ci", "npm run dev", "npm test", "npm run test:node", "npm run lint"],
  );
  assert.equal(parseCommand("npm run test:node", source).args[1], "test:node");
  assert.throws(
    () => parseCommand("npm run absent", source),
    /does not declare/,
  );
  assert.deepEqual(npmSuggestions({ "index.html": b("hi") }), []);
  assert.deepEqual(
    npmSuggestions({ "package.json": b("{}") }).map((s) => s.command),
    ["npm install"],
  );
});

test("bounded read-only file viewer reads source and live bytes, rejects binary, large and traversal", async () => {
  assert.deepEqual(
    await readWorkspaceFile("src/main.js", {
      "src/main.js": b("<script>hello</script>"),
    }),
    { text: "<script>hello</script>", bytes: 22 },
  );
  const fs = {
    async stat(path) {
      assert.equal(path, "/home/project/dist/index.html");
      return { isFile: true, size: 5 };
    },
    async readFile() {
      return b("hello");
    },
  };
  assert.equal(
    (await readWorkspaceFile("dist/index.html", {}, fs)).text,
    "hello",
  );
  for (const path of [
    "../oops",
    "/secret",
    "node_modules/pkg/index.js",
    "src/../secret",
  ])
    await assert.rejects(readWorkspaceFile(path, {}, fs), /Unsupported/);
  await assert.rejects(
    readWorkspaceFile("binary", { binary: new Uint8Array([0, 255]) }),
    /Binary/,
  );
  await assert.rejects(
    readWorkspaceFile("large", { large: new Uint8Array(262145) }),
    /limit/,
  );
  await assert.rejects(readWorkspaceFile("missing", {}), /unavailable/);
});

test("manual unlocked install enables ci only when a generated runtime lock exists", async () => {
  const source = { ...files };
  delete source["package-lock.json"];
  assert.deepEqual(parseCommand("npm install", source).args, [
    "install",
    "--ignore-scripts",
    "--no-audit",
    "--no-fund",
  ]);
  assert.throws(
    () => parseCommand("npm ci", source),
    /requires a package-lock/,
  );
  assert.throws(() => parseCommand("npm install", files), /use npm ci/);
  let installed = false;
  const commands = [];
  const manual = createManualWorkspace({
    files: source,
    boot: async () => ({
      fs: {
        async readFile() {
          if (!installed) throw Error("not generated");
          return b(
            JSON.stringify({ lockfileVersion: 3, packages: { "": {} } }),
          );
        },
      },
      async spawn(cmd, args) {
        commands.push(args[0]);
        if (args[0] === "install") installed = true;
        return {
          on() {},
          kill() {},
          completion: Promise.resolve({ exitCode: 0 }),
        };
      },
      async teardown() {},
    }),
  });
  await manual.run("npm install");
  assert.ok(manual.commandFiles["package-lock.json"]);
  assert.equal(Object.hasOwn(source, "package-lock.json"), false);
  await manual.run("npm ci");
  assert.deepEqual(commands, ["install", "ci"]);
  await manual.dispose();
});
