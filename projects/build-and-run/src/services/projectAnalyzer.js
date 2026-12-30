// Pure inventory of an already filtered byte map. No imports, scripts, network,
// DOM or package installation are executed. Signals are conservative, not proof
// of engine compatibility or permission to execute a command.
const bundled = new Set(["vue", "pinia", "@vue/devtools-api"]);
const tooling = new Set([
  "vite",
  "@vitejs/plugin-vue",
  "typescript",
  "vue-tsc",
]);
const native = new Set([
  "bcrypt",
  "better-sqlite3",
  "sqlite3",
  "sharp",
  "node-gyp",
  "canvas",
  "ffi-napi",
]);
const nodeBuiltins =
  /^(?:node:|(?:fs|net|tls|http|https|child_process|worker_threads|dgram|os|path|stream|crypto|buffer|process)(?:\/|$))/;
const locks = {
  "package-lock.json": "npm",
  "npm-shrinkwrap.json": "npm",
  "pnpm-lock.yaml": "pnpm",
  "yarn.lock": "yarn",
  "bun.lock": "bun",
  "bun.lockb": "bun",
};
const sorted = (values) => [...new Set(values)].sort();
const object = (v) => !!v && typeof v === "object" && !Array.isArray(v);
const strings = (v) =>
  Object.fromEntries(
    Object.entries(object(v) ? v : {})
      .filter(([, value]) => typeof value === "string")
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)),
  );
const decode = (bytes) => new TextDecoder().decode(bytes);

export function analyzeProject(files) {
  const paths = Object.keys(files).sort();
  const roots = sorted(
    paths
      .filter((p) => /(^|\/)(index\.html|package\.json)$/.test(p))
      .map((p) => p.slice(0, p.lastIndexOf("/") + 1)),
  );
  const outer = roots.filter(
    (r) => !roots.some((p) => p !== r && r.startsWith(p)),
  );
  const root = outer.length === 1 ? outer[0] : null;
  const evidence = [],
    ambiguities = [],
    capabilities = new Set();
  const evidenceKeys = new Set();
  const note = (code, path, detail) => {
    const key = JSON.stringify([code, path, detail]);
    if (!evidenceKeys.has(key)) {
      evidenceKeys.add(key);
      evidence.push({ code, path, detail });
    }
  };
  if (root === null) {
    ambiguities.push(
      outer.length
        ? "Multiple independent project roots"
        : "No index.html or package.json found",
    );
    for (const p of paths.filter((p) =>
      /(^|\/)(index\.html|package\.json)$/.test(p),
    ))
      note("root-candidate", p, "Review project root");
  }
  const own = (p) => root !== null && Object.hasOwn(files, root + p);
  const read = (p) => (own(p) ? decode(files[root + p]) : "");
  const json = (p) => {
    if (!own(p)) return {};
    try {
      const v = JSON.parse(read(p));
      if (!object(v)) throw Error();
      return v;
    } catch {
      ambiguities.push("Invalid " + root + p);
      return {};
    }
  };
  const pkg = json("package.json");
  const manifest = json("project.json");
  const scripts = strings(pkg.scripts);
  const dependencies = {};
  for (const section of [
    "dependencies",
    "devDependencies",
    "optionalDependencies",
    "peerDependencies",
  ]) {
    dependencies[section] = strings(pkg[section]);
    if (Object.keys(dependencies[section]).length)
      note("dependencies", root + "package.json", section);
  }
  if (Object.keys(scripts).length)
    note("scripts", root + "package.json", Object.keys(scripts).join(", "));
  const lockfiles = Object.keys(locks).filter(own).sort();
  const managers = sorted(lockfiles.map((name) => locks[name]));
  const declaredManager =
    typeof pkg.packageManager === "string"
      ? pkg.packageManager.split("@")[0]
      : null;
  if (declaredManager)
    managers.push(
      ...(managers.includes(declaredManager) ? [] : [declaredManager]),
    );
  if (managers.length > 1 || lockfiles.length > 1)
    ambiguities.push("Conflicting package manager or lockfile declarations");
  if (declaredManager && !Object.values(locks).includes(declaredManager))
    ambiguities.push("Unknown package manager: " + declaredManager);
  for (const lock of lockfiles) note("lockfile", root + lock, locks[lock]);
  const localPaths =
    root === null ? [] : paths.filter((p) => p.startsWith(root));
  const packagePaths = localPaths.filter((p) => /(^|\/)package\.json$/.test(p));
  if (pkg.workspaces || own("pnpm-workspace.yaml") || packagePaths.length > 1) {
    capabilities.add("workspace");
    ambiguities.push("Workspace or nested package roots require review");
    for (const p of packagePaths) note("package-root", p, "Package boundary");
    if (own("pnpm-workspace.yaml"))
      note(
        "workspace",
        root + "pnpm-workspace.yaml",
        "Workspace configuration",
      );
  }
  const entryPoints = localPaths.filter((p) => /(^|\/)index\.html$/.test(p));
  for (const key of ["main", "module", "browser"]) {
    if (typeof pkg[key] === "string")
      note("entry-declaration", root + "package.json", key + ": " + pkg[key]);
  }
  for (const p of entryPoints) note("html-entry", p, "HTML entry");
  const names = sorted(Object.values(dependencies).flatMap(Object.keys));
  for (const name of names) {
    if (native.has(name)) {
      capabilities.add("native-host");
      note("native-dependency", root + "package.json", name);
    }
    if (!bundled.has(name) && !tooling.has(name))
      capabilities.add("npm-dependencies");
  }
  for (const p of localPaths) {
    if (/(^|\/)binding\.gyp$|\.node$/i.test(p)) {
      capabilities.add("native-host");
      note("native-file", p, "Native addon signal");
    }
    if (!/\.(?:[cm]?[jt]sx?|vue|html)$/i.test(p)) continue;
    // Literal import signals only; not a parser or a complete dependency graph.
    const code = decode(files[p]);
    for (const match of code.matchAll(
      /\b(?:from\s*|import\s*(?:\(\s*)?|require\s*\(\s*)["']([^"'\r\n]+)["']/g,
    )) {
      const spec = match[1];
      if (nodeBuiltins.test(spec)) {
        capabilities.add("node-api");
        if (/^(?:node:)?(?:net|tls|dgram|child_process)(?:\/|$)/.test(spec))
          capabilities.add("host-review");
        note("node-import", p, spec);
      } else if (
        !/^(?:[.\/]|@\/|[a-z]+:|#)/i.test(spec) &&
        !bundled.has(spec)
      ) {
        capabilities.add("npm-dependencies");
        note("unbundled-import", p, spec);
      }
    }
    if (/\.vue$/i.test(p) && /<style\b[^>]*\blang\s*=/i.test(code)) {
      capabilities.add("custom-transform");
      note("style-transform", p, "Non-default Vue style transform");
    }
  }
  if (pkg.gypfile === true) {
    capabilities.add("native-host");
    note("native-config", root + "package.json", "gypfile");
  }
  for (const [name, command] of Object.entries(scripts)) {
    if (
      ["start", "dev", "build"].includes(name) &&
      !/^vite(?:\s+(?:build|dev|preview))?\s*$/.test(command.trim())
    ) {
      capabilities.add("script-review");
      note("custom-script", root + "package.json", name);
    }
  }
  if (Object.hasOwn(scripts, "test")) capabilities.add("declared-tests");
  if (own("index.html")) capabilities.add("browser-html");
  const inferredRuntime = own("index.html")
    ? /<script\b[^>]*\stype\s*=\s*(?:["']module["']|module(?=\s|>))/i.test(
        read("index.html").replace(/<!--[\s\S]*?-->/g, ""),
      )
      ? "vite"
      : "static"
    : null;
  const requiredCapabilities = sorted(capabilities);
  const previewCandidate =
    root === null || ambiguities.length
      ? "review"
      : capabilities.has("native-host") || capabilities.has("host-review")
        ? "host-review"
        : !own("index.html") ||
            [
              "npm-dependencies",
              "node-api",
              "custom-transform",
              "script-review",
            ].some((c) => capabilities.has(c))
          ? "npm-or-host-review"
          : "lightweight-browser";
  return {
    root,
    roots,
    entryPoints,
    scripts,
    dependencies,
    lockfiles,
    packageManager: managers.length === 1 ? managers[0] : null,
    packageMetadata: strings({
      name: pkg.name,
      description: pkg.description,
      version: pkg.version,
    }),
    keywords: Array.isArray(pkg.keywords)
      ? pkg.keywords.filter((k) => typeof k === "string")
      : [],
    publishingRuntime: {
      declared: typeof manifest.runtime === "string" ? manifest.runtime : null,
      inferred: inferredRuntime,
    },
    launchPolicy: "not-selected",
    requiredCapabilities,
    previewCandidate,
    evidence,
    ambiguities: sorted(ambiguities),
  };
}
