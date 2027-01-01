import { spawn } from "node:child_process";
import { access, cp, mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { unzipSync } from "fflate";

function runNpm(args, cwd) {
  const npm = process.env.npm_execpath;
  if (!npm && process.platform === "win32")
    throw Error("On Windows, start the Hub using npm run dev or npm start.");
  return new Promise((done, reject) => {
    const child = spawn(
      npm ? process.execPath : "npm",
      npm ? [npm, ...args] : args,
      {
        cwd,
        stdio: "inherit",
        timeout: 300000,
      },
    );
    child.once("error", reject);
    child.once("close", (code, signal) => {
      if (code === 0) done();
      else
        reject(
          Error(
            "Required runner npm " +
              args.join(" ") +
              " failed: " +
              (signal || code),
          ),
        );
    });
  });
}

// Build the exact downloadable, allowlisted source outside the Hub's dependency tree.
export async function buildRequiredRunner(zip, outDir, npm = runNpm) {
  const files = unzipSync(zip);
  for (const path of [
    "index.html",
    "package.json",
    "package-lock.json",
    "vite.config.js",
  ])
    if (!Object.hasOwn(files, path))
      throw Error("Required runner source is missing " + path);
  const work = await mkdtemp(join(tmpdir(), "hub-required-runner-"));
  try {
    for (const [path, data] of Object.entries(files)) {
      // Catalog discovery validates paths; keep this boundary safe on its own too.
      if (
        !path
          .split("/")
          .every(
            (part) =>
              /^[a-zA-Z0-9_-][a-zA-Z0-9_.-]*$/.test(part) &&
              !part.endsWith("."),
          )
      )
        throw Error("Invalid runner source path: " + path);
      const target = join(work, path);
      await mkdir(dirname(target), { recursive: true });
      await writeFile(target, data, { flag: "wx" });
    }
    console.log("Build and Run: independent source install, test and build");
    await npm(["ci", "--no-audit", "--no-fund"], work);
    await npm(["test"], work);
    await npm(["run", "build"], work);
    const dist = join(work, "dist");
    await access(join(dist, "index.html"));
    await cp(dist, resolve(outDir), {
      recursive: true,
      force: false,
      errorOnExist: true,
    });
  } finally {
    await rm(work, { recursive: true, force: true });
  }
}
