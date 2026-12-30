import { unzipSync } from "fflate";
import {
  createExecutionRun,
  createRunInput,
} from "../../src/services/runtimeContract.js";
import { createNodepodEngine } from "./adapter.js";
import { artifactHTML, probeFixture } from "./artifact.js";
import { createConsoleModel } from "./console-model.js";
import { errorDetails, formatDiagnostic } from "./diagnostics.js";
const el = (id) => document.getElementById(id);
let run,
  busy = false,
  fixtures = [],
  records = [],
  environment = "",
  browserErrors = [],
  terminal = "";
const model = createConsoleModel();
let pendingRender = 0;
function render() {
  pendingRender = 0;
  const { text, activity } = model.snapshot();
  const log = el("log");
  const follow = log.scrollHeight - log.scrollTop - log.clientHeight < 40;
  log.textContent = text;
  if (follow) log.scrollTop = log.scrollHeight;
  el("activity").hidden = !activity;
  if (activity) {
    el("activity-label").textContent = activity.label;
    if (activity.value === null) {
      el("progress").removeAttribute("value");
      el("progress-value").textContent = "Working…";
    } else {
      el("progress").value = activity.value;
      el("progress-value").textContent = Math.round(activity.value) + "%";
    }
  }
}
function scheduleRender() {
  if (!pendingRender) pendingRender = requestAnimationFrame(render);
}
const log = (line) => {
  model.message(line);
  scheduleRender();
};
const debugText = (raw = false) =>
  [
    environment,
    terminal,
    ...records.map((record) => formatDiagnostic(record, { raw })),
    ...(browserErrors.length
      ? ["Browser errors (observed on lab page):", ...browserErrors]
      : []),
  ]
    .filter(Boolean)
    .join("\n\n");
function renderDebug() {
  el("debug-log").textContent = debugText();
  el("diagnostics").hidden = !environment;
  el("debug-count").textContent = records.length + " stage/command records";
}
function diagnostic(record) {
  records.push(record);
  if (records.length > 20) records.shift();
  renderDebug();
}
function browserError(error) {
  if (!busy) return;
  browserErrors.push(JSON.stringify(errorDetails(error), null, 2));
  browserErrors = browserErrors.slice(-10);
  renderDebug();
}
window.addEventListener(
  "error",
  (e) =>
    browserError(
      e.error ||
        e.message ||
        "Resource error: " + (e.target?.tagName || "unknown"),
    ),
  true,
);
window.addEventListener("unhandledrejection", (e) => browserError(e.reason));
async function copyDebug(raw) {
  try {
    await navigator.clipboard.writeText(debugText(raw));
    el("copy-status").textContent = "Copied";
  } catch {
    el("copy-status").textContent =
      "Clipboard blocked. Select and copy the text below.";
  }
}
el("copy-debug").onclick = () => copyDebug(false);
el("copy-raw").onclick = () => copyDebug(true);
const status = (s) => (el("status").textContent = s);
const asset = (name) => new URL(name, document.baseURI);
el("capabilities").textContent =
  "Secure context: " +
  isSecureContext +
  " · cross-origin isolated: " +
  crossOriginIsolated +
  " · shared memory: " +
  (typeof SharedArrayBuffer === "function");
async function stop() {
  const old = run;
  run = null;
  el("preview").srcdoc = "";
  await old?.dispose();
}
async function execute() {
  if (busy) return;
  busy = true;
  el("run").disabled = true;
  el("fixture").disabled = true;
  el("stop").disabled = true;
  try {
    await stop();
    model.reset();
    records = [];
    browserErrors = [];
    terminal = "";
    environment =
      "Nodepod 1.11.2 · reduced mode\n" +
      el("capabilities").textContent +
      "\nBrowser: " +
      navigator.userAgent;
    el("diagnostics").open = false;
    el("copy-status").textContent = "";
    renderDebug();
    scheduleRender();
    status("Preparing");
    const f = fixtures.find((f) => f.id === el("fixture").value);
    if (!f || f.id === "vanilla")
      throw Error("Plain HTML uses the existing lightweight engine, not npm.");
    environment += "\nFixture: " + f.title;
    renderDebug();
    const response = await fetch(
      asset("fixtures/" + encodeURIComponent(f.filename)),
    );
    if (!response.ok) throw Error("Fixture download failed");
    const files = unzipSync(new Uint8Array(await response.arrayBuffer()));
    const input = await createRunInput(files);
    const engine = createNodepodEngine({
      boot: async (options) => {
        const { Nodepod } = await import("@r1ck404/nodepod");
        return Nodepod.boot({
          ...options,
          workerUrl: asset("nodepod-worker.js").href,
        });
      },
      onDiagnostic: diagnostic,
      artifact: artifactHTML,
      probe: probeFixture,
    });
    run = createExecutionRun(input, engine, (event) => {
      if (event.kind === "progress") {
        if (event.title === "stdout" || event.title === "stderr") {
          model.write(event.title, event.message);
          scheduleRender();
        } else {
          status(event.title === "Command" ? event.message : event.title);
          log(event.title + ": " + event.message);
        }
      }
      if (event.kind === "check")
        log(event.check.name + ": " + event.check.state);
      if (event.kind === "terminal") {
        status(event.result.state);
        log(
          "Terminal: " +
            event.result.state +
            (event.result.error ? " — " + event.result.error : ""),
        );
        terminal =
          "Result: " +
          event.result.state +
          (event.result.error ? " — " + event.result.error : "") +
          "\nRun: " +
          event.result.runId +
          "\nRevision: " +
          event.result.revision +
          "\nChecks: " +
          JSON.stringify(event.result.checks, null, 2) +
          "\nCleanup errors: " +
          JSON.stringify(event.result.cleanupErrors);
        renderDebug();
        if (event.result.state === "failed") el("diagnostics").open = true;
        window.lastResult = event.result;
      }
    });
    el("stop").disabled = false;
    const thisRun = run;
    const result = await thisRun.start();
    if (run === thisRun && result.preview?.kind === "html")
      el("preview").srcdoc = result.preview.html;
  } catch (err) {
    status("failed");
    log(String(err));
    diagnostic({ stage: "Lab setup", error: errorDetails(err) });
    el("diagnostics").open = true;
  } finally {
    busy = false;
    el("run").disabled = false;
    el("fixture").disabled = false;
    el("stop").disabled = !run;
  }
}
el("run").onclick = execute;
el("stop").onclick = async () => {
  try {
    await stop();
    status("Cleared");
  } catch (error) {
    diagnostic({ stage: "Stop / cleanup", error: errorDetails(error) });
    el("diagnostics").open = true;
    status("Cleanup failed");
  }
};
window.addEventListener("pagehide", () => {
  void stop();
});
fetch(asset("fixtures/fixtures.json"))
  .then((r) => {
    if (!r.ok) throw Error("Fixture manifest missing");
    return r.json();
  })
  .then((list) => {
    fixtures = list;
    for (const f of fixtures) {
      const option = new Option(f.title, f.id);
      if (f.id === "vanilla") option.disabled = true;
      el("fixture").append(option);
    }
    el("fixture").value = "vue-vite";
    el("fixture").disabled = false;
    el("run").disabled = false;
    status("Ready");
  })
  .catch((e) => {
    status("Fixture manifest unavailable");
    log(String(e));
  });
