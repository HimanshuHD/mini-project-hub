import { createConsoleModel } from "./console-model.js";
const OUTPUT_LIMIT = 64 * 1024;
export const tail = (value) => String(value ?? "").slice(-OUTPUT_LIMIT);
export function errorDetails(error, depth = 0) {
  if (error == null) return null;
  if (depth >= 4) return { message: "Additional cause omitted" };
  return {
    name: String(error.name || "Error"),
    message: tail(error.message ?? error),
    stack: error.stack ? tail(error.stack) : null,
    cause: error.cause ? errorDetails(error.cause, depth + 1) : null,
  };
}
function formatError(error) {
  return (
    (error.stack || [error.name, error.message].filter(Boolean).join(": ")) +
    (error.cause ? "\nCaused by: " + formatError(error.cause) : "")
  );
}
function readableOutput(value) {
  const model = createConsoleModel(300);
  model.write("output", value);
  model.message("");
  return model
    .snapshot()
    .text.replace(/^output: /gm, "")
    .trimEnd();
}
export function formatDiagnostic(record, { raw = false } = {}) {
  const output = (value) => (raw ? value : readableOutput(value));
  const lines = [
    record.command ? "$ " + record.command : record.stage,
    "Elapsed: " + Math.round(record.elapsedMs ?? 0) + " ms",
    ...(record.workdir ? ["Working directory: " + record.workdir] : []),
    ...(record.environment ? ["Build environment: " + record.environment] : []),
    ...(record.exitCode != null ? ["Exit code: " + record.exitCode] : []),
    ...(record.error
      ? ["Exception (adapter/provider):", formatError(record.error)]
      : []),
    ...(record.stderr ? ["stderr (provider):", output(record.stderr)] : []),
    ...(record.stdout ? ["stdout (provider):", output(record.stdout)] : []),
    ...(record.streamedStderr && record.streamedStderr !== record.stderr
      ? ["stderr (stream):", output(record.streamedStderr)]
      : []),
    ...(record.streamedStdout && record.streamedStdout !== record.stdout
      ? ["stdout (stream):", output(record.streamedStdout)]
      : []),
  ];
  return lines.join("\n");
}
