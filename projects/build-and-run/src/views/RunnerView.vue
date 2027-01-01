<script setup>
import {
  ref,
  computed,
  onMounted,
  onUnmounted,
  nextTick,
  defineAsyncComponent,
  h,
} from "vue";
import { storeToRefs } from "pinia";
import { GripVertical, FileCode2 } from "lucide-vue-next";
import WorkspaceToolbar from "../components/WorkspaceToolbar.vue";
import ConsolePane from "../components/ConsolePane.vue";
import OutputTabs from "../components/OutputTabs.vue";
import RuntimeLogs from "../components/RuntimeLogs.vue";
import { isDiagnostic, isTerminal } from "../utils/outputWorkspace.js";
import PreviewPane from "../components/PreviewPane.vue";
import WorkspaceFooter from "../components/WorkspaceFooter.vue";
import FileExplorer from "../components/FileExplorer.vue";
import { useSourceInspection } from "../composables/useSourceInspection.js";
import { useWorkspaceStore } from "../stores/workspace.js";
import { useSplitPane } from "../composables/useSplitPane.js";
import { useHubBridge } from "../composables/useHubBridge.js";
import { library } from "../services/db.js";
import { unpack, sourceZip, slugFor } from "../utils/files.js";
import { buildAndTest } from "../services/buildService.js";
import { leftMin } from "../utils/layout.js";
import { instrument, instrumentArtifact } from "../integration/preview.js";
import { selectStandaloneEngine } from "../services/engineSelection.js";
import { createNodepodEngine } from "../services/nodepod/adapter.js";
import {
  artifactHTML,
  probeFixture,
  showArtifact,
} from "../services/nodepod/artifact.js";
import { createConsoleModel } from "../services/nodepod/console-model.js";
import { formatDiagnostic } from "../services/nodepod/diagnostics.js";
import { bootNodepod, licenseUrl } from "../services/nodepod/boot.js";
const ReadOnlyCodeViewer = defineAsyncComponent({
  loader: () => import("../components/ReadOnlyCodeViewer.vue"),
  loadingComponent: () =>
    h(
      "section",
      { class: "file-placeholder", role: "status" },
      "Loading code viewer…",
    ),
  errorComponent: () =>
    h(
      "section",
      { class: "file-placeholder", role: "alert" },
      "Code viewer could not load. Reload the workspace to retry.",
    ),
  suspensible: false,
  delay: 100,
  timeout: 20000,
});

const {
  entry,
  items,
  file,
  name,
  passed,
  staged,
  busy,
  lines,
  phase,
  detail,
  failure,
  loading,
  generation,
  working,
  engine,
  nodepodFrame,
  startupVisible,
  canStop,
  activity,
} = storeToRefs(useWorkspaceStore());
const { container, ratio, dragging, layout, move, key } = useSplitPane();
const {
  files: sourceFiles,
  tree: fileTree,
  selected: selectedFile,
  loading: sourceLoading,
  error: sourceError,
  document: sourceDocument,
  inspect: inspectSource,
  clear: clearSource,
  setFiles: setSourceFiles,
} = useSourceInspection();
const toolbar = ref(),
  consolePane = ref(),
  logsPane = ref(),
  previewPane = ref();
const outputTab = ref("preview"),
  focused = ref(false);
const terminalLines = computed(() => lines.value.filter(isTerminal));
const diagnosticLines = computed(() => lines.value.filter(isDiagnostic));
let lineId = 0;
let previewTimer, start, activeRun, commandLine;
let stopped = false,
  destroyed = false;
const commandOutput = createConsoleModel(300);
const consentDialog = ref();
let consentResolver;
function askNodepodConsent() {
  return new Promise((resolve) => {
    consentResolver = resolve;
    consentDialog.value.showModal();
  });
}
function resolveConsent(approved) {
  if (!consentResolver) return;
  const resolve = consentResolver;
  consentResolver = null;
  consentDialog.value?.close();
  resolve(approved);
}
const previewHtml = computed(() =>
  entry.value ? instrument(entry.value.html) : "",
);
const { hub, addToHub } = useHubBridge({
  entry,
  passed,
  busy,
  previewFrame: () => previewPane.value?.frame,
  log,
});
onUnmounted(() => {
  destroyed = true;
  resolveConsent(false);
  clearTimeout(previewTimer);
  activeRun?.dispose().catch(() => {});
});
const slug = computed(() => {
  try {
    return slugFor(name.value);
  } catch {
    return "";
  }
});
function log(title, message = "", kind = "info", channel = "terminal") {
  const panels = [consolePane.value?.element, logsPane.value?.element];
  const follows = panels.map(
    (el) => !el || el.scrollTop + el.clientHeight >= el.scrollHeight - 36,
  );
  const stamp = ((performance.now() - start) / 1000).toFixed(2);
  lines.value.push({ id: ++lineId, title, message, kind, stamp, channel });
  if (lines.value.length > 600) lines.value.splice(0, 100);
  const line = lines.value.at(-1);
  nextTick(() => {
    [consolePane.value?.element, logsPane.value?.element].forEach((el, i) => {
      if (el && follows[i]) el.scrollTop = el.scrollHeight;
    });
  });
  return line;
}
function progress(title, message) {
  phase.value = title;
  detail.value = message;
  log(title, message, title.endsWith("passed") ? "ok" : "info");
}
function fail(e) {
  clearTimeout(previewTimer);
  failure.value = e.message || String(e);
  passed.value = false;
  loading.value = false;
  nodepodFrame.value = false;
  startupVisible.value = false;
  log(phase.value + " failed", failure.value, "error");
  const stack = [e.stack, e.cause?.stack || e.cause?.message]
    .filter(Boolean)
    .join("\nCaused by: ");
  if (stack)
    log("Failure details", stack.slice(0, 12000), "error", "diagnostic");
}
function reset() {
  clearTimeout(previewTimer);
  start = performance.now();
  lines.value = [];
  failure.value = "";
  passed.value = false;
  staged.value = false;
  loading.value = false;
  nodepodFrame.value = false;
  startupVisible.value = false;
  engine.value = "";
  canStop.value = false;
  activity.value = null;
  commandOutput.reset();
  commandLine = null;
  stopped = false;
  generation.value++;
  outputTab.value = "preview";
}
async function refresh() {
  items.value = (await library("getAll")).sort((a, b) => b.created - a.created);
}
onMounted(() => {
  start = performance.now();
  refresh().catch((e) => log("Browser storage unavailable", e.message, "warn"));
});
function select(f) {
  if (!f || working.value) return;
  reset();
  entry.value = null;
  file.value = f;
  name.value = f.name.replace(/\.zip$/i, "").replace(/[-_]/g, " ");
  log("Selected ZIP", f.name);
  inspectSource(f);
}
function preview() {
  loading.value = true;
  progress("Launch preview", "Opening the application in an isolated frame");
  previewTimer = setTimeout(
    () => fail(Error("The preview did not load within 20 seconds.")),
    20000,
  );
}
function reloadPreview() {
  const frame = previewPane.value?.frame;
  if (!entry.value || working.value || failure.value || !frame) return;
  loading.value = true;
  progress(
    "Reload preview",
    "Opening the existing build without running commands",
  );
  previewTimer = setTimeout(
    () => fail(Error("The preview did not reload within 20 seconds.")),
    20000,
  );
  try {
    if (entry.value.engine === "nodepod")
      showArtifact(frame, instrumentArtifact(entry.value.html));
    else frame.srcdoc = previewHtml.value;
  } catch (error) {
    fail(error);
  }
}
function loaded() {
  if (!loading.value) return;
  clearTimeout(previewTimer);
  loading.value = false;
  log("Preview ready", entry.value.name, "ok");
}
async function restore(id) {
  if (working.value) return;
  reset();
  file.value = null;
  entry.value = items.value.find((p) => p.id === id) || null;
  name.value = entry.value?.name || "";
  if (entry.value) inspectSource(entry.value.source);
  else clearSource();
  if (entry.value) {
    log(
      "Saved copy",
      "Rebuild and test before adding this project to the Hub.",
    );
    if (entry.value.engine === "nodepod") {
      engine.value = "nodepod";
      nodepodFrame.value = true;
      preview();
      await nextTick();
      try {
        showArtifact(
          previewPane.value.frame,
          instrumentArtifact(entry.value.html),
        );
      } catch (error) {
        fail(error);
      }
    } else preview();
  }
}
const paint = () =>
  new Promise((resolve) => requestAnimationFrame(() => setTimeout(resolve, 0)));
function nodepodProgress(title, message) {
  if (destroyed || stopped) return;
  if (title === "stdout" || title === "stderr") {
    commandOutput.write(title, message);
    const snapshot = commandOutput.snapshot();
    const el = consolePane.value?.element;
    const follow =
      !el || el.scrollTop + el.clientHeight >= el.scrollHeight - 36;
    if (commandLine) commandLine.message = snapshot.text;
    if (follow)
      nextTick(() => {
        if (el) el.scrollTop = el.scrollHeight;
      });
    activity.value = snapshot.activity;
    return;
  }
  if (title === "Command") {
    commandOutput.reset();
    activity.value = null;
    phase.value = title;
    detail.value = message;
    commandLine = log("$ " + message);
    return;
  }
  if (title === "Exit") {
    commandOutput.message("");
    if (commandLine) commandLine.message = commandOutput.snapshot().text;
    commandLine = null;
    activity.value = null;
  }
  progress(title, message);
}
function recordEvent(event) {
  if (destroyed || stopped) return;
  if (event.kind === "terminal") {
    log("Execution result", event.result.state + " · " + event.result.revision);
    for (const error of event.result.cleanupErrors)
      log("Cleanup warning", error, "warn");
  }
  if (event.kind === "check") {
    const { name, state, diagnostic } = event.check;
    log(
      name + ": " + state,
      diagnostic,
      state === "failed" ? "error" : state === "passed" ? "ok" : "info",
    );
  }
}
async function probeVisible(html, signal) {
  startupVisible.value = true;
  progress(
    "Test startup",
    "Checking the actual preview; keep this tab active.",
  );
  await nextTick();
  const frame = previewPane.value?.frame;
  if (!frame) throw Error("Preview frame is unavailable");
  await probeFixture(instrumentArtifact(html), signal, {
    requireMarker: false,
    frame,
    onProgress(message) {
      if (destroyed || stopped) return;
      detail.value = message;
      log("Startup checkpoint", message, "info", "diagnostic");
    },
  });
}
function stop() {
  stopped = true;
  canStop.value = false;
  activeRun?.stop().catch((e) => log("Stop failed", e.message, "error"));
}
async function run() {
  if (working.value) return;
  const input = entry.value?.source || file.value;
  reset();
  busy.value = true;
  try {
    progress("Read ZIP", input?.name || name.value);
    await paint();
    if (
      !input ||
      input.size > 52428800 ||
      (!entry.value && !/\.zip$/i.test(input.name))
    )
      throw Error("Choose a ZIP up to 50 MB.");
    const bytes = new Uint8Array(await input.arrayBuffer());
    progress("Extract files", "Checking paths and archive limits");
    await paint();
    const files = unpack(bytes);
    // Inspection is independent of execution; use the fresh normalized map
    // if the asynchronous read has not completed yet.
    if (!sourceFiles.value) {
      try {
        setSourceFiles(files);
      } catch (e) {
        sourceError.value = e.message || String(e);
      }
    }
    log("Archive ready", Object.keys(files).length + " files", "ok");
    engine.value = selectStandaloneEngine(files, bytes.length);
    let adapter;
    if (engine.value === "nodepod") {
      // Never infer permission from engine selection or from a saved project.
      if (!isSecureContext || typeof Worker !== "function")
        throw Error(
          "Nodepod requires a secure browser context with Web Workers.",
        );
      unpack(bytes, { strictRoot: true });
      if (!(await askNodepodConsent()) || destroyed)
        throw Error("Nodepod execution was not authorized.");
      nodepodFrame.value = true;
      await nextTick();
      adapter = createNodepodEngine({
        boot: bootNodepod,
        artifact: artifactHTML,
        probe: probeVisible,
        onDiagnostic(record) {
          if (destroyed || stopped) return;
          if (record.error)
            log("Diagnostic", formatDiagnostic(record), "error", "diagnostic");
        },
      });
      log("Execution engine", "Nodepod 1.11.2 · reduced mode · preview only");
    } else log("Execution engine", "Lightweight browser compiler");
    const { html, staged: pending } = await buildAndTest(
      files,
      undefined,
      undefined,
      adapter ? nodepodProgress : progress,
      {
        adapter,
        onEvent: recordEvent,
        onRun(run) {
          activeRun = run;
          canStop.value = !!adapter;
          log("Run", run.runId + " · " + run.plan.engine);
          if (destroyed || stopped) run.stop().catch(() => {});
        },
      },
    );
    canStop.value = false;
    if (destroyed || stopped) throw Error("Run cancelled");
    // The Nodepod probe owns the visible iframe. Do not invoke preview() and
    // initialize the app a second time after the verification succeeds.
    staged.value = pending;
    progress("Save build", "Preparing the browser copy");
    await paint();
    entry.value = {
      id: entry.value?.id || crypto.randomUUID(),
      created: Date.now(),
      name: name.value.trim(),
      html,
      engine: engine.value,
      source: sourceZip(files),
    };
    passed.value = true;
    try {
      await library("put", entry.value);
      await refresh();
      log("Saved", "IndexedDB", "ok");
    } catch (e) {
      log("Could not save browser copy", e.message, "warn");
    }
    if (adapter) {
      log(
        "Preview ready",
        "Nodepod checks passed; same sandbox retained.",
        "ok",
      );
    } else preview();
  } catch (e) {
    if (!destroyed) fail(stopped ? Error("Run cancelled") : e);
  } finally {
    activeRun = null;
    canStop.value = false;
    activity.value = null;
    startupVisible.value = false;
    busy.value = false;
  }
}
function download(blob, suffix) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = (slug.value || "project") + suffix + ".zip";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}
async function remove() {
  if (!confirm("Delete this browser copy?")) return;
  try {
    await library("delete", entry.value.id);
    restore("");
    await refresh();
  } catch (e) {
    log("Delete failed", e.message, "error");
  }
}
</script>
<template>
  <main
    :class="{ 'preview-focus': focused }"
    @dragover.prevent
    @drop.prevent="!focused && select($event.dataTransfer.files[0])"
  >
    <dialog
      ref="consentDialog"
      class="nodepod-consent"
      @cancel.prevent="resolveConsent(false)"
      aria-labelledby="nodepod-consent-title"
    >
      <h2 id="nodepod-consent-title">Run with Nodepod?</h2>
      <p>
        This ZIP declares an npm build script. Nodepod downloads dependencies
        and executes the project's build and test scripts in a browser worker.
      </p>
      <p>
        Run only trusted source without secrets, for personal/noncommercial
        preview. This is not a security boundary for untrusted code and cannot
        authorize Hub admission.
      </p>
      <p>
        <a :href="licenseUrl" target="_blank" rel="noopener"
          >Nodepod license (MIT with Commons Clause)</a
        >
      </p>
      <div class="consent-actions">
        <button autofocus @click="resolveConsent(false)">Cancel</button>
        <button class="primary" @click="resolveConsent(true)">
          Trust and run
        </button>
      </div>
    </dialog>
    <WorkspaceToolbar
      ref="toolbar"
      :inert="focused"
      @restore="restore"
      @select="select"
      @run="run"
      @stop="stop"
    />
    <a
      v-if="engine === 'nodepod'"
      :href="licenseUrl"
      :inert="focused"
      class="license-link"
      target="_blank"
      rel="noopener"
      >Nodepod license (MIT with Commons Clause) · Noncommercial preview</a
    >
    <div
      ref="container"
      class="panes"
      :class="{
        dragging,
        stacked: !layout,
      }"
      :style="
        layout
          ? { gridTemplateColumns: layout.left + 'px 14px minmax(360px,1fr)' }
          : {}
      "
    >
      <div class="source-workbench" :inert="focused">
        <div class="source-panes">
          <FileExplorer
            :tree="fileTree"
            :selected="selectedFile"
            :loading="sourceLoading"
            :error="sourceError"
            @select="selectedFile = $event"
          />
          <ReadOnlyCodeViewer
            v-if="sourceDocument"
            :document="sourceDocument"
          />
          <section v-else class="file-placeholder" aria-label="File viewer">
            <FileCode2 /><strong>No file selected</strong
            ><span>Choose a file from the explorer.</span>
          </section>
        </div>
      </div>
      <div
        v-if="layout"
        class="divider"
        role="separator"
        aria-label="Resize source and output"
        :inert="focused"
        tabindex="0"
        aria-orientation="vertical"
        :aria-valuenow="layout.left"
        :aria-valuemin="leftMin"
        :aria-valuemax="layout.max"
        @keydown="key"
        @dblclick="ratio = 0.45"
        @pointerdown.prevent="
          dragging = true;
          $event.currentTarget.setPointerCapture($event.pointerId);
        "
        @pointermove="move"
        @lostpointercapture="dragging = false"
        @pointerup="dragging = false"
        @pointercancel="dragging = false"
      >
        <GripVertical />
      </div>
      <div class="output-workbench">
        <OutputTabs
          v-model="outputTab"
          :working="working"
          :diagnostic-count="diagnosticLines.length"
          :inert="focused"
        />
        <div class="output-panels">
          <div
            id="output-preview"
            class="output-panel"
            role="tabpanel"
            aria-labelledby="output-tab-preview"
            :class="{ 'output-inactive': outputTab !== 'preview' }"
            :inert="outputTab !== 'preview'"
            :aria-hidden="outputTab !== 'preview'"
          >
            <PreviewPane
              ref="previewPane"
              v-model:focused="focused"
              :preview-html="previewHtml"
              @loaded="loaded"
              @reload="reloadPreview"
              @retry="run"
              @browse="toolbar?.choose()"
              @logs="outputTab = 'logs'"
            />
          </div>
          <div
            id="output-terminal"
            class="output-panel"
            role="tabpanel"
            aria-labelledby="output-tab-terminal"
            :class="{ 'output-inactive': outputTab !== 'terminal' }"
            :inert="focused || outputTab !== 'terminal'"
            :aria-hidden="focused || outputTab !== 'terminal'"
          >
            <ConsolePane ref="consolePane" :lines="terminalLines" />
          </div>
          <div
            id="output-logs"
            class="output-panel"
            role="tabpanel"
            aria-labelledby="output-tab-logs"
            :class="{ 'output-inactive': outputTab !== 'logs' }"
            :inert="focused || outputTab !== 'logs'"
            :aria-hidden="focused || outputTab !== 'logs'"
          >
            <RuntimeLogs ref="logsPane" :lines="diagnosticLines" />
          </div>
        </div>
      </div>
    </div>
    <WorkspaceFooter
      :inert="focused"
      :connected="!!hub"
      @add="addToHub"
      @download="download"
      @remove="remove"
    />
  </main>
</template>
