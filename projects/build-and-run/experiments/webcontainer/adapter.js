import { engineReporter } from "../../src/services/runtimeContract.js";

export function capabilities(env = globalThis) {
  return {
    secure: env.isSecureContext === true,
    isolated: env.crossOriginIsolated === true,
    shared: typeof env.SharedArrayBuffer === "function",
  };
}
function deadline(work, milliseconds, signal, label) {
  return new Promise((resolve, reject) => {
    const finish = (fn, value) => {
      clearTimeout(timer);
      signal.removeEventListener("abort", abort);
      fn(value);
    };
    const abort = () => finish(reject, signal.reason);
    const timer = setTimeout(
      () => finish(reject, Error(label + " timed out")),
      milliseconds,
    );
    signal.addEventListener("abort", abort, { once: true });
    if (signal.aborted) abort();
    Promise.resolve(work).then(
      (v) => finish(resolve, v),
      (e) => finish(reject, e),
    );
  });
}
// Only filtered file byte maps from readZip. Reject unsafe tree paths again.
export function mountTree(files) {
  const tree = Object.create(null);
  for (const [path, contents] of Object.entries(files)) {
    const parts = path.split("/");
    if (
      parts.some(
        (p) =>
          !p ||
          p === "." ||
          p === ".." ||
          p === "__proto__" ||
          p === "constructor" ||
          p === "prototype" ||
          p.includes("\\"),
      )
    )
      throw Error("Unsafe fixture path");
    let dir = tree;
    for (const p of parts.slice(0, -1)) {
      dir[p] ??= { directory: Object.create(null) };
      if (!dir[p].directory) throw Error("Conflicting file and directory");
      dir = dir[p].directory;
    }
    if (Object.hasOwn(dir, parts.at(-1)))
      throw Error("Conflicting fixture path");
    dir[parts.at(-1)] = { file: { contents } };
  }
  return tree;
}
export function createWebContainerEngine({
  boot,
  probe,
  environment = globalThis,
  timeout = 90000,
} = {}) {
  let container,
    active = true,
    closed = false,
    processes = new Set(),
    unlisten;
  const teardown = () => {
    if (container && !closed) {
      closed = true;
      container.teardown();
    }
  };
  const kill = () => {
    for (const p of processes) {
      try {
        p.kill();
      } catch {}
    }
    processes.clear();
  };
  return {
    id: "webcontainer-experimental",
    async prepare(ctx) {
      const report = engineReporter(ctx),
        cap = capabilities(environment);
      report.progress("Capabilities", JSON.stringify(cap));
      if (!cap.secure || !cap.isolated || !cap.shared)
        throw Error(
          "WebContainer blocked: secure context, cross-origin isolation and shared memory required",
        );
      if (
        !ctx.input.files["package-lock.json"] ||
        !ctx.input.files["package.json"]
      )
        throw Error("Locked npm fixture required");
      report.progress("Boot", "Starting experimental WebContainer");
      const pending = Promise.resolve()
        .then(boot)
        .then((instance) => {
          container = instance;
          if (!active || ctx.signal.aborted) {
            teardown();
            throw Error("Runtime no longer active");
          }
          return instance;
        });
      await deadline(pending, timeout, ctx.signal, "Boot");
      report.progress("Mount", "Mounting clean source");
      await deadline(
        container.mount(mountTree(ctx.input.files)),
        timeout,
        ctx.signal,
        "Mount",
      );
      return report;
    },
    async start(ctx, report) {
      async function spawn(args) {
        ctx.signal.throwIfAborted();
        report.progress("Command", "npm " + args.join(" "));
        const p = await deadline(
          container.spawn("npm", args),
          timeout,
          ctx.signal,
          "Spawn",
        );
        processes.add(p);
        // A fixed bounded chunk is forwarded; the harness keeps at most 300 lines.
        p.output
          .pipeTo(
            new WritableStream({
              write(chunk) {
                report.progress("Process output", String(chunk).slice(0, 1500));
              },
            }),
          )
          .catch(() => {});
        return p;
      }
      async function command(args) {
        const p = await spawn(args);
        try {
          const code = await deadline(
            p.exit,
            timeout,
            ctx.signal,
            "npm " + args[0],
          );
          report.progress("Exit", "npm " + args.join(" ") + ": " + code);
          if (code !== 0)
            throw Error("npm " + args.join(" ") + " failed with exit " + code);
        } finally {
          processes.delete(p);
          try {
            p.kill();
          } catch {}
        }
      }
      report.check("build", "running");
      try {
        await command(["ci", "--ignore-scripts", "--no-audit", "--no-fund"]);
        await command(["run", "build"]);
        report.check("build", "passed");
      } catch (e) {
        report.check("build", "failed", e.message);
        throw e;
      }
      if (ctx.input.requiredChecks.includes("npm-test")) {
        report.check("npm-test", "running");
        try {
          await command(["test"]);
          report.check("npm-test", "passed");
        } catch (e) {
          report.check("npm-test", "failed", e.message);
          throw e;
        }
      }
      report.check("startup", "running");
      try {
        // Subscribe before spawning so a fast server cannot race the listener.
        const ready = new Promise((resolve) => {
          unlisten = container.on("server-ready", (port, url) => {
            if (port === 4173) resolve(url);
          });
        });
        const server = await spawn([
          "run",
          "dev",
          "--",
          "--port",
          "4173",
          "--strictPort",
        ]);
        const url = await deadline(
          Promise.race([
            ready,
            server.exit.then((code) => {
              throw Error("Dev server exited: " + code);
            }),
          ]),
          timeout,
          ctx.signal,
          "Server readiness",
        );
        unlisten?.();
        unlisten = null;
        await deadline(
          probe(url, ctx.signal),
          timeout,
          ctx.signal,
          "Rendered fixture",
        );
        report.check("startup", "passed");
        return {
          kind: "url",
          url,
          dispose() {
            try {
              server.kill();
            } catch {}
            processes.delete(server);
          },
        };
      } catch (e) {
        report.check("startup", "failed", e.message);
        throw e;
      }
    },
    stop() {
      active = false;
      unlisten?.();
      unlisten = null;
      kill();
    },
    dispose() {
      active = false;
      kill();
      teardown();
    },
  };
}
