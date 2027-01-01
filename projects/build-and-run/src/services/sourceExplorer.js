export const viewerLimit = 256 * 1024;

function pathParts(path) {
  const parts = typeof path === "string" ? path.split("/") : [];
  if (
    !parts.length ||
    parts.length > 64 ||
    path.length > 4096 ||
    parts.some(
      (p) =>
        !p ||
        p.startsWith(".") ||
        /[\\:\x00-\x1f]/.test(p) ||
        ["node_modules", "__proto__", "constructor", "prototype"].includes(p),
    )
  )
    throw Error("Unsupported source path.");
  return parts;
}

// Build only from the already filtered, normalized archive, never the host FS.
export function sourceTree(files) {
  const root = { name: "", path: "", directory: true, children: [] };
  const nodes = new Map([["", root]]);
  for (const path of Object.keys(files).sort()) {
    const parts = pathParts(path);
    let parent = root;
    for (let i = 0; i < parts.length; i++) {
      const key = parts.slice(0, i + 1).join("/");
      const directory = i < parts.length - 1;
      let node = nodes.get(key);
      if (!node) {
        node = { name: parts[i], path: key, directory, children: [] };
        nodes.set(key, node);
        parent.children.push(node);
      } else if (node.directory !== directory)
        throw Error("Conflicting source paths.");
      parent = node;
    }
  }
  for (const node of nodes.values())
    node.children.sort(
      (a, b) =>
        Number(b.directory) - Number(a.directory) ||
        a.name.localeCompare(b.name, "en"),
    );
  return root.children;
}
export function visibleRows(nodes, expanded, depth = 0) {
  return nodes.flatMap((node) => [
    { ...node, depth },
    ...(node.directory && expanded.has(node.path)
      ? visibleRows(node.children, expanded, depth + 1)
      : []),
  ]);
}
export function readSourceFile(files, path) {
  pathParts(path);
  if (!Object.hasOwn(files ?? {}, path))
    throw Error("Source file is unavailable.");
  const bytes = files[path];
  if (!(bytes instanceof Uint8Array)) throw Error("Invalid source data.");
  if (bytes.length > viewerLimit)
    throw Error("File exceeds the 256 KiB text viewer limit.");
  let text;
  try {
    text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    throw Error("Binary or non-UTF-8 file; text preview unavailable.");
  }
  if (/[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(text))
    throw Error("Binary or unsupported text file.");
  return { text, bytes: bytes.length };
}
export function languageFor(path) {
  const extension = path.toLowerCase().split(".").pop();
  const types = {
    js: ["JavaScript", "js", "babel"],
    mjs: ["JavaScript", "js", "babel"],
    cjs: ["JavaScript", "js", "babel"],
    jsx: ["JSX", "jsx", "babel"],
    ts: ["TypeScript", "ts", "typescript"],
    mts: ["TypeScript", "ts", "typescript"],
    cts: ["TypeScript", "ts", "typescript"],
    tsx: ["TSX", "tsx", "typescript"],
    vue: ["Vue", "vue", "vue"],
    html: ["HTML", "html", "html"],
    htm: ["HTML", "html", "html"],
    css: ["CSS", "css", "css"],
    scss: ["SCSS", "scss", "scss"],
    less: ["Less", "scss", "less"],
    json: ["JSON", "json", "json"],
    md: ["Markdown", "md", "markdown"],
    markdown: ["Markdown", "md", "markdown"],
    yml: ["YAML", "yaml", "yaml"],
    yaml: ["YAML", "yaml", "yaml"],
  };
  const [label, mode, parser] = types[extension] ?? [
    "Plain text",
    "text",
    null,
  ];
  return { label, mode, parser };
}

// These are advisory built-in style checks, not project-configured ESLint.
export function styleDiagnostics(text, cap = 80) {
  const diagnostics = [];
  let offset = 0;
  for (const line of text.split("\n")) {
    const whitespace = /[ \t]+(?=\r?$)/.exec(line);
    if (whitespace)
      diagnostics.push({
        from: offset + whitespace.index,
        to: offset + whitespace.index + whitespace[0].length,
        severity: "warning",
        message: "Trailing whitespace",
        source: "Style",
      });
    if (diagnostics.length >= cap) break;
    offset += line.length + 1;
  }
  if (text && !text.endsWith("\n") && diagnostics.length < cap)
    diagnostics.push({
      from: text.length,
      to: text.length,
      severity: "info",
      message: "Missing final newline",
      source: "Style",
    });
  return diagnostics;
}
