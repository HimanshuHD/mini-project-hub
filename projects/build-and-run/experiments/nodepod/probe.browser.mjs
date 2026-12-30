import { chromium } from "playwright";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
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
  console.log("capabilities", await page.locator("#capabilities").innerText());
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
  await page.getByText("Cleared", { exact: true }).waitFor({ timeout: 15000 });
} finally {
  await browser.close();
  server.close();
}
