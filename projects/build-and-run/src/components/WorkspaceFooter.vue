<script setup>
import { storeToRefs } from "pinia";
import { Plus, Trash2 } from "lucide-vue-next";
import { buildZip } from "../utils/files.js";
import { useWorkspaceStore } from "../stores/workspace.js";

defineProps({ connected: Boolean });
const emit = defineEmits(["add", "download", "remove"]);
const { entry, working, passed, failure } = storeToRefs(useWorkspaceStore());
</script>
<template>
  <footer v-if="entry">
    <button
      v-if="connected"
      class="primary"
      :disabled="working || !passed || entry.engine === 'nodepod'"
      @click="emit('add')"
    >
      <Plus />Add to Mini Hub
    </button>
    <span v-if="entry.engine === 'nodepod'" class="foot"
      >Nodepod preview only · Hub admission unchanged</span
    >
    <button
      :disabled="working"
      @click="emit('download', entry.source, '-source')"
    >
      Source ZIP
    </button>
    <button
      :disabled="working || !!failure"
      @click="emit('download', buildZip(entry.html), '-build')"
    >
      Build ZIP
    </button>
    <button
      :disabled="working"
      aria-label="Delete browser copy"
      @click="emit('remove')"
    >
      <Trash2 />
    </button>
  </footer>
</template>
