import { randomUUID } from "node:crypto";
import { join } from "node:path";
import { homedir, tmpdir } from "node:os";
import {
  mkdir,
  readFile,
  writeFile,
  readdir,
  rename,
  rm,
  mkdtemp,
} from "node:fs/promises";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { discover } from "./catalog.js";
import { buildRequiredRunner } from "../scripts/required-runner.js";

const run = promisify(execFile);
const store = process.env.HUB_DATA || join(homedir(), ".mini-project-hub");
export const records = new Map();
export const folder = (id) => join(store, id);
export const output = (p) => join(folder(p.id), p.version);
const source = (p) => join(folder(p.id), "source.zip");
const save = async (p) => {
  const path = join(folder(p.id), "project.json");
  await writeFile(path + ".tmp", JSON.stringify(p));
  await rename(path + ".tmp", path);
};
let queue = Promise.resolve();
export function enqueue(p) {
  if (["Queued", "Building"].includes(p.status))
    throw Error("Build in progress.");
  p.status = "Queued";
  queue = queue
    .then(() => compile(p))
    .catch((err) => {
      p.status = "Failed";
      p.log = err.message;
      console.error(err);
    });
}
async function compile(p) {
  p.status = "Building";
  p.log = "Preparing a clean workspace…";
  const start = Date.now(),
    version = randomUUID(),
    last = p.version;
  const work = await mkdtemp(join(tmpdir(), "hub-"));
  const dest = join(folder(p.id), version);
  try {
    if (p.sample && p.catalogId === "build-and-run") {
      // Only build the reviewed repository archive with its own npm scripts.
      // API uploads never enter this branch, even if their manifest claims this ID.
      const [reviewed] = await discover(undefined, { only: "build-and-run" });
      if (!reviewed || reviewed.meta.id !== "build-and-run")
        throw Error("Reviewed Required runner source unavailable");
      await buildRequiredRunner(reviewed.zip, dest);
      p.log = "Independent Required runner install, tests and build passed.";
    } else {
      const { stdout, stderr } = await run(
        process.execPath,
        [
          "--max-old-space-size=768",
          "server/compile.js",
          source(p),
          work,
          dest,
        ],
        {
          timeout: 90000,
          maxBuffer: 1024 ** 2,
          env: {
            PATH: process.env.PATH,
            SystemRoot: process.env.SystemRoot,
            TEMP: work,
            TMP: work,
            NO_COLOR: "1",
            NODE_ENV: "production",
          },
        },
      );
      p.log = (stdout + "\n" + stderr).trim();
      if (!p.catalogId) p.stack = stdout.match(/Stack: (.+)/)?.[1] || "HTML";
    }
    p.version = version;
    p.status = "Ready";
  } catch (e) {
    p.log = e.killed
      ? "Build exceeded 90 seconds."
      : ((e.stdout || "") + "\n" + (e.stderr || e.message))
          .trim()
          .slice(0, 6000);
    p.status = "Failed";
    await rm(dest, { recursive: true, force: true });
  } finally {
    p.duration = Date.now() - start;
    p.updated = Date.now();
    p.history = [
      { at: p.updated, status: p.status, duration: p.duration, log: p.log },
      ...p.history,
    ].slice(0, 10);
    await save(p);
    await rm(work, { recursive: true, force: true });
    if (last && last !== p.version)
      await rm(join(folder(p.id), last), { recursive: true, force: true });
  }
}
export async function add(name, bytes, sample = false, metadata = {}) {
  const p = {
    id: randomUUID(),
    name,
    bytes: bytes.length,
    created: Date.now(),
    history: [],
    stack: "Auto",
    status: "New",
    sample,
    ...metadata,
  };
  await mkdir(folder(p.id));
  await writeFile(source(p), bytes);
  await save(p);
  records.set(p.id, p);
  enqueue(p);
  return p;
}
export async function remove(p) {
  if (!["Failed", "Ready"].includes(p.status))
    throw Error("Wait for this build to finish.");
  records.delete(p.id);
  await rm(folder(p.id), { recursive: true, force: true });
}
export async function initialize() {
  await mkdir(store, { recursive: true, mode: 0o700 });
  const entries = await readdir(store);
  for (const id of entries.filter((id) => /^[a-f0-9-]{36}$/.test(id))) {
    const file = await readFile(join(folder(id), "project.json"), "utf8").catch(
      () => null,
    );
    if (!file) continue;
    const p = JSON.parse(file);
    records.set(id, p);
    if (p.sample) continue;
    if (!["Ready", "Failed"].includes(p.status)) {
      p.status = "New";
      enqueue(p);
    }
  }
  // Repository samples are cached separately from user imports.
  const cached = [...records.values()].filter((p) => p.sample);
  for (const p of cached) records.delete(p.id);
  for (const { meta, zip } of await discover()) {
    const { id: catalogId, ...details } = meta;
    const old = cached.find(
      (p) =>
        p.catalogId === catalogId || (!p.catalogId && p.name === details.name),
    );
    if (!old) {
      await add(details.name, zip, true, { catalogId, ...details });
      continue;
    }
    cached.splice(cached.indexOf(old), 1);
    Object.assign(old, details, { catalogId });
    records.set(old.id, old);
    const previous = await readFile(source(old)).catch(() => null);
    if (!previous?.equals(zip) || old.status !== "Ready") {
      await writeFile(source(old) + ".tmp", zip);
      await rename(source(old) + ".tmp", source(old));
      old.bytes = zip.length;
      old.status = "New";
      enqueue(old);
    }
  }
}
