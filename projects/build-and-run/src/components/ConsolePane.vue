<script setup>
import { ref } from "vue";
import { storeToRefs } from "pinia";
import { Terminal } from "lucide-vue-next";
import { useWorkspaceStore } from "../stores/workspace.js";

defineProps({ lines: { type: Array, required: true } });
const { passed, staged, engine, activity } = storeToRefs(useWorkspaceStore());
const logbox = ref();
defineExpose({ element: logbox });
</script>
<template>
  <section class="console">
    <div class="bar">
      <Terminal />Terminal<small>{{
        engine === "nodepod" ? "Nodepod 1.11.2 · reduced" : "Browser runtime"
      }}</small>
    </div>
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
      <div v-for="line in lines" :key="line.id" :class="['line', line.kind]">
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
    <div class="foot" v-if="activity" role="status">
      {{ activity.label }}
      <progress v-if="activity.value === null" aria-label="Command progress" />
      <progress
        v-else
        :value="activity.value"
        max="100"
        aria-label="Command progress"
      />
    </div>
    <div class="foot" v-if="passed && staged">
      npm tests pending · Run locally before admission.
    </div>
  </section>
</template>
