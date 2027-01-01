<script setup>
import { computed, ref, watch } from "vue";
import {
  ChevronDown,
  ChevronRight,
  Folder,
  FolderOpen,
  FileCode2,
  FileText,
  FileJson,
  File,
} from "lucide-vue-next";
import { visibleRows, languageFor } from "../services/sourceExplorer.js";
const props = defineProps({
  tree: { type: Array, required: true },
  selected: { type: String, default: "" },
  loading: Boolean,
  error: { type: String, default: "" },
});
const emit = defineEmits(["select"]);
const expanded = ref(new Set());
watch(
  () => props.tree,
  () => {
    expanded.value = new Set();
  },
);
const rows = computed(() => visibleRows(props.tree, expanded.value));
function toggle(row) {
  if (!row.directory) return emit("select", row.path);
  const next = new Set(expanded.value);
  if (next.has(row.path)) next.delete(row.path);
  else next.add(row.path);
  expanded.value = next;
}
function fileIcon(path) {
  const mode = languageFor(path).mode;
  return mode === "json"
    ? FileJson
    : mode === "md"
      ? FileText
      : mode === "text"
        ? File
        : FileCode2;
}
</script>
<template>
  <section class="file-explorer" aria-label="Source file explorer">
    <div class="files-heading"><Folder /> Source files</div>
    <div v-if="loading" class="files-message" role="status">Reading ZIP…</div>
    <div v-else-if="error" class="files-message bad" role="alert">
      {{ error }}
    </div>
    <div v-else-if="!tree.length" class="files-message">
      Choose a project ZIP.
    </div>
    <div v-else class="file-rows" aria-label="Project folders and files">
      <button
        v-for="row in rows"
        :key="row.path"
        class="file-row"
        :class="{ selected: !row.directory && selected === row.path }"
        :style="{ paddingInlineStart: 7 + Math.min(row.depth, 12) * 12 + 'px' }"
        :aria-expanded="row.directory ? expanded.has(row.path) : undefined"
        :aria-current="
          !row.directory && selected === row.path ? 'true' : undefined
        "
        :aria-label="
          row.directory
            ? (expanded.has(row.path) ? 'Collapse ' : 'Expand ') + row.path
            : 'View ' + row.path
        "
        :title="row.path"
        @click="toggle(row)"
      >
        <component
          v-if="row.directory"
          :is="expanded.has(row.path) ? ChevronDown : ChevronRight"
          class="tree-chevron"
        />
        <span v-else class="tree-chevron"></span>
        <component
          :is="
            row.directory
              ? expanded.has(row.path)
                ? FolderOpen
                : Folder
              : fileIcon(row.path)
          "
          :class="
            row.directory
              ? 'folder-icon'
              : 'file-icon ' + languageFor(row.path).mode
          "
        />
        <span class="file-name">{{ row.name }}</span>
      </button>
    </div>
  </section>
</template>
