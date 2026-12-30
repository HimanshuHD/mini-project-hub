import { readZip } from "../../src/utils/files.js";
import {
  createRunInput,
  createExecutionRun,
} from "../../src/services/runtimeContract.js";
import { createWebContainerEngine, capabilities } from "./adapter.js";
const el = (id) => document.getElementById(id);
let run = null,
  busy = false,
  lines = [];
const log = (line) => {
  lines.push(line);
  lines = lines.slice(-300);
  el("log").textContent = lines.join("\n");
  el("log").scrollTop = el("log").scrollHeight;
};
log(JSON.stringify(capabilities()));
// Trusted fixture sends a marker only after it renders. Origin and frame source
// are checked; a listening port alone does not pass the startup check.
function probe(url, signal) {
  return new Promise((resolve, reject) => {
    const frame = el("preview"),
      origin = new URL(url).origin;
    const clear = () => {
      window.removeEventListener("message", message);
      signal.removeEventListener("abort", abort);
    };
    const abort = () => {
      clear();
      reject(signal.reason);
    };
    const message = (e) => {
      if (
        e.source === frame.contentWindow &&
        e.origin === origin &&
        e.data?.type === "runner-fixture-ready"
      ) {
        clear();
        resolve();
      }
    };
    window.addEventListener("message", message);
    signal.addEventListener("abort", abort, { once: true });
    if (signal.aborted) {
      abort();
      return;
    }
    frame.src = url;
  });
}
async function dispose() {
  const old = run;
  run = null;
  try {
    await old?.dispose();
  } finally {
    el("preview").src = "about:blank";
  }
}
async function execute(broken = false) {
  if (busy) return;
  busy = true;
  el("status").textContent = "Preparing";
  try {
    await dispose();
    lines = [];
    el("log").textContent = "";
    const source = el("source").files[0];
    if (!source) throw Error("Select the Vue 3 + Vite source ZIP");
    const files = readZip(new Uint8Array(await source.arrayBuffer()));
    // Only the named local feasibility fixture is supported by this harness.
    const pkg = JSON.parse(new TextDecoder().decode(files["package.json"]));
    if (pkg.name !== "vue-vite")
      throw Error("Select the generated Vue 3 + Vite fixture");
    if (broken) {
      pkg.dependencies.vue = "0.0.0-does-not-exist";
      files["package.json"] = new TextEncoder().encode(JSON.stringify(pkg));
    }
    const input = await createRunInput(files);
    const engine = createWebContainerEngine({
      boot: async () => {
        const { WebContainer } = await import("@webcontainer/api");
        return WebContainer.boot();
      },
      probe,
    });
    run = createExecutionRun(input, engine, (e) => {
      if (e.kind === "progress") log(e.title + ": " + e.message);
      if (e.kind === "check") log(e.check.name + ": " + e.check.state);
      if (e.kind === "terminal") {
        log(
          "Terminal: " +
            e.result.state +
            (e.result.error ? " — " + e.result.error : ""),
        );
        window.lastResult = e.result;
        el("status").textContent = e.result.state;
      }
    });
    const result = await run.start();
    if (result.state !== "passed") await dispose();
  } catch (e) {
    log("Harness error: " + e.message);
    el("status").textContent = "failed";
    await dispose();
  } finally {
    busy = false;
  }
}
el("run").onclick = () => execute();
el("negative").onclick = () => execute(true);
el("stop").onclick = async () => {
  await dispose();
  log("Disposed");
  el("status").textContent = "Disposed";
};
