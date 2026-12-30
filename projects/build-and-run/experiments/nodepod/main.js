import { unzipSync } from "fflate";
import {
  createExecutionRun,
  createRunInput,
} from "../../src/services/runtimeContract.js";
import { createNodepodEngine } from "./adapter.js";
import { artifactHTML, probeFixture } from "./artifact.js";
const el = (id) => document.getElementById(id);
let run,
  busy = false,
  lines = [],
  fixtures = [];
const log = (line) => {
  lines.push(line);
  lines = lines.slice(-300);
  el("log").textContent = lines.join("\n");
  el("log").scrollTop = el("log").scrollHeight;
};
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
    lines = [];
    el("log").textContent = "";
    status("Preparing");
    const f = fixtures.find((f) => f.id === el("fixture").value);
    if (!f || f.id === "vanilla")
      throw Error("Plain HTML uses the existing lightweight engine, not npm.");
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
      artifact: artifactHTML,
      probe: probeFixture,
    });
    run = createExecutionRun(input, engine, (event) => {
      if (event.kind === "progress") {
        status(event.title);
        log(event.title + ": " + event.message);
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
  } finally {
    busy = false;
    el("run").disabled = false;
    el("fixture").disabled = false;
    el("stop").disabled = !run;
  }
}
el("run").onclick = execute;
el("stop").onclick = async () => {
  await stop();
  status("Cleared");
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
