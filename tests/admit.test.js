import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, mkdir, writeFile, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
test("npm failure blocks promotion, successful tests admit clean sources once", async (t) => {
  const cwd = await mkdtemp(join(tmpdir(), "admit-"));
  t.after(() => rm(cwd, { recursive: true, force: true }));
  const dir = join(cwd, ".hub-pending/demo");
  await mkdir(dir, { recursive: true });
  await mkdir(join(cwd, "projects"));
  await writeFile(join(dir, "index.html"), "<h1>Hello</h1>");
  await writeFile(
    join(dir, "project.json"),
    JSON.stringify({
      id: "demo",
      title: "Demo",
      entry: "index.html",
      runtime: "static",
      schemaVersion: 1,
      visibility: "listed",
      files: ["index.html", "package.json"],
    }),
  );
  const setTest = (code) =>
    writeFile(
      join(dir, "package.json"),
      JSON.stringify({
        scripts: { test: 'node -e "process.exit(' + code + ')"' },
      }),
    );
  const run = () =>
    promisify(execFile)(
      process.execPath,
      [resolve("scripts/admit.js"), "demo"],
      { cwd },
    );
  await setTest(1);
  await assert.rejects(run);
  assert.deepEqual(await readdir(join(cwd, "projects")), []);
  await setTest(0);
  await run();
  assert.deepEqual(await readdir(join(cwd, "projects")), ["demo"]);
  await assert.rejects(run, /Duplicate/);
});

test("Pages compatibility check skips only the separately tested Required runner", async (t) => {
  const cwd = await mkdtemp(join(tmpdir(), "admit-pages-"));
  t.after(() => rm(cwd, { recursive: true, force: true }));
  for (const id of ["build-and-run", "consumer"]) {
    const dir = join(cwd, "projects", id);
    await mkdir(dir, { recursive: true });
    await writeFile(join(dir, "index.html"), "<h1>Ready</h1>");
    const files = ["index.html"];
    if (id === "build-and-run") {
      files.push("package.json");
      await writeFile(
        join(dir, "package.json"),
        JSON.stringify({ scripts: { test: 42 } }),
      );
    }
    await writeFile(
      join(dir, "project.json"),
      JSON.stringify({
        schemaVersion: 1,
        id,
        title: id,
        runtime: "static",
        entry: "index.html",
        visibility: "listed",
        files,
      }),
    );
  }
  const run = (...args) =>
    promisify(execFile)(
      process.execPath,
      [resolve("scripts/admit.js"), ...args],
      { cwd },
    );
  await assert.rejects(run("--check-listed"), /Invalid test script/);
  const { stdout } = await run("--check-listed", "--skip-required-runner");
  assert.match(stdout, /consumer: checked/);
  assert.doesNotMatch(stdout, /build-and-run: checked/);
  await assert.rejects(
    run("consumer", "--skip-required-runner"),
    /Unknown admission options/,
  );
});
