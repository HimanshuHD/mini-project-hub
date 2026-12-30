import { analyzeProject } from "../projects/build-and-run/src/services/projectAnalyzer.js";
import { buildAndTest } from "../projects/build-and-run/src/services/buildService.js";
import { withManifest, entryDetails } from "./checkout.js";
import {
  fileFilter,
  readZip,
  slugFor,
} from "../projects/build-and-run/src/utils/files.js";
const decode = (bytes) => JSON.parse(new TextDecoder().decode(bytes));
export async function readSource(input) {
  if (input instanceof Blob) {
    if (input.size > 52428800) throw Error("Maximum ZIP size is 50 MB.");
    return readZip(new Uint8Array(await input.arrayBuffer()));
  }
  const filter = fileFilter(),
    files = Object.create(null);
  for (const file of input) {
    const name = file.webkitRelativePath || file.name;
    if (filter({ name, originalSize: file.size }))
      files[name] = new Uint8Array(await file.arrayBuffer());
  }
  return files;
}
export function roots(files) {
  const choices = Object.keys(files)
    .filter((k) => /(^|\/)index\.html$/.test(k))
    .map((k) => k.slice(0, -10));
  if (!choices.length) throw Error("Select a project containing index.html.");
  return choices.sort((a, b) => a.length - b.length);
}
export function atRoot(files, prefix) {
  return Object.fromEntries(
    Object.entries(files)
      .filter(([k]) => k.startsWith(prefix))
      .map(([k, v]) => [k.slice(prefix.length), v]),
  );
}
export function suggestions(files, fallback) {
  const analysis = analyzeProject(files);
  const pkg = {
    ...analysis.packageMetadata,
    scripts: analysis.scripts,
    keywords: analysis.keywords,
  };
  const warning = analysis.ambiguities.includes("Invalid package.json")
    ? "Invalid package.json. Enter details manually and repair the source before building."
    : "";
  const str = (v) => (typeof v === "string" ? v : "");
  const entry = entryDetails(files);
  const packageName = str(pkg.name).split("/").pop();
  const name = packageName || entry.title || fallback;
  const command = (key) => (str(pkg.scripts?.[key]) ? "npm run " + key : "");
  const fields = {
    title: packageName
      ? packageName.replace(/[-_]/g, " ")
      : entry.title || fallback.replace(/[-_]/g, " "),
    folder: name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, ""),
    category: "",
    description: str(pkg.description) || entry.description,
    version: str(pkg.version),
    tags: Array.isArray(pkg.keywords)
      ? pkg.keywords.filter(str).join(", ")
      : "",
    buildCommand: command("build"),
    runCommand: command("dev") || command("start"),
    runtime: entry.runtime,
    icon: "",
  };
  const raw = files["project.json"];
  if (!raw) return { fields, warning, analysis };
  let m;
  try {
    m = decode(raw);
  } catch {
    throw Error("Malformed project.json. Repair it before importing.");
  }
  if (
    m?.schemaVersion !== 1 ||
    typeof m.id !== "string" ||
    !/^[a-z][a-z0-9-]{0,62}$/.test(m.id) ||
    m.id.endsWith("-build") ||
    /^(con|prn|aux|nul|com\d|lpt\d)$/.test(m.id) ||
    !str(m.title).trim() ||
    !["static", "vite"].includes(m.runtime) ||
    !["listed", "private"].includes(m.visibility) ||
    m.entry !== "index.html" ||
    !Array.isArray(m.files) ||
    !m.files.includes(m.entry) ||
    m.files.some((k) => typeof k !== "string" || !Object.hasOwn(files, k))
  )
    throw Error(
      "Invalid project.json or missing files. Repair before importing.",
    );
  return {
    existing: m,
    analysis,
    fields: {
      ...fields,
      title: m.title,
      folder: m.id,
      description: str(m.description),
      runtime: m.runtime,
    },
    warning:
      "Existing project.json will be preserved. Only the destination folder can change.",
  };
}
export function prepare(files, fields, ids = []) {
  const { folder, title, runtime, tags, ...details } = fields;
  if (slugFor(folder) !== folder)
    throw Error(
      "Use lowercase letters, digits and single hyphens for the folder.",
    );
  const { existing } = suggestions(files, folder);
  const id = existing?.id || folder;
  if (ids.includes(id)) throw Error("Project ID already exists: " + id);
  const { "project.json": original, ...source } = files;
  const generated = withManifest(source, folder);
  if (original) return files;
  if (!title.trim()) throw Error("Enter a project title.");
  const meta = {
    ...decode(generated["project.json"]),
    title: title.trim(),
    tags: tags
      .split(",")
      .map((t) => t.trim())
      .filter(Boolean),
  };
  for (const [key, value] of Object.entries(details))
    if (value.trim()) meta[key] = value.trim();
  generated["project.json"] = new TextEncoder().encode(
    JSON.stringify(meta, null, 2) + "\n",
  );
  return generated;
}

export async function verifyImport(
  source,
  fields,
  compile,
  smokeTest,
  ids = [],
  execution = {},
) {
  const output = prepare(source, fields, ids);
  const meta = decode(output["project.json"]);

  if (output["package.json"] && !meta.files.includes("package.json"))
    throw Error("Include package.json in the manifest before importing.");

  const listed = Object.fromEntries(meta.files.map((k) => [k, output[k]]));
  const { staged } = await buildAndTest(listed, compile, smokeTest, undefined, {
    ...execution,
    operation: "admission",
  });
  return {
    output,
    folder: fields.folder,
    staged,
    base: staged ? ".hub-pending/" : "projects/",
  };
}

// JSON app details are suggestions only. Never copy arbitrary config keys into the manifest.
export function configFields(bytes) {
  let data;
  try {
    data = decode(bytes);
  } catch {
    throw Error("Choose a valid JSON configuration file.");
  }
  if (!data || typeof data !== "object" || Array.isArray(data))
    throw Error("Expected a JSON object.");
  const fields = {};
  for (const key of [
    "title",
    "description",
    "folder",
    "category",
    "version",
    "buildCommand",
    "runCommand",
  ]) {
    if (typeof data[key] === "string") fields[key] = data[key];
  }
  if (!fields.title && typeof data.name === "string") fields.title = data.name;

  const tags = data.tags ?? data.keywords;
  if (typeof tags === "string") fields.tags = tags;
  else if (Array.isArray(tags) && tags.every((t) => typeof t === "string"))
    fields.tags = tags.join(", ");
  if (!Object.keys(fields).length)
    throw Error(
      "No supported metadata found. Include a title, description or tags.",
    );
  return fields;
}
