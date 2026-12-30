// Run after npm run build:pages with Chromium installed for Playwright.
import { chromium } from "playwright";
import assert from "node:assert/strict";
import { preview } from "vite";
import { strToU8, zipSync, unzipSync } from "fflate";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { readFile, mkdtemp, writeFile, rm } from "node:fs/promises";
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
  assert.equal(page.url(), url);
  assert.equal(
    await page.locator('iframe[title="Interactive preview"]').count(),
    0,
  );
  const zone = form.locator("fieldset > :first-child");
  for (const text of ["Folder", "Files", "ZIP file"])
    assert(await button(zone, text).isVisible());
  assert.equal(await form.getByLabel("Runtime").count(), 0);
  await zone.evaluate((el) => {
    const dt = new DataTransfer();
    dt.items.add(
      new File(
        [
          '<title>Orbit Map</title><meta name="description" content="Explore orbits"><script type="module"></script>',
        ],
        "index.html",
      ),
    );
    el.dispatchEvent(
      new DragEvent("drop", { dataTransfer: dt, bubbles: true }),
    );
  });
  await form.getByText("Detected runtime · Vite").waitFor();
  assert.equal(
    await form.getByLabel("Project title").inputValue(),
    "Orbit Map",
  );
  assert.equal(
    await form.getByLabel("Description").inputValue(),
    "Explore orbits",
  );
  assert.equal(
    await form.getByLabel("Destination folder name").inputValue(),
    "orbit-map",
  );
  await zone.locator("input[multiple]:not([webkitdirectory])").setInputFiles({
    name: "index.html",
    mimeType: "text/html",
    buffer: Buffer.from("<title>Plain page</title>"),
  });
  await form.getByText("Detected runtime · Static HTML").waitFor();
  await button(form, "Cancel").click();
  await button(page, "Add project").click();
  for (const label of [
    "Project title",
    "Description",
    "Tags",
    "Optional package.json",
    "Destination folder name",
  ])
    assert(await form.getByLabel(label).isVisible(), label);
  await form.getByLabel("Project title").fill("Manual title");
  await form.getByLabel("Description").fill("My description");
  await form.getByLabel("Destination folder name").fill("example-demo");
  await form.locator('[accept=".json"]').setInputFiles({
    name: "app.config.json",
    mimeType: "application/json",
    buffer: Buffer.from(
      JSON.stringify({
        title: "Suggested",
        category: "Tools",
        tags: ["local", "demo"],
      }),
    ),
  });
  await form.getByText("Remove app.config.json").waitFor();
  const root = await mkdtemp(join(tmpdir(), "demo-"));
  try {
    await writeFile(join(root, "index.html"), "<h1>Folder project</h1>");
    await form.locator("[webkitdirectory]").setInputFiles(root);
    await button(form, "Build and test").click();
    const [file] = await Promise.all([
      page.waitForEvent("download"),
      button(form, "Download ZIP").click(),
    ]);
    const output = unzipSync(await readFile(await file.path()));
    const meta = JSON.parse(
      new TextDecoder().decode(output["projects/example-demo/project.json"]),
    );
    assert.equal(meta.title, "Manual title");
    assert.equal(meta.description, "My description");
    assert.equal(meta.category, "Tools");
    assert.deepEqual(meta.tags, ["local", "demo"]);
    assert.deepEqual(meta.files, ["index.html"]);
    await button(form, "Done").click();
  } finally {
    await rm(root, { recursive: true, force: true });
  }
  await button(page, "Add project").click();
  assert.equal(await form.getByLabel("Project title").inputValue(), "");
  await form.locator('[accept=".zip"]').setInputFiles(zip);
  await button(form, "Build and test").click();
  await button(form, "Download ZIP").waitFor();
  await button(form, "Cancel").click();
  await page
    .locator("button.card")
    .filter({ hasText: "Build and Run" })
    .click();
  const runner = page.frameLocator('iframe[title="Interactive preview"]');

  await runner.locator("input[type=file]").setInputFiles(zip);
  await button(runner, "Build and test").click();
  await runner.getByRole("status").waitFor();
  await runner.getByText("Preview ready", { exact: true }).waitFor();
  await runner
    .getByText(
      /Preview candidate: lightweight-browser; capabilities: browser-html, declared-tests/,
    )
    .waitFor();
  const divider = runner.getByRole("separator");
  await divider.press("Home");
  assert.equal(await divider.getAttribute("aria-valuenow"), "300");
  await divider.press("End");
  assert.equal(
    await divider.getAttribute("aria-valuenow"),
    await divider.getAttribute("aria-valuemax"),
  );
  const add = button(runner, "Add to Mini Hub");
  await add.click();
  await button(form, "Download ZIP").waitFor();
  assert.equal(
    await form.getByLabel("Project title").inputValue(),
    "project demo",
  );
  assert.equal(page.url(), url + "?preview=build-and-run");
  await page.setViewportSize({ width: 375, height: 760 });
  await divider.waitFor({ state: "detached" });
  assert(await form.evaluate((el) => el.scrollWidth <= el.clientWidth));
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    button(form, "Download ZIP").click(),
  ]);
  const files = unzipSync(await readFile(await download.path()));
  assert(files[".hub-pending/project-demo/project.json"]);
  assert(files[".hub-pending/project-demo/package.json"]);
  await button(form, "Done").click();
  const saved = runner.getByLabel("Saved projects");
  await saved.selectOption({ index: 0 });
  await saved.selectOption({ index: 1 });
  assert(await add.isDisabled());
  await button(runner, "Rebuild and test").click();
  await add.click();
  await button(form, "Download ZIP").waitFor();
  await button(form, "Cancel").click();
  await page.goto(url + "?preview=build-and-run");

  await runner.locator("input[type=file]").setInputFiles({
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
