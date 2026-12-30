import { strToU8 } from "fflate";
import { slugFor } from "../projects/build-and-run/src/runner/files.js";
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

export function entryDetails(files) {
  const html = new TextDecoder()
    .decode(files["index.html"])
    .replace(/<!--[\s\S]*?-->/g, "");
  if (typeof document !== "undefined") {
    // An inert template reads markup without running scripts or loading assets.
    const template = document.createElement("template");
    template.innerHTML = html;
    const root = template.content;
    return {
      runtime: root.querySelector('script[type="module" i]')
        ? "vite"
        : "static",
      title: root.querySelector("title")?.textContent.trim() || "",
      description:
        root.querySelector('meta[name="description" i]')?.content.trim() || "",
    };
  }
  return {
    runtime:
      /<script\b[^>]*\stype\s*=\s*(?:["']module["']|module(?=\s|>))/i.test(html)
        ? "vite"
        : "static",
    title: html.match(/<title[^>]*>([^<]*)<\/title>/i)?.[1].trim() || "",
    description: "",
  };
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
  const { runtime } = entryDetails(files);
  const meta = {
    schemaVersion: 1,
    id,
    title,
    visibility: "listed",
    entry: "index.html",
    runtime,
    stack: paths.some((f) => f.endsWith(".vue"))
      ? "Vue"
      : runtime === "vite"
        ? "JavaScript"
        : "HTML",
    files: paths,
  };
  return {
    ...files,
    "project.json": strToU8(JSON.stringify(meta, null, 2) + "\n"),
  };
}
