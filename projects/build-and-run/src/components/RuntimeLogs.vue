<script setup>
import { ref } from "vue";
import { ListTree } from "lucide-vue-next";
defineProps({ lines: { type: Array, required: true } });
const logbox = ref();
defineExpose({ element: logbox });
</script>
<template>
  <section class="runtime-logs">
    <div class="bar">
      <ListTree />Logs<small>Preview &amp; diagnostics</small>
    </div>
    <div
      ref="logbox"
      class="logs"
      role="log"
      aria-label="Runtime diagnostics"
      tabindex="0"
    >
      <div v-if="!lines.length" class="hint">
        <b>No diagnostics yet</b>
        <p>
          Application console messages, warnings, runtime errors and build
          failure details appear here.
        </p>
      </div>
      <div v-for="line in lines" :key="line.id" :class="['line', line.kind]">
        <time>{{ line.stamp }}s</time>
        <div>
          <strong>{{ line.title }}</strong>
          <div v-if="line.message">{{ line.message }}</div>
        </div>
      </div>
    </div>
  </section>
</template>
