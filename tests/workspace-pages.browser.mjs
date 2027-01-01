// After npm run build:pages; serve the real Pages output under its nested base.
// CHROMIUM_PATH=/path/to/chromium node tests/workspace-pages.browser.mjs
import { chromium } from "playwright";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { lookup } from "mrmime";
import { zipSync, strToU8 } from "fflate";
import assert from "node:assert/strict";

const prefix = "/mini-project-hub/";
const root = resolve("dist");
const server = createServer(async (req, res) => {
  try {
    const path = new URL(req.url, "http://localhost").pathname;
    if (!path.startsWith(prefix)) throw Error("Not found");
    const file = resolve(
      root,
      decodeURIComponent(path.slice(prefix.length)) || "index.html",
    );
    if (!file.startsWith(root + "/")) throw Error("Not found");
    let body,
      filename = file;
    try {
      body = await readFile(file);
    } catch {
      filename = resolve(file, "index.html");
      body = await readFile(filename);
    }
    res.setHeader(
      "Content-Type",
      lookup(filename) || "application/octet-stream",
    );
    res.end(body);
  } catch {
    res.writeHead(404).end();
  }
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || undefined,
  args: ["--no-sandbox", "--disable-gpu"],
});
try {
  const page = await browser.newPage({
    viewport: { width: 1280, height: 800 },
  });
  await page.goto(
    "http://127.0.0.1:" +
      server.address().port +
      prefix +
      "?preview=build-and-run",
  );
  const host = page.locator(".runner-page iframe");
  await host.waitFor();
  assert.equal(await host.getAttribute("allowfullscreen"), "");
  const runner = host.contentFrame();
  await runner.getByRole("button", { name: "Choose ZIP" }).waitFor();
  await runner.locator("input[type=file]").setInputFiles({
    name: "pages-focus.zip",
    mimeType: "application/zip",
    buffer: Buffer.from(
      zipSync({
        "index.html": strToU8(
          "<html><head></head><body>Pages focus test</body></html>",
        ),
      }),
    ),
  });
  await runner
    .getByRole("button", { name: "Build and test", exact: true })
    .click();
  await runner
    .locator(".preview .bar small")
    .filter({ hasText: /^Passed$/ })
    .waitFor();
  const iframe = runner.locator('iframe[title="Local project preview"]');
  assert.equal(await iframe.getAttribute("allowfullscreen"), null);
  assert.equal(await iframe.getAttribute("sandbox"), "allow-scripts");
  const child = await (await iframe.elementHandle()).contentFrame();
  await child.evaluate(() => (window.token = "retained"));
  const runnerFrame = await (await host.elementHandle()).contentFrame();
  assert.equal(
    await runnerFrame.evaluate(() => document.fullscreenEnabled),
    true,
  );
  await runner
    .getByRole("button", { name: "Fullscreen preview", exact: true })
    .click();
  await runnerFrame.waitForFunction(() =>
    document.fullscreenElement?.classList.contains("preview"),
  );
  assert.equal(
    await page.evaluate(
      () =>
        document.fullscreenElement?.classList.contains("preview") ||
        document.fullscreenElement?.tagName === "IFRAME",
    ),
    true,
  );
  assert.equal(await child.evaluate(() => window.token), "retained");
  await runner.getByRole("button", { name: "Exit preview focus" }).click();
  await runnerFrame.waitForFunction(() => !document.fullscreenElement);
  assert.equal(await child.evaluate(() => window.token), "retained");
  console.log(
    "Real Pages Hub: delegated fullscreen targets only preview; consumer sandbox and frame retained.",
  );
} finally {
  await browser.close();
  server.close();
}
