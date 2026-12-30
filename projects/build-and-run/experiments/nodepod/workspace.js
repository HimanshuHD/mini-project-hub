import { fixtureFiles, reducedOptions } from "./adapter.js";
import { errorDetails, tail } from "./diagnostics.js";

const ROOT = reducedOptions.workdir;
const safeName = (name) =>
  typeof name === "string" &&
  name &&
  ![".", ".."].includes(name) &&
  !/[\/\\\0]/.test(name);
export function sourceTree(files) {
  const root = { name: "project", path: "", directory: true, children: [] };
  for (const path of Object.keys(files).sort()) {
    const parts = path.split("/");
    if (!parts.every(safeName)) throw Error("Unsafe source path");
    let parent = root;
    for (let i = 0; i < parts.length; i++) {
      const name = parts[i],
        directory = i < parts.length - 1;
      let node = parent.children.find((n) => n.name === name);
      if (!node) {
        node = {
          name,
          path: parts.slice(0, i + 1).join("/"),
          directory,
          children: [],
        };
        parent.children.push(node);
      }
      if (node.directory !== directory) throw Error("Conflicting source path");
      parent = node;
    }
  }
  return root;
}
export async function liveTree(fs, limit = 1000) {
  let count = 0,
    truncated = false;
  async function walk(path, name, depth = 0) {
    const node = { name, path, directory: true, children: [] };
    const names = (await fs.readdir(path ? ROOT + "/" + path : ROOT))
      .filter(safeName)
      .sort();
    for (const child of names) {
      if (count >= limit) {
        truncated = true;
        node.limited = true;
        break;
      }
      count++;
      const p = path ? path + "/" + child : child;
      const stat = await fs.stat(ROOT + "/" + p);
      if (stat.isDirectory) {
        if (child === "node_modules" || child === ".git" || depth >= 12)
          node.children.push({
            name: child,
            path: p,
            directory: true,
            children: [],
            limited: true,
          });
        else node.children.push(await walk(p, child, depth + 1));
      } else if (stat.isFile)
        node.children.push({
          name: child,
          path: p,
          directory: false,
          children: [],
        });
    }
    return node;
  }
  const tree = await walk("", "project");
  tree.truncated = truncated;
  return tree;
}

// The public, same-origin lab deliberately accepts only reviewed fixture
// commands. No shell parsing, arbitrary npm arguments, remote code or paths.
export function parseCommand(text, files) {
  const normalized = text.trim().replace(/\s+/g, " ");
  const pkg = JSON.parse(
    new TextDecoder().decode(
      files["package.json"] || new Uint8Array([123, 125]),
    ),
  );
  const scripts = pkg.scripts || {};
  const exact = {
    pwd: ["pwd", []],
    ls: ["ls", []],
    "ls -la": ["ls", ["-la"]],
    "node --version": ["node", ["--version"]],
    "node -v": ["node", ["-v"]],
    "npm --version": ["npm", ["--version"]],
    "npm -v": ["npm", ["-v"]],
    "npm ci": ["npm", ["ci", "--ignore-scripts", "--no-audit", "--no-fund"]],
    "npm ci --ignore-scripts --no-audit --no-fund": [
      "npm",
      ["ci", "--ignore-scripts", "--no-audit", "--no-fund"],
    ],
  };
  if (Object.hasOwn(exact, normalized)) {
    const [cmd, args] = exact[normalized];
    return { cmd, args, label: [cmd, ...args].join(" "), dev: false };
  }
  const match = normalized.match(/^npm (?:run (build|test|dev)|(test))$/);
  if (match) {
    const script = match[1] || match[2];
    if (!Object.hasOwn(scripts, script) || typeof scripts[script] !== "string")
      throw Error("This fixture does not declare the " + script + " script.");
    const args = script === "test" && !match[1] ? ["test"] : ["run", script];
    return {
      cmd: "npm",
      args,
      label: ["npm", ...args].join(" "),
      dev: script === "dev",
    };
  }
  throw Error(
    "Command not allowed in this fixture-only lab. Use npm ci, npm run build, npm run dev, npm test, pwd, ls, node --version or npm --version.",
  );
}

function withDeadline(promise, signal, ms, label) {
  return new Promise((resolve, reject) => {
    const finish = (fn, value) => {
      clearTimeout(timer);
      signal.removeEventListener("abort", abort);
      fn(value);
    };
    const abort = () =>
      finish(reject, signal.reason || Error("Command stopped"));
    const timer = setTimeout(
      () => finish(reject, Error(label + " timed out")),
      ms,
    );
    signal.addEventListener("abort", abort, { once: true });
    if (signal.aborted) abort();
    Promise.resolve(promise).then(
      (v) => finish(resolve, v),
      (e) => finish(reject, e),
    );
  });
}
export function createManualWorkspace({
  files,
  boot,
  onEvent = () => {},
  onDiagnostic = () => {},
  timeout = 90000,
  devTimeout = 600000,
}) {
  let pod,
    disposed = false,
    current,
    bootPending,
    disposal;
  const notify = (channel, text) => onEvent(channel, text);
  const diagnose = (record) => {
    try {
      onDiagnostic(record);
    } catch {}
  };
  async function ensure(signal) {
    if (pod) return pod;
    const start = performance.now();
    notify("Boot", "Starting reusable Nodepod workspace");
    let valid = true;
    bootPending = Promise.resolve()
      .then(() => boot({ ...reducedOptions, files: fixtureFiles(files) }))
      .then(async (instance) => {
        if (!valid || disposed || signal.aborted) {
          await instance.teardown();
          throw Error("Workspace no longer active");
        }
        pod = instance;
        return instance;
      });
    try {
      return await withDeadline(bootPending, signal, timeout, "Nodepod boot");
    } catch (error) {
      valid = false;
      diagnose({
        stage: "Manual boot",
        elapsedMs: performance.now() - start,
        error: errorDetails(error),
      });
      throw error;
    }
  }
  async function execute(command, signal) {
    const start = performance.now();
    let process,
      result,
      error,
      stdout = "",
      stderr = "",
      accept = true;
    notify("Command", command.label);
    try {
      const instance = await ensure(signal);
      const pending = Promise.resolve()
        .then(() => instance.spawn(command.cmd, command.args, { cwd: ROOT }))
        .then((p) => {
          if (!accept || disposed || signal.aborted) {
            p.kill();
            throw Error("Command no longer active");
          }
          process = p;
          return p;
        });
      const p = await withDeadline(pending, signal, timeout, "Spawn");
      const stream = (channel, chunk) => {
        if (!accept) return;
        const text = String(chunk);
        if (channel === "stdout") stdout = tail(stdout + text);
        else stderr = tail(stderr + text);
        for (let i = 0; i < text.length; i += 4000)
          notify(channel, text.slice(i, i + 4000));
      };
      p.on("output", (chunk) => stream("stdout", chunk));
      p.on("error", (chunk) => stream("stderr", chunk));
      if (command.dev)
        notify(
          "Dev mode",
          "Dev command started (10-minute limit); server readiness is not verified. Reduced mode cannot open a live HTTP preview.",
        );
      result = await withDeadline(
        p.completion,
        signal,
        command.dev ? devTimeout : timeout,
        command.label,
      );
      notify("Exit", command.label + ": " + result.exitCode);
      if (result.exitCode !== 0)
        throw Error(command.label + " failed with exit " + result.exitCode);
      return result;
    } catch (e) {
      error = errorDetails(e);
      if (process && !result) {
        // Cancellation/timeout must not leave an active child. If kill does not
        // lead to completion, release the entire provider instead of reusing it.
        try {
          process.kill();
          result = await withDeadline(
            process.completion,
            new AbortController().signal,
            3000,
            "Process stop",
          );
        } catch (cleanupError) {
          diagnose({
            stage: "Manual process cleanup",
            error: errorDetails(cleanupError),
          });
          const old = pod;
          pod = null;
          await old?.teardown();
          notify(
            "Reset",
            "Process did not settle; runtime released. Reinstall dependencies to continue.",
          );
        }
      }
      throw e;
    } finally {
      accept = false;
      diagnose({
        stage: "Manual command",
        command: command.label,
        workdir: ROOT,
        elapsedMs: performance.now() - start,
        exitCode: result?.exitCode ?? null,
        error,
        stdout: tail(result?.stdout),
        stderr: tail(result?.stderr),
        streamedStdout: stdout,
        streamedStderr: stderr,
      });
    }
  }
  return {
    get fs() {
      return pod?.fs;
    },
    run(text) {
      if (disposed || current) throw Error("Workspace busy or closed");
      const command = parseCommand(text, files);
      const controller = new AbortController();
      const task = Promise.resolve()
        .then(() => execute(command, controller.signal))
        .finally(() => {
          if (current?.task === task) current = null;
        });
      current = { controller, task };
      return task;
    },
    async stop() {
      const job = current;
      if (job) {
        job.controller.abort(Error("Command stopped"));
        await job.task.catch(() => {});
      }
    },
    dispose() {
      return (disposal ??= (async () => {
        disposed = true;
        const job = current;
        if (job) {
          job.controller.abort(Error("Workspace reset"));
          await job.task.catch(() => {});
        }
        const old = pod;
        pod = null;
        await old?.teardown();
      })());
    },
  };
}
