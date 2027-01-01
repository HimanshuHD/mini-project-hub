<script setup>
import { ref } from "vue";
import { storeToRefs } from "pinia";
import {
  Monitor,
  LoaderCircle,
  TriangleAlert,
  RefreshCw,
  FileArchive,
} from "lucide-vue-next";
import { useWorkspaceStore } from "../stores/workspace.js";

defineProps({ previewHtml: { type: String, required: true } });
const emit = defineEmits(["loaded", "retry", "browse"]);
const {
  entry,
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
const frame = ref();
defineExpose({ frame });
</script>
<template>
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
        <TriangleAlert class="bad" /><strong>{{ phase }} failed</strong
        ><span
          >See the console for details. Retry or choose a corrected ZIP.</span
        ><button @click="emit('retry')"><RefreshCw />Retry</button>
      </div>
      <div class="cover" v-else-if="!entry">
        <FileArchive /><strong>Drop a project ZIP</strong
        ><span>Your app will appear here after the startup test passes.</span
        ><button @click="emit('browse')">Browse files</button>
      </div>
    </div>
  </section>
</template>
