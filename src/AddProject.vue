<script setup>
import { ref, shallowRef, computed, watch } from "vue";
import { X, FolderOpen, Archive } from "lucide-vue-next";
import {
  readSource,
  roots,
  atRoot,
  suggestions,
  configFields,
  verifyImport,
} from "./importProject.js";
import { sourceZip } from "../projects/build-and-run/src/runner/files.js";

import { saveFolder } from "./checkout.js";
const props = defineProps({ ids: Array });
const checked = shallowRef(null);
const dialog = ref(),
  folderPicker = ref(),
  zipPicker = ref(),
  busy = ref(false),
  error = ref(""),
  done = ref(""),
  choices = ref([]),
  prefix = ref(""),
  draft = ref({}),
  files = shallowRef(),
  warning = ref(""),
  existing = ref(false),
  sourceName = ref("");
const supported = !!window.showDirectoryPicker;
const dirty = new Set();
let all, extra, config;
const attachment = ref("");
function resetDetails() {
  dirty.clear();
  extra = config = null;
  attachment.value = warning.value = "";
  existing.value = false;
  draft.value = suggestions({}, "").fields;
}
function populate() {
  const selected = files.value || {};
  const info = suggestions(selected, sourceName.value);
  existing.value = !!info.existing;
  const fields = info.fields;
  warning.value = info.warning;
  if (extra) {
    const pkg = suggestions(
      { ...selected, "package.json": extra },
      sourceName.value,
    );
    for (const [key, value] of Object.entries(pkg.fields))
      if (value) fields[key] = value;
    warning.value = selected["package.json"]
      ? "Suggestions updated. Original package.json retained."
      : "package.json will be included in the project.";
  }
  if (config) Object.assign(fields, config);
  for (const key of dirty) fields[key] = draft.value[key];
  draft.value = fields;
}
function clearAttachment() {
  checked.value = null;
  extra = config = null;
  attachment.value = error.value = "";
  populate();
}
watch(
  draft,
  () => {
    checked.value = null;
  },
  { deep: true, flush: "sync" },
);
const icons = computed(() =>
  Object.keys(files.value || {}).filter((k) =>
    /\.(png|jpe?g|webp|svg|ico)$/i.test(k),
  ),
);
async function task(fn) {
  busy.value = true;
  error.value = "";
  try {
    await fn();
  } catch (e) {
    if (e.name !== "AbortError") error.value = e.message;
  } finally {
    busy.value = false;
  }
}
const fromRunner = ref(false);
function open(transfer) {
  if (dialog.value.open) return;
  resetDetails();
  fromRunner.value = !!transfer;
  checked.value = null;
  choices.value = [];
  files.value = null;
  sourceName.value = error.value = done.value = "";
  dialog.value.showModal();
  if (transfer) load(transfer.source, transfer.name, true);
}
defineExpose({ open });
function load(input, name, direct = false) {
  fromRunner.value = direct;
  if (!input) return;
  task(async () => {
    files.value = null;
    checked.value = null;
    choices.value = [];
    sourceName.value = name;
    all = await readSource(input);
    choices.value = roots(all);
    selectRoot(choices.value[0]);
    if (direct && files.value) {
      if (!existing.value) draft.value.title = name;
      await verifyCurrent();
    }
  });
}
function selectRoot(root) {
  checked.value = null;
  prefix.value = root;

  files.value = null;
  error.value = "";
  try {
    const selected = atRoot(all, root);
    const info = suggestions(selected, sourceName.value);
    if (existing.value || info.existing) resetDetails();
    files.value = selected;
    populate();
  } catch (e) {
    error.value = e.message;
  }
}
function attach(file) {
  if (!file) return;
  checked.value = null;
  task(async () => {
    if (!/\.json$/i.test(file.name) || file.size > 1048576)
      throw Error("Choose a JSON file up to 1 MB.");
    const bytes = new Uint8Array(await file.arrayBuffer());
    if (file.name === "package.json") {
      const info = suggestions({ "package.json": bytes }, "");
      if (info.warning) throw Error(info.warning);
      extra = bytes;
      config = null;
    } else {
      config = configFields(bytes);
      extra = null;
    }
    attachment.value = file.name;
    populate();
  });
}
function testSource() {
  task(verifyCurrent);
}
async function verifyCurrent() {
  checked.value = null;
  const source = { ...files.value };
  if (extra && !source["package.json"]) source["package.json"] = extra;
  checked.value = await verifyImport(
    source,
    draft.value,
    undefined,
    undefined,
    props.ids,
  );
}
function save(local) {
  task(async () => {
    if (!checked.value) throw Error("Build and test the current source first.");
    const { output, folder, base, staged } = checked.value;
    if (local) {
      const root = await window.showDirectoryPicker({ mode: "readwrite" });
      await saveFolder(root, folder, output, staged);
      done.value = "Saved " + base + folder + "/ locally.";
    } else {
      const link = document.createElement("a");
      link.href = URL.createObjectURL(sourceZip(output, base + folder + "/"));
      link.download = folder + "-checkout.zip";
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 30000);
      done.value =
        "Extract the ZIP at your checkout root into a new folder. Do not overwrite existing projects.";
    }
  });
}
</script>
<template>
  <dialog
    ref="dialog"
    aria-labelledby="add-heading"
    @cancel="busy && $event.preventDefault()"
    @close="
      all = extra = null;
      files = null;
    "
  >
    <section>
      <h2 id="add-heading">Add project</h2>
      <button aria-label="Close" :disabled="busy" @click="dialog.close()">
        <X />
      </button>
    </section>
    <template v-if="done"
      ><p role="status">
        {{ done }}
        <template v-if="checked.staged"
          >Review the scripts, then run
          <code>npm run admit -- {{ checked.folder }}</code> from the Hub root.
          Only passing projects are added.</template
        ><template v-else
          >Restart the Hub to refresh. Review, commit and push for the next
          Pages build.</template
        >
      </p>
      <button class="primary" @click="dialog.close()">Done</button></template
    >
    <fieldset v-else :disabled="busy">
      <p v-if="fromRunner" role="status">
        From Build and Run ·
        {{ busy ? "Checking source…" : "Review the details before saving." }}
      </p>
      <p v-else>
        Import an external project with index.html. ZIP up to 50 MB. Use trusted
        code only. The startup test runs the app in a sandbox and may contact
        external services.
      </p>
      <div v-if="!existing" class="grid">
        <label class="full"
          >Project title<input
            required
            v-model="draft.title"
            @input="dirty.add('title')"
            placeholder="Name shown on the dashboard"
        /></label>
        <label class="full"
          >Description<textarea
            rows="2"
            v-model="draft.description"
            @input="dirty.add('description')"
            placeholder="What does this project do?"
          />
        </label>
      </div>
      <footer>
        <strong>Upload source</strong>
        <button @click="folderPicker.click()"><FolderOpen />Folder</button
        ><button @click="zipPicker.click()"><Archive />ZIP file</button>
      </footer>
      <input
        hidden
        ref="folderPicker"
        type="file"
        webkitdirectory
        multiple
        @change="
          (e) => {
            const list = Array.from(e.target.files);
            if (list.length)
              load(list, list[0].webkitRelativePath.split('/')[0]);
            e.target.value = '';
          }
        "
      />
      <input
        hidden
        ref="zipPicker"
        type="file"
        accept=".zip"
        @change="
          (e) => {
            const f = e.target.files[0];
            if (f) load(f, f.name.replace(/\.zip$/i, ''));
            e.target.value = '';
          }
        "
      />
      <label v-if="choices.length > 1"
        >Project root<select
          :value="prefix"
          @change="selectRoot($event.target.value)"
        >
          <option v-for="root in choices" :key="root" :value="root">
            {{ root || "Top level" }}
          </option>
        </select></label
      >
      <template v-if="!existing"
        ><p v-if="files">
          {{ sourceName }} · {{ Object.keys(files).length }} source files
        </p>
        <label v-if="!existing"
          >Optional package.json or app config (.json)<input
            type="file"
            accept=".json"
            @change="
              attach($event.target.files[0]);
              $event.target.value = '';
            "
        /></label>
        <button v-if="attachment" @click="clearAttachment">
          Remove {{ attachment }}
        </button>
        <p v-if="warning">{{ warning }}</p>
        <div class="grid">
          <label
            v-for="(label, key) in {
              category: 'Category',
              folder: 'Destination folder',

              version: 'Version',
              tags: 'Tags, comma separated',
              buildCommand: 'Build command',
              runCommand: 'Run command',
            }"
            :key="key"
            v-show="!existing || key === 'folder'"
            >{{ label }}<input v-model="draft[key]" @input="dirty.add(key)"
          /></label>
          <label v-if="!existing"
            >Runtime<select
              v-model="draft.runtime"
              @change="dirty.add('runtime')"
            >
              <option value="static">Static HTML</option>
              <option value="vite">Vite</option>
            </select></label
          >
          <label v-if="!existing && icons.length"
            >Project icon<select
              v-model="draft.icon"
              @change="dirty.add('icon')"
            >
              <option value="">Default</option>
              <option v-for="path in icons" :key="path">{{ path }}</option>
            </select></label
          >
        </div>
        <article v-if="files">
          <strong>{{ draft.title || "Untitled" }}</strong>
          <p>{{ draft.description }}</p>
          {{ checked?.base || "" }}{{ draft.folder }}/ · {{ draft.runtime }}
        </article>
        <p>
          Review all files before publishing. Listed source is public on Pages.
          Commands are saved for reference only.
        </p>
      </template>
      <template v-else
        ><p>{{ warning }}</p>
        <label>Destination folder<input v-model="draft.folder" /></label
      ></template>
      <p v-if="checked" role="status">
        Startup passed.
        {{
          checked.staged
            ? "npm tests pending. Stage for local admission."
            : "Ready for checkout."
        }}
      </p>
      <p v-if="error" role="alert">{{ error }}</p>
      <footer>
        <button @click="dialog.close()">Cancel</button
        ><button
          v-if="!checked"
          :disabled="!files || !draft.title?.trim() || !draft.folder?.trim()"
          class="primary"
          @click="testSource"
        >
          {{ busy ? "Working…" : "Build and test" }}</button
        ><template v-if="checked"
          ><button :class="{ primary: !supported }" @click="save(false)">
            Download ZIP</button
          ><button v-if="supported" class="primary" @click="save(true)">
            {{ checked.staged ? "Stage for npm tests" : "Save to checkout" }}
          </button></template
        >
      </footer>
    </fieldset>
  </dialog>
</template>
<style scoped>
dialog {
  --line: #394146;
  width: min(680px, 94vw);
  max-height: 92dvh;
}
fieldset {
  border: 0;
  margin: 0;
  padding: 0;
  min-width: 0;
}
.grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(210px, 100%), 1fr));
  gap: 12px;
  margin-top: 12px;
}
.full {
  grid-column: 1/-1;
}
label {
  display: grid;
  gap: 6px;
  font-size: 13px;
  min-width: 0;
}
textarea {
  resize: vertical;
}
input,
textarea,
select {
  width: 100%;
  min-width: 0;
  color: inherit;
  background: #101114;
  border: 1px solid #42444d;
  border-radius: 9px;
  font: inherit;
  padding: 11px;
}
article {
  margin-top: 18px;
  padding: 16px;
  border: 1px solid var(--line);
  border-radius: 12px;
  color: var(--lime);
  font-size: 13px;
}
strong {
  color: white;
  font-size: 18px;
}
p {
  font-size: 14px;
}
[role="alert"] {
  color: #ffad98;
}
</style>
