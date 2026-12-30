import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { fileURLToPath } from "node:url";
const exec = promisify(execFile);
const generator = fileURLToPath(
  new URL("../fixtures/generate.mjs", import.meta.url),
);
test("Nodepod-only fixture variant preserves locked dependencies and real assertion; original native fixtures unchanged", async () => {
  const temp = await mkdtemp(join(tmpdir(), "nodepod-variant-"));
  try {
    const original = join(temp, "original"),
      portable = join(temp, "portable");
    await exec(process.execPath, [generator, "--output", original]);
    await exec(process.execPath, [
      generator,
      "--output",
      portable,
      "--nodepod-portable-tests",
    ]);
    const manifest = JSON.parse(
      await readFile(join(portable, "fixtures.json"), "utf8"),
    );
    assert.equal(manifest.length, 9);
    for (const fixture of manifest.filter((f) => f.id !== "vanilla")) {
      const old = join(original, fixture.id),
        dir = join(portable, fixture.id);
      const oldPkg = JSON.parse(
        await readFile(join(old, "package.json"), "utf8"),
      );
      const newPkg = JSON.parse(
        await readFile(join(dir, "package.json"), "utf8"),
      );
      assert.equal(oldPkg.scripts.test, "node --test");
      assert.equal(newPkg.scripts.test, "node scripts/check-increment.mjs");
      assert.equal(newPkg.scripts["test:node"], "node --test");
      assert.equal(
        await readFile(join(old, "package-lock.json"), "utf8"),
        await readFile(join(dir, "package-lock.json"), "utf8"),
      );
      assert.equal(
        await readFile(join(old, "test/logic.test.mjs"), "utf8"),
        await readFile(join(dir, "test/logic.test.mjs"), "utf8"),
      );
      const result = await exec(
        process.execPath,
        ["scripts/check-increment.mjs"],
        { cwd: dir },
      );
      assert.match(result.stdout, /PASS increment/);
    }
    const bad = join(portable, "vue-vite");
    await writeFile(
      join(bad, "src/logic.mjs"),
      "export const next = count => count;\n",
    );
    await assert.rejects(
      exec(process.execPath, ["scripts/check-increment.mjs"], { cwd: bad }),
      /expected 5, received 4/,
    );
  } finally {
    await rm(temp, { recursive: true, force: true });
  }
});
