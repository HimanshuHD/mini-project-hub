// Manual benchmark from repository checkout after clean Hub + runner installs.
// Usage: CHROMIUM_PATH=/path/to/chromium node benchmark.mjs /tmp/runner-fixtures
import { chromium } from "playwright";
import { createServer } from "vite";
import { readFile, writeFile } from "node:fs/promises";
import { resolve, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { performance } from "node:perf_hooks";
const root = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const fixtures = resolve(process.argv[2] ?? ".");
const catalog = JSON.parse(
  await readFile(join(fixtures, "fixtures.json"), "utf8"),
);
const server = await createServer({
  root,
  server: { host: "127.0.0.1", port: 0 },
});
await server.listen();
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || undefined,
  args: ["--disable-gpu"],
});
const results = [];
try {
  for (const fixture of catalog) {
    const page = await browser.newPage();
    try {
      await page.goto(server.resolvedUrls.local[0]);
      for (const attempt of fixture.id === "vue-vite"
        ? ["cold", "warm"]
        : ["cold"]) {
        await page
          .locator("input[type=file]")
          .setInputFiles(join(fixtures, fixture.filename));
        const start = performance.now();
        await page
          .getByRole("button", { name: "Build and test", exact: true })
          .click();
        const success = page.getByText("Preview ready", { exact: true });
        const failed = page.getByText(
          "See the console for details. Retry or choose a corrected ZIP.",
          { exact: true },
        );
        await success.or(failed).waitFor({ timeout: 30000 });
        const ms = Math.round(performance.now() - start);
        if (await failed.isVisible()) {
          const logs = await page.locator(".screen").innerText();
          const console = await page
            .locator(".console")
            .innerText()
            .catch(() => page.locator("body").innerText());
          results.push({
            name: fixture.title,
            attempt,
            status: "failed",
            ms,
            detail: (logs + " " + console.slice(-600)).replace(/\s+/g, " "),
          });
        } else {
          const preview = page.frameLocator(
            'iframe[title="Local project preview"]',
          );
          await preview
            .getByRole("heading", { name: fixture.title, exact: true })
            .waitFor();
          await preview.getByText("Fixture ready", { exact: true }).waitFor();
          results.push({ name: fixture.title, attempt, status: "passed", ms });
        }
      }
    } catch (e) {
      results.push({
        name: fixture.title,
        status: "harness-error",
        detail: e.message.slice(0, 600),
      });
    } finally {
      await page.close();
    }
    console.log(results.at(-1));
  }
  await writeFile(
    join(fixtures, "browser-results.json"),
    JSON.stringify({ browser: browser.version(), results }, null, 2) + "\n",
  );
} finally {
  await browser.close();
  await server.close();
}
