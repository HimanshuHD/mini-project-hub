import { createServer } from "node:http";
import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { join, resolve, sep } from "node:path";
import { lookup } from "mrmime";
import {
  initialize,
  records,
  output,
  add,
  remove,
  enqueue,
  folder,
} from "./projects.js";
import { pack, limit } from "./archive.js";

const host = "127.0.0.1";
const port = Number(process.env.PORT || 5173);
const origin = "http://" + host + ":" + port;
const previews = new Map();
const dev = process.argv.includes("--dev");
function fail(res, code, message) {
  res.writeHead(code, { "Content-Type": "application/json" });
  res.end(JSON.stringify({ error: message }));
}
async function serve(root, req, res) {
  const pathname = decodeURIComponent(new URL(req.url, origin).pathname);
  let file = resolve(
    root,
    "." + (pathname.endsWith("/") ? pathname + "index.html" : pathname),
  );
  if (!file.startsWith(resolve(root) + sep) || pathname.includes("\\"))
    return fail(res, 403, "Invalid path");
  if (
    !(await stat(file).then(
      (s) => s.isFile(),
      () => false,
    ))
  ) {
    if (!req.headers.accept?.includes("text/html"))
      return fail(res, 404, "Missing file");
    file = join(root, "index.html");
  }
  res.setHeader("Content-Type", lookup(file) || "application/octet-stream");
  createReadStream(file)
    .on("error", () => res.destroy())
    .pipe(res);
}
async function preview(p) {
  if (previews.has(p.id)) return previews.get(p.id).url;
  const server = createServer((req, res) => {
    if (
      req.headers.host !== host + ":" + server.address().port ||
      !["GET", "HEAD"].includes(req.method)
    )
      return fail(res, 403, "Invalid request");
    res.setHeader("Cache-Control", "no-store");
    res.setHeader(
      "Content-Security-Policy",
      "frame-ancestors " +
        origin +
        "; worker-src " +
        (p.sample && p.catalogId === "build-and-run"
          ? "'self' blob:"
          : "blob:") +
        "; object-src 'none'",
    );
    serve(output(p), req, res).catch(() => fail(res, 400, "Invalid URL"));
  });
  await new Promise((ok, reject) =>
    server.once("error", reject).listen(0, host, ok),
  );
  const url = "http://" + host + ":" + server.address().port + "/";
  previews.set(p.id, { server, url });
  return url;
}
async function api(req, res) {
  const url = new URL(req.url, origin);
  const [, , id, action] = url.pathname.split("/");
  const p = records.get(id);
  const json = (value) => {
    res.setHeader("Content-Type", "application/json");
    res.end(JSON.stringify(value));
  };
  if (req.method === "GET" && p && action === "source") {
    res.setHeader("Content-Type", "application/zip");
    res.setHeader("Content-Disposition", 'attachment; filename="project.zip"');
    return createReadStream(join(folder(id), "source.zip"))
      .on("error", () => res.destroy())
      .pipe(res);
  }
  if (
    req.headers["x-mini-hub"] !== "1" ||
    (req.method !== "GET" && req.headers.origin !== origin)
  )
    return fail(res, 403, "Open the hub at " + origin);
  if (req.method === "GET" && !id) {
    return json(
      await Promise.all(
        [...records.values()].map(async (p) => ({
          ...p,
          url: p.version ? await preview(p) : null,
        })),
      ),
    );
  }
  if (req.method === "POST" && !id) {
    const name = url.searchParams.get("name")?.trim().slice(0, 80);
    if (!name) return fail(res, 400, "Enter a project name.");
    const chunks = [];
    let size = 0;
    for await (const part of req) {
      size += part.length;
      if (size > limit) return fail(res, 413, "ZIP exceeds 50 MB.");
      chunks.push(part);
    }
    const bytes = Buffer.concat(chunks);
    if (bytes.readUInt16LE(0) !== 0x4b50)
      return fail(res, 400, "Choose a valid ZIP archive.");
    return json(await add(name, bytes));
  }
  if (!p) return fail(res, 404, "Project not found.");
  if (req.method === "POST" && action === "build") {
    enqueue(p);
    return json(p);
  }
  if (req.method === "DELETE") {
    if (p.sample)
      return fail(res, 400, "Manage bundled projects in the repository.");
    await remove(p);
    previews.get(id)?.server.close();
    previews.delete(id);
    return json({ removed: true });
  }
  if (req.method === "GET" && action === "dist" && p.version) {
    res.setHeader("Content-Type", "application/zip");
    return res.end(await pack(output(p)));
  }
  fail(res, 400, "Unsupported action.");
}
await initialize();
const server = createServer(async (req, res) => {
  try {
    if (req.headers.host !== host + ":" + port)
      return fail(res, 403, "Use " + origin);
    res.setHeader("X-Frame-Options", "DENY");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Cache-Control", "no-store");
    if (req.url.startsWith("/api/")) return await api(req, res);
    if (vite) return vite.middlewares(req, res);
    await serve(resolve("dist"), req, res);
  } catch (e) {
    if (!res.headersSent) fail(res, 400, e.message);
    else res.destroy();
  }
});
const vite = dev
  ? await (
      await import("vite")
    ).createServer({
      server: { middlewareMode: true, hmr: { server }, cors: false },
    })
  : null;
server.listen(port, host, () => console.log("Mini Project Hub  " + origin));
