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
export function unpack(bytes, { strictRoot = false } = {}) {
  const entries = readZip(bytes);
  const roots = Object.keys(entries)
    .filter((k) => /(^|\/)index\.html$/.test(k))
    .map((k) => k.slice(0, -10));
  const root = roots.find((r) => roots.every((x) => x.startsWith(r)));
  if (root === undefined)
    throw Error("Select one project containing index.html.");
  if (strictRoot && Object.keys(entries).some((path) => !path.startsWith(root)))
    throw Error("ZIP contains files outside its project root.");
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
