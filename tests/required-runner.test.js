import test from "node:test";
import assert from "node:assert/strict";
import {
  access,
  mkdir,
  mkdtemp,
  readFile,
  rm,
  writeFile,
} from "node:fs/promises";
import { join, resolve } from "node:path";
import { tmpdir } from "node:os";
import { strToU8, zipSync } from "fflate";
import { buildRequiredRunner } from "../scripts/required-runner.js";

const archive = (extra = {}) =>
  zipSync(
    Object.fromEntries(
      Object.entries({
        "index.html": "<h1>runner</h1>",
        "package.json": "{}",
        "package-lock.json": "{}",
        "vite.config.js": "// runner config",
        ...extra,
      }).map(([name, content]) => [name, strToU8(content)]),
    ),
  );

test("required runner uses its own source and ordered npm commands outside the Hub", async (t) => {
  const target = await mkdtemp(join(tmpdir(), "runner-output-"));
  t.after(() => rm(target, { recursive: true, force: true }));
  const out = join(target, "build-and-run");
  const calls = [];
  await buildRequiredRunner(archive(), out, async (args, cwd) => {
    assert.ok(!cwd.startsWith(resolve(".") + "/"));
    assert.equal(
      await readFile(join(cwd, "vite.config.js"), "utf8"),
      "// runner config",
    );
    calls.push([args, cwd]);
    if (args[0] === "run") {
      await mkdir(join(cwd, "dist"));
      await writeFile(join(cwd, "dist/index.html"), "<h1>independent</h1>");
    }
  });
  assert.deepEqual(
    calls.map(([args]) => args),
    [["ci", "--no-audit", "--no-fund"], ["test"], ["run", "build"]],
  );
  assert.equal(new Set(calls.map(([, cwd]) => cwd)).size, 1);
  assert.equal(
    await readFile(join(out, "index.html"), "utf8"),
    "<h1>independent</h1>",
  );
  await assert.rejects(access(calls[0][1]));
});

test("runner test failure stops build and removes temporary source without publishing", async (t) => {
  const target = await mkdtemp(join(tmpdir(), "runner-failure-"));
  t.after(() => rm(target, { recursive: true, force: true }));
  const out = join(target, "build-and-run");
  const calls = [];
  let work;
  await assert.rejects(
    buildRequiredRunner(archive(), out, async (args, cwd) => {
      work = cwd;
      calls.push(args[0]);
      if (args[0] === "test") throw Error("test failed");
    }),
    /test failed/,
  );
  assert.deepEqual(calls, ["ci", "test"]);
  await assert.rejects(access(work));
  await assert.rejects(access(out));
});

test("invalid or incomplete runner archives fail before executing commands", async () => {
  const noRun = () => assert.fail("unexpected command execution");
  await assert.rejects(
    buildRequiredRunner(
      zipSync({ "index.html": strToU8("ok") }),
      "/unused",
      noRun,
    ),
    /missing package.json/,
  );
  await assert.rejects(
    buildRequiredRunner(archive({ "../invalid": "no" }), "/unused", noRun),
    /Invalid runner source path/,
  );
});
