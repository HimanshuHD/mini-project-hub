<script setup>
import { ref, shallowRef, onMounted, computed } from "vue";
import { X, Play, FolderPlus, Trash2 } from "lucide-vue-next";
import { library } from "./db";
import {
  withManifest,
  unpack,
  sourceZip,
  buildZip,
  saveFolder,
  slugFor,
} from "./files";
import { declaresTests, smokeTest } from "./checks";
import meta from "../../project.json";
const dialog = ref(),
  entry = shallowRef(),
  items = shallowRef([]),
  error = ref(""),
  notice = ref(""),
  busy = ref(false),
  adding = ref(false),
  name = ref(""),
  file = ref(),
  picker = ref();
const passed = ref(false),
  staged = ref(false);
const supported = !!window.showDirectoryPicker;
const slug = computed(() => {
  try {
    return slugFor(name.value);
  } catch {
    return "";
  }
});
async function task(fn) {
  busy.value = true;
  error.value = "";
  notice.value = "";
  try {
    await fn();
  } catch (e) {
    notice.value = "";
    error.value = e.message;
  } finally {
    busy.value = false;
  }
}
async function refresh() {
  items.value = (await library("getAll")).sort((a, b) => b.created - a.created);
}
onMounted(async () => {
  await task(refresh);
  if (new URLSearchParams(location.search).has("add")) open(true);
});
function open(add = false, p = null) {
  passed.value = false;
  staged.value = false;
  adding.value = add;
  entry.value = p;
  name.value = p?.name || "";
  file.value = null;
  notice.value = error.value = "";
  dialog.value.showModal();
}

function select(f) {
  if (!f) return;
  file.value = f;
  name.value = f.name.replace(/\.zip$/i, "").replace(/[-_]/g, " ");
}
function run() {
  task(async () => {
    passed.value = false;
    const input = entry.value?.source || file.value;
    if (!input || input.size > 52428800)
      throw Error("Select a ZIP up to 50 MB.");
    const files = unpack(new Uint8Array(await input.arrayBuffer()));
    const { compile } = await import("./compiler");
    const html = await compile(files);
    staged.value = declaresTests(files);
    notice.value = "Running startup test…";
    await smokeTest(html);
    const p = {
      id: entry.value?.id || crypto.randomUUID(),
      created: Date.now(),
      name: name.value.trim(),
      html,
      source: sourceZip(files),
    };
    entry.value = p;
    passed.value = true;
    await library("put", p);
    await refresh();
    notice.value = "Saved in this browser.";
  });
}
function download(blob, suffix) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = (slug.value || "project") + suffix + ".zip";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}
function save() {
  task(async () => {
    if (!passed.value) throw Error("Run the tests first.");
    const key = slugFor(name.value);
    const root = supported
      ? await window.showDirectoryPicker({ mode: "readwrite" })
      : null;
    const files = withManifest(
      unpack(new Uint8Array(await entry.value.source.arrayBuffer())),
      name.value.trim(),
    );
    const folder = staged.value ? ".hub-pending/" : "projects/";
    if (root) await saveFolder(root, key, files, staged.value);
    else download(sourceZip(files, folder + key + "/"), "-checkout");
    notice.value =
      (root
        ? "Saved " + folder + key + "/ locally."
        : "Extract the ZIP into your checkout.") +
      (staged.value
        ? " Review the scripts, then run npm run admit -- " +
          key +
          " in the Hub root."
        : " Review, commit and push to main to publish.");
  });
}
function remove() {
  if (confirm("Delete this browser copy?"))
    task(async () => {
      await library("delete", entry.value.id);
      await refresh();
      dialog.value.close();
    });
}
</script>
<template>
  <main>
    <button class="card runner" @click="open()">
      <div class="shot"><Play /></div>
      <section>
        <strong>{{ meta.title }}</strong>
      </section>
      <section class="meta">Choose a ZIP to get started</section>
    </button>
    <button class="card" v-for="p of items" :key="p.id" @click="open(false, p)">
      <div class="shot"><Play /></div>
      <section>
        <strong>{{ p.name }}</strong>
      </section>
      <section class="meta">This browser · Open preview</section>
    </button>
    <p v-if="error && !dialog?.open" role="alert">{{ error }}</p>
  </main>
  <dialog
    ref="dialog"
    :class="{ wide: entry }"
    @cancel="busy && $event.preventDefault()"
    @close="
      error = '';
      entry = null;
    "
  >
    <section>
      <h2>{{ entry?.name || (adding ? "Add project" : "Build and Run") }}</h2>
      <button :disabled="busy" aria-label="Close" @click="dialog.close()">
        <X />
      </button>
    </section>
    <form v-if="!entry" @submit.prevent="run">
      <p>
        {{
          adding
            ? "Preview your ZIP, then save its source to a local Mini Project Hub checkout."
            : "HTML, JavaScript or Vue. Files stay in this browser."
        }}
      </p>
      <button
        type="button"
        class="drop"
        style="width: 100%"
        @click="picker.click()"
        @dragover.prevent
        @drop.prevent="select($event.dataTransfer.files[0])"
      >
        {{ file?.name || "Drop ZIP here or click to browse" }}
      </button>
      <input
        ref="picker"
        hidden
        type="file"
        accept=".zip"
        @change="select($event.target.files[0])"
      />
      Project name<input required maxlength="80" v-model="name" />
      <p>
        Trusted code only · 50 MB max · Include index.html. Scripts can contact
        external services.
      </p>
      <button class="primary" :disabled="busy || !file || !name.trim()">
        <Play />{{ busy ? "Testing…" : "Build and test" }}
      </button>
    </form>
    <template v-else>
      <p role="status">
        {{
          passed
            ? "Build and startup test passed."
            : "Build and test before adding this project."
        }}
        {{
          passed && staged
            ? "npm tests pending. Stage the project for local verification."
            : ""
        }}
      </p>
      <footer>
        <button :disabled="busy" @click="run">
          {{ busy ? "Working…" : "Rebuild and test" }}</button><button
          @click="download(entry.source, '-source')"
        >
          Source ZIP</button
        ><button @click="download(buildZip(entry.html), '-build')">
          Build ZIP
        </button>
        <button :disabled="busy || !passed" @click="adding = !adding">
          <FolderPlus />{{
            staged ? "Stage for npm tests" : "Add to checkout"
          }}</button
        ><button
          :disabled="busy"
          aria-label="Delete browser copy"
          @click="remove"
        >
          <Trash2 />
        </button>
      </footer>
      <div v-if="adding && passed">
        <p>
          Choose your local mini-project-hub root. Review files before pushing
          to main. Published projects and source ZIPs are public.
        </p>
        <footer>
          <input aria-label="Folder name" v-model="name" maxlength="80" />{{
            staged ? ".hub-pending" : "projects"
          }}/{{ slug || "choose-a-valid-name" }}/
          <button
            class="primary"
            :disabled="busy || !slug || !passed"
            @click="save"
          >
            {{
              supported ? "Choose checkout and save" : "Download project folder"
            }}
          </button>
        </footer>
      </div>
    </template>
    <p role="status" v-if="notice">{{ notice }}</p>
    <p role="alert" v-if="error">{{ error }}</p>
    <iframe
      v-if="entry"
      sandbox="allow-scripts"
      referrerpolicy="no-referrer"
      :srcdoc="entry.html"
      title="Local project preview"
    ></iframe>
  </dialog>
</template>
<style scoped>
.runner .shot {
  background: radial-gradient(ellipse at center, #375235, #19241d 75%);
  color: var(--lime);
}
.shot svg {
  width: 46px;
  height: 46px;
}
.runner {
  border: 1px dashed #75995a;
}
[role="status"] {
  color: var(--lime);
}
</style>
