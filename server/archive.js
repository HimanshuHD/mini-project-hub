import { mkdir, readdir, readFile } from "node:fs/promises";
import { createWriteStream } from "node:fs";
import { dirname, join } from "node:path";
import { pipeline } from "node:stream/promises";
import { fromBufferPromise } from "yauzl";
import { zipSync } from "fflate";

export const limit = 50 * 1024 ** 2;
export async function extract(bytes, dir) {
  const zip = await fromBufferPromise(bytes, { strictFileNames: true });
  let total = 0,
    count = 0;
  const roots = [];
  try {
    if (zip.entryCount > 5000) throw Error("ZIP exceeds 5,000 entries.");
    for await (const entry of zip.eachEntry()) {
      const name = entry.fileName;
      if (entry.isEncrypted() || entry.externalFileAttributes >>> 28 === 10)
        throw Error("Encrypted files and symlinks are unsupported.");
      if (name.endsWith("/")) continue;
      const parts = name.split("/");
      if (
        parts.some(
          (p) =>
            !p ||
            /^\.{1,2}$|[:\\\x00-\x1f]|[. ]$|^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(
              p,
            ),
        )
      )
        throw Error("Invalid ZIP path.");
      if (
        parts.some((p) =>
          /^(node_modules|\.git|__MACOSX|\.DS_Store|\.env.*|\.npmrc)$/i.test(p),
        )
      )
        continue;
      total += entry.uncompressedSize;
      if (total > 150 * 1024 ** 2) throw Error("ZIP exceeds 150 MB expanded.");
      const target = join(dir, ...parts);
      await mkdir(dirname(target), { recursive: true });
      await pipeline(
        await zip.openReadStreamPromise(entry),
        createWriteStream(target, { flags: "wx" }),
      );
      count++;
      if (parts.at(-1) === "index.html") roots.push(dirname(target));
    }
  } finally {
    zip.close();
  }
  if (!roots.length)
    throw Error(
      "No index.html found. Zip the project folder containing your entry page.",
    );
  const candidates = roots.filter(
    (r) =>
      !roots.some(
        (parent) =>
          (r !== parent && r.startsWith(parent + "/")) ||
          (r !== parent && r.startsWith(parent + "\\")),
      ),
  );
  if (candidates.length !== 1)
    throw Error("Multiple project roots. Import one project per ZIP.");
  return { root: candidates[0], count };
}
export async function pack(dir) {
  const files = Object.create(null);
  for (const name of await readdir(dir, {
    recursive: true,
    withFileTypes: true,
  })) {
    if (!name.isFile()) continue;
    const file = join(name.parentPath, name.name);
    files[file.slice(dir.length + 1).replaceAll("\\", "/")] =
      await readFile(file);
  }
  return Buffer.from(zipSync(files, { level: 1 }));
}
