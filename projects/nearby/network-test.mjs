import assert from "node:assert/strict";
import { announcement, cachedIPs, isHost } from "./network.mjs";
const ip = "192.168.1.4";
assert.deepEqual(
  cachedIPs(`
192.168.1.4 0x1 0x2 aa:bb:cc:dd:ee:01 * eth0
192.168.1.4 aa-bb-cc-dd-ee-01 dynamic
? (10.0.0.3) at a:b:c:d:e:f on en0
192.168.1.6 0x1 0x0 00:00:00:00:00:00 * eth0
203.0.113.3 aa-bb-cc-dd-ee-00 dynamic`),
  [ip, "10.0.0.3"],
);
const host = (remoteAddress, host) =>
  isHost({ socket: { remoteAddress }, headers: { host } });
assert(host("127.0.0.1", "localhost:8787"));
assert(!host(ip, "localhost:8787"));
assert(!host("127.0.0.1", "example.org"));
const pkt = Buffer.from(
  "00008400000000010000000003706331056c6f63616c00000180010000012c0004c0a80104",
  "hex",
);
assert.deepEqual(announcement(pkt, ip), { name: "pc1.local", ttl: 120 });
assert.equal(announcement(pkt, "192.168.1.5"), undefined);
for (let n = 0; n < pkt.length; n++)
  assert.equal(announcement(pkt.subarray(0, n), ip), undefined);
pkt.writeUInt16BE(0xc00c, 12);
assert.equal(announcement(pkt, ip), undefined);
console.log("Neighbour, announcement and host boundary tests passed.");
