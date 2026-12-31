import { readProjectZip, uploadLimit } from "./upload.js";
import { unzipSync } from "fflate";
import {
  createExecutionRun,
  createRunInput,
} from "../../src/services/runtimeContract.js";
import { createNodepodEngine } from "./adapter.js";
import {
  artifactHTML,
  probeFixture,
  showArtifact,
  virtualAddress,
  withPreviewRoute,
} from "./artifact.js";
import {
  createManualWorkspace,
  parseCommand,
  sourceTree,
  liveTree,
  readWorkspaceFile,
  npmSuggestions,
} from "./workspace.js";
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
let manual,
  selected,
  files,
  manualBusy = false,
  manualBuild = false,
  history = [],
  historyIndex = 0,
  loadId = 0;
const model = createConsoleModel();
let previewHTML = null,
  previewToken = null,
  previewHash = "",
  startupAbort = null;
const tabs = ["preview", "terminal", "logs"];
function selectPanel(name) {
  if (startupAbort && name !== "workspace") return;
  document.querySelector("main").dataset.panel = name;
  for (const btn of document.querySelectorAll("[data-panel-select]"))
    btn.setAttribute("aria-pressed", String(btn.dataset.panelSelect === name));
}
for (const btn of document.querySelectorAll("[data-panel-select]"))
  btn.onclick = () => selectPanel(btn.dataset.panelSelect);
function notice(level, message) {
  el("notice").hidden = false;
  el("notice").dataset.level = level;
  el("notice-label").textContent = level === "error" ? "Error" : "Warning";
  el("notice-text").textContent = message;
  el("notice-text").title = message;
}
function clearNotice() {
  el("notice").hidden = true;
}
el("dismiss-notice").onclick = clearNotice;
el("notice-logs").onclick = () => selectTab("logs", true);
const sourceWarning = () => {
  if (isUpload() && files?.["package.json"] && !files?.["package-lock.json"])
    notice(
      "warning",
      "No package-lock.json — npm install resolves version ranges; builds may vary.",
    );
};
function selectTab(name, focus = false) {
  if (startupAbort && name !== "preview") return;
  selectPanel("workspace");
  for (const tab of tabs) {
    el("tab-" + tab).setAttribute("aria-selected", String(tab === name));
    el("tab-" + tab).tabIndex = tab === name ? 0 : -1;
    el(tab + "-panel").hidden = tab !== name;
  }
  if (focus) el("tab-" + name).focus();
  if (name === "logs" && (environment || records.length))
    el("diagnostics").open = true;
}
for (const tab of tabs) {
  el("tab-" + tab).onclick = () => selectTab(tab);
  el("tab-" + tab).onkeydown = (e) => {
    if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(e.key)) return;
    e.preventDefault();
    const next =
      e.key === "Home"
        ? 0
        : e.key === "End"
          ? 2
          : (tabs.indexOf(tab) + (e.key === "ArrowRight" ? 1 : 2)) % 3;
    selectTab(tabs[next], true);
  };
}
function displayPreview(html = null, hash = "") {
  previewHTML = html;
  previewToken = html === null ? null : crypto.randomUUID();
  previewHash = hash;
  el("preview-address").value = virtualAddress(selected?.id, hash);
  showArtifact(
    el("preview"),
    html === null ? null : withPreviewRoute(html, previewToken),
    hash,
  );
  el("reload-preview").disabled = html === null;
}
el("reload-preview").onclick = () => {
  if (previewHTML !== null) displayPreview(previewHTML, previewHash);
};
window.addEventListener("message", (e) => {
  if (
    e.source === el("preview").contentWindow &&
    e.origin === "null" &&
    previewToken &&
    e.data?.token === previewToken &&
    e.data.type === "nodepod-preview-route"
  ) {
    previewHash =
      typeof e.data.hash === "string" && e.data.hash.startsWith("#")
        ? e.data.hash.slice(0, 2048)
        : "";
    el("preview-address").value = virtualAddress(selected?.id, previewHash);
  }
});
const isUpload = () => selected?.uploaded === true;
async function startupProbe(html, signal) {
  const controller = new AbortController();
  startupAbort = controller;
  const combined = AbortSignal.any([signal, controller.signal]);
  previewHTML = null;
  previewToken = crypto.randomUUID();
  previewHash = "";
  el("preview-address").value = virtualAddress(selected?.id);
  el("reload-preview").disabled = true;
  selectTab("preview");
  status("Checking application startup");
  el("preview-note").textContent =
    "Starting application in this preview. Keep this tab visible; uploaded projects have up to 60 seconds to render.";
  controls();
  try {
    await probeFixture(withPreviewRoute(html, previewToken), combined, {
      requireMarker: !isUpload(),
      frame: el("preview"),
      onProgress: (message) => {
        el("preview-note").textContent = "Startup: " + message;
        // Retain milestones and only the latest heartbeat, so a full 60s
        // wait cannot evict the earlier build/install command diagnostics.
        const heartbeat = message.startsWith("progress");
        if (heartbeat)
          records = records.filter(
            (record) => record.stage !== "Startup heartbeat",
          );
        diagnostic({
          stage: heartbeat ? "Startup heartbeat" : "Startup progress",
          stdout: message,
        });
      },
    });
    combined.throwIfAborted();
    // The frame that passed readiness is already the real preview. Do not
    // initialize heavy WebGL apps twice or reset their temporary storage.
    previewHTML = html;
    el("reload-preview").disabled = false;
  } catch (error) {
    displayPreview();
    throw error;
  } finally {
    if (startupAbort === controller) startupAbort = null;
    controls();
  }
}

let fileViewToken = 0;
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
  const hasLogs = Boolean(
    environment || records.length || browserErrors.length,
  );
  el("diagnostics").hidden = !hasLogs;
  el("no-logs").hidden = hasLogs;
  el("debug-count").textContent = records.length + " stage/command records";
}
function diagnostic(record) {
  records.push(record);
  if (records.length > 20) records.shift();
  renderDebug();
}
function browserError(error) {
  if (!busy && !manualBusy) return;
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
const status = (s) => {
  el("status").textContent = s;
  el("status").title = s;
  document.querySelector(".statusbar").dataset.state =
    /failed|rejected|unavailable/i.test(s)
      ? "error"
      : /passed|completed|ready|reset|cleared/i.test(s)
        ? "success"
        : /stopped|cancelled|confirm|warning|static source/i.test(s)
          ? "warning"
          : busy || manualBusy
            ? "working"
            : "idle";
};
function showError(message, stage) {
  notice("error", message);
  diagnostic({ stage, error: errorDetails(Error(message)) });
}
const asset = (name) => new URL(name, document.baseURI);
el("capabilities").textContent =
  "Secure context: " +
  isSecureContext +
  " · cross-origin isolated: " +
  crossOriginIsolated +
  " · shared memory: " +
  (typeof SharedArrayBuffer === "function");
async function boot(options) {
  const { Nodepod, createBrowserHost, setRuntimeHost } =
    await import("@r1ck404/nodepod");
  // Explicitly install the browser host. Rollup can otherwise tree-shake the
  // provider's lazy registration when the shared boot helper is bundled.
  setRuntimeHost(createBrowserHost());
  return Nodepod.boot({
    ...options,
    workerUrl: asset("nodepod-worker.js").href,
  });
}
function resetLogs() {
  clearNotice();
  model.reset();
  records = [];
  browserErrors = [];
  terminal = "";
  environment =
    "Nodepod 1.11.2 · reduced mode\n" +
    el("capabilities").textContent +
    "\nBrowser: " +
    navigator.userAgent +
    "\nFixture: " +
    selected?.title;
  el("diagnostics").open = false;
  el("copy-status").textContent = "";
  renderDebug();
  scheduleRender();
  sourceWarning();
  if (isUpload() && !files?.["package-lock.json"])
    diagnostic({
      stage: "Dependency warning",
      stdout:
        "No source package-lock.json. npm install resolves dependency ranges; source is unchanged.",
    });
}
function closeFile() {
  fileViewToken++;
  el("file-panel").hidden = true;
  el("file-empty").hidden = false;
  el("file-content").textContent = "";
  el("file-path").textContent = "";
  for (const btn of document.querySelectorAll("[data-file]"))
    btn.removeAttribute("aria-current");
}
async function viewFile(path, live, button) {
  const token = ++fileViewToken;
  const fs = live ? manual?.fs : null;
  el("file-panel").hidden = false;
  el("file-empty").hidden = true;
  el("file-path").textContent = path;
  el("file-info").textContent = live
    ? "Runtime workspace — read only"
    : "Source ZIP — read only";
  el("file-content").textContent = "Loading file…";
  for (const btn of document.querySelectorAll("[data-file]"))
    btn.removeAttribute("aria-current");
  button.setAttribute("aria-current", "true");
  selectPanel("viewer");
  try {
    if (live && !fs) throw Error("Runtime workspace no longer available");
    const { text, bytes } = await readWorkspaceFile(path, files, fs);
    if (token !== fileViewToken) return;
    el("file-info").textContent =
      (live ? "Runtime workspace" : "Source ZIP") +
      " · " +
      bytes.toLocaleString() +
      " bytes · read only";
    el("file-content").textContent = text || "(Empty file)";
  } catch (error) {
    if (token === fileViewToken)
      el("file-content").textContent = error.message || String(error);
  }
}
el("close-file").onclick = () => {
  closeFile();
  selectPanel("files");
};
function renderSuggestions() {
  const host = el("quick-commands");
  host.replaceChildren();
  let suggestions = [];
  try {
    suggestions = npmSuggestions(manual?.commandFiles || files);
  } catch (error) {
    log("Package metadata: " + error.message);
  }
  for (const { command, description } of suggestions) {
    const button = document.createElement("button");
    button.type = "button";
    button.dataset.command = command;
    button.textContent = command;
    button.title = description;
    button.onclick = () => {
      el("command").value = command;
      void executeManual(command);
    };
    host.append(button);
  }
  host.hidden = !suggestions.length;
  el("test-mode-note").hidden = !suggestions.some(
    (s) => s.command === "npm run test:node",
  );
}
function showTree(tree, live = false) {
  closeFile();
  const host = el("files");
  host.replaceChildren();
  function renderNode(node, root = false) {
    if (!node.directory) {
      const leaf = document.createElement("button");
      leaf.type = "button";
      leaf.className = "file-button";
      leaf.dataset.file = node.path;
      leaf.title = node.path;
      leaf.textContent = node.name;
      leaf.onclick = () => void viewFile(node.path, live, leaf);
      return leaf;
    }
    const folder = document.createElement("details");
    folder.open = root || node.path === "src";
    const summary = document.createElement("summary");
    summary.textContent = node.name + (node.limited ? " (not expanded)" : "");
    folder.append(summary);
    const list = document.createElement("ul");
    const sorted = [...node.children].sort(
      (a, b) =>
        Number(b.directory) - Number(a.directory) ||
        a.name.localeCompare(b.name),
    );
    for (const child of sorted) {
      const li = document.createElement("li");
      li.append(renderNode(child));
      list.append(li);
    }
    folder.append(list);
    return folder;
  }
  host.append(
    renderNode({ ...tree, name: selected?.title || tree.name }, true),
  );
  el("tree-status").textContent = live
    ? "Runtime workspace (node_modules not expanded)" +
      (tree.truncated ? " · listing limited" : "")
    : "Source ZIP · " + Object.keys(files || {}).length + " files";
}
function controls() {
  const locked = busy || manualBusy;
  const npm = Boolean(
    files?.["package.json"] && (!isUpload() || el("trust").checked),
  );
  el("upload").disabled = locked;
  document
    .querySelector(".upload-label")
    .setAttribute("aria-disabled", String(locked));
  el("trust").disabled = locked;
  el("run").disabled = locked || !npm;
  el("fixture").disabled = locked || !fixtures.length;
  el("stop").disabled = startupAbort ? false : manualBusy ? !manual : !run;
  for (const tab of tabs)
    el("tab-" + tab).disabled = Boolean(startupAbort && tab !== "preview");
  for (const button of document.querySelectorAll("[data-panel-select]"))
    button.disabled = Boolean(
      startupAbort && button.dataset.panelSelect !== "workspace",
    );
  el("reset").disabled = locked || (!manual && !run);
  el("send-command").disabled = locked || !npm;
  el("command").disabled = locked || !npm;
  el("command").placeholder = (manual?.commandFiles || files)?.[
    "package-lock.json"
  ]
    ? "npm ci"
    : "npm install";
  el("preview-build").disabled = locked || !manual?.fs || !manualBuild || !npm;
  for (const button of document.querySelectorAll("[data-command]"))
    button.disabled = locked || !npm;
}
async function stop() {
  startupAbort?.abort(new DOMException("Startup cancelled", "AbortError"));
  closeFile();
  const old = run;
  run = null;
  const previous = manual;
  manual = null;
  manualBuild = false;
  displayPreview();
  await old?.dispose();
  await previous?.dispose();
}
async function loadFixture() {
  const id = ++loadId;
  busy = true;
  files = null;
  renderSuggestions();
  closeFile();
  selected = fixtures.find((f) => f.id === el("fixture").value);
  el("fixture").querySelector("option[data-upload]")?.remove();
  el("trust-label").hidden = true;
  el("trust").checked = false;
  el("upload").value = "";
  controls();
  clearNotice();
  status("Loading source");
  el("files").replaceChildren();
  el("tree-status").textContent = "Loading source ZIP";
  try {
    await stop();
    const response = await fetch(
      asset("fixtures/" + encodeURIComponent(selected.filename)),
    );
    if (!response.ok) throw Error("Fixture download failed");
    const source = unzipSync(new Uint8Array(await response.arrayBuffer()));
    if (id !== loadId) return;
    files = source;
    history = [];
    historyIndex = 0;
    resetLogs();
    showTree(sourceTree(files));
    renderSuggestions();
    status(
      files["package.json"]
        ? "Ready"
        : "Static source — use lightweight engine",
    );
  } catch (error) {
    status("Source unavailable");
    showError(error.message, "Source loading");
    log(String(error));
  } finally {
    if (id === loadId) {
      busy = false;
      controls();
    }
  }
}
function manualEvent(channel, message) {
  if (channel === "stdout" || channel === "stderr") {
    model.write(channel, message);
    scheduleRender();
  } else {
    status(channel === "Command" ? message : channel);
    if (channel === "Warning") notice("warning", message);
    log(channel + ": " + message);
  }
}
async function executeManual(text) {
  if (busy || manualBusy || !files || (isUpload() && !el("trust").checked))
    return;
  selectTab("terminal");
  let command;
  try {
    command = parseCommand(text, manual?.commandFiles || files);
  } catch (error) {
    log(String(error));
    status("Command rejected");
    showError(error.message, "Command validation");
    return;
  }
  manualBusy = true;
  controls();
  let stopped = false;
  try {
    if (!manual) {
      await stop();
      resetLogs();
      manual = createManualWorkspace({
        files,
        boot,
        onEvent: manualEvent,
        onDiagnostic: diagnostic,
      });
      controls();
    }
    history.push(text);
    if (history.length > 50) history.shift();
    historyIndex = history.length;
    el("command").value = "";
    // Invalidate build proof on install, build or dev; clear visible preview each command.
    if (
      (command.cmd === "npm" && ["ci", "install"].includes(command.args[0])) ||
      command.args.includes("build") ||
      command.dev
    )
      manualBuild = false;
    displayPreview();
    if (command.dev)
      el("preview-note").textContent =
        "Dev command runs in Nodepod, but reduced mode cannot navigate its HTTP server. Stop the command, then build and preview the static artifact.";
    await manual.run(text);
    if (command.args.includes("build")) manualBuild = true;
    status("Command completed");
  } catch (error) {
    stopped = /Command stopped|Workspace reset/.test(error.message);
    status(stopped ? "Command stopped" : "Command failed");
    log(String(error));
    if (!stopped) {
      notice("error", error.message);
      el("diagnostics").open = true;
    }
  } finally {
    if (manual?.fs) {
      try {
        showTree(await liveTree(manual.fs), true);
      } catch (error) {
        el("tree-status").textContent =
          "Runtime listing unavailable: " + error.message;
      }
    } else {
      manualBuild = false;
      showTree(sourceTree(files));
    }
    manualBusy = false;
    renderSuggestions();
    controls();
    if (!el("terminal-panel").hidden) el("command").focus();
  }
}
el("command-form").onsubmit = (e) => {
  e.preventDefault();
  void executeManual(el("command").value);
};
el("command").onkeydown = (e) => {
  if (e.key === "ArrowUp" || e.key === "ArrowDown") {
    e.preventDefault();
    historyIndex = Math.max(
      0,
      Math.min(history.length, historyIndex + (e.key === "ArrowUp" ? -1 : 1)),
    );
    el("command").value = history[historyIndex] || "";
  }
};
el("preview-build").onclick = async () => {
  if (
    !manual?.fs ||
    !manualBuild ||
    busy ||
    manualBusy ||
    (isUpload() && !el("trust").checked)
  )
    return;
  busy = true;
  closeFile();
  controls();
  try {
    const html = await artifactHTML(manual.fs);
    await startupProbe(html, new AbortController().signal);
    selectTab("preview");
    el("preview-note").textContent =
      "Built artifact rendered. Preview localStorage is temporary and resets on reload; manual preview is not a full test/admission result.";
    status("Manual preview ready");
  } catch (error) {
    if (error.name === "AbortError") return;
    status("Preview failed");
    notice("error", error.message);
    log(String(error));
    diagnostic({ stage: "Manual preview", error: errorDetails(error) });
    el("diagnostics").open = true;
    selectTab("logs");
  } finally {
    busy = false;
    controls();
  }
};
async function execute() {
  if (busy || manualBusy || !files || (isUpload() && !el("trust").checked))
    return;
  selectTab("terminal");
  busy = true;
  controls();
  el("stop").disabled = true;
  try {
    await stop();
    resetLogs();
    showTree(sourceTree(files));
    status("Preparing automatic build");
    el("preview-note").textContent =
      "Automatic production build, test and static artifact preview. Preview localStorage is temporary and resets on reload.";
    const input = await createRunInput(files);
    const engine = createNodepodEngine({
      boot,
      onDiagnostic: diagnostic,
      artifact: artifactHTML,
      probe: startupProbe,
    });
    run = createExecutionRun(input, engine, (event) => {
      if (event.kind === "progress") {
        if (event.title === "stdout" || event.title === "stderr") {
          model.write(event.title, event.message);
          scheduleRender();
        } else {
          status(event.title === "Command" ? event.message : event.title);
          if (event.title === "Warning") notice("warning", event.message);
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
        if (event.result.state === "failed") {
          notice(
            "error",
            event.result.error ||
              "Build or startup failed. See logs for details.",
          );
          el("diagnostics").open = true;
        }
        window.lastResult = event.result;
      }
    });
    el("stop").disabled = false;
    const thisRun = run;
    const result = await thisRun.start();
    if (run === thisRun && result.preview?.kind === "html") {
      selectTab("preview");
      if (isUpload())
        el("preview-note").textContent =
          "Uploaded artifact rendered; startup smoke check only, not fixture readiness or Hub admission. Storage resets on reload.";
    } else if (result.state === "failed") {
      displayPreview();
      selectTab("logs");
    }
  } catch (err) {
    status("failed");
    notice("error", err.message);
    log(String(err));
    diagnostic({ stage: "Lab setup", error: errorDetails(err) });
    el("diagnostics").open = true;
    selectTab("logs");
  } finally {
    busy = false;
    controls();
  }
}
el("run").onclick = execute;
el("stop").onclick = async () => {
  try {
    if (manualBusy && manual) {
      await manual.stop();
      return;
    }
    await stop();
    status("Cleared");
    controls();
  } catch (error) {
    diagnostic({ stage: "Stop / cleanup", error: errorDetails(error) });
    el("diagnostics").open = true;
    status("Cleanup failed");
    notice("error", error.message);
  }
};
el("reset").onclick = async () => {
  busy = true;
  controls();
  try {
    await stop();
    resetLogs();
    if (files) showTree(sourceTree(files));
    status("Workspace reset");
  } catch (error) {
    diagnostic({ stage: "Reset", error: errorDetails(error) });
    status("Reset failed");
    notice("error", error.message);
  } finally {
    busy = false;
    controls();
  }
};
el("fixture").onchange = loadFixture;
el("trust").onchange = controls;
el("upload").onchange = async () => {
  const file = el("upload").files?.[0];
  if (!file || busy || manualBusy) return;
  busy = true;
  controls();
  try {
    if (file.size > uploadLimit) throw Error("ZIP exceeds 20 MiB");
    const project = readProjectZip(new Uint8Array(await file.arrayBuffer()));
    const tree = sourceTree(project.files);
    await stop();
    selected = {
      id:
        project.title
          .toLowerCase()
          .replace(/[^a-z0-9-]+/g, "-")
          .replace(/^-|-$/g, "") || "upload",
      title: project.title,
      uploaded: true,
    };
    files = project.files;
    const oldUpload = el("fixture").querySelector("option[data-upload]");
    oldUpload?.remove();
    const option = new Option("ZIP: " + selected.title, "__uploaded");
    option.dataset.upload = "true";
    el("fixture").append(option);
    el("fixture").value = "__uploaded";
    el("trust").checked = false;
    el("trust-label").hidden = false;
    history = [];
    historyIndex = 0;
    displayPreview();
    selectTab("preview");
    resetLogs();
    showTree(tree);
    renderSuggestions();
    status("ZIP loaded — confirm trusted code to run");
    el("preview-note").textContent =
      "Trusted upload only. Nodepod executes build scripts in its worker; this is not an untrusted-code security boundary. Expect single-entry Vite dist output.";
  } catch (error) {
    status("ZIP rejected");
    showError(error.message, "ZIP validation");
    log(String(error));
  } finally {
    el("upload").value = "";
    busy = false;
    controls();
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

      el("fixture").append(option);
    }
    el("fixture").value = "vue-vite";
    return loadFixture();
  })
  .catch((e) => {
    status("Fixture manifest unavailable");
    showError(e.message, "Fixture manifest");
    log(String(e));
  });
