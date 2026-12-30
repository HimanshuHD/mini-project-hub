import { declaresTests, smokeTest } from "./checks.js";

// Both UIs use the same checks. No project npm scripts run in the browser.
export async function buildAndTest(files, compile, probe = smokeTest) {
  const staged = declaresTests(files);
  const build = compile ?? (await import("./compiler.js")).compile;
  const html = await build(files);
  await probe(html);
  return { html, staged };
}
