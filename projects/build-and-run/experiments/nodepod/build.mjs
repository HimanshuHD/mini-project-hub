import { mkdtemp, readFile, copyFile, mkdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { execFileSync } from "node:child_process";
import { build } from "vite";
const outDir = resolve(process.argv[2] || "dist");
const temp = await mkdtemp(join(tmpdir(), "nodepod-fixtures-"));
try {
  await build({ build: { outDir, emptyOutDir: true } });
  execFileSync(
    process.execPath,
    ["../fixtures/generate.mjs", "--output", temp, "--nodepod-portable-tests"],
    { stdio: "inherit" },
  );
  const manifest = JSON.parse(
    await readFile(join(temp, "fixtures.json"), "utf8"),
  );
  await mkdir(join(outDir, "fixtures"), { recursive: true });
  for (const name of ["fixtures.json", ...manifest.map((f) => f.filename)])
    await copyFile(join(temp, name), join(outDir, "fixtures", name));
  const provider = "node_modules/@r1ck404/nodepod/";
  await copyFile(
    provider + "dist/__worker__.js",
    join(outDir, "nodepod-worker.js"),
  );
  await copyFile(provider + "LICENSE", join(outDir, "nodepod-LICENSE.txt"));
} finally {
  await rm(temp, { recursive: true, force: true });
}
