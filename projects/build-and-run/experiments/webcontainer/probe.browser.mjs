// Repository-only controlled browser experiment, never invoked by Pages CI.
// Usage: CHROMIUM_PATH=/path/to/chromium node probe.browser.mjs "/tmp/runner-fixtures/Vue 3 + Vite.zip"
import { chromium } from "playwright";
import { createServer } from "vite";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
const root = dirname(fileURLToPath(import.meta.url));
if (!process.argv[2]) throw Error("Pass the generated Vue 3 + Vite ZIP");
const server = await createServer({
  root,
  server: { host: "127.0.0.1", port: 0 },
});
await server.listen();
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
    if (m.type() === "error") {
      const message = m
        .text()
        .replace(/https?:\/\/[^\s'")]+/g, "[provider URL]");
      console.log("console", message.slice(0, 600));
    }
  });
  page.on("requestfailed", (r) => {
    try {
      console.log(
        "request failed",
        new URL(r.url()).hostname.endsWith("webcontainer-api.io")
          ? "webcontainer-api.io"
          : new URL(r.url()).origin,
        r.failure()?.errorText,
      );
    } catch {}
  });
  await page.goto(server.resolvedUrls.local[0]);
  console.log(
    "browser",
    browser.version(),
    "capabilities",
    await page.locator("#log").innerText(),
  );
  await page.locator("#source").setInputFiles(resolve(process.argv[2]));
  for (const action of ["run", "negative"]) {
    await page.locator("#" + action).click();
    try {
      await page.waitForFunction(
        () =>
          ["passed", "failed", "cancelled"].includes(
            document.getElementById("status").textContent,
          ),
        {},
        { timeout: 30000 },
      );
    } catch {
      console.log("Observation timed out (30s); requesting stop.");
    }
    console.log(
      action,
      await page.locator("#status").innerText(),
      await page.locator("#log").innerText(),
    );
    await page.locator("#stop").click();
    await page
      .getByText("Disposed", { exact: true })
      .waitFor({ timeout: 15000 });
    console.log("Disposed");
  }
} finally {
  await browser.close();
  await server.close();
}
