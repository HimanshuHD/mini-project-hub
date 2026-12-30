<script setup>
import { ref } from "vue";
import { Archive, FolderOpen, Files, UploadCloud } from "lucide-vue-next";
import { droppedFiles } from "./sourceDrop.js";
const props = defineProps({ busy: Boolean, summary: String });
const emit = defineEmits(["select", "error", "reading"]);
const folder = ref(),
  zip = ref(),
  loose = ref(),
  hover = ref(false),
  reading = ref(false);
function choose(list, folderName) {
  if (!list.length) return;
  const archives = list.filter(
    (f) => !f.webkitRelativePath && /\.zip$/i.test(f.name),
  );
  if (archives.length && !folderName) {
    if (list.length !== 1)
      return emit(
        "error",
        "Choose one ZIP or select uncompressed project files.",
      );
    emit("select", list[0], list[0].name.replace(/\.zip$/i, ""));
  } else
    emit(
      "select",
      list,
      folderName || list[0].webkitRelativePath?.split("/")[0] || "New project",
    );
}
function picked(event) {
  const input = event.target;
  choose(
    Array.from(input.files),
    input.webkitdirectory
      ? input.files[0]?.webkitRelativePath.split("/")[0]
      : null,
  );
  input.value = "";
}
async function drop(event) {
  hover.value = false;
  if (props.busy || reading.value) return;
  reading.value = true;
  emit("reading", true);
  try {
    const { files, folderName } = await droppedFiles(event.dataTransfer);
    if (!files.length) throw Error("No files found. Try the folder picker.");
    emit("reading", false);
    choose(files, folderName);
  } catch (e) {
    emit("reading", false);
    emit("error", e.message);
  } finally {
    reading.value = false;
  }
}
</script>
<template>
  <div
    class="source-drop"
    role="group"
    aria-label="Project source"
    :class="{ hover }"
    @dragover.prevent="hover = true"
    @dragleave="hover = false"
    @drop.prevent="drop"
  >
    <UploadCloud :size="28" aria-hidden="true" />
    <strong>{{
      reading
        ? "Reading folder…"
        : summary || "Drop a folder, files or a ZIP here"
    }}</strong>
    <p>Include index.html · ZIP up to 50 MB</p>
    <div class="pickers">
      <button type="button" :disabled="reading" @click="folder.click()">
        <FolderOpen />Folder
      </button>
      <button type="button" :disabled="reading" @click="loose.click()">
        <Files />Files
      </button>
      <button type="button" :disabled="reading" @click="zip.click()">
        <Archive />ZIP file
      </button>
    </div>
    <input
      ref="folder"
      hidden
      type="file"
      webkitdirectory
      multiple
      @change="picked"
    />
    <input ref="loose" hidden type="file" multiple @change="picked" />
    <input ref="zip" hidden type="file" accept=".zip" @change="picked" />
  </div>
</template>
<style scoped>
.source-drop {
  width: 100%;
  margin: 16px 0;
  border: 1px dashed #687773;
  border-radius: 14px;
  background: #13191a;
  display: grid;
  justify-items: center;
  text-align: center;
  padding: 18px 10px;
  overflow-wrap: anywhere;
}
.source-drop.hover {
  background: #253127;
  border-color: var(--lime);
}
.source-drop > svg {
  color: var(--lime);
  margin-bottom: 8px;
}
p {
  font-size: 13px;
  margin: 4px 0 14px;
}
.pickers {
  display: flex;
  justify-content: center;
  flex-wrap: wrap;
  gap: 8px;
}
button {
  font-size: 14px;
  padding: 9px 12px;
  gap: 6px;
}
button svg {
  width: 17px;
  height: 17px;
}
@media (max-width: 480px) {
  button {
    font-size: 13px;
    padding: 8px;
  }
  .pickers {
    gap: 5px;
  }
}
</style>
