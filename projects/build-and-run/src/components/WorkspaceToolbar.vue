<script setup>
import { ref } from "vue";
import { storeToRefs } from "pinia";
import { Terminal, Upload, Play } from "lucide-vue-next";
import { useWorkspaceStore } from "../stores/workspace.js";
import meta from "../../project.json";

const { entry, items, file, name, working, canStop } =
  storeToRefs(useWorkspaceStore());
const emit = defineEmits(["restore", "select", "run", "stop"]);
const picker = ref();
function choose() {
  picker.value?.click();
}
defineExpose({ choose });
</script>
<template>
  <header>
    <h1><Terminal />{{ meta.title }}</h1>
    <select
      aria-label="Saved projects"
      :value="entry?.id || ''"
      :disabled="working"
      @change="emit('restore', $event.target.value)"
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
        emit('select', $event.target.files[0]);
        $event.target.value = '';
      "
    />
    <button class="runner" :disabled="working" @click="choose">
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
      @click="emit('run')"
    >
      <Play />{{ entry ? "Rebuild and test" : "Build and test" }}
    </button>
    <button v-if="canStop" @click="emit('stop')">Stop</button>
  </header>
</template>
