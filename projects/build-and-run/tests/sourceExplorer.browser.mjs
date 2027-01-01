// Run at Hub root after npm run build-and-run:build.
// CHROMIUM_PATH=/path/to/chromium node projects/build-and-run/tests/sourceExplorer.browser.mjs
import { chromium } from "playwright";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { resolve, extname } from "node:path";
import assert from "node:assert/strict";
import { zipSync, unzipSync, strToU8, strFromU8 } from "fflate";
const root = resolve("projects/build-and-run/dist");
const prefix = "/mini-project-hub/projects/build-and-run/";
const server = createServer(async (req, res) => {
  try {
    const path = new URL(req.url, "http://localhost").pathname;
    if (!path.startsWith(prefix)) throw Error("Not found");
    const file = resolve(
      root,
      decodeURIComponent(path.slice(prefix.length)) || "index.html",
    );
    if (!file.startsWith(root + "/")) throw Error("Not found");
    res.setHeader(
      "Content-Type",
      {
        ".html": "text/html",
        ".js": "text/javascript",
        ".css": "text/css",
        ".wasm": "application/wasm",
        ".txt": "text/plain",
      }[extname(file)] || "application/octet-stream",
    );
    res.end(await readFile(file));
  } catch {
    res.writeHead(404);
    res.end();
  }
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || undefined,
  args: ["--no-sandbox", "--disable-gpu"],
});
const original = "const value={answer:42};  ";
const archive = (name, files) => ({
  name,
  mimeType: "application/zip",
  buffer: Buffer.from(zipSync(files)),
});
const fixture = archive("source-test.zip", {
  "app/index.html": strToU8(
    "<html><head></head><body><p>Test preview</p></body></html>",
  ),
  "app/src/main.js": strToU8(original),
  "app/src/App.vue": strToU8(
    '<template><p>{{message}}</p></template><script setup>const message="safe"</script>',
  ),
  "app/src/invalid.js": strToU8("const invalid = ;"),
  "app/src/markup.txt": strToU8(
    '<img src=x onerror="window.viewerExecuted=true">',
  ),
  "app/image.bin": new Uint8Array([0, 255, 1]),
  "app/large.txt": new Uint8Array(256 * 1024 + 1).fill(65),
  "app/.env": strToU8("secret"),
  "app/node_modules/ignored/index.js": strToU8("ignored"),
});
try {
  for (const viewport of [
    { width: 1280, height: 800 },
    { width: 390, height: 844 },
  ]) {
    const page = await browser.newPage({ viewport, acceptDownloads: true });
    const pageErrors = [];
    page.on("pageerror", (e) => pageErrors.push(e.message));
    const requests = [];
    page.on("request", (r) => requests.push(r.url()));
    await page.goto("http://127.0.0.1:" + server.address().port + prefix);
    assert.ok(!requests.some((r) => r.includes("ReadOnlyCodeViewer-")));
    await page.locator("input[type=file]").setInputFiles(fixture);
    await page.getByText("No file selected", { exact: true }).waitFor();
    await page.getByRole("button", { name: "Expand src", exact: true }).click();
    assert.equal(await page.getByText(".env", { exact: true }).count(), 0);
    assert.equal(
      await page.getByText("node_modules", { exact: true }).count(),
      0,
    );
    assert.ok(!requests.some((r) => r.includes("ReadOnlyCodeViewer-")));
    await page
      .getByRole("button", { name: "View src/main.js", exact: true })
      .click();
    const code = page.locator(".cm-content");
    await code.waitFor();
    assert.equal(await code.innerText(), original);
    assert.equal(await code.getAttribute("contenteditable"), "false");
    assert.ok(await page.locator(".cm-lineNumbers").count());
    assert.ok((await page.locator(".cm-line span").count()) > 1);
    const colors = await page
      .locator(".cm-line span")
      .evaluateAll((nodes) => [
        ...new Set(nodes.map((n) => getComputedStyle(n).color)),
      ]);
    assert.ok(colors.length >= 3, JSON.stringify(colors));
    await page.getByRole("button", { name: "0 errors · 2 hints" }).click();
    await page.getByText("Style: Trailing whitespace").waitFor();
    await page.getByRole("button", { name: "Format view" }).click();
    await page.getByText("Formatted view", { exact: true }).waitFor();
    assert.match(await code.innerText(), /const value = \{ answer: 42 \};/);
    await page.getByRole("button", { name: "Original", exact: true }).click();
    assert.equal(await code.innerText(), original);
    await code.focus();
    await page.keyboard.type("not writable");
    assert.equal(await code.innerText(), original);
    await page.getByRole("button", { name: "View src/invalid.js" }).click();
    await page.getByRole("button", { name: /1 errors/ }).waitFor();
    await page.getByRole("button", { name: /1 errors/ }).click();
    await page.getByText("Parser: Possible syntax error").waitFor();
    await page.getByRole("button", { name: "View src/App.vue" }).click();
    await page.getByText("Vue", { exact: true }).waitFor();
    await code.waitFor();
    assert.match(await code.innerText(), /message/);
    await page.getByRole("button", { name: "View src/markup.txt" }).click();
    await code.waitFor();
    assert.match(await code.innerText(), /onerror/);
    assert.equal(await page.evaluate(() => window.viewerExecuted), undefined);
    await page.getByRole("button", { name: "View image.bin" }).click();
    await page
      .getByText("Binary or non-UTF-8 file; text preview unavailable.")
      .waitFor();
    await page.getByRole("button", { name: "View large.txt" }).click();
    await page
      .getByText("File exceeds the 256 KiB text viewer limit.")
      .waitFor();
    // Build still uses original byte map; inspector and console do not remount preview.
    await page
      .getByRole("button", { name: "Build and test", exact: true })
      .click();
    await page
      .locator(".preview .bar small")
      .filter({ hasText: /^Passed$/ })
      .waitFor({ timeout: 30000 });
    assert.equal(
      await page
        .getByRole("button", { name: "Console", exact: true })
        .getAttribute("aria-pressed"),
      "true",
    );
    const preview = await page
      .locator('iframe[title="Local project preview"]')
      .elementHandle();
    const before = await preview.contentFrame();
    await before.evaluate(() => (window.instanceToken = "retained"));
    await page.getByRole("button", { name: "Files", exact: true }).click();
    assert.equal(await before.evaluate(() => window.instanceToken), "retained");
    const downloadPromise = page.waitForEvent("download");
    await page.getByRole("button", { name: "Source ZIP", exact: true }).click();
    const download = await downloadPromise;
    const bytes = await readFile(await download.path());
    assert.equal(strFromU8(unzipSync(bytes)["src/main.js"]), original);
    // Replace/archive restore: old selected path and bytes must disappear.
    const saved = await page
      .getByRole("combobox", { name: "Saved projects" })
      .inputValue();
    assert.ok(saved);
    await page
      .locator("input[type=file]")
      .setInputFiles(
        archive("new.zip", {
          "index.html": strToU8("<html>replacement</html>"),
          "main.js": strToU8("const second=2"),
        }),
      );
    await page.getByText("No file selected", { exact: true }).waitFor();
    await page
      .getByRole("button", { name: "View main.js", exact: true })
      .click();
    await code.waitFor();
    assert.equal(await code.innerText(), "const second=2");
    await page
      .getByRole("combobox", { name: "Saved projects" })
      .selectOption(saved);
    await page.getByText("No file selected", { exact: true }).waitFor();
    await page.getByRole("button", { name: "Expand src", exact: true }).click();
    await page
      .getByRole("button", { name: "View src/main.js", exact: true })
      .click();
    await code.waitFor();
    assert.equal(await code.innerText(), original);
    const fit = await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth + 1,
    );
    assert.equal(fit, true, "No horizontal page overflow");
    assert.deepEqual(pageErrors, []);
    console.log("Source explorer browser checks passed", viewport, colors);
    await page.close();
  }
} finally {
  await browser.close();
  server.close();
}
