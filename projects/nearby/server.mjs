import http from "node:http";
import { networkInterfaces } from "node:os";
import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { snapshot, isHost } from "./network.mjs";
const page = readFileSync(new URL("index.html", import.meta.url));
const key = randomBytes(18).toString("hex"),
  peers = new Map();
const links = [];
const port = Number(process.env.PORT || 8787);
setInterval(() => {
  for (const [id, p] of peers)
    if (Date.now() - p.time > 12000) peers.delete(id);
}, 2000);
http
  .createServer(async (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("Referrer-Policy", "no-referrer");
    res.setHeader("X-Frame-Options", "DENY");
    if (req.url === "/" && req.method === "GET") {
      res.setHeader("Content-Type", "text/html; charset=utf-8");
      return res.end(page);
    }
    try {
      if (
        req.method !== "POST" ||
        req.headers.authorization !== key ||
        req.headers.origin !== "http://" + req.headers.host
      )
        throw Error();
      if (req.url === "/network") {
        if (!isHost(req)) {
          res.writeHead(403);
          return res.end();
        }
        res.setHeader("Content-Type", "application/json");
        return res.end(JSON.stringify(await snapshot()));
      }
      if (req.url !== "/") throw Error();
      let body = "";
      for await (const chunk of req) {
        body += chunk;
        if (body.length > 64000) throw Error();
      }
      const { id, name, to, data } = JSON.parse(body);
      if (!/^[a-f0-9]{32}$/.test(id) || typeof name !== "string") throw Error();
      const p = peers.get(id) || { queue: [] };
      peers.set(
        id,
        Object.assign(p, { name: name.slice(0, 32), time: Date.now() }),
      );
      if (to) {
        const target = peers.get(to);
        if (!target || target.queue.length >= 32) throw Error();
        target.queue.push({ from: id, data });
        return res.end("{}");
      }
      res.end(
        JSON.stringify({
          host: isHost(req),
          links: isHost(req) ? links : undefined,
          devices: [...peers]
            .filter(([k]) => k !== id)
            .map(([id, v]) => ({ id, name: v.name })),
          messages: p.queue.splice(0),
        }),
      );
    } catch {
      res.writeHead(403);
      res.end();
    }
  })
  .listen(port, "0.0.0.0", () => {
    console.log(
      "Nearby • Open the same private link on both devices. Ctrl+C stops discovery.",
    );
    console.log("Host only • http://127.0.0.1:" + port + "/#" + key);
    let interfaces = {};
    try {
      interfaces = networkInterfaces();
    } catch {
      console.log(
        "Use your Wi-Fi IPv4 address in place of 127.0.0.1 on other devices.",
      );
    }
    for (const a of Object.values(interfaces).flat())
      if (a.family === "IPv4" && !a.internal) {
        const link = "http://" + a.address + ":" + port + "/#" + key;
        links.push(link);
        console.log(link);
      }
  });
