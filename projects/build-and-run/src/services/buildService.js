import { analyzeProject } from "./projectAnalyzer.js";
import { declaresTests, smokeTest } from "./checks.js";

// The Hub form and the standalone workspace share the same verification path.
export async function buildAndTest(
  files,
  compile,
  probe = smokeTest,
  report = () => {},
) {
  const analysis = analyzeProject(files);
  report(
    "Inspect project",
    "Preview candidate: " +
      analysis.previewCandidate +
      "; capabilities: " +
      (analysis.requiredCapabilities.join(", ") || "none detected") +
      (analysis.ambiguities.length ? "; review required" : ""),
  );
  const staged = declaresTests(files);
  if (staged)
    report(
      "npm test deferred",
      "Run the declared tests locally before admission",
    );
  report("Prepare build", "Loading the browser build tools");
  const build = compile ?? (await import("./compiler.js")).compile;
  const html = await build(files, report);
  report("Test startup", "Checking rendered content and errors in the sandbox");
  await probe(html);
  report("Startup passed", "The app rendered without startup errors");
  return { html, staged, analysis };
}
