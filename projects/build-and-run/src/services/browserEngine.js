import { smokeTest } from "./checks.js";
import { engineReporter } from "./runtimeContract.js";

// First adapter: existing lightweight compiler, no dependency install or npm execution.
export function createBrowserEngine(compile, probe = smokeTest) {
  return {
    id: "lightweight-browser",
    async prepare(ctx) {
      const reporter = engineReporter(ctx);
      const { analysis, requiredChecks } = ctx.input;
      reporter.progress(
        "Inspect project",
        "Preview candidate: " +
          analysis.previewCandidate +
          "; capabilities: " +
          (analysis.requiredCapabilities.join(", ") || "none detected") +
          (analysis.ambiguities.length ? "; review required" : ""),
      );
      if (requiredChecks.includes("npm-test")) {
        reporter.progress(
          "npm test deferred",
          "Run the declared tests locally before admission",
        );
        reporter.check("npm-test", "deferred", "Local admission required");
      }
      reporter.progress("Prepare build", "Loading the browser build tools");
      const build = compile ?? (await import("./compiler.js")).compile;
      return { build, reporter };
    },
    async start(ctx, { build, reporter }) {
      reporter.check("build", "running");
      let html;
      try {
        html = await build(ctx.input.files, reporter.progress);
        ctx.signal.throwIfAborted();
        reporter.check("build", "passed");
      } catch (e) {
        reporter.check("build", "failed", e.message || String(e));
        throw e;
      }
      reporter.progress(
        "Test startup",
        "Checking rendered content and errors in the sandbox",
      );
      reporter.check("startup", "running");
      try {
        await probe(html, ctx.signal);
        ctx.signal.throwIfAborted();
        reporter.check("startup", "passed");
      } catch (e) {
        reporter.check("startup", "failed", e.message || String(e));
        throw e;
      }
      reporter.progress(
        "Startup passed",
        "The app rendered without startup errors",
      );
      // The runtime retains no HTML after disposal. The facade deliberately
      // copies the inert HTML for the current UI's own sandbox and download.
      return {
        kind: "html",
        get html() {
          return html;
        },
        dispose() {
          html = null;
        },
      };
    },
    stop() {},
    dispose() {},
  };
}
