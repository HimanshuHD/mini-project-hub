// Nodepod 1.11.2's npm ci installs top-level lock entries one at a time,
// resolving each entry's dependencies again. React/ReactDOM must agree exactly.
const ROOT = "/home/project/node_modules/";
const LIMIT = 16 * 1024 * 1024;
const decoder = new TextDecoder();
const json = (bytes) =>
  JSON.parse(typeof bytes === "string" ? bytes : decoder.decode(bytes));
const names = ["react", "react-dom"];
export function lockedReact(files) {
  if (!files["package-lock.json"]) return [];
  const lock = json(files["package-lock.json"]);
  const entries = names.map((name) => [
    name,
    lock.packages?.["node_modules/" + name],
  ]);
  if (entries.some(([, entry]) => !entry)) return [];
  if (entries[0][1].version !== entries[1][1].version)
    throw Error(
      "React and React DOM lockfile versions must match: " +
        entries.map(([n, e]) => n + "@" + e.version).join(", "),
    );
  return entries;
}
async function collect(stream, cap) {
  const reader = stream.getReader();
  const chunks = [];
  let length = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      length += value.length;
      if (length > cap)
        throw Error("React package exceeds recovery size limit");
      chunks.push(value);
    }
  } finally {
    await reader.cancel().catch(() => {});
  }
  const bytes = new Uint8Array(length);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.length;
  }
  return bytes;
}
export function parsePackageTar(bytes) {
  const files = new Map();
  for (let offset = 0; offset + 512 <= bytes.length;) {
    const header = bytes.subarray(offset, offset + 512);
    if (header.every((x) => x === 0)) break;
    const field = (a, b) =>
      decoder.decode(header.subarray(a, b)).split("\0")[0];
    const name = field(0, 100),
      prefix = field(345, 500);
    const sizeText = field(124, 136).trim();
    if (!/^[0-7]+$/.test(sizeText))
      throw Error("Unsupported package archive size");
    const size = parseInt(sizeText, 8),
      type = header[156],
      path = (prefix ? prefix + "/" : "") + name;
    offset += 512;
    if (size > bytes.length - offset || !path.startsWith("package/"))
      throw Error("Invalid package archive");
    const relative = path.slice(8).replace(/\/$/, "");
    if (
      !relative ||
      relative
        .split("/")
        .some(
          (p) =>
            !p ||
            p === "." ||
            p === ".." ||
            p === "node_modules" ||
            /[\\:\x00-\x1f]/.test(p),
        )
    )
      throw Error("Unsafe package archive path");
    if (type === 0 || type === 48) {
      if (files.has(relative) || files.size >= 2000)
        throw Error("Invalid package archive entries");
      files.set(relative, bytes.slice(offset, offset + size));
    } else if (type !== 53) throw Error("Unsupported package archive entry");
    offset += Math.ceil(size / 512) * 512;
  }
  return files;
}
async function download(name, entry, signal) {
  const url =
    "https://registry.npmjs.org/" +
    name +
    "/-/" +
    name +
    "-" +
    entry.version +
    ".tgz";
  if (
    !/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/.test(entry.version) ||
    entry.resolved !== url ||
    !/^sha512-[A-Za-z0-9+/]+={0,2}$/.test(entry.integrity || "")
  )
    throw Error(
      "Cannot safely recover " +
        name +
        ": exact npm registry URL and SHA-512 lock integrity required",
    );
  const response = await fetch(url, {
    signal,
    credentials: "omit",
    redirect: "error",
  });
  if (!response.ok || !response.body)
    throw Error(
      "Locked package download failed: " + name + " (" + response.status + ")",
    );
  const compressed = await collect(response.body, LIMIT);
  const hash = new Uint8Array(
    await crypto.subtle.digest("SHA-512", compressed),
  );
  if ("sha512-" + btoa(String.fromCharCode(...hash)) !== entry.integrity)
    throw Error("Locked package integrity mismatch: " + name);
  return parsePackageTar(
    await collect(
      new Blob([compressed])
        .stream()
        .pipeThrough(new DecompressionStream("gzip")),
      LIMIT,
    ),
  );
}
export async function readRuntimeLock(fs) {
  try {
    const data = await fs.readFile("/home/project/package-lock.json");
    const bytes =
      typeof data === "string" ? new TextEncoder().encode(data) : data;
    const lock = json(bytes);
    if (
      bytes instanceof Uint8Array &&
      [2, 3].includes(lock.lockfileVersion) &&
      lock.packages &&
      typeof lock.packages === "object"
    )
      return bytes;
  } catch {}
  return null;
}
async function version(fs, path) {
  try {
    return (
      json(await fs.readFile(path + "/package.json", "utf8")).version ||
      "unknown"
    );
  } catch {
    return "missing/unreadable";
  }
}
// Repair only the React pair, from the original lock, not latest versions.
// Also check a nested React copy resolved from react-dom's dependency context.
export async function reconcileReact(
  fs,
  files,
  { signal, report = () => {}, fetchPackage = download } = {},
) {
  signal = signal
    ? AbortSignal.any([signal, AbortSignal.timeout(60000)])
    : AbortSignal.timeout(60000);
  const locked = lockedReact(files);
  if (!locked.length) {
    const pkg = json(files["package.json"]);
    const deps = {
      ...pkg.dependencies,
      ...pkg.devDependencies,
      ...pkg.peerDependencies,
    };
    if (!Object.hasOwn(deps, "react") && !Object.hasOwn(deps, "react-dom"))
      return;
    const react = await version(fs, ROOT + "react"),
      dom = await version(fs, ROOT + "react-dom");
    const nested = await version(fs, ROOT + "react-dom/node_modules/react");
    report(
      "Unpinned React manifests: React " +
        react +
        "; React DOM " +
        dom +
        "; nested React " +
        nested,
    );
    if (
      (react !== "missing/unreadable" &&
        dom !== "missing/unreadable" &&
        react !== dom) ||
      (nested !== "missing/unreadable" &&
        dom !== "missing/unreadable" &&
        nested !== dom)
    )
      throw Error(
        "React version mismatch without a matching lockfile; provide a lockfile with matching React and React DOM versions.",
      );
    return;
  }
  const lock = json(files["package-lock.json"]);
  const nested = ROOT + "react-dom/node_modules/react";
  const nestedEntry =
    lock.packages?.["node_modules/react-dom/node_modules/react"];
  if (nestedEntry && nestedEntry.version !== locked[0][1].version)
    throw Error("Unsupported nested React lockfile version");
  const before = await Promise.all(
    locked.map(async ([name, entry]) => ({
      name,
      expected: entry.version,
      actual: await version(fs, ROOT + name),
    })),
  );
  const nestedActual = await version(fs, nested);
  report(
    "Locked React versions: " +
      before
        .map(
          (x) => x.name + " expected " + x.expected + ", installed " + x.actual,
        )
        .join("; ") +
      "; nested React: " +
      nestedActual,
  );
  const repair = before.filter((x) => x.actual !== x.expected);
  if (
    nestedActual !== "missing/unreadable" &&
    nestedActual !== locked[0][1].version &&
    !repair.some((x) => x.name === "react-dom")
  )
    repair.push(before[1]); // remove recursively resolved, unlocked nested React.
  for (const { name, expected } of repair) {
    signal?.throwIfAborted();
    report(
      "Restoring " + name + "@" + expected + " from verified lockfile archive",
    );
    const entry = locked.find(([n]) => n === name)[1];
    const archive = await fetchPackage(name, entry, signal);
    const manifest = json(archive.get("package.json"));
    if (manifest.name !== name || manifest.version !== expected)
      throw Error("Recovered package identity mismatch: " + name);
    signal?.throwIfAborted();
    const target = ROOT + name;
    await fs.rm(target, { recursive: true, force: true });
    for (const [path, bytes] of archive) {
      signal?.throwIfAborted();
      const dest = target + "/" + path;
      await fs.mkdir(dest.slice(0, dest.lastIndexOf("/")), { recursive: true });
      await fs.writeFile(dest, bytes);
    }
  }
  for (const [name, entry] of locked)
    if ((await version(fs, ROOT + name)) !== entry.version)
      throw Error("React lock reconciliation failed: " + name);
  const remaining = await version(fs, nested);
  if (remaining !== "missing/unreadable" && remaining !== locked[0][1].version)
    throw Error("Nested React version still mismatched");
  report("React lock versions verified (package manifests)");
}

// Nodepod 1.11.2 can resolve Vite 6's CommonJS facade even for an ESM
// project. The facade deliberately throws for parseAst, which its Vue build
// reaches. Vite 6.4.6 already declares a synchronous ESM export for modern
// Node. Align only this exact, verified package pair in disposable VFS.
export async function reconcileVite6(
  fs,
  files,
  { signal, report = () => {} } = {},
) {
  const project = json(files["package.json"]);
  const deps = { ...project.dependencies, ...project.devDependencies };
  if (project.type !== "module" || !deps.vite || !deps["@vitejs/plugin-vue"])
    return false;
  const path = ROOT + "vite/package.json";
  let vite, plugin;
  try {
    vite = json(await fs.readFile(path, "utf8"));
    plugin = json(
      await fs.readFile(ROOT + "@vitejs/plugin-vue/package.json", "utf8"),
    );
  } catch {
    return false; // Manual build without installed dependencies will fail normally.
  }
  if (
    vite.name !== "vite" ||
    vite.version !== "6.4.6" ||
    plugin.name !== "@vitejs/plugin-vue" ||
    plugin.version !== "5.2.4"
  )
    return false;
  const entry = vite.exports?.["."];
  if (
    vite.type !== "module" ||
    entry?.["module-sync"] !== "./dist/node/index.js" ||
    entry?.import !== entry["module-sync"] ||
    plugin.exports?.["."]?.import !== "./dist/index.mjs" ||
    plugin.exports?.["."]?.require !== "./dist/index.cjs"
  )
    return false;
  if (entry.require === entry.import) return false; // Already applied to this session.
  if (entry.require !== "./index.cjs") return false;
  signal?.throwIfAborted();
  // Confirm the installed target exists, rather than introducing a guessed path.
  const esm = await fs.readFile(ROOT + "vite/dist/node/index.js", "utf8");
  if (typeof esm !== "string" || !esm.includes("parseAst"))
    throw Error("Vite 6 compatibility target missing parseAst");
  signal?.throwIfAborted();
  entry.require = entry.import;
  await fs.writeFile(path, JSON.stringify(vite, null, 2));
  signal?.throwIfAborted();
  const installed = json(await fs.readFile(path, "utf8"));
  if (installed.exports?.["."]?.require !== entry.import)
    throw Error("Vite 6 compatibility mapping could not be verified");
  report(
    "Nodepod compatibility: Vite 6.4.6 + Vue plugin 5.2.4; temporary Vite require export uses its existing synchronous ESM entry. Original project and lockfile unchanged.",
  );
  return true;
}
