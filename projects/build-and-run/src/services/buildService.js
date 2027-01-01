import { createRunInput, createExecutionRun } from "./runtimeContract.js";
import { createBrowserEngine } from "./browserEngine.js";

// Compatibility facade for the Hub and standalone app. Both use the same run
// lifecycle; the UI still owns its existing sandbox, saved HTML and admission gate.
export async function buildAndTest(
  files,
  compile,
  probe,
  report = () => {},
  options = {},
) {
  const input = await createRunInput(files, options);
  const run = createExecutionRun(
    input,
    options.adapter ?? createBrowserEngine(compile, probe),
    (event) => {
      if (event.kind === "progress") report(event.title, event.message);
      options.onEvent?.(event);
    },
  );
  let failed = false;
  try {
    options.onRun?.(run);
    const result = await run.start();
    if (result.state !== "passed" && result.state !== "staged")
      throw Error(result.error || "Execution failed");
    if (
      result.preview.kind !== "html" ||
      typeof result.preview.html !== "string"
    )
      throw Error("Expected HTML preview");
    return {
      html: result.preview.html,
      staged: result.state === "staged",
      analysis: input.analysis,
    };
  } catch (error) {
    failed = true;
    throw error;
  } finally {
    try {
      await run.dispose();
    } catch (error) {
      if (!failed) throw error;
    }
  }
}
