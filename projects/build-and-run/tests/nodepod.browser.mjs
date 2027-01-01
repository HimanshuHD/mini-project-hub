// Run from the Hub root after npm run build-and-run:build.
// CHROMIUM_PATH=... node projects/build-and-run/tests/nodepod.browser.mjs
import { chromium } from "playwright";
import { createServer } from "node:http";
import { readFile, readdir } from "node:fs/promises";
import { resolve, extname } from "node:path";
import assert from "node:assert/strict";
import { zipSync, strToU8 } from "fflate";

const root = resolve("projects/build-and-run/dist");
const prefix = "/mini-project-hub/projects/build-and-run/";
const server = createServer(async (req, res) => {
  try {
    const path = new URL(req.url, "http://localhost").pathname;
    if (path === "/wrap") {
      res.setHeader("Content-Type", "text/html");
      return res.end(
        `<iframe style="width:100%;height:94vh;border:0" sandbox="allow-scripts allow-same-origin allow-downloads allow-forms" src="${prefix}"></iframe><script>const frame=document.querySelector('iframe');frame.onload=()=>{const c=new MessageChannel();c.port1.onmessage=()=>window.hubHandoff=true;frame.contentWindow.postMessage({type:'hub:connect'},location.origin,[c.port2]);}</script>`,
      );
    }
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
try {
  const providerChunk = (await readdir(resolve(root, "assets"))).find((p) =>
    /^dist-.*\.js$/.test(p),
  );
  assert.ok(providerChunk);
  const fixture = {
    name: "mock-npm.zip",
    mimeType: "application/zip",
    buffer: Buffer.from(
      zipSync({
        "index.html": strToU8("<main>npm</main>"),
        "package.json": strToU8(
          JSON.stringify({
            scripts: { build: "vite build", test: "node check.mjs" },
          }),
        ),
      }),
    ),
  };
  for (const viewport of [
    { width: 1280, height: 800 },
    { width: 390, height: 844 },
  ]) {
    const page = await browser.newPage({ viewport });
    await page.route("**/assets/" + providerChunk, (route) =>
      route.fulfill({
        contentType: "text/javascript",
        body: `export function createBrowserHost(){return {}};export function setRuntimeHost(){};
      export class Nodepod { static async boot(){
        window.mockBoots=(window.mockBoots||0)+1;
        return {fs:{async readFile(path){
          if(path.endsWith('dist/index.html'))return '<html><head><script type="module" src="./assets/main.js"></script></head><body><main id="app"></main></body></html>';
          if(path.endsWith('dist/assets/main.js'))return "document.querySelector('#app').dataset.instance=String(Math.random());document.querySelector('#app').textContent='Mock app ready';";
          throw Error('missing');
        }},async spawn(cmd,args){
          let end,listener={};const completion=new Promise(r=>end=r);
          const timer=setTimeout(()=>{listener.output?.('✓ Command completed\\n');end({exitCode:0});},args[0]==='install'?1300:60);
          if(args[0]==='install')setTimeout(()=>listener.output?.('\\rDownloading packages 25%'),80);
          return {on(n,fn){listener[n]=fn},kill(){clearTimeout(timer);end({exitCode:130})},completion};
        },async teardown(){window.mockTeardowns=(window.mockTeardowns||0)+1}};}}
      `,
      }),
    );
    await page.goto("http://127.0.0.1:" + server.address().port + "/wrap");
    const runner = page.frameLocator("iframe").first();
    const frame = page.frames().find((f) => f.url().includes(prefix));
    assert.ok(frame);
    await runner.locator("input[type=file]").setInputFiles(fixture);
    await runner
      .getByRole("button", { name: "Build and test", exact: true })
      .click();
    await runner.getByRole("button", { name: "Cancel", exact: true }).click();
    await runner
      .locator(".preview .bar small")
      .filter({ hasText: /^Failed$/ })
      .waitFor();
    assert.equal(await frame.evaluate(() => window.mockBoots || 0), 0);
    await runner.getByRole("button", { name: "Retry", exact: true }).click();
    await runner.getByRole("button", { name: "Trust and run" }).click();
    await runner.getByRole("tab", { name: /Terminal/ }).click();
    await runner.getByRole("progressbar").waitFor();
    await runner.getByRole("button", { name: "Stop", exact: true }).click();
    await runner.getByRole("tab", { name: "Preview", exact: true }).click();
    await runner
      .locator(".preview .bar small")
      .filter({ hasText: /^Failed$/ })
      .waitFor();
    assert.equal(await frame.evaluate(() => window.mockTeardowns), 1);
    await runner.getByRole("button", { name: "Retry", exact: true }).click();
    await runner.getByRole("button", { name: "Trust and run" }).click();
    await runner.getByRole("tab", { name: /Terminal/ }).click();
    await runner.getByRole("progressbar").waitFor();
    // Keep the output tab selected through startup, while the frame retains dimensions.
    await runner
      .locator(".preview .bar small")
      .filter({ hasText: /^Passed$/ })
      .waitFor({ state: "attached" });
    await runner.getByRole("tab", { name: "Preview", exact: true }).click();
    await runner
      .locator(".preview .bar small")
      .filter({ hasText: /^Passed$/ })
      .waitFor();
    const app = runner
      .frameLocator('iframe[title="Local project preview"]')
      .locator("#app");
    await app.waitFor();
    assert.equal(await app.textContent(), "Mock app ready");
    const instance = await app.getAttribute("data-instance");
    await page.waitForTimeout(500);
    assert.equal(await app.getAttribute("data-instance"), instance);
    assert.equal(await frame.evaluate(() => window.mockTeardowns), 2);
    assert.equal(
      await runner
        .getByRole("textbox", { name: "Virtual preview address" })
        .inputValue(),
      "nodepod-app://mock-npm/",
    );
    await runner.getByRole("tab", { name: /Logs/ }).click();
    await runner
      .getByText("Startup checkpoint", { exact: true })
      .first()
      .waitFor();
    await runner.getByRole("tab", { name: "Preview", exact: true }).click();
    await runner
      .getByRole("button", { name: "Focus preview", exact: true })
      .click();
    assert.equal(await app.getAttribute("data-instance"), instance);
    await runner.getByRole("button", { name: "Exit preview focus" }).click();
    assert.equal(await app.getAttribute("data-instance"), instance);
    await runner.getByRole("button", { name: "Reload preview" }).click();
    await runner
      .locator(".preview .bar small")
      .filter({ hasText: /^Passed$/ })
      .waitFor();
    await app.waitFor();
    assert.notEqual(await app.getAttribute("data-instance"), instance);
    assert.equal(await frame.evaluate(() => window.mockBoots), 2);

    assert.equal(
      await runner
        .getByRole("button", { name: "Add to Mini Hub" })
        .isDisabled(),
      true,
    );
    assert.equal(
      await runner.getByRole("button", { name: "Build ZIP" }).isEnabled(),
      true,
    );
    await runner.locator("input[type=file]").setInputFiles({
      name: "plain.zip",
      mimeType: "application/zip",
      buffer: Buffer.from(
        zipSync({
          "index.html": strToU8(
            "<html><head></head><body>Plain preview</body></html>",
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
    assert.equal(
      await runner.getByRole("button", { name: "Add to Mini Hub" }).isEnabled(),
      true,
    );
    assert.equal(await frame.evaluate(() => window.mockBoots), 2);
    console.log(
      "Consent, cancellation, progress, retained preview, admission boundary, plain HTML",
      viewport,
    );
    await page.close();
  }
} finally {
  await browser.close();
  server.close();
}
