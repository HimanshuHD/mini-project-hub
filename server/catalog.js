import { readdir, readFile, lstat } from "node:fs/promises";
import { resolve, join } from "node:path";
import { zipSync } from "fflate";

async function file(root, path) {
  if (
    typeof path !== "string" ||
    !path
      .split("/")
      .every(
        (s) => /^[a-zA-Z0-9_-][a-zA-Z0-9_.-]*$/.test(s) && !s.endsWith("."),
      )
  )
    throw Error("Invalid file path: " + path);
  let p = root;
  for (const part of path.split("/")) {
    p = join(p, part);
    if ((await lstat(p)).isSymbolicLink()) throw Error("Symlink: " + path);
  }
  if (!(await lstat(p)).isFile()) throw Error("Expected file: " + path);
  return readFile(p);
}

export async function discover(
  root = resolve("projects"),
  { published = false, report = console.warn, only } = {},
) {
  const entries = await readdir(root, { withFileTypes: true });
  const results = [],
    seen = new Set();
  for (const folder of entries.sort((a, b) => a.name.localeCompare(b.name))) {
    if (!folder.isDirectory() || folder.name.startsWith(".")) continue;
    if (only && folder.name !== only) continue;
    try {
      const dir = join(root, folder.name);
      const manifest = await file(dir, "project.json");
      const m = JSON.parse(manifest);
      if (published && m.visibility === "private") continue;
      if (
        m.schemaVersion !== 1 ||
        typeof m.id !== "string" ||
        !/^[a-z][a-z0-9-]{0,62}$/.test(m.id) ||
        /(-build|^(con|prn|aux|nul|com[1-9]|lpt[1-9]))$/.test(m.id)
      )
        throw Error("Invalid schema or reserved id");
      if (
        !["listed", "private"].includes(m.visibility) ||
        !["vite", "static"].includes(m.runtime) ||
        m.entry !== "index.html" ||
        typeof m.title !== "string" ||
        !m.title.trim() ||
        !Array.isArray(m.files) ||
        !m.files.includes(m.entry)
      )
        throw Error("Invalid visibility, runtime, title, entry or files");
      if (seen.has(m.id)) throw Error("Duplicate id " + m.id);
      const files = Object.create(null);
      files["project.json"] = manifest;
      for (const path of m.files) files[path] = await file(dir, path);
      const zip = Buffer.from(zipSync(files, { mtime: new Date(2000, 0, 1) }));
      seen.add(m.id);
      results.push({
        zip,
        meta: {
          id: m.id,
          tags: [
            ...new Set(
              (Array.isArray(m.tags) ? m.tags : [])
                .filter((tag) => typeof tag === "string")
                .map((tag) => tag.trim())
                .filter(Boolean),
            ),
          ],
          externalImport: m.externalImport === true,
          name: m.title,
          description: typeof m.description === "string" ? m.description : "",
          stack: typeof m.stack === "string" ? m.stack : m.runtime,
          runtime: m.runtime,
          order: Number.isFinite(m.order) ? m.order : 100,
          release: typeof m.version === "string" ? m.version : "",
        },
      });
    } catch (e) {
      report(folder.name + ": " + e.message);
    }
  }
  return results.sort(
    (a, b) => a.meta.order - b.meta.order || a.meta.id.localeCompare(b.meta.id),
  );
}
