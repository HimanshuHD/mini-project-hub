// Run after npm run build:pages with Chromium installed for Playwright.
import { chromium } from "playwright";
import assert from "node:assert/strict";
import { preview } from "vite";
import { strToU8, zipSync, unzipSync } from "fflate";
import { readFile } from "node:fs/promises";
const server = await preview({ preview: { host: "127.0.0.1", port: 0 } });
const browser = await chromium.launch({
  args: ["--disable-gpu"],
  executablePath: process.env.CHROMIUM_PATH || undefined,
});
try {
  const page = await browser.newPage();
  page.setDefaultTimeout(12000);
  page.on("pageerror", (e) => console.error(e.message));
  const url = server.resolvedUrls.local[0];
  const button = (scope, name) =>
    scope.getByRole("button", { name, exact: true });
  const zip = {
    name: "project-demo.zip",
    mimeType: "application/zip",
    buffer: Buffer.from(
      zipSync({
        "index.html": strToU8("<h1>Ready</h1>"),
        "package.json": strToU8(
          '{"name":"project-demo","scripts":{"test":"node --test"}}',
        ),
      }),
    ),
  };
  await page.goto(url);
  await button(page, "Add project").click();
  const form = page.locator('dialog[open][aria-labelledby="add-heading"]');
  await form.locator('[accept=".zip"]').setInputFiles(zip);
  await button(form, "Build and test").click();
  await button(form, "Download ZIP").waitFor();
  await button(form, "Cancel").click();
  await page
    .locator("button.card")
    .filter({ hasText: "Build and Run" })
    .click();
  const runner = page.frameLocator('iframe[title="Interactive preview"]');
  await runner.locator(".runner").click();
  await runner.locator("input[type=file]").setInputFiles(zip);
  await button(runner, "Build and test").click();
  const add = button(runner, "Add to Mini Hub");
  await add.click();
  await button(form, "Download ZIP").waitFor();
  assert.equal(
    await form.getByLabel("Project title").inputValue(),
    "project demo",
  );
  assert.equal(page.url(), url);
  await page.setViewportSize({ width: 375, height: 760 });
  assert(await form.evaluate((el) => el.scrollWidth <= el.clientWidth));
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    button(form, "Download ZIP").click(),
  ]);
  const files = unzipSync(await readFile(await download.path()));
  assert(files[".hub-pending/project-demo/project.json"]);
  assert(files[".hub-pending/project-demo/package.json"]);
  await button(form, "Done").click();
  await button(runner, "Close").click();
  await runner.locator(".card:not(.runner)").first().click();
  assert(await add.isDisabled());
  await button(runner, "Rebuild and test").click();
  await add.click();
  await button(form, "Download ZIP").waitFor();
  await button(form, "Cancel").click();
  await page.goto(url + "?preview=build-and-run");
  await runner.locator(".runner").click();
  await runner
    .locator("input[type=file]")
    .setInputFiles({
      ...zip,
      buffer: Buffer.from(zipSync({ "index.html": strToU8("<body></body>") })),
    });
  await button(runner, "Build and test").click();
  await runner
    .getByRole("alert")
    .filter({ hasText: "Startup test failed" })
    .waitFor();
  assert.equal(await add.count(), 0);
  await runner.locator("input[type=file]").setInputFiles(zip);
  await button(runner, "Build and test").click();
  await add.click();
  await button(form, "Download ZIP").waitFor();
  console.log("Both paths, staging, mobile form and saved-copy gate passed");
} finally {
  await browser.close();
  await server.close();
}
