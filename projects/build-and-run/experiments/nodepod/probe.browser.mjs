import { chromium } from "playwright";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";
import { resolve, extname } from "node:path";
const prefix = "/mini-project-hub/experiments/nodepod/";
const root = resolve("dist");
const server = createServer(async (req, res) => {
  try {
    const path = decodeURIComponent(
      new URL(req.url, "http://localhost").pathname,
    );
    if (!path.startsWith(prefix)) throw Error("Not found");
    const file = resolve(root, path.slice(prefix.length) || "index.html");
    if (!file.startsWith(root + "/")) throw Error("Not found");
    const types = {
      ".html": "text/html",
      ".js": "text/javascript",
      ".json": "application/json",
      ".zip": "application/zip",
    };
    res.setHeader(
      "Content-Type",
      types[extname(file)] || "application/octet-stream",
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
  args: ["--disable-gpu"],
  proxy: process.env.HTTPS_PROXY
    ? { server: process.env.HTTPS_PROXY, bypass: "127.0.0.1,localhost" }
    : undefined,
});
try {
  const mock = process.argv.includes("--console-mock");
  if (mock) {
    // Substitute only the provider chunk in this test browser, not the shipped
    // lab. Deliberately exercise redraw, measured progress and real failure UI.
    const html = await readFile(resolve(root, "index.html"), "utf8");
    const entry = html.match(/src="\.\/assets\/([^"]+\.js)"/)?.[1];
    assert.ok(entry, "Find built entry");
    const js = await readFile(resolve(root, "assets", entry), "utf8");
    const imported = js.match(
      /import\("\.\/([^"]+\.js)"\)\.then\(\w+=>\w+\.(\w+)\)/,
    );
    assert.ok(imported, "Find provider chunk and Rollup namespace export");
    const [, providerChunk, namespace] = imported;
    for (const viewport of [
      { width: 1280, height: 800 },
      { width: 390, height: 844 },
    ]) {
      const page = await browser.newPage({ viewport });
      await page.route("**/assets/" + providerChunk, (route) =>
        route.fulfill({
          contentType: "text/javascript",
          body: `export class Nodepod {
          static async boot(){return {async spawn(cmd){
            const listeners={}; let resolve;
            const completion=new Promise(r=>resolve=r);
            setTimeout(()=>{
              if(cmd==='node'){listeners.output?.('Node ready\\n');resolve({exitCode:0});return;}
              for(let i=0;i<100;i++)listeners.output?.('\\x1b[2K\\r⠋ Resolving foo-'+i);
              setTimeout(()=>listeners.output?.('\\x1b[2K\\rDownloading foo 25%'),600);
              setTimeout(()=>listeners.output?.('\\x1b[2K\\rDownloading foo 75%'),1200);
              setTimeout(()=>{listeners.error?.('npm ERR! mocked failure\\n');resolve({exitCode:7,stderr:'mock provider stack\\n at fetchPackage'});},2100);
            },50);
            return {on(n,fn){listeners[n]=fn;},kill(){resolve({exitCode:1});},completion};
          },async teardown(){}};}
        }
        export const ${namespace}={Nodepod};`,
        }),
      );
      await page.goto("http://127.0.0.1:" + server.address().port + prefix);
      await page.locator("#run").click();
      await page.getByText("Resolving foo-99", { exact: true }).waitFor();
      assert.equal(await page.locator("#progress").getAttribute("value"), null);
      assert.doesNotMatch(
        await page.locator("#log").innerText(),
        /Resolving foo-98/,
      );
      await page.getByText("75%", { exact: true }).waitFor();
      assert.equal(await page.locator("#progress").getAttribute("value"), "75");
      await page.getByText("failed", { exact: true }).waitFor();
      assert.equal(await page.locator("#activity").isVisible(), false);
      assert.equal(
        await page.locator("#diagnostics").evaluate((e) => e.open),
        true,
      );
      assert.match(
        await page.locator("#debug-log").innerText(),
        /Exit code: 7/,
      );
      assert.match(
        await page.locator("#debug-log").innerText(),
        /at fetchPackage/,
      );
      assert.match(
        await page.locator("#log").innerText(),
        /npm ERR! mocked failure/,
      );
      assert.ok(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      );
      await page.locator("#stop").click();
      await page.getByText("Cleared", { exact: true }).waitFor();
      console.log("Mock console browser verified", viewport);
      await page.close();
    }
  } else {
    const page = await browser.newPage();
    page.on("console", (m) => {
      if (m.type() === "error") console.log("console", m.text().slice(0, 500));
    });
    page.on("pageerror", (e) => console.log("page error", e.message));
    page.on("requestfailed", (r) =>
      console.log(
        "request failed",
        new URL(r.url()).hostname,
        r.failure()?.errorText,
      ),
    );
    await page.goto("http://127.0.0.1:" + server.address().port + prefix);
    await page.locator("#run").waitFor();
    console.log(
      "capabilities",
      await page.locator("#capabilities").innerText(),
    );
    await page.locator("#fixture").selectOption(process.argv[2] || "vue-vite");
    await page.locator("#run").click();
    try {
      await page.waitForFunction(
        () =>
          ["passed", "failed", "cancelled"].includes(
            document.getElementById("status").textContent,
          ),
        {},
        { timeout: 45000 },
      );
    } catch {
      console.log("Observation timeout");
    }
    console.log(await page.locator("#log").innerText());
    if ((await page.locator("#status").innerText()) === "passed") {
      await page
        .frameLocator("#preview")
        .locator('[data-testid="ready"]')
        .waitFor();
      console.log("Preview verified");
    }
    await page.locator("#stop").click();
    await page
      .getByText("Cleared", { exact: true })
      .waitFor({ timeout: 15000 });
    console.log(
      "Diagnostic report:",
      (await page.locator("#debug-log").textContent()).slice(0, 3000),
    );
  }
} finally {
  await browser.close();
  server.close();
}
