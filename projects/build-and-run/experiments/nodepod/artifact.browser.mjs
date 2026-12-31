// Run against a real locally-built Vite counter or hash-router fixture dist directory.
// CHROMIUM_PATH=/path/to/chromium node artifact.browser.mjs /path/to/fixture/dist
import { chromium } from "playwright";
import { createServer } from "node:http";
import { readFile, readdir } from "node:fs/promises";
import { resolve, join } from "node:path";
import assert from "node:assert/strict";
if (!process.argv[2])
  throw Error("Pass a real Vite counter or hash-router build dist directory");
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
const cssPath = Object.keys(files).find((p) => p.endsWith(".css"));
assert.match(
  files[root + "index.html"],
  /["'](?:\.\/?|\/)?assets\/[^"']+\.js["']/,
);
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
  if (process.argv.includes("--expect-storage-denial")) {
    // Reproduce the old runtime failure with the actual development-compiled
    // Pinia artifact: remove only our storage shim, not the CSP or sandbox.
    const failure = await page.evaluate(async (input) => {
      const { artifactHTML, probeFixture } = await import("/artifact.js");
      const html = await artifactHTML({
        readFile: async (path) => input[path],
      });
      const doc = new DOMParser().parseFromString(html, "text/html");
      doc.querySelector("script:not([type])").remove();
      try {
        await probeFixture(
          "<!doctype html>" + doc.documentElement.outerHTML,
          new AbortController().signal,
        );
      } catch (e) {
        return e.cause?.message || e.message;
      }
      return "Unexpected success";
    }, files);
    assert.match(failure, /SecurityError[\s\S]*localStorage/i);
    console.log(
      "Reproduced actual Pinia development-bundle storage error:",
      failure,
    );
  }
  if (process.argv.includes("--expect-react-mismatch")) {
    const failure = await page.evaluate(async (input) => {
      const { artifactHTML, probeFixture } = await import("/artifact.js");
      const html = await artifactHTML({
        readFile: async (path) => input[path],
      });
      try {
        await probeFixture(html, new AbortController().signal);
      } catch (e) {
        return e.cause?.message || e.message;
      }
      return "Unexpected success";
    }, files);
    assert.match(failure, /React error #527[\s\S]*19\.3\.1[\s\S]*19\.2\.0/i);
    console.log("Reproduced actual mismatched React artifact:", failure);
  } else {
    const router = process.argv.includes("--router");
    const parentURL = page.url();
    for (const prefix of [
      null,
      "./assets/",
      ".assets/",
      "assets/",
      "/assets/",
    ]) {
      const input = { ...files };
      if (prefix !== null)
        input[root + "index.html"] = input[root + "index.html"].replace(
          /(["'])(?:\.\/?|\/)?assets\//g,
          (_, quote) => quote + prefix,
        );
      const evidence = await page.evaluate(async (input) => {
        const { artifactHTML, probeFixture, policy, showArtifact } =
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
        showArtifact(document.getElementById("preview"), html);
        return {
          reads,
          policy: doc.querySelector(
            "meta[http-equiv='Content-Security-Policy']",
          )?.content,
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
      if (router) {
        await frame.getByText("Home route", { exact: true }).waitFor();
        await frame.getByRole("link", { name: "About", exact: true }).click();
        await frame.getByText("About route", { exact: true }).waitFor();
        assert.equal(
          await frame.locator("body").evaluate(() => location.hash),
          "#/about",
        );
        await frame.locator("body").evaluate(() => history.back());
        await frame.getByText("Home route", { exact: true }).waitFor();
        await frame.locator("body").evaluate(() => history.forward());
        await frame.getByText("About route", { exact: true }).waitFor();
        await frame.getByRole("link", { name: "Home", exact: true }).click();
        await frame.getByText("Home route", { exact: true }).waitFor();
      } else {
        const button = frame.getByRole("button", { name: "Count: 0" });
        await button.click();
        await frame.getByRole("button", { name: "Count: 1" }).waitFor();
      }
      assert.equal(page.url(), parentURL);
      assert.deepEqual(
        await frame.locator("body").evaluate(() => ({
          origin: window.origin,
          protocol: location.protocol,
        })),
        { origin: "null", protocol: "data:" },
      );
      if (cssPath)
        assert.equal(
          await frame
            .locator("body")
            .evaluate((body) => getComputedStyle(body).backgroundColor),
          "rgb(237, 243, 250)",
        );
      console.log(
        router
          ? "Actual Vue Router output: Home/About/back/forward verified:"
          : "Actual Vite output rendered, counter interactive (CSS checked if present):",
        prefix ?? "original Vite output",
      );
    }
    // Missing asset must not become a blank/false passing preview.
    const missing = { ...files };
    delete missing[
      cssPath || Object.keys(missing).find((p) => p.endsWith(".js"))
    ];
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
    // Real host storage cannot be read or changed by an opaque preview. The
    // readiness probe and each visible reload begin with a fresh store.
    const storageHTML = await page.evaluate(async () => {
      localStorage.setItem("preview-test", "host-value");
      const { artifactHTML, probeFixture } = await import("/artifact.js");
      const js = `
      const assert = (ok, message) => { if (!ok) throw Error(message); };
      assert(origin === "null", "not opaque");
      assert(localStorage.length === 0 && localStorage.getItem("preview-test") === null, "storage leaked");
      localStorage.setItem("preview-test", 42);
      assert(localStorage.getItem("preview-test") === "42" && localStorage.key(0) === "preview-test" && localStorage.length === 1, "methods");
      localStorage.setItem("preview-test", "updated");
      assert(localStorage.length === 1, "update length");
      localStorage.setItem("__proto__", "key");
      assert(localStorage.getItem("__proto__") === "key", "special key");
      localStorage.removeItem("__proto__");
      assert(localStorage.getItem("__proto__") === null, "remove");
      let quota = false;
      try { localStorage.setItem("large", "x".repeat(65537)); } catch(e) { quota = e.name === "QuotaExceededError"; }
      assert(quota && localStorage.length === 1, "quota or atomicity");
      localStorage.clear();
      assert(localStorage.length === 0 && localStorage.key(0) === null, "clear");
      localStorage.setItem("preview-test", "child-value");
      let parentDenied = false;
      try { parent.localStorage.getItem("preview-test"); } catch(e) { parentDenied = e.name === "SecurityError"; }
      assert(parentDenied, "parent storage reachable");
      document.querySelector('#app').innerHTML='<p data-testid=ready>Fixture ready</p>';
    `;
      const html = await artifactHTML({
        readFile: async (p) =>
          p.endsWith("index.html")
            ? '<html><head><script type="module" src="./assets/index.js"></script></head><body><main id="app"></main></body></html>'
            : js,
      });
      await probeFixture(html, new AbortController().signal);
      return html;
    });
    for (let i = 0; i < 2; i++) {
      const nextHTML = storageHTML.replace(
        "<body>",
        `<body data-cycle="${i}">`,
      );
      await page.evaluate(async (html) => {
        const { showArtifact } = await import("/artifact.js");
        showArtifact(document.getElementById("preview"), html);
      }, nextHTML);
      await page
        .frameLocator("#preview")
        .locator(`body[data-cycle="${i}"] [data-testid="ready"]`)
        .waitFor();
      assert.equal(
        await page.evaluate(() => localStorage.getItem("preview-test")),
        "host-value",
      );
    }
    console.log(
      "Ephemeral localStorage methods, quota, opaque origin, probe/preview reset and host isolation verified",
    );
    // Browser-side startup failures must identify the actual exception, not
    // the parent adapter's minified stack. A late real marker may pass.
    const cases = [
      {
        label: "delayed readiness",
        js: "setTimeout(()=>{document.querySelector('#app').innerHTML='<p data-testid=ready>Fixture ready</p>'},1600)",
        pass: true,
      },
      {
        label: "runtime exception",
        js: "throw new Error('Pinia initialization example')",
        expected: /runtime error[\s\S]*Pinia initialization example/,
      },
      {
        label: "other opaque-origin storage remains denied",
        js: "sessionStorage.getItem('test')",
        expected: /runtime error[\s\S]*(SecurityError|sessionStorage|sandbox)/i,
      },
      {
        label: "unhandled rejection",
        js: "Promise.reject(new Error('async startup failure'))",
        expected: /unhandled rejection[\s\S]*async startup failure/,
      },
      {
        label: "marker never appears",
        js: "console.error('framework caught an error');document.querySelector('#app').textContent='not ready'",
        expected: /Readiness marker: missing[\s\S]*framework caught an error/,
      },
      {
        label: "incorrect marker",
        js: "document.querySelector('#app').innerHTML='<p data-testid=ready>Wrong marker</p>'",
        expected: /Readiness marker: "Wrong marker"/,
      },
      {
        label: "error despite marker",
        js: "document.querySelector('#app').innerHTML='<p data-testid=ready>Fixture ready</p>';throw new Error('crashed after marker')",
        expected: /runtime error[\s\S]*crashed after marker/,
      },
      {
        label: "full-document startup navigation",
        js: "location.replace('about:blank')",
        expected: /left the preview document before readiness/,
      },
      {
        label: "cancelled",
        js: "void 0",
        abort: true,
        expected: /test cancelled/,
      },
    ];
    for (const c of cases) {
      const result = await page.evaluate(
        async ({ js, abort }) => {
          const { artifactHTML, probeFixture } = await import("/artifact.js");
          const html = await artifactHTML({
            readFile: async (p) =>
              p.endsWith("index.html")
                ? '<html><head><script type="module" src="./assets/index.js"></script></head><body><main id="app"></main></body></html>'
                : js,
          });
          const controller = new AbortController();
          if (abort)
            setTimeout(() => controller.abort(Error("test cancelled")), 100);
          try {
            await probeFixture(html, controller.signal);
            return { passed: true };
          } catch (e) {
            return {
              passed: false,
              error: e.message + "\n" + (e.cause?.message || ""),
            };
          } finally {
            if (document.querySelectorAll("iframe").length !== 1)
              throw Error("Probe iframe leaked");
          }
        },
        { js: c.js, abort: c.abort },
      );
      assert.equal(
        result.passed,
        Boolean(c.pass),
        c.label + ": " + result.error,
      );
      if (c.expected) assert.match(result.error, c.expected, c.label);
      console.log("Startup regression passed:", c.label);
    }
    // No external asset request; inline preview should never fetch a dev server.
    assert.equal(requests.filter((url) => /\/assets\//.test(url)).length, 0);
    assert.equal(
      requests.filter((url) => url === parentURL).length,
      1,
      "preview must not reload the Hub URL",
    );
    console.log(
      "Missing asset fails with resolved path; no external asset fetch",
    );
  }
} finally {
  await browser.close();
  server.close();
}
