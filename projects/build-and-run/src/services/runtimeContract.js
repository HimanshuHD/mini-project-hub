import { analyzeProject } from "./projectAnalyzer.js";
import { declaresTests } from "./checks.js";

const encoder = new TextEncoder();
const hex = (bytes) =>
  Array.from(new Uint8Array(bytes), (b) =>
    b.toString(16).padStart(2, "0"),
  ).join("");
const digest = async (bytes) =>
  hex(await crypto.subtle.digest("SHA-256", bytes));

// Identity covers selected normalized paths and bytes, independent of ZIP ordering
// or time stamps. Catalog identity is separate from the computed revision.
export async function createRunInput(
  files,
  { origin = "upload", operation = "preview", catalogId = null } = {},
) {
  if (
    !["upload", "catalog"].includes(origin) ||
    !["preview", "admission"].includes(operation) ||
    (origin === "catalog" &&
      (typeof catalogId !== "string" || !catalogId.trim()))
  )
    throw Error("Invalid execution input");
  const snapshot = Object.freeze(
    Object.fromEntries(
      Object.keys(files)
        .sort()
        .map((path) => {
          if (!(files[path] instanceof Uint8Array))
            throw Error("Expected source bytes: " + path);
          return [path, new Uint8Array(files[path])];
        }),
    ),
  );
  const inventory = [];
  for (const [path, bytes] of Object.entries(snapshot))
    inventory.push([path, await digest(bytes)]);
  const analysis = analyzeProject(snapshot);
  const requiredChecks = ["build", "startup"];
  if (declaresTests(snapshot)) requiredChecks.push("npm-test");
  return Object.freeze({
    files: snapshot,
    revision:
      "sha256:" + (await digest(encoder.encode(JSON.stringify(inventory)))),
    origin,
    operation,
    catalogId: origin === "catalog" ? catalogId : null,
    analysis,
    requiredChecks: Object.freeze(requiredChecks),
  });
}

// Adapter surface: { id, prepare(ctx), start(ctx, prepared), stop(ctx), dispose(ctx) }.
// start returns { kind, ...providerData, dispose() }. Only the coordinator
// emits terminal results; adapters submit ordered progress/check messages.
export function createExecutionRun(input, adapter, onEvent = () => {}) {
  const runId = crypto.randomUUID(),
    controller = new AbortController();
  const plan = Object.freeze({
    engine: adapter.id,
    revision: input.revision,
    origin: input.origin,
    operation: input.operation,
    catalogId: input.catalogId,
    analysis: input.analysis,
    requiredChecks: input.requiredChecks,
  });
  const checks = Object.fromEntries(
    input.requiredChecks.map((name) => [
      name,
      { name, required: true, state: "pending" },
    ]),
  );
  let sequence = 0,
    adapterSequence = 0,
    terminal = null,
    task,
    preview,
    stopped,
    disposed,
    released;
  let accepting = false;
  const publish = (event) => {
    const record = {
      ...event,
      runId,
      sequence: ++sequence,
      timestamp: Date.now(),
    };
    // Observers cannot disrupt execution or turn a passing check into a failure.
    try {
      onEvent(record);
    } catch {}
  };
  const emit = (event) => {
    if (
      !accepting ||
      terminal ||
      controller.signal.aborted ||
      event?.runId !== runId ||
      !Number.isSafeInteger(event.sequence) ||
      event.sequence <= adapterSequence
    )
      return false;
    if (
      event.kind === "progress" &&
      typeof event.title === "string" &&
      typeof event.message === "string"
    ) {
      adapterSequence = event.sequence;
      publish({ kind: "progress", title: event.title, message: event.message });
      return true;
    }
    if (event.kind === "check" && Object.hasOwn(checks, event.name)) {
      const check = checks[event.name];
      if (
        !["pending", "running"].includes(check.state) ||
        !["running", "passed", "failed", "deferred"].includes(event.state) ||
        (event.state === "deferred" && event.name !== "npm-test")
      )
        return false;
      adapterSequence = event.sequence;
      check.state = event.state;
      check.diagnostic =
        typeof event.diagnostic === "string" ? event.diagnostic : "";
      publish({ kind: "check", check: { ...check } });
      return true;
    }
    return false;
  };
  const ctx = Object.freeze({
    runId,
    input,
    plan,
    signal: controller.signal,
    emit,
  });
  const stopAdapter = () =>
    (stopped ??= Promise.resolve().then(() => adapter.stop(ctx)));
  const releasePreview = () =>
    preview
      ? (released ??= Promise.resolve().then(() => preview.dispose()))
      : Promise.resolve();
  const disposeAdapter = () =>
    (disposed ??= Promise.resolve().then(() => adapter.dispose(ctx)));
  async function cleanup() {
    const errors = [];
    for (const action of [stopAdapter, releasePreview, disposeAdapter]) {
      try {
        await action();
      } catch (e) {
        errors.push(e.message || String(e));
      }
    }
    return errors;
  }
  function finish(state, error = null, cleanupErrors = []) {
    accepting = false;
    if (!terminal) {
      terminal = Object.freeze({
        runId,
        revision: input.revision,
        plan,
        state,
        checks: Object.values(checks).map((c) => Object.freeze({ ...c })),
        preview:
          state === "passed" || state === "staged"
            ? Object.freeze({
                kind: preview.kind,
                get html() {
                  return preview.html;
                },
                get url() {
                  return preview.url;
                },
                dispose: releasePreview,
              })
            : null,
        error,
        cleanupErrors,
      });
      publish({ kind: "terminal", result: terminal });
    }
    return terminal;
  }
  function start() {
    if (task) return task;
    // Schedule the work so a synchronous observer cannot reenter before task exists.
    task = Promise.resolve().then(async () => {
      try {
        controller.signal.throwIfAborted();
        accepting = true;
        const prepared = await adapter.prepare(ctx);
        controller.signal.throwIfAborted();
        preview = await adapter.start(ctx, prepared);
        controller.signal.throwIfAborted();
        if (
          !preview ||
          typeof preview.kind !== "string" ||
          typeof preview.dispose !== "function"
        )
          throw Error("Engine did not return a disposable preview");
        if (
          Object.values(checks).some(
            (c) => c.state !== "passed" && c.state !== "deferred",
          )
        )
          throw Error("Required checks did not pass");
        return finish(
          checks["npm-test"]?.state === "deferred" ? "staged" : "passed",
        );
      } catch (e) {
        accepting = false;
        for (const check of Object.values(checks))
          if (check.state === "running")
            check.state = controller.signal.aborted ? "cancelled" : "failed";
        const cleanupErrors = await cleanup();
        return finish(
          controller.signal.aborted ? "cancelled" : "failed",
          e.message || String(e),
          cleanupErrors,
        );
      }
    });
    return task;
  }
  let stopping, disposing;
  function stop() {
    if (!stopping) {
      controller.abort(Error("Run cancelled"));
      stopping = Promise.resolve().then(async () => {
        // Stop may interrupt an in-flight adapter; start must settle before final
        // cleanup so a late preview can still be released.
        let error;
        try {
          await stopAdapter();
        } catch (e) {
          error = e;
        }
        const result = await start();
        try {
          await releasePreview();
        } catch (e) {
          error ??= e;
        }
        if (error) throw error;
        return result;
      });
    }
    return stopping;
  }
  function dispose() {
    return (disposing ??= Promise.resolve().then(async () => {
      try {
        await stop();
      } finally {
        await disposeAdapter();
      }
    }));
  }
  return Object.freeze({ runId, plan, start, stop, dispose });
}

// Small helper for in-process adapters. External adapters must supply their own
// run identity and sequence; late, duplicate and wrong-run events are ignored.
export function engineReporter(ctx) {
  let sequence = 0;
  const send = (event) =>
    ctx.emit({ ...event, runId: ctx.runId, sequence: ++sequence });
  return {
    progress: (title, message = "") =>
      send({ kind: "progress", title, message }),
    check: (name, state, diagnostic = "") =>
      send({ kind: "check", name, state, diagnostic }),
  };
}
