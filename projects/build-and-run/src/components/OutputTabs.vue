<script setup>
import { computed, nextTick, ref } from "vue";
import { Monitor, Terminal, ListTree } from "lucide-vue-next";

const props = defineProps({
  working: Boolean,
  diagnosticCount: Number,
});
const active = defineModel({ type: String, required: true });
const buttons = ref([]);
const tabs = computed(() => [
  { id: "preview", title: "Preview", icon: Monitor },
  { id: "terminal", title: "Terminal", icon: Terminal },
  { id: "logs", title: "Logs", icon: ListTree },
]);
function key(event, index) {
  const target = {
    ArrowLeft: (index + 2) % 3,
    ArrowRight: (index + 1) % 3,
    Home: 0,
    End: 2,
  }[event.key];
  if (target === undefined) return;
  event.preventDefault();
  active.value = tabs.value[target].id;
  nextTick(() => buttons.value[target]?.focus());
}
</script>
<template>
  <div class="output-tabs" role="tablist" aria-label="Project output">
    <button
      v-for="(tab, index) in tabs"
      :key="tab.id"
      :ref="(el) => (buttons[index] = el)"
      :id="'output-tab-' + tab.id"
      role="tab"
      :aria-selected="active === tab.id"
      :aria-controls="'output-' + tab.id"
      :tabindex="active === tab.id ? 0 : -1"
      @click="active = tab.id"
      @keydown="key($event, index)"
    >
      <component :is="tab.icon" />{{ tab.title }}
      <span
        v-if="tab.id === 'terminal' && working"
        class="running-dot"
        aria-label="Running"
      ></span>
      <span
        v-if="tab.id === 'logs' && diagnosticCount"
        class="diagnostic-count"
        aria-label="Diagnostics"
        >{{ diagnosticCount }}</span
      >
    </button>
  </div>
</template>
