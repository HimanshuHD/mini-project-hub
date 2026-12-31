import { chromium } from "playwright";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";
const source = await readFile(
  new URL("./artifact.js", import.meta.url),
  "utf8",
);
const server = createServer((req, res) => {
  if (req.url === "/artifact.js") {
    res.setHeader("Content-Type", "text/javascript");
    res.end(source);
  } else {
    res.setHeader("Content-Type", "text/html");
    res.end(
      '<!doctype html><iframe id="preview" width="800" height="600" sandbox="allow-scripts"></iframe>',
    );
  }
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || undefined,
  args: ["--disable-gpu"],
});
const url = "http://127.0.0.1:" + server.address().port;
async function verify(c) {
  const page = await browser.newPage();
  await page.goto(url);
  const result = await page.evaluate(async (c) => {
    const { artifactHTML, probeFixture } = await import("/artifact.js");
    const frame = document.getElementById("preview");
    const html = await artifactHTML({
      readFile: async (p) =>
        p.endsWith("index.html")
          ? '<html><head><script type="module" src="./assets/main.js"></script></head><body><main id="app"></main></body></html>'
          : c.js,
    });
    const controller = new AbortController();
    if (c.abort)
      setTimeout(
        () =>
          controller.abort(new DOMException("Test cancelled", "AbortError")),
        100,
      );
    const checkpoints = [];
    const start = performance.now();
    try {
      await probeFixture(html, controller.signal, {
        requireMarker: c.marker,
        frame,
        onProgress: (message) => checkpoints.push(message),
      });
      return {
        passed: true,
        elapsed: performance.now() - start,
        checkpoints,
        sameFrame: document.getElementById("preview") === frame,
        src: frame.src.slice(0, 20),
        sandbox: frame.getAttribute("sandbox"),
      };
    } catch (e) {
      return {
        passed: false,
        error: e.message + "\n" + (e.cause?.message || ""),
        checkpoints,
        sameFrame: document.getElementById("preview") === frame,
        src: frame.src,
      };
    }
  }, c);
  assert.equal(result.passed, c.pass, c.label + ": " + result.error);
  assert.equal(result.sameFrame, true);
  if (c.pass) {
    assert.equal(result.sandbox, "allow-scripts");
    assert.match(result.src, /^data:text\/html/);
    if (c.slow) {
      assert.ok(result.elapsed > 12000);
      assert.ok(result.checkpoints.some((v) => v.startsWith("progress")));
      await page
        .frameLocator("#preview")
        .getByText("Delayed uploaded app")
        .waitFor();
      const value = await page
        .frameLocator("#preview")
        .locator("#app")
        .getAttribute("data-instance");
      await page.waitForTimeout(500);
      assert.equal(
        await page
          .frameLocator("#preview")
          .locator("#app")
          .getAttribute("data-instance"),
        value,
      );
    }
  } else {
    assert.match(result.error, c.expected, c.label);
    assert.equal(result.src, "about:blank");
  }
  console.log(
    c.label,
    "passed",
    result.elapsed ? Math.round(result.elapsed) + "ms" : "",
  );
  await page.close();
}
try {
  await Promise.all([
    verify({
      label: "upload slower than former 12s deadline retained",
      marker: false,
      slow: true,
      pass: true,
      js: "const stamp=String(Math.random());await new Promise(r=>setTimeout(r,13500));document.querySelector('#app').textContent='Delayed uploaded app';document.querySelector('#app').dataset.instance=stamp;",
    }),
    verify({
      label: "fixture still requires exact marker",
      marker: true,
      pass: false,
      js: "document.querySelector('#app').textContent='not ready';",
      expected: /Readiness marker: missing/,
    }),
    verify({
      label: "runtime exception remains failure",
      marker: false,
      pass: false,
      js: "throw Error('renderer init failure')",
      expected: /runtime error[\s\S]*renderer init failure/,
    }),
    verify({
      label: "navigation remains failure",
      marker: false,
      pass: false,
      js: "location.replace('about:blank')",
      expected: /left the preview document/,
    }),
    verify({
      label: "cancel clears retained iframe",
      marker: false,
      pass: false,
      js: "await new Promise(()=>{})",
      abort: true,
      expected: /Test cancelled/,
    }),
    verify({
      label: "bridge timeout carries last checkpoint",
      marker: true,
      pass: false,
      js: "for(let i=1;i<100;i++)clearInterval(i);",
      expected:
        /diagnostic bridge started but did not finish[\s\S]*Last bridge phase: loaded[\s\S]*Document loaded: true/,
    }),
  ]);
} finally {
  await browser.close();
  server.close();
}
