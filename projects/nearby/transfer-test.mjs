import vm from "node:vm";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
const script = readFileSync("index.html", "utf8")
  .split("<script type=module>")[1]
  .split("</script>")[0];
class Element {
  children = [];
  append(e) {
    this.children.push(e);
  }
  after(e) {
    this.card = e;
  }
  replaceChildren() {
    this.children = [];
  }
  scrollIntoView() {}
}
class Peer {
  iceGatheringState = "complete";
  createDataChannel() {
    return (this.channel = {});
  }
  createOffer() {
    return { type: "offer" };
  }
  createAnswer() {
    return { type: "answer" };
  }
  setLocalDescription() {
    this.localDescription = {
      type: this.channel?.receiver ? "answer" : "offer",
      sdp: "v=0\r\na=candidate:fixture",
    };
  }
  addIceCandidate(c) { this.candidate = c; }
  setRemoteDescription(d) { this.remote = d;
    this.ondatachannel({ channel: (this.channel = { receiver: true }) });
  }
  close() {}
}
const blobs = [];
function client() {
  const nodes = {};
  const ctx = vm.createContext({
    window: {},
    crypto,
    location: { hash: "" },
    localStorage: {},
    navigator: { userAgent: "" },
    document: {
      getElementById: (id) => (nodes[id] ??= new Element()),
      createElement: () => new Element(),
    },
    RTCPeerConnection: Peer,
    fetch: async () => ({ ok: true, json: () => ({}) }),
    AbortSignal,
    ArrayBuffer,
    Blob,
    performance,
    setInterval, clearInterval, setTimeout,
    clearTimeout,
    URL: { createObjectURL: (b) => blobs.push(b) },
  });
  vm.runInContext(script, ctx);
  return {
    run: (s) => vm.runInContext(s, ctx),
    controls: () => nodes.history.card.children.at(-1).children,
  };
}
const a = client(),
  b = client();
const input = randomBytes(4000000);
await a.run("start")("b", [
  new File([input], "file.bin"),
  new File([], "empty"),
]);
assert.equal(JSON.parse(a.run("$('out').value")).type, "offer");
b.run("$('input').value='invalid'; $('input').oninput()");
await b.run("$('apply').onclick()");
assert.match(b.run("$('hint').textContent"), /Invalid code/);
b.run("$('input')").value = a.run("$('out').value");
await b.run("$('apply').onclick()");
assert.equal(JSON.parse(b.run("$('out').value")).type, "answer");
assert(!b.run("active.pc.remote.sdp").includes("candidate:"));
assert.equal(b.run("active.pc.candidate"), undefined);
await b.run("$('confirmPair').onclick()");
assert.equal(b.run("active.pc.candidate.candidate"), "candidate:fixture");
const x = a.run("active.pc.channel"),
  y = b.run("active.pc.channel");
x.send = (data) => queueMicrotask(() => y.onmessage({ data }));
y.send = (data) => queueMicrotask(() => x.onmessage({ data }));
x.onopen();
y.onopen();
await Promise.resolve();
assert.equal(blobs.length, 0);
b.controls()[0].onclick();
for (let i = 0; i < 100 && !blobs.length; i++)
  await new Promise((r) => setTimeout(r, 10));
assert.equal(blobs.length, 2);
assert.deepEqual(Buffer.from(await blobs[0].arrayBuffer()), input);
assert.equal(blobs[1].size, 0);
assert.equal(a.run("active"), null);
console.log(
  "Simulated batch passed, including byte comparison and empty file.",
);

const bounds = client();
bounds.run("add([{name:'max',size:1000000000}])");
assert.equal(bounds.run("queue.length"), 1);
bounds.run("add([{name:'extra',size:1}])");
assert.equal(bounds.run("queue.length"), 1);
assert.match(bounds.run("$('notice').textContent"), /1 GB/);
const receiver = client();
await receiver.run("start")("a", null, { sdp: "a=candidate:fixture" });
receiver.run("active.pc.channel").onmessage({
  data: JSON.stringify([{ name: "oversize", size: 1000000001 }]),
});
assert.equal(receiver.run("active"), null);
console.log("Batch boundary and oversize rejection passed.");
if (process.env.NEARBY_LARGE_TEST === "1") {
  const large = client();
  await large.run("start")("a", null, { sdp: "a=candidate:fixture" });
  const channel = large.run("active.pc.channel");
  let last;
  channel.send = (value) => {
    last = value;
  };
  channel.onmessage({
    data: JSON.stringify([{ name: "large.bin", size: 1000000000 }]),
  });
  large.controls()[0].onclick();
  for (let i = 0; i < 1000000000; i += 65536) {
    const buffer = new Uint8Array(Math.min(65536, 1000000000 - i)).fill(
      (i / 65536) % 251,
    );
    channel.onmessage({ data: buffer.buffer });
  }
  channel.onmessage({ data: "end" });
  assert.equal(last, "received");
  const blob = blobs.at(-1);
  assert.equal(blob.size, 1000000000);
  let count = 0;
  for await (const block of blob.stream()) {
    const bytes = Buffer.from(block);
    for (let j = 0; j < bytes.length;) {
      const n = Math.min(65536 - (count % 65536), bytes.length - j);
      assert(
        bytes
          .subarray(j, j + n)
          .equals(Buffer.alloc(n, Math.floor(count / 65536) % 251)),
      );
      j += n;
      count += n;
    }
  }
  assert.equal(count, 1000000000);
  console.log("All 1,000,000,000 bytes verified through simulated receiver.");
}

// Exercise the exact offline bundle embedded in the portable and browser clients.
const vendor = readFileSync("index.html", "utf8")
  .split("<script>")[1]
  .split("</script>")[0];
const qr = vm.runInNewContext(vendor + "\nNearbyQR", {
  TextEncoder,
  TextDecoder,
  Uint8Array,
  Uint8ClampedArray,
});
for (const type of ["offer", "answer"]) {
  const text = JSON.stringify({
    type,
    sdp: "v=0\r\n" + "a=candidate:sample 123456789\r\n".repeat(20),
  });
  const grid = qr.encode(text, "raw", { scale: 4, border: 4, ecc: "medium" });
  const width = grid.length;
  const data = new Uint8ClampedArray(width * width * 4).fill(255);
  grid.forEach((row, y) =>
    row.forEach((dark, x) => {
      const start = (y * width + x) * 4;
      if (dark) data.fill(0, start, start + 3);
    }),
  );
  assert.equal(qr.decode({ width, height: width, data }), text);
}
console.log("Browser offer and answer QR round trips passed.");

const noRoute = client();
noRoute.run(
  "RTCPeerConnection.prototype.setLocalDescription=function(){this.localDescription={type:'offer',sdp:'v=0'}}",
);
await noRoute.run("start")("b", [new File(["hi"], "test.txt")]);
assert.equal(noRoute.run("active"), null);
assert.equal(noRoute.run("$('out').value"), "");
assert.match(noRoute.run("$('hint').textContent"), /No WebRTC network address/);
console.log("Empty WebRTC route stops before sharing the offer.");

for (const [method, expected] of [
  ["setRemoteDescription", /could not apply the connection string/],
  ["createAnswer", /could not create a WebRTC answer/],
]) {
  const broken = client();
  const original = Peer.prototype[method];
  try {
    Peer.prototype[method] = () => {
      throw new TypeError("private details");
    };
    await broken.run("start")("a", null, { sdp: "a=candidate:fixture" });
    const hint = broken.run("$('hint').textContent");
    assert.match(hint, expected);
    assert(!hint.includes("private details"));
    assert.equal(broken.run("active"), null);
  } finally {
    Peer.prototype[method] = original;
  }
}
console.log("Receiver offer and answer diagnostics passed.");
