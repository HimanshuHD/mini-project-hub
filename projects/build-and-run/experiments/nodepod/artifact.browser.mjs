// Run against a real locally-built Vue 3 + Vite fixture dist directory.
// CHROMIUM_PATH=/path/to/chromium node artifact.browser.mjs /path/to/fixture/dist
import { chromium } from "playwright";
import { createServer } from "node:http";
import { readFile, readdir } from "node:fs/promises";
import { resolve, join } from "node:path";
import assert from "node:assert/strict";
if (!process.argv[2])
  throw Error("Pass a real Vue 3 + Vite build dist directory");
const dist = resolve(process.argv[2]);
const root = "/home/project/dist/";
const files = {
  [root + "index.html"]: await readFile(join(dist, "index.html"), "utf8"),
};
for (const entry of await readdir(join(dist, "assets"), {
  withFileTypes: true,
}))
  if (entry.isFile() && /\.(js|css)$/.test(entry.name))
    files[root + "assets/" + entry.name] = await readFile(
      join(dist, "assets", entry.name),
      "utf8",
    );
assert.match(files[root + "index.html"], /\.\/assets\/[^"]+\.css/);
assert.match(files[root + "index.html"], /\.\/assets\/[^"]+\.js/);
const moduleSource = await readFile(
  new URL("./artifact.js", import.meta.url),
  "utf8",
);
const server = createServer((req, res) => {
  if (req.url === "/artifact.js") {
    res.setHeader("Content-Type", "text/javascript");
    res.end(moduleSource);
  } else if (req.url === "/") {
    res.setHeader("Content-Type", "text/html");
    res.end(
      '<!doctype html><html><body><iframe id="preview" sandbox="allow-scripts" title="Preview"></iframe></body></html>',
    );
  } else {
    res.writeHead(404);
    res.end();
  }
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || undefined,
  args: ["--disable-gpu"],
});
try {
  const page = await browser.newPage();
  const requests = [];
  page.on("request", (req) => requests.push(req.url()));
  await page.goto("http://127.0.0.1:" + server.address().port + "/");
  for (const malformed of [false, true]) {
    const input = { ...files };
    if (malformed)
      input[root + "index.html"] = input[root + "index.html"].replaceAll(
        "./assets/",
        ".assets/",
      );
    const evidence = await page.evaluate(async (input) => {
      const { artifactHTML, probeFixture, policy } =
        await import("/artifact.js");
      const reads = [];
      const fs = {
        async readFile(path) {
          reads.push(path);
          if (!Object.hasOwn(input, path)) throw Error("ENOENT " + path);
          return input[path];
        },
      };
      const html = await artifactHTML(fs);
      await probeFixture(html, new AbortController().signal);
      const doc = new DOMParser().parseFromString(html, "text/html");
      document.getElementById("preview").srcdoc = html;
      return {
        reads,
        policy: doc.querySelector("meta[http-equiv='Content-Security-Policy']")
          ?.content,
        scripts: doc.querySelectorAll("script[src]").length,
        links: doc.querySelectorAll("link[href]").length,
        expectedPolicy: policy,
      };
    }, input);
    assert.deepEqual(evidence.reads.sort(), Object.keys(input).sort());
    assert.equal(evidence.policy, evidence.expectedPolicy);
    assert.equal(evidence.scripts, 0);
    assert.equal(evidence.links, 0);
    const frame = page.frameLocator("#preview");
    await frame.locator('[data-testid="ready"]').waitFor();
    const button = frame.getByRole("button", { name: "Count: 0" });
    await button.click();
    await frame.getByRole("button", { name: "Count: 1" }).waitFor();
    assert.equal(
      await frame
        .locator("body")
        .evaluate((body) => getComputedStyle(body).backgroundColor),
      "rgb(237, 243, 250)",
    );
    console.log(
      "Actual Vite output rendered, stylesheet applied, counter interactive:",
      malformed ? "Nodepod .assets paths" : "standard ./assets paths",
    );
  }
  // Missing asset must not become a blank/false passing preview.
  const missing = { ...files };
  delete missing[Object.keys(missing).find((p) => p.endsWith(".css"))];
  const failure = await page.evaluate(async (input) => {
    const { artifactHTML } = await import("/artifact.js");
    try {
      await artifactHTML({
        async readFile(p) {
          if (!Object.hasOwn(input, p)) throw Error("ENOENT");
          return input[p];
        },
      });
      return null;
    } catch (e) {
      return { message: e.message, cause: e.cause?.message };
    }
  }, missing);
  assert.match(failure.message, /missing or unreadable.*assets/);
  assert.equal(failure.cause, "ENOENT");
  // No external asset request; inline preview should never fetch a dev server.
  assert.equal(requests.filter((url) => /\/assets\//.test(url)).length, 0);
  console.log(
    "Missing asset fails with resolved path; no external asset fetch",
  );
} finally {
  await browser.close();
  server.close();
}
