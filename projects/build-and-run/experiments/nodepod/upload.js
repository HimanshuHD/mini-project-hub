import { unzipSync } from "fflate";
const MAX_ZIP = 20 * 1024 * 1024;
const MAX_SOURCE = 50 * 1024 * 1024;
const MAX_FILES = 1500;
export const uploadLimit = MAX_ZIP;
export function readProjectZip(bytes) {
  if (!(bytes instanceof Uint8Array) || !bytes.length || bytes.length > MAX_ZIP)
    throw Error("ZIP must be between 1 byte and 20 MiB");
  let total = 0,
    count = 0;
  const seen = new Set();
  const sizes = new Map();
  const archive = unzipSync(bytes, {
    filter({ name, originalSize }) {
      if (++count > MAX_FILES || (total += originalSize) > MAX_SOURCE)
        throw Error("ZIP exceeds 1,500 entries or 50 MiB expanded size");
      const path = name.replace(/\/$/, "");
      if (
        !path ||
        path
          .split("/")
          .some(
            (p) =>
              !p ||
              p === "." ||
              p === ".." ||
              p === "node_modules" ||
              p === ".git" ||
              p === "__proto__" ||
              p === "constructor" ||
              /[\\:\x00-\x1f]/.test(p),
          )
      )
        throw Error("Unsafe or unsupported ZIP path: " + name);
      if (seen.has(path)) throw Error("Duplicate ZIP path: " + path);
      seen.add(path);
      sizes.set(name, originalSize);
      return !name.endsWith("/");
    },
  });
  const paths = Object.keys(archive);
  for (const path of paths) {
    if (archive[path].byteLength !== sizes.get(path))
      throw Error("ZIP entry size mismatch");
    const parts = path.split("/");
    for (let i = 1; i < parts.length; i++)
      if (Object.hasOwn(archive, parts.slice(0, i).join("/")))
        throw Error("Conflicting ZIP paths");
  }
  const roots = paths.filter(
    (p) => p === "package.json" || p.endsWith("/package.json"),
  );
  if (roots.length !== 1)
    throw Error("ZIP must contain one npm project (package.json)");
  const prefix = roots[0].slice(0, -"package.json".length);
  if (prefix && paths.some((p) => !p.startsWith(prefix)))
    throw Error("ZIP contains files outside its project root");
  const files = Object.fromEntries(
    paths.map((p) => [p.slice(prefix.length), archive[p]]),
  );
  const decode = (p) =>
    JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(files[p]));
  const pkg = decode("package.json"),
    lock = files["package-lock.json"] ? decode("package-lock.json") : null;
  if (!pkg || typeof pkg !== "object" || Array.isArray(pkg))
    throw Error("Invalid package.json");
  if (
    files["package-lock.json"] &&
    (!lock?.packages || ![2, 3].includes(lock.lockfileVersion))
  )
    throw Error("Expected npm lockfile version 2 or 3");
  if (
    !files["package-lock.json"] &&
    (files["pnpm-lock.yaml"] ||
      files["yarn.lock"] ||
      files["bun.lock"] ||
      files["bun.lockb"] ||
      files["npm-shrinkwrap.json"])
  )
    throw Error(
      "This experiment supports npm package-lock.json or npm projects without a lock; other package-manager locks are unsupported",
    );
  if (typeof pkg.scripts?.build !== "string" || !pkg.scripts.build.trim())
    throw Error("ZIP must declare an npm build script");
  if (pkg.workspaces)
    throw Error("npm workspaces are not supported in reduced mode");
  return {
    files,
    title:
      typeof pkg.name === "string"
        ? pkg.name.slice(0, 100)
        : "Uploaded project",
  };
}
