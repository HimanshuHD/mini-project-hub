import { unzipSync, zipSync, strToU8 } from "fflate";
export function fileFilter() {
  let count = 0,
    total = 0;
  const seen = new Set();
  return ({ name, originalSize }) => {
    if (++count > 5000 || (total += originalSize) > 150 * 1024 ** 2)
      throw Error("Limit is 5000 files and 150 MB expanded.");
    if (name.endsWith("/")) return false;
    const parts = name.split("/");
    if (
      parts.some(
        (s) =>
          !s ||
          /[\\:*?"<>|\x00-\x1f]|[. ]$|^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(
            s,
          ) ||
          ["__proto__", "constructor", "prototype"].includes(s),
      )
    )
      throw Error("Invalid path: " + name);
    if (
      parts.some(
        (s) =>
          s.startsWith(".") ||
          /^(node_modules|__MACOSX|coverage|dist|build|vendor|id_rsa|id_ed25519|credentials\.json)$|\.(pem|key|p12|pfx)$/i.test(
            s,
          ),
      )
    )
      return false;
    if (seen.has(name.toLowerCase())) throw Error("Duplicate path: " + name);
    seen.add(name.toLowerCase());
    return true;
  };
}
export function readZip(bytes) {
  if (bytes.length > 50 * 1024 ** 2) throw Error("Maximum ZIP size is 50 MB.");
  return unzipSync(bytes, { filter: fileFilter() });
}
export function unpack(bytes) {
  const entries = readZip(bytes);
  const roots = Object.keys(entries)
    .filter((k) => /(^|\/)index\.html$/.test(k))
    .map((k) => k.slice(0, -10));
  const root = roots.find((r) => roots.every((x) => x.startsWith(r)));
  if (root === undefined)
    throw Error("Select one project containing index.html.");
  return Object.fromEntries(
    Object.entries(entries)
      .filter(([k]) => k.startsWith(root))
      .map(([k, v]) => [k.slice(root.length), v]),
  );
}
export function slugFor(name) {
  const slug = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  if (
    !slug ||
    slug.length > 64 ||
    /^(build-and-run|nearby|focus|solar|orbit|con|prn|aux|nul|com\d|lpt\d)$/.test(
      slug,
    )
  )
    throw Error(
      "Choose a different project name (1–64 letters or digits, hyphens allowed).",
    );
  return slug;
}
export function sourceZip(files, prefix = "") {
  return new Blob(
    [
      zipSync(
        Object.fromEntries(
          Object.entries(files).map(([k, v]) => [prefix + k, v]),
        ),
      ),
    ],
    { type: "application/zip" },
  );
}
export function buildZip(html) {
  return sourceZip({ "index.html": strToU8(html) });
}
export async function saveFolder(root, slug, files, staged = false) {
  if (slug !== slugFor(slug)) throw Error("Invalid project folder.");
  const pkg = await (await root.getFileHandle("package.json")).getFile();
  if (JSON.parse(await pkg.text()).name !== "mini-project-hub")
    throw Error("Choose the mini-project-hub repository root.");
  const parent = await root.getDirectoryHandle(
    staged ? ".hub-pending" : "projects",
    { create: true },
  );
  for await (const key of parent.keys())
    if (key.toLowerCase() === slug)
      throw Error("Project already exists. Choose a different name.");
  if (files["project.json"]) {
    const { id } = JSON.parse(new TextDecoder().decode(files["project.json"]));
    for await (const handle of parent.values()) {
      if (handle.kind !== "directory") continue;
      try {
        const manifest = await (
          await handle.getFileHandle("project.json")
        ).getFile();
        if (JSON.parse(await manifest.text()).id === id)
          throw Error("Project ID already exists: " + id);
      } catch (e) {
        if (e.name !== "NotFoundError") throw e;
      }
    }
  }
  const dir = await parent.getDirectoryHandle(slug, { create: true });
  for (const [path, data] of Object.entries(files).sort(
    ([a], [b]) => Number(a === "project.json") - Number(b === "project.json"),
  )) {
    let d = dir;
    const parts = path.split("/"),
      name = parts.pop();
    for (const part of parts)
      d = await d.getDirectoryHandle(part, { create: true });
    const out = await (
      await d.getFileHandle(name, { create: true })
    ).createWritable();
    await out.write(data);
    await out.close();
  }
}

// Both checkout paths must produce a project the catalog can discover.
export function withManifest(files, title) {
  if (files["project.json"]) return files;
  const id = slugFor(title);
  if (!/^[a-z][a-z0-9-]{0,62}$/.test(id) || id.endsWith("-build"))
    throw Error(
      "Choose a name starting with a letter, up to 63 characters, without a -build suffix.",
    );
  const paths = Object.keys(files);
  for (const path of paths)
    if (!path.split("/").every((s) => /^[a-zA-Z0-9_-][a-zA-Z0-9_.-]*$/.test(s)))
      throw Error("Rename this file before adding to the catalog: " + path);
  const html = new TextDecoder().decode(files["index.html"]);
  const module = /<script\b[^>]*\btype\s*=\s*["']?module\b/i.test(html);
  const meta = {
    schemaVersion: 1,
    id,
    title,
    visibility: "listed",
    entry: "index.html",
    runtime: module ? "vite" : "static",
    stack: paths.some((f) => f.endsWith(".vue"))
      ? "Vue"
      : module
        ? "JavaScript"
        : "HTML",
    files: paths,
  };
  return {
    ...files,
    "project.json": strToU8(JSON.stringify(meta, null, 2) + "\n"),
  };
}
