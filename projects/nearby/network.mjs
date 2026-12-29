import { createSocket } from "node:dgram";
import { isIPv4 } from "node:net";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { readFile } from "node:fs/promises";

const privateIP = (ip) =>
  isIPv4(ip) &&
  /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(ip) &&
  !ip.endsWith(".255");

function cachedIPs(text) {
  const seen = new Set();
  for (const line of text.split(/\r?\n/)) {
    const ip = line.match(/\b(?:\d{1,3}\.){3}\d{1,3}\b/)?.[0];
    if (
      !ip ||
      !privateIP(ip) ||
      !/(?:\b[\da-f]{1,2}[:-]){5}[\da-f]{1,2}\b/i.test(line)
    )
      continue;
    if (
      /incomplete|00:00:00:00:00:00|ff[:-]ff[:-]ff[:-]ff[:-]ff[:-]ff/i.test(
        line,
      )
    )
      continue;
    seen.add(ip);
  }
  return [...seen].slice(0, 256);
}

// Read only IPv4 A records matching the announcing host. Never send queries.
function announcement(packet, source) {
  if (!privateIP(source) || packet.length < 12 || !(packet[2] & 128)) return;
  let pos = 12;
  function label() {
    let at = pos,
      jumped = false;
    const parts = [];
    for (let depth = 0; depth < 64; depth++) {
      const size = packet.readUInt8(at++);
      if (!size) {
        if (!jumped) pos = at;
        return parts.join(".");
      }
      if ((size & 192) === 192) {
        const offset = ((size & 63) << 8) | packet.readUInt8(at++);
        if (offset >= at - 2) throw Error("Bad pointer");
        if (!jumped) pos = at;
        jumped = true;
        at = offset;
        continue;
      }
      if (size > 63 || at + size > packet.length) throw Error("Bad label");
      parts.push(packet.toString("utf8", at, at + size));
      at += size;
    }
    throw Error("Name too long");
  }
  try {
    const questions = packet.readUInt16BE(4);
    const records =
      packet.readUInt16BE(6) + packet.readUInt16BE(8) + packet.readUInt16BE(10);
    if (questions + records > 128) return;
    for (let i = 0; i < questions; i++) {
      label();
      pos += 4;
    }
    for (let i = 0; i < records; i++) {
      const name = label(),
        type = packet.readUInt16BE(pos),
        cls = packet.readUInt16BE(pos + 2) & 32767,
        ttl = packet.readUInt32BE(pos + 4),
        len = packet.readUInt16BE(pos + 8);
      pos += 10;
      if (pos + len > packet.length) return;
      if (
        type === 1 &&
        cls === 1 &&
        len === 4 &&
        /^[a-z0-9_-]{1,63}\.local$/i.test(name) &&
        packet.subarray(pos, pos + 4).join(".") === source
      )
        return { name, ttl: Math.min(ttl, 120) };
      pos += len;
    }
  } catch {
    return;
  }
}

const announced = new Map();
let listening = false,
  listener;
function listenForNames() {
  if (listener) return;
  const socket = (listener = createSocket({ type: "udp4", reuseAddr: true }));
  function stop() {
    listening = false;
    try {
      socket.close();
    } catch {}
  }
  socket.on("error", stop);
  socket.on("message", (buf, remote) => {
    if (remote.port !== 5353 || buf.length > 9000) return;
    const record = announcement(buf, remote.address);
    if (!record) return;
    if (!record.ttl) announced.delete(remote.address);
    else if (announced.size < 256 || announced.has(remote.address))
      announced.set(remote.address, {
        name: record.name,
        until: Date.now() + 1000 * record.ttl,
      });
  });
  socket.bind(5353, () => {
    try {
      socket.addMembership("224.0.0.251");
      listening = true;
    } catch {
      stop();
    }
  });
}

async function snapshot() {
  listenForNames();
  let ips = [],
    available = true;
  try {
    const text =
      process.platform === "linux"
        ? await readFile("/proc/net/arp", "utf8")
        : (
            await promisify(execFile)(
              process.platform === "win32" ? "arp.exe" : "/usr/sbin/arp",
              process.platform === "win32" ? ["-a"] : ["-an"],
              { timeout: 2500, windowsHide: true },
            )
          ).stdout;
    ips = cachedIPs(text);
  } catch {
    available = false;
  }
  for (const [ip, r] of announced)
    if (r.until <= Date.now()) announced.delete(ip);
  const rows = [...new Set([...announced.keys(), ...ips])].map((ip) => ({
    ip,
    name: announced.get(ip)?.name || "",
  }));
  return { rows, available, listening };
}

function isHost(req) {
  return (
    req.socket.remoteAddress === "127.0.0.1" &&
    /^(127\.0\.0\.1|localhost)(:\d+)?$/.test(req.headers.host)
  );
}
export { snapshot, isHost, announcement, cachedIPs };
