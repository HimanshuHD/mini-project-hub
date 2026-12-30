<script setup>
import { ref } from "vue";
import { storeToRefs } from "pinia";
import { Terminal } from "lucide-vue-next";
import { useWorkspaceStore } from "../stores/workspace.js";

const { lines, passed, staged } = storeToRefs(useWorkspaceStore());
const logbox = ref();
defineExpose({ element: logbox });
</script>
<template>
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
</template>
