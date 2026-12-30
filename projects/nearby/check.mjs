import { spawn } from "node:child_process";
import { once } from "node:events";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
const server = spawn(process.execPath, ["server.mjs"], {
  env: { ...process.env, PORT: 18876 },
});
try {
  let output = "";
  for await (const chunk of server.stdout) {
    output += chunk;
    if (output.includes("/#")) break;
  }
  const key = output.match(/#([a-f0-9]{36})/)[1];
  const origin = "http://127.0.0.1:18876";
  const api = (id, extra = {}, authorization = key) =>
    fetch(origin, {
      method: "POST",
      headers: { origin, authorization },
      body: JSON.stringify({ id, name: id, ...extra }),
    });
  assert.equal(
    (await fetch(origin + "/join")).headers.get("referrer-policy"),
    "same-origin",
  );
  const issueCode = (authorization = key) =>
    fetch(origin + "/pin", {
      method: "POST",
      headers: { origin, authorization },
    });
  const redeem = (code) =>
    fetch(origin + "/join", {
      method: "POST",
      headers: { origin },
      body: new URLSearchParams({ code }),
      redirect: "manual",
    });
  assert.equal((await issueCode("wrong")).status, 403);
  const { code, expires } = await (await issueCode()).json();
  assert.match(code, /^[0-9]{6}$/);
  assert(expires > Date.now() && expires <= Date.now() + 120000);
  assert.equal((await redeem(code)).headers.get("location"), "/#" + key);
  assert.equal((await redeem(code)).status, 403);
  const second = await (await issueCode()).json();
  for (let i = 0; i < 5; i++) assert.equal((await redeem("wrong")).status, 403);
  assert.equal((await redeem(second.code)).status, 403);
  console.log("One-time pairing and attempt limits passed.");
  const network = (authorization) =>
    fetch(origin + "/network", {
      method: "POST",
      headers: { origin, authorization },
    });
  assert.equal((await network("wrong")).status, 403);
  assert(Array.isArray((await (await network(key)).json()).rows));
  const a = "a".repeat(32),
    b = "b".repeat(32);
  assert.equal((await api(a, {}, "wrong")).status, 403);
  assert.equal((await api(a)).status, 200);
  assert.equal((await (await api(b)).json()).devices[0].id, a);
  await api(a, { to: b, data: { offer: "test" } });
  assert.equal((await (await api(b)).json()).messages[0].data.offer, "test");
  assert.equal((await (await api(b)).json()).messages.length, 0);
  const html = await (await fetch(origin)).text();
  new Function(html.split("<script type=module>")[1].split("</script>")[0]);
  console.log(
    "Room access, discovery, signaling, message removal and client syntax passed.",
  );
} finally {
  server.kill();
}
