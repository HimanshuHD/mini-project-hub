<script setup>
import {
  ref,
  shallowRef,
  onMounted,
  onUnmounted,
  computed,
  nextTick,
} from "vue";
import {
  Terminal,
  Play,
  Upload,
  Monitor,
  RefreshCw,
  Trash2,
  LoaderCircle,
  TriangleAlert,
  GripVertical,
  FileArchive,
  Plus,
} from "lucide-vue-next";
import { library } from "./db";
import { unpack, sourceZip, buildZip, slugFor } from "./files";
import { buildAndTest } from "./buildService.js";
import { leftMin, split } from "./layout.js";
import { instrument } from "./preview.js";
import meta from "../../project.json";
const entry = shallowRef(null),
  items = shallowRef([]),
  file = shallowRef(),
  picker = ref(),
  name = ref(""),
  passed = ref(false),
  staged = ref(false),
  busy = ref(false);
const container = ref(),
  width = ref(0),
  ratio = ref(0.4),
  dragging = ref(false),
  logbox = ref(),
  lines = ref([]),
  phase = ref(""),
  detail = ref(""),
  failure = ref(""),
  loading = ref(false),
  generation = ref(0);
const layout = computed(() => split(width.value, ratio.value));
const working = computed(() => busy.value || loading.value);
let observer, previewTimer, start;
// Only a connected host can receive a source ZIP, and only on an explicit click.
const hub = shallowRef(null);
const frame = ref();
const previewHtml = computed(() =>
  entry.value ? instrument(entry.value.html) : "",
);
function receiveLog(event) {
  if (
    !frame.value ||
    event.source !== frame.value.contentWindow ||
    event.data?.type !== "runner:console"
  )
    return;
  const { level, message } = event.data;
  if (
    !["info", "log", "warn", "error"].includes(level) ||
    typeof message !== "string"
  )
    return;
  log("console." + level, message.slice(0, 6000), level);
}
window.addEventListener("message", receiveLog);

function connect(event) {
  if (
    parent === window ||
    event.source !== parent ||
    event.data?.type !== "hub:connect" ||
    !event.ports[0]
  )
    return;
  hub.value?.close();
  hub.value = event.ports[0];
}
window.addEventListener("message", connect);
onUnmounted(() => {
  window.removeEventListener("message", connect);
  window.removeEventListener("message", receiveLog);
  hub.value?.close();
  observer?.disconnect();
  clearTimeout(previewTimer);
});
function addToHub() {
  if (!passed.value || busy.value || !entry.value || !hub.value) return;
  hub.value.postMessage({
    type: "hub:add",
    name: entry.value.name,
    source: entry.value.source,
  });
}
const slug = computed(() => {
  try {
    return slugFor(name.value);
  } catch {
    return "";
  }
});
function log(title, message = "", kind = "info") {
  const el = logbox.value;
  const follow = !el || el.scrollTop + el.clientHeight >= el.scrollHeight - 36;
  const stamp = ((performance.now() - start) / 1000).toFixed(2);
  lines.value.push({ title, message, kind, stamp });
  if (lines.value.length > 600) lines.value.splice(0, 100);
  if (follow)
    nextTick(() => {
      if (logbox.value) logbox.value.scrollTop = logbox.value.scrollHeight;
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
  observer = new ResizeObserver(([e]) => {
    width.value = e.contentRect.width;
  });
  observer.observe(container.value);
  refresh().catch((e) => log("Browser storage unavailable", e.message, "warn"));
});
function move(event) {
  if (!dragging.value || !layout.value) return;
  const x = event.clientX - container.value.getBoundingClientRect().left - 7;
  resize(x);
}
function resize(px) {
  const { space, max } = layout.value;
  ratio.value = Math.max(leftMin, Math.min(max, px)) / space;
}
function key(e) {
  const { left, max } = layout.value;
  const px = {
    ArrowLeft: left - 24,
    ArrowRight: left + 24,
    Home: leftMin,
    End: max,
  }[e.key];
  if (px !== undefined) {
    e.preventDefault();
    resize(px);
  }
}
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
    <header>
      <h1><Terminal />{{ meta.title }}</h1>
      <select
        aria-label="Saved projects"
        :value="entry?.id || ''"
        :disabled="working"
        @change="restore($event.target.value)"
      >
        <option value="">New project</option>
        <option v-for="p of items" :key="p.id" :value="p.id">
          {{ p.name }}
        </option>
      </select>
      <input
        type="file"
        hidden
        accept=".zip"
        ref="picker"
        @change="
          select($event.target.files[0]);
          $event.target.value = '';
        "
      />
      <button class="runner" :disabled="working" @click="picker.click()">
        <Upload />Choose ZIP
      </button>
      <input
        v-if="file || entry"
        aria-label="Project title"
        v-model="name"
        maxlength="80"
        :disabled="working || !!entry"
        placeholder="Project title"
      />
      <button
        class="primary"
        :disabled="working || (!entry && !file) || !name.trim()"
        @click="run"
      >
        <Play />{{ entry ? "Rebuild and test" : "Build and test" }}
      </button>
    </header>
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
      <section class="console">
        <div class="bar"><Terminal />Console<small>Browser runtime</small></div>
        <div
          ref="logbox"
          class="logs"
          role="log"
          aria-label="Build output"
          tabindex="0"
        >
          <div v-if="!lines.length" class="hint">
            <b>Ready for a project</b>
            <p>
              Choose a ZIP or drop it here. Include index.html in your HTML,
              JavaScript or Vue project.
            </p>
            <p>Trusted projects only · 50 MB limit</p>
          </div>
          <div v-for="(line, i) in lines" :key="i" :class="['line', line.kind]">
            <time>{{ line.stamp }}s</time>
            <div>
              <strong>{{ line.title }}</strong>
              <div
                v-if="line.message"
                :role="line.kind === 'error' ? 'alert' : undefined"
              >
                {{ line.message }}
              </div>
            </div>
          </div>
        </div>
        <div class="foot" v-if="passed && staged">
          npm tests pending · Run locally before admission.
        </div>
      </section>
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
      <section class="preview">
        <div class="bar">
          <Monitor />Preview<small :class="{ success: passed && !working }">{{
            working
              ? "Running"
              : failure
                ? "Failed"
                : passed
                  ? "Passed"
                  : entry
                    ? "Saved copy"
                    : "Idle"
          }}</small>
        </div>
        <div class="screen" :aria-busy="working">
          <iframe
            v-if="entry && !busy && !failure"
            :key="generation"
            sandbox="allow-scripts"
            referrerpolicy="no-referrer"
            ref="frame"
            :srcdoc="previewHtml"
            @load="loaded"
            title="Local project preview"
          ></iframe>
          <div class="cover" v-if="working" role="status">
            <LoaderCircle class="spin" /><strong>{{ phase }}</strong
            ><span>{{ detail }}</span>
          </div>
          <div class="cover" v-else-if="failure">
            <TriangleAlert class="bad" /><strong>{{ phase }} failed</strong
            ><span
              >See the console for details. Retry or choose a corrected
              ZIP.</span
            ><button @click="run"><RefreshCw />Retry</button>
          </div>
          <div class="cover" v-else-if="!entry">
            <FileArchive /><strong>Drop a project ZIP</strong
            ><span
              >Your app will appear here after the startup test passes.</span
            ><button @click="picker.click()">Browse files</button>
          </div>
        </div>
      </section>
    </div>
    <footer v-if="entry">
      <button
        v-if="hub"
        class="primary"
        :disabled="working || !passed"
        @click="addToHub"
      >
        <Plus />Add to Mini Hub
      </button>
      <button :disabled="working" @click="download(entry.source, '-source')">
        Source ZIP
      </button>
      <button
        :disabled="working || !!failure"
        @click="download(buildZip(entry.html), '-build')"
      >
        Build ZIP
      </button>
      <button
        :disabled="working"
        aria-label="Delete browser copy"
        @click="remove"
      >
        <Trash2 />
      </button>
    </footer>
  </main>
</template>
