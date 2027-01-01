import test from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtemp, rm, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as wait } from "node:timers/promises";
import { discover } from "../server/catalog.js";
test("build samples, import, preview, download and delete", async (t) => {
  const data = await mkdtemp(join(tmpdir(), "hub-test-"));
  const child = spawn(process.execPath, ["server/index.js"], {
    env: { ...process.env, HUB_DATA: data, PORT: "19877" },
    stdio: ["ignore", "pipe", "inherit"],
  });
  t.after(async () => {
    child.kill();
    await rm(data, { recursive: true, force: true });
  });
  await once(child.stdout, "data");
  const origin = "http://127.0.0.1:19877";
  const api = (path = "", method = "GET", body) =>
    fetch(origin + "/api/" + path, {
      headers: { origin, "x-mini-hub": "1" },
      method,
      body,
    });
  assert.equal((await api("?name=bad", "POST", "bad")).status, 400);
  const bundled = await discover();
  const body = process.env.TEST_ZIP
    ? await readFile(process.env.TEST_ZIP)
    : bundled.find(({ meta }) => meta.id === "orbit").zip;
  const { id } = await (await api("?name=Test", "POST", body)).json();
  for (let i = 0; i < 240; i++) {
    const list = await (await api()).json();
    assert.equal(list.length, bundled.length + 1);
    for (const p of list) assert.notEqual(p.status, "Failed", p.log);
    if (list.every((p) => p.url)) {
      for (const p of list)
        assert.match(await (await fetch(p.url)).text(), /html/i);
      const runner = list.find((p) => p.catalogId === "build-and-run");
      assert.match(
        runner.log,
        /Independent Required runner install, tests and build passed/,
      );
      const runnerResponse = await fetch(runner.url);
      assert.match(
        runnerResponse.headers.get("content-security-policy"),
        /worker-src 'self' blob:/,
      );
      assert.equal((await api(id + "/dist")).status, 200);
      assert.equal((await api(id, "DELETE")).status, 200);
      return;
    }
    await wait(250);
  }
  assert.fail("Build timeout");
});
