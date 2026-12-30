import http from "node:http";
import { networkInterfaces } from "node:os";
import { randomBytes, randomInt } from "node:crypto";
import { readFileSync } from "node:fs";
import { snapshot, isHost } from "./network.mjs";
const page = readFileSync(new URL("index.html", import.meta.url));
const key = randomBytes(18).toString("hex"),
  peers = new Map();
const links = [];
let invitation;
const joinPage = `<!doctype html><html lang="en"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Join Nearby</title><style>body{background:#f5f6fa;font:16px system-ui;color:#182541}main{max-width:360px;margin:10vh auto;background:white;border-radius:20px;padding:24px}input,button{box-sizing:border-box;width:100%;padding:14px;border-radius:12px;border:1px solid #ccd2de;margin-top:14px;font-size:18px}input{text-align:center;letter-spacing:.4em}button{background:#4353d9;color:white;cursor:pointer}</style>
<main><h1>Join Nearby</h1><form method="post" action="/join">
<label>Enter the six-digit code shown on the host computer.
<input name="code" type="text" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" autocomplete="one-time-code" required autofocus></label>
<button>Join room</button></form></main></html>`;
function redeem(code, now = Date.now()) {
  if (!invitation || now >= invitation.expires || !invitation.remaining)
    return false;
  invitation.remaining--;
  if (code !== invitation.code) return false;
  invitation = undefined;
  return true;
}
const port = Number(process.env.PORT || 8787);
setInterval(() => {
  for (const [id, p] of peers)
    if (Date.now() - p.time > 12000) peers.delete(id);
}, 2000);
http
  .createServer(async (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    res.setHeader(
      "Referrer-Policy",
      req.url === "/join" ? "same-origin" : "no-referrer",
    );
    res.setHeader("X-Frame-Options", "DENY");
    if (req.url === "/" && req.method === "GET") {
      res.setHeader("Content-Type", "text/html; charset=utf-8");
      return res.end(page);
    }
    if (req.method === "GET" && req.url === "/join") {
      res.setHeader("Content-Type", "text/html; charset=utf-8");
      return res.end(joinPage);
    }
    try {
      if (
        req.method === "POST" &&
        req.url === "/join" &&
        req.headers.origin === "http://" + req.headers.host
      ) {
        let form = "";
        for await (const chunk of req) {
          form += chunk;
          if (form.length > 64) throw Error();
        }
        if (!redeem(new URLSearchParams(form).get("code"))) {
          res.writeHead(403, { "Content-Type": "text/html; charset=utf-8" });
          return res.end(
            joinPage.replace(
              "<form",
              '<p role="alert">Incorrect, used or expired code. Check it or ask the host for a new one.</p><form',
            ),
          );
        }
        res.writeHead(303, { Location: "/#" + key });
        return res.end();
      }
      if (
        req.method !== "POST" ||
        req.headers.authorization !== key ||
        req.headers.origin !== "http://" + req.headers.host
      )
        throw Error();
      if (req.url === "/pin" && isHost(req)) {
        invitation = {
          code: String(randomInt(1000000)).padStart(6, "0"),
          expires: Date.now() + 120000,
          remaining: 5,
        };
        return res.end(
          JSON.stringify({
            code: invitation.code,
            expires: invitation.expires,
          }),
        );
      }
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
          pinActive:
            isHost(req) &&
            !!invitation?.remaining &&
            Date.now() < invitation.expires,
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
