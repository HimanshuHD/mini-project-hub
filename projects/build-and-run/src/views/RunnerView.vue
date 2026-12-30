<script setup>
import { ref, computed, onMounted, onUnmounted, nextTick } from "vue";
import { storeToRefs } from "pinia";
import { GripVertical } from "lucide-vue-next";
import WorkspaceToolbar from "../components/WorkspaceToolbar.vue";
import ConsolePane from "../components/ConsolePane.vue";
import PreviewPane from "../components/PreviewPane.vue";
import WorkspaceFooter from "../components/WorkspaceFooter.vue";
import { useWorkspaceStore } from "../stores/workspace.js";
import { useSplitPane } from "../composables/useSplitPane.js";
import { useHubBridge } from "../composables/useHubBridge.js";
import { library } from "../services/db.js";
import { unpack, sourceZip, slugFor } from "../utils/files.js";
import { buildAndTest } from "../services/buildService.js";
import { leftMin } from "../utils/layout.js";
import { instrument } from "../integration/preview.js";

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
} = storeToRefs(useWorkspaceStore());
const { container, ratio, dragging, layout, move, key } = useSplitPane();
const toolbar = ref(),
  consolePane = ref(),
  previewPane = ref();
let previewTimer, start;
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
onUnmounted(() => clearTimeout(previewTimer));
const slug = computed(() => {
  try {
    return slugFor(name.value);
  } catch {
    return "";
  }
});
function log(title, message = "", kind = "info") {
  const el = consolePane.value?.element;
  const follow = !el || el.scrollTop + el.clientHeight >= el.scrollHeight - 36;
  const stamp = ((performance.now() - start) / 1000).toFixed(2);
  lines.value.push({ title, message, kind, stamp });
  if (lines.value.length > 600) lines.value.splice(0, 100);
  if (follow)
    nextTick(() => {
      const el = consolePane.value?.element;
      if (el) el.scrollTop = el.scrollHeight;
    });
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
  log(phase.value + " failed", failure.value, "error");
}
function reset() {
  clearTimeout(previewTimer);
  start = performance.now();
  lines.value = [];
  failure.value = "";
  passed.value = false;
  staged.value = false;
  loading.value = false;
  generation.value++;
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
}
function preview() {
  loading.value = true;
  progress("Launch preview", "Opening the application in an isolated frame");
  previewTimer = setTimeout(
    () => fail(Error("The preview did not load within 20 seconds.")),
    20000,
  );
}
function loaded() {
  if (!loading.value) return;
  clearTimeout(previewTimer);
  loading.value = false;
  log("Preview ready", entry.value.name, "ok");
}
function restore(id) {
  if (working.value) return;
  reset();
  file.value = null;
  entry.value = items.value.find((p) => p.id === id) || null;
  name.value = entry.value?.name || "";
  if (entry.value) {
    log(
      "Saved copy",
      "Rebuild and test before adding this project to the Hub.",
    );
    preview();
  }
}
const paint = () =>
  new Promise((resolve) => requestAnimationFrame(() => setTimeout(resolve, 0)));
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
    log("Archive ready", Object.keys(files).length + " files", "ok");
    const { html, staged: pending } = await buildAndTest(
      files,
      undefined,
      undefined,
      progress,
    );
    staged.value = pending;
    progress("Save build", "Preparing the browser copy");
    await paint();
    entry.value = {
      id: entry.value?.id || crypto.randomUUID(),
      created: Date.now(),
      name: name.value.trim(),
      html,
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
    preview();
  } catch (e) {
    fail(e);
  } finally {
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
  <main @dragover.prevent @drop.prevent="select($event.dataTransfer.files[0])">
    <WorkspaceToolbar
      ref="toolbar"
      @restore="restore"
      @select="select"
      @run="run"
    />
    <div
      ref="container"
      class="panes"
      :class="{ dragging, stacked: !layout }"
      :style="
        layout
          ? { gridTemplateColumns: layout.left + 'px 14px minmax(360px,1fr)' }
          : {}
      "
    >
      <ConsolePane ref="consolePane" />
      <div
        v-if="layout"
        class="divider"
        role="separator"
        aria-label="Resize console"
        tabindex="0"
        aria-orientation="vertical"
        :aria-valuenow="layout.left"
        :aria-valuemin="leftMin"
        :aria-valuemax="layout.max"
        @keydown="key"
        @dblclick="ratio = 0.4"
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
      <PreviewPane
        ref="previewPane"
        :preview-html="previewHtml"
        @loaded="loaded"
        @retry="run"
        @browse="toolbar?.choose()"
      />
    </div>
    <WorkspaceFooter
      :connected="!!hub"
      @add="addToHub"
      @download="download"
      @remove="remove"
    />
  </main>
</template>
