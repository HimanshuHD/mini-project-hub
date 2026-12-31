import { chromium } from "playwright";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";
import { unzipSync, zipSync, strToU8 } from "fflate";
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
  const workspaceMock = process.argv.includes("--workspace-mock");
  const mock = workspaceMock || process.argv.includes("--console-mock");
  if (mock) {
    // Substitute only the provider chunk in this test browser, not the shipped
    // lab. Deliberately exercise redraw, measured progress and real failure UI.
    const html = await readFile(resolve(root, "index.html"), "utf8");
    const entry = html.match(/src="\.\/assets\/([^"]+\.js)"/)?.[1];
    assert.ok(entry, "Find built entry");
    const js = await readFile(resolve(root, "assets", entry), "utf8");
    const imported = js.match(
      /import\("\.\/([^"]+\.js)"\)(?:\.then\(\w+=>\w+\.(\w+)\))?/,
    );
    assert.ok(imported, "Find provider chunk");
    const [, providerChunk, namespace] = imported;
    for (const viewport of [
      { width: 1280, height: 800 },
      { width: 390, height: 844 },
    ]) {
      const page = await browser.newPage({ viewport });
      await page.route("**/assets/" + providerChunk, (route) =>
        route.fulfill({
          contentType: "text/javascript",
          body: workspaceMock
            ? `export function createBrowserHost(){return {}};export function setRuntimeHost(){};export class Nodepod {
            static async boot(options){
              const isUpload=new TextDecoder().decode(options.files["/home/project/package.json"]).includes("my-app");
              window.mockBoots=(window.mockBoots||0)+1;
              let installed=false,built=false;
              return {fs:{
                async readFile(path,encoding){if(path.endsWith('package-lock.json')&&installed)return new TextEncoder().encode(JSON.stringify({lockfileVersion:3,packages:{'':{}}}));if(!encoding)return new TextEncoder().encode('runtime file content');if(path.endsWith('index.html'))return '<!doctype html><html><head><script type="module" src="./assets/index.js"></script></head><body><main id="app"></main></body></html>';return "if(origin!=='null'||localStorage.getItem('preview-check')!==null)throw Error('preview storage not isolated');localStorage.setItem('preview-check','ok');document.querySelector('#app').dataset.instance=String(Math.random());document.querySelector('#app').innerHTML='<button id=route>Go</button><p></p>';document.querySelector('#route').onclick=()=>history.pushState({},'', '#/about');"+(isUpload?"document.querySelector('p').textContent='Uploaded app'":"document.querySelector('p').setAttribute('data-testid','ready');document.querySelector('p').textContent='Fixture ready'");},
                async readdir(path){if(path.endsWith('/src'))return ['main.js'];if(path.endsWith('/dist'))return ['index.html'];return ['src','package.json','package-lock.json',...(installed?['node_modules']:[]),...(built?['dist']:[])];},
                async stat(path){return {isDirectory:/\\/(src|dist|node_modules)$/.test(path),isFile:/\\.(json|js|html)$/.test(path)};}
              },async spawn(cmd,args){
                const listeners={};let resolve;const completion=new Promise(r=>resolve=r);
                const dev=args.includes('dev');
                setTimeout(()=>{if(args.includes('ci')||args.includes('install'))installed=true;window.mockCommands=(window.mockCommands||[]).concat(args[0]);if(args.includes('build'))built=true;listeners.output?.(dev?'Dev command is running\\n':'Command ok\\n');if(!dev)resolve({exitCode:0});},50);
                return {on(n,fn){listeners[n]=fn;},kill(){resolve({exitCode:130});},completion};
              },async teardown(){}};
            }
          }
          ${namespace ? `export const ${namespace}={Nodepod,createBrowserHost,setRuntimeHost};` : ""}`
            : `export function createBrowserHost(){return {}};export function setRuntimeHost(){};export class Nodepod {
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
        ${namespace ? `export const ${namespace}={Nodepod,createBrowserHost,setRuntimeHost};` : ""}`,
        }),
      );
      await page.goto("http://127.0.0.1:" + server.address().port + prefix);
      const pick = async (name) => {
        if (viewport.width <= 850)
          await page.locator('[data-panel-select="' + name + '"]').click();
      };
      const checkViewport = async () =>
        assert.ok(
          await page.evaluate(() => {
            const main = document.querySelector("main").getBoundingClientRect();
            return (
              document.documentElement.scrollWidth <= innerWidth &&
              document.documentElement.scrollHeight <= innerHeight &&
              main.bottom <= innerHeight + 1 &&
              main.height > 100
            );
          }),
          "fixed viewport workspace",
        );
      if (workspaceMock) {
        await checkViewport();
        await page.locator("#tab-terminal").click();
        await page.locator("#command").waitFor();
        await page.locator("#send-command").click({ trial: true });
        assert.match(
          await page.locator("#files").innerText(),
          /package-lock.json/,
        );
        assert.match(await page.locator("#files").innerText(), /src/);
        assert.deepEqual(
          await page.locator("#quick-commands button").allTextContents(),
          [
            "npm ci",
            "npm run dev",
            "npm run build",
            "npm test",
            "npm run test:node",
          ],
        );
        await pick("files");
        await page.locator('[data-file="package.json"]').click();
        await page
          .locator("#file-content")
          .getByText("check-increment.mjs", { exact: false })
          .waitFor();
        await page.locator("#close-file").click();
        const run = async (text) => {
          await pick("workspace");
          await page.locator("#tab-terminal").click();
          await page.locator("#command").fill(text);
          await page.locator("#send-command").click();
        };
        await run("npm ci");
        await page.getByText("Command completed", { exact: true }).waitFor();
        assert.match(await page.locator("#files").innerText(), /node_modules/);
        await run("npm run dev");
        await page
          .getByText("Dev mode: Dev command started", { exact: false })
          .waitFor();
        await page.locator("#stop").click();
        await page
          .getByText("Command stopped", { exact: true })
          .first()
          .waitFor();
        await run("npm run build");
        await page.getByText("Command completed", { exact: true }).waitFor();
        assert.match(await page.locator("#files").innerText(), /dist/);
        await pick("files");
        await page
          .locator("#files summary")
          .filter({ hasText: /^dist$/ })
          .click();
        await page.locator('[data-file="dist/index.html"]').click();
        await page.getByText("runtime file content", { exact: true }).waitFor();
        await page.locator("#close-file").click();
        assert.equal(await page.evaluate(() => window.mockBoots), 1);
        await pick("workspace");
        await page.locator("#tab-preview").click();
        await page.locator("#preview-build").click();
        const manualApp = page
          .frameLocator("#preview")
          .locator("#app[data-instance]");
        await manualApp.waitFor();
        const manualInstance = await manualApp.getAttribute("data-instance");
        await page.getByText("Manual preview ready", { exact: true }).waitFor();
        assert.equal(
          await manualApp.getAttribute("data-instance"),
          manualInstance,
        );
        await page.locator("#tab-terminal").click();
        await page.locator("#command").press("ArrowUp");
        assert.equal(
          await page.locator("#command").inputValue(),
          "npm run build",
        );
        await page.locator("#tab-preview").click();
        assert.match(
          await page.locator("#preview-address").inputValue(),
          /^nodepod-app:\/\/vue-vite\//,
        );
        await page.frameLocator("#preview").locator("#route").click();
        await page.waitForFunction(() =>
          document.getElementById("preview-address").value.endsWith("#/about"),
        );
        await page.locator("#reload-preview").click();
        await page
          .frameLocator("#preview")
          .locator('[data-testid="ready"]')
          .waitFor();
        const zip = zipSync({
          "my-app/package.json": strToU8(
            JSON.stringify({
              name: "my-app",
              scripts: { build: "vite build" },
            }),
          ),

          "my-app/src/main.js": strToU8("console.log('upload')"),
        });
        await page.locator("#upload").setInputFiles({
          name: "my-app.zip",
          mimeType: "application/zip",
          buffer: Buffer.from(zip),
        });
        await page
          .getByText("ZIP loaded — confirm trusted code to run", {
            exact: true,
          })
          .waitFor();
        assert.equal(await page.locator("#run").isDisabled(), true);
        await pick("viewer");
        assert.equal(await page.locator("#file-empty").isVisible(), true);
        assert.equal(
          await page.locator("#notice").getAttribute("data-level"),
          "warning",
        );
        await checkViewport();
        await page.locator("#trust").check();
        assert.equal(await page.locator("#run").isEnabled(), true);
        await pick("files");
        await page.locator('[data-file="package.json"]').click();
        await pick("workspace");
        assert.equal(await page.locator("#preview-panel").isVisible(), true);
        await page.locator("#tab-terminal").click();
        assert.match(
          await page.locator("#quick-commands").innerText(),
          /npm install/,
        );
        await page.locator("#run").click();
        await page
          .frameLocator("#preview")
          .getByText("Uploaded app", { exact: true })
          .waitFor();
        const uploadApp = page
          .frameLocator("#preview")
          .locator("#app[data-instance]");
        const uploadInstance = await uploadApp.getAttribute("data-instance");
        await page.getByText("passed", { exact: true }).waitFor();
        assert.equal(
          await uploadApp.getAttribute("data-instance"),
          uploadInstance,
        );
        assert.equal(
          await page
            .frameLocator("#preview")
            .locator('[data-testid="ready"]')
            .count(),
          0,
        );
        assert.match(
          await page.locator("#preview-address").inputValue(),
          /^nodepod-app:\/\/my-app\//,
        );
        assert.ok(
          await page.evaluate(() => window.mockCommands.includes("install")),
        );
        await page.locator("#tab-logs").click();
        assert.match(
          await page.locator("#debug-log").innerText(),
          /Result: passed/,
        );
        await page.locator("#fixture").selectOption("vanilla");
        await page
          .getByText("Static source — use lightweight engine", { exact: true })
          .waitFor();
        assert.match(await page.locator("#files").innerText(), /index.html/);
        assert.equal(await page.locator("#send-command").isDisabled(), true);
        assert.equal(await page.locator("#quick-commands button").count(), 0);
        await pick("files");
        await page.locator('[data-file="index.html"]').click();
        assert.match(
          await page.locator("#file-content").innerText(),
          /Vanilla HTML/,
        );
        assert.ok(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
        );
        await checkViewport();
        console.log("Mock workspace verified", viewport);
        await page.close();
        continue;
      }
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
      assert.equal(
        await page.locator("#notice").getAttribute("data-level"),
        "error",
      );
      await checkViewport();
      await page.locator("#notice-logs").click();
      assert.equal(await page.locator("#activity").isVisible(), false);
      assert.equal(
        await page.locator("#diagnostics").evaluate((e) => e.open),
        true,
      );
      assert.match(
        await page.locator("#debug-log").innerText(),
        /Exit code: 7/,
      );
      assert.ok(
        await page.locator("#debug-log").evaluate((e) => {
          const panel = document
            .querySelector("#logs-panel")
            .getBoundingClientRect();
          const rect = e.getBoundingClientRect();
          return (
            rect.height > 0 &&
            rect.bottom <= panel.bottom + 1 &&
            getComputedStyle(e).overflowY === "auto"
          );
        }),
        "Diagnostic output must scroll inside its panel",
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
    const checkEnv = process.argv.includes("--build-env-real");
    if (checkEnv) {
      // Test-browser-only locked fixture mutation; no dependency downloads.
      const archive = unzipSync(
        new Uint8Array(
          await readFile(resolve(root, "fixtures", "Vue 3 + Vite.zip")),
        ),
      );
      const manifest = JSON.parse(
        new TextDecoder().decode(archive["package.json"]),
      );
      manifest.scripts.build = "node scripts/check-build-env.mjs";
      manifest.scripts.test = "node scripts/check-test-env.mjs";
      archive["package.json"] = strToU8(JSON.stringify(manifest));
      archive["scripts/check-build-env.mjs"] = strToU8(
        'if(process.env.NODE_ENV!=="production")throw Error("build mode: "+process.env.NODE_ENV);console.log("BUILD ENV="+process.env.NODE_ENV);',
      );
      archive["scripts/check-test-env.mjs"] = strToU8(
        'if(process.env.NODE_ENV==="production")throw Error("build mode leaked to test");console.log("TEST ENV="+process.env.NODE_ENV);',
      );
      await page.route("**/fixtures/Vue%203%20%2B%20Vite.zip", (r) =>
        r.fulfill({
          contentType: "application/zip",
          body: Buffer.from(zipSync(archive)),
        }),
      );
    }
    await page.goto("http://127.0.0.1:" + server.address().port + prefix);
    await page.locator("#run").waitFor();
    console.log(
      "capabilities",
      await page.locator("#capabilities").innerText(),
    );
    if (process.argv.includes("--upload-real")) {
      const zip = process.argv[process.argv.indexOf("--upload-real") + 1];
      assert.ok(zip, "Provide a trusted source ZIP path");
      await page.locator("#upload").setInputFiles(resolve(zip));
      await page.locator("#trust").check();
      await page.locator("#run").click();
      await page.waitForFunction(
        () =>
          ["passed", "failed", "cancelled"].includes(
            document.getElementById("status").textContent,
          ),
        {},
        { timeout: 210000 },
      );
      const status = await page.locator("#status").innerText();
      console.log(await page.locator("#debug-log").textContent());
      assert.equal(
        status,
        "passed",
        "Actual provider build and startup must pass",
      );
      console.log("Trusted upload build and startup verified");
    } else if (checkEnv) {
      await page.locator("#tab-terminal").click();
      for (const [command, expected] of [
        ["npm run build", /BUILD ENV=production/],
        ["npm test", /TEST ENV=/],
      ]) {
        await page.locator("#send-command").click({ trial: true });
        await page.locator("#command").fill(command);
        await page.locator("#send-command").click();
        await page.waitForFunction(
          () =>
            ["Command completed", "Command failed"].includes(
              document.getElementById("status").textContent,
            ),
          {},
          { timeout: 45000 },
        );
        const output = await page.locator("#log").innerText();
        console.log(command, await page.locator("#status").innerText(), output);
        assert.equal(
          await page.locator("#status").innerText(),
          "Command completed",
        );
        assert.match(output, expected);
      }
      await page.locator("#reset").click();
      await page.getByText("Workspace reset", { exact: true }).waitFor();
    } else if (process.argv.includes("--test-real")) {
      await page.locator("#tab-terminal").click();
      await page.locator("#send-command").click({ trial: true });
      async function command(text) {
        await page.locator("#command").fill(text);
        await page.locator("#send-command").click();
        await page.waitForFunction(
          () =>
            ["Command completed", "Command failed"].includes(
              document.getElementById("status").textContent,
            ),
          {},
          { timeout: 45000 },
        );
        const state = await page.locator("#status").innerText();
        const output = await page.locator("#log").innerText();
        console.log("Real", text, state, output);
        await page.locator("#send-command").click({ trial: true });
        return { state, output };
      }
      const good = await command("npm test");
      assert.equal(good.state, "Command completed");
      assert.match(good.output, /PASS increment/);
      const native = await command("npm run test:node");
      console.log("Native runner", native.state);
      await page.locator("#reset").click();
      await page.getByText("Workspace reset", { exact: true }).waitFor();
      // Modify the reviewed fixture bytes only within this local test browser.
      const archived = unzipSync(
        new Uint8Array(
          await readFile(resolve(root, "fixtures", "Vue 3 + Vite.zip")),
        ),
      );
      archived["src/logic.mjs"] = strToU8(
        "export const next = count => count;\n",
      );
      const bad = Buffer.from(zipSync(archived));
      await page.route("**/fixtures/Vue%203%20%2B%20Vite.zip", (r) =>
        r.fulfill({ contentType: "application/zip", body: bad }),
      );
      await page.locator("#fixture").selectOption("vue-pinia");
      await page.getByText("Ready", { exact: true }).waitFor();
      await page.locator("#fixture").selectOption("vue-vite");
      await page.getByText("Ready", { exact: true }).waitFor();
      const failed = await command("npm test");
      assert.equal(failed.state, "Command failed");
      assert.match(failed.output, /expected 5, received 4/);
      await page.locator("#reset").click();
      await page.getByText("Workspace reset", { exact: true }).waitFor();
    } else if (process.argv.includes("--manual-real")) {
      await page.locator("#tab-terminal").click();
      await page.locator("#send-command").click({ trial: true });
      for (const command of ["node --version", "npm run dev"]) {
        await page.locator("#command").fill(command);
        await page.locator("#send-command").click();
        await page
          .waitForFunction(
            () =>
              ["Command completed", "Command failed"].includes(
                document.getElementById("status").textContent,
              ),
            {},
            { timeout: 45000 },
          )
          .catch(() => {});
        console.log(
          "Manual",
          command,
          await page.locator("#status").innerText(),
          await page.locator("#log").innerText(),
        );
        if (await page.locator("#send-command").isDisabled()) {
          await page.locator("#stop").click();
          await page.locator("#send-command").click({ trial: true });
        }
      }
      await page.locator("#reset").click();
      await page.getByText("Workspace reset", { exact: true }).waitFor();
    } else {
      await page
        .locator("#fixture")
        .selectOption(process.argv[2] || "vue-vite");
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
  }
} finally {
  await browser.close();
  server.close();
}
