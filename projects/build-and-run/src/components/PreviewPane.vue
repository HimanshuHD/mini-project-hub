<script setup>
import { computed, ref } from "vue";
import { storeToRefs } from "pinia";
import {
  Monitor,
  LoaderCircle,
  TriangleAlert,
  RefreshCw,
  FileArchive,
  Maximize2,
  Minimize2,
  Expand,
  LockKeyhole,
} from "lucide-vue-next";
import { useWorkspaceStore } from "../stores/workspace.js";
import { usePreviewFocus } from "../composables/usePreviewFocus.js";
import { previewAddress } from "../utils/outputWorkspace.js";

defineProps({ previewHtml: { type: String, required: true } });
const emit = defineEmits(["loaded", "retry", "browse", "reload", "logs"]);
const focused = defineModel("focused", { type: Boolean, default: false });
const {
  entry,
  name,
  engine,
  working,
  failure,
  passed,
  busy,
  generation,
  phase,
  detail,
  nodepodFrame,
  startupVisible,
} = storeToRefs(useWorkspaceStore());
const frame = ref(),
  panel = ref();
const { native, exitButton, focusButton, enter, fullscreen, exit } =
  usePreviewFocus(focused, panel);
const address = computed(() =>
  entry.value || nodepodFrame.value
    ? previewAddress(engine.value || entry.value?.engine, name.value)
    : "",
);
const canReload = computed(
  () => !!entry.value && !working.value && !failure.value && !!frame.value,
);
defineExpose({ frame });
function openLogs() {
  if (focused.value) void exit();
  emit("logs");
}
</script>
<template>
  <section
    ref="panel"
    class="preview"
    :class="{ 'preview-focused': focused }"
    aria-label="Application preview"
  >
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
    <div class="browser-toolbar">
      <button
        :disabled="!canReload"
        aria-label="Reload preview"
        title="Reload the built app (does not rebuild)"
        @click="emit('reload')"
      >
        <RefreshCw />
      </button>
      <div class="virtual-address">
        <LockKeyhole aria-hidden="true" />
        <input
          aria-label="Virtual preview address"
          title="Display-only virtual address; not a navigable URL"
          :value="address"
          placeholder="No application loaded"
          readonly
        />
      </div>
      <button
        v-if="!focused"
        ref="focusButton"
        aria-label="Focus preview"
        title="Focus preview"
        @click="enter"
      >
        <Maximize2 />
      </button>
      <button
        v-if="!native"
        aria-label="Fullscreen preview"
        title="Fullscreen preview, or focus if unavailable"
        @click="fullscreen"
      >
        <Expand />
      </button>
      <button
        v-if="focused"
        ref="exitButton"
        aria-label="Exit preview focus"
        title="Exit preview focus"
        @click="exit"
      >
        <Minimize2 /><span>Exit</span>
      </button>
    </div>
    <div class="screen" :aria-busy="working">
      <iframe
        v-if="nodepodFrame"
        :key="'nodepod-' + generation"
        sandbox="allow-scripts"
        referrerpolicy="no-referrer"
        ref="frame"
        @load="emit('loaded')"
        title="Local project preview"
      ></iframe>
      <iframe
        v-else-if="entry && !busy && !failure"
        :key="generation"
        sandbox="allow-scripts"
        referrerpolicy="no-referrer"
        ref="frame"
        :srcdoc="previewHtml"
        @load="emit('loaded')"
        title="Local project preview"
      ></iframe>
      <div
        class="cover"
        :class="{ 'startup-overlay': startupVisible }"
        v-if="working"
        role="status"
      >
        <LoaderCircle class="spin" /><strong>{{ phase }}</strong
        ><span>{{ detail }}</span>
      </div>
      <div class="cover" v-else-if="failure">
        <TriangleAlert class="bad" /><strong>{{ phase }} failed</strong>
        <span>Review diagnostics, retry or choose a corrected ZIP.</span>
        <div class="preview-actions">
          <button @click="openLogs">View logs</button>
          <button @click="emit('retry')"><RefreshCw />Retry</button>
        </div>
      </div>
      <div class="cover" v-else-if="!entry">
        <FileArchive /><strong>Drop a project ZIP</strong>
        <span>Your app will appear here after the startup test passes.</span>
        <button @click="emit('browse')">Browse files</button>
      </div>
    </div>
  </section>
</template>
