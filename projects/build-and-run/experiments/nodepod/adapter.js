import { engineReporter } from "../../src/services/runtimeContract.js";

export const reducedOptions = Object.freeze({
  workdir: "/home/project",
  serviceWorker: false,
  enableSharedArrayBuffer: false,
  enableSnapshotCache: false,
  packageStore: "memory",
  headless: true,
});

export function fixtureFiles(files) {
  if (!files["package.json"] || !files["package-lock.json"])
    throw Error(
      "Locked npm fixture required; use the lightweight engine for plain HTML.",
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
}) {
  let pod,
    active = true,
    process,
    closed = false;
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
      await deadline(pending, ctx.signal, timeout, "Nodepod boot");
      return report;
    },
    async start(ctx, report) {
      async function command(cmd, args) {
        const label = [cmd, ...args].join(" ");
        report.progress("Command", label);
        const pending = pod.spawn(cmd, args).then((p) => {
          if (!active || ctx.signal.aborted) {
            p.kill();
            throw Error("Runtime no longer active");
          }
          process = p;
          return p;
        });
        const p = await deadline(pending, ctx.signal, timeout, label);
        p.on("output", (chunk) =>
          report.progress("stdout", String(chunk).slice(0, 1500)),
        );
        p.on("error", (chunk) =>
          report.progress("stderr", String(chunk).slice(0, 1500)),
        );
        const result = await deadline(p.completion, ctx.signal, timeout, label);
        process = null;
        report.progress("Exit", label + ": " + result.exitCode);
        if (result.exitCode !== 0) {
          report.progress(
            "Diagnostics",
            String(result.stderr || result.stdout).slice(-2000),
          );
          throw Error(label + " failed with exit " + result.exitCode);
        }
      }
      await command("node", ["-e", "console.log('Nodepod process ready')"]);
      report.check("build", "running");
      await command("npm", [
        "ci",
        "--ignore-scripts",
        "--no-audit",
        "--no-fund",
      ]);
      await command("npm", ["run", "build"]);
      report.check("build", "passed");
      if (ctx.input.requiredChecks.includes("npm-test")) {
        report.check("npm-test", "running");
        await command("npm", ["test"]);
        report.check("npm-test", "passed");
      }
      report.check("startup", "running");
      const html = await deadline(
        artifact(pod.fs),
        ctx.signal,
        timeout,
        "Artifact",
      );
      await deadline(probe(html, ctx.signal), ctx.signal, 15000, "Startup");
      report.check("startup", "passed");
      await cleanup();
      return { kind: "html", html, dispose() {} };
    },
    stop: cleanup,
    dispose: cleanup,
  };
}
