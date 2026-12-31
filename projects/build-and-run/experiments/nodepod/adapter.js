import {
  reconcileReact,
  readRuntimeLock,
  reconcileVite6,
} from "./dependencies.js";
import { startupProbeMaxMs } from "./artifact.js";
import { errorDetails, tail } from "./diagnostics.js";
import { engineReporter } from "../../src/services/runtimeContract.js";

export const reducedOptions = Object.freeze({
  workdir: "/home/project",
  serviceWorker: false,
  enableSharedArrayBuffer: false,
  enableSnapshotCache: false,
  packageStore: "memory",
  headless: true,
});

// Nodepod 1.11.2 defaults NODE_ENV to development. Scope production mode
// to the reviewed build command, not installs, tests or the dev process.
export function buildEnvironment(cmd, args) {
  return cmd === "npm" &&
    args.length === 2 &&
    args[0] === "run" &&
    args[1] === "build"
    ? { NODE_ENV: "production" }
    : undefined;
}

export function fixtureFiles(files) {
  if (!files["package.json"])
    throw Error(
      "npm package.json required; use the lightweight engine for plain HTML.",
    );
  return Object.fromEntries(
    Object.entries(files).map(([path, bytes]) => {
      if (
        path
          .split("/")
          .some(
            (p) =>
              !p ||
              p === "." ||
              p === ".." ||
              p === "node_modules" ||
              p.includes("\\"),
          )
      )
        throw Error("Unsafe fixture path");
      return [reducedOptions.workdir + "/" + path, bytes];
    }),
  );
}

export const installFlags = ["--ignore-scripts", "--no-audit", "--no-fund"];
export function installArgs(files) {
  return [files["package-lock.json"] ? "ci" : "install", ...installFlags];
}
function deadline(work, signal, ms, label) {
  return new Promise((resolve, reject) => {
    function finish(fn, value) {
      clearTimeout(timer);
      signal.removeEventListener("abort", abort);
      fn(value);
    }
    const abort = () => finish(reject, signal.reason);
    const timer = setTimeout(
      () => finish(reject, Error(label + " timed out")),
      ms,
    );
    signal.addEventListener("abort", abort, { once: true });
    if (signal.aborted) abort();
    Promise.resolve(work).then(
      (v) => finish(resolve, v),
      (e) => finish(reject, e),
    );
  });
}

export function createNodepodEngine({
  boot,
  artifact,
  probe,
  timeout = 90000,
  onDiagnostic = () => {},
}) {
  let pod,
    active = true,
    process,
    closed = false;
  const emitDiagnostic = (record) => {
    try {
      onDiagnostic(record);
    } catch {}
  };
  async function stage(label, work) {
    const start = performance.now();
    try {
      const value = await work();
      emitDiagnostic({ stage: label, elapsedMs: performance.now() - start });
      return value;
    } catch (error) {
      emitDiagnostic({
        stage: label,
        elapsedMs: performance.now() - start,
        error: errorDetails(error),
      });
      throw error;
    }
  }
  async function cleanup() {
    active = false;
    process?.kill();
    if (pod && !closed) {
      closed = true;
      await pod.teardown();
    }
  }
  return {
    id: "nodepod-reduced-experimental",
    async prepare(ctx) {
      const report = engineReporter(ctx);
      if (ctx.input.operation !== "preview")
        throw Error("Experiment cannot admit projects");
      const files = fixtureFiles(ctx.input.files);
      report.progress(
        "Boot",
        "Reduced mode: no shared memory or service worker",
      );
      const pending = Promise.resolve()
        .then(() => boot({ ...reducedOptions, files }))
        .then(async (instance) => {
          pod = instance;
          if (!active || ctx.signal.aborted) {
            await cleanup();
            throw Error("Runtime no longer active");
          }
          return instance;
        });
      await stage("Nodepod boot", () =>
        deadline(pending, ctx.signal, timeout, "Nodepod boot"),
      );
      return report;
    },
    async start(ctx, report) {
      async function command(cmd, args) {
        const label = [cmd, ...args].join(" ");
        report.progress("Command", label);
        const env = buildEnvironment(cmd, args);
        if (env) report.progress("Build mode", "NODE_ENV=production");
        const started = performance.now();
        let result,
          failure,
          stdout = "",
          stderr = "";
        try {
          const pending = pod
            .spawn(cmd, args, env ? { env } : undefined)
            .then((p) => {
              if (!active || ctx.signal.aborted) {
                p.kill();
                throw Error("Runtime no longer active");
              }
              process = p;
              return p;
            });
          const p = await deadline(pending, ctx.signal, timeout, label);
          function stream(channel, chunk) {
            const text = String(chunk);
            if (channel === "stdout") stdout = tail(stdout + text);
            else stderr = tail(stderr + text);
            // Preserve chunk boundaries and terminal controls; bound each event,
            // but do not silently drop the remainder of large chunks.
            for (let offset = 0; offset < text.length; offset += 4000)
              report.progress(channel, text.slice(offset, offset + 4000));
          }
          p.on("output", (chunk) => stream("stdout", chunk));
          p.on("error", (chunk) => stream("stderr", chunk));
          result = await deadline(p.completion, ctx.signal, timeout, label);
          process = null;
          report.progress("Exit", label + ": " + result.exitCode);
          if (result.exitCode !== 0)
            throw Error(label + " failed with exit " + result.exitCode);
        } catch (error) {
          failure = errorDetails(error);
          throw error;
        } finally {
          emitDiagnostic({
            stage: "Command",
            command: label,
            workdir: reducedOptions.workdir,
            environment: env ? "NODE_ENV=production" : undefined,
            elapsedMs: performance.now() - started,
            exitCode: result?.exitCode ?? null,
            stdout: tail(result?.stdout),
            stderr: tail(result?.stderr),
            streamedStdout: stdout,
            streamedStderr: stderr,
            error: failure,
          });
        }
      }
      await command("node", ["-e", "console.log('Nodepod process ready')"]);
      report.check("build", "running");
      const unlocked = !ctx.input.files["package-lock.json"];
      if (unlocked) {
        const message =
          "No source package-lock.json; npm install resolves dependency ranges. Versions may differ between runs.";
        report.progress("Warning", message);
        emitDiagnostic({
          stage: "Dependency resolution warning",
          stdout: message,
        });
      }
      await command("npm", installArgs(ctx.input.files));
      const generatedLock = unlocked ? await readRuntimeLock(pod.fs) : null;
      if (unlocked) {
        const message = generatedLock
          ? "Runtime lockfile generated; original source ZIP unchanged."
          : "Provider did not produce a usable runtime lockfile.";
        report.progress(generatedLock ? "Dependencies" : "Warning", message);
        emitDiagnostic({ stage: "Runtime lockfile", stdout: message });
      }
      const auditFiles = generatedLock
        ? { ...ctx.input.files, "package-lock.json": generatedLock }
        : ctx.input.files;
      await stage("React dependency audit", () =>
        deadline(
          reconcileReact(pod.fs, auditFiles, {
            signal: ctx.signal,
            report: (message) => {
              report.progress("Dependencies", message);
              emitDiagnostic({
                stage: "React dependency audit",
                stdout: message,
              });
            },
          }),
          ctx.signal,
          timeout,
          "Dependency audit",
        ),
      );
      await stage("Vite compatibility audit", () =>
        deadline(
          reconcileVite6(pod.fs, ctx.input.files, {
            signal: ctx.signal,
            report: (message) => {
              report.progress("Warning", message);
              emitDiagnostic({
                stage: "Vite compatibility audit",
                stdout: message,
              });
            },
          }),
          ctx.signal,
          timeout,
          "Vite compatibility audit",
        ),
      );
      await command("npm", ["run", "build"]);
      report.check("build", "passed");
      if (ctx.input.requiredChecks.includes("npm-test")) {
        report.check("npm-test", "running");
        await command("npm", ["test"]);
        report.check("npm-test", "passed");
      }
      report.check("startup", "running");
      let html;
      try {
        html = await stage("Artifact extraction", () =>
          deadline(artifact(pod.fs), ctx.signal, timeout, "Artifact"),
        );
        await stage("Startup probe", () =>
          deadline(
            probe(html, ctx.signal),
            ctx.signal,
            startupProbeMaxMs,
            "Startup",
          ),
        );
      } catch (error) {
        if (!ctx.signal.aborted)
          report.check(
            "startup",
            "failed",
            String(error.message || error).slice(0, 1000),
          );
        throw error;
      }
      report.check("startup", "passed");
      await cleanup();
      return { kind: "html", html, dispose() {} };
    },
    stop: cleanup,
    dispose: cleanup,
  };
}
