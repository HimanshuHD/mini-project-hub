<script setup>
import { ref, computed, onUnmounted } from "vue";
import {
  Plus,
  Search,
  ArrowUpRight,
  Archive,
  X,
  RotateCw,
  Trash2,
  Download,
} from "lucide-vue-next";
import { request } from "./api";
const pages = import.meta.env.MODE === "pages";

const list = ref([]),
  query = ref(""),
  error = ref(""),
  modal = ref(),
  file = ref(),
  name = ref(""),
  busy = ref(false),
  id = ref(),
  mode = ref("Preview");
import AddProject from "./AddProject.vue";
const importer = ref();
const selected = computed(() => list.value.find((p) => p.id === id.value));
const isRunner = (p) => (p?.catalogId || p?.id) === "build-and-run";
const preview = ref();
let channel;
function disconnectRunner() {
  channel?.close();
  channel = null;
}
function connectRunner(event) {
  disconnectRunner();
  const frame = event.currentTarget,
    project = selected.value;
  if (!isRunner(project) || !project.url || !runnerPage) return;
  const { port1, port2 } = new MessageChannel();
  channel = port1;
  port1.onmessage = ({ data }) => {
    if (
      channel !== port1 ||
      preview.value !== frame ||
      !runnerPage ||
      !isRunner(selected.value) ||
      data?.type !== "hub:add" ||
      !(data.source instanceof Blob) ||
      typeof data.name !== "string"
    )
      return;
    importer.value.open(data);
  };
  frame.contentWindow.postMessage(
    { type: "hub:connect" },
    new URL(project.url, location.href).origin,
    [port2],
  );
}
const locationPath = location.pathname;
const runnerFailure = ref("");
const runnerPage =
  new URLSearchParams(location.search).get("preview") === "build-and-run";
const shown = computed(() =>
  list.value.filter((p) =>
    [p.name, p.description, p.stack, ...(p.tags || [])]
      .join(" ")
      .toLowerCase()
      .includes(query.value.trim().toLowerCase()),
  ),
);
const pending = (p) => ["Queued", "Building", "New"].includes(p.status);
let timer,
  seq = 0;
async function refresh() {
  clearTimeout(timer);
  const token = ++seq;
  try {
    const data = await request();
    if (token === seq)
      list.value = data.sort(
        (a, b) => (a.order ?? -1) - (b.order ?? -1) || b.created - a.created,
      );
    if (runnerPage) {
      const runner = list.value.find((p) => isRunner(p) && p.url);
      const record = list.value.find(isRunner);
      runnerFailure.value = record
        ? !runner && record.status === "Failed"
          ? record.log
          : ""
        : "Build and Run is missing from the catalog.";
      if (runner) {
        id.value = runner.id;
      }
    }
  } catch (e) {
    error.value = e.message;
  } finally {
    if (!pages && token === seq)
      timer = setTimeout(refresh, list.value.some(pending) ? 700 : 10000);
  }
}
refresh();
onUnmounted(() => {
  disconnectRunner();
  seq++;
  clearTimeout(timer);
});
function open(p) {
  if (isRunner(p) && p.url) {
    location.assign("?preview=build-and-run");
    return;
  }
  error.value = "";
  id.value = p?.id;
  mode.value = p?.url ? "Preview" : "Build log";
  file.value = null;
  name.value = "";
  modal.value.showModal();
}
function choose(f) {
  if (!f) return;
  file.value = f;
  name.value = f.name.replace(/\.zip$/i, "").replace(/[-_]/g, " ");
}
async function act(action, p) {
  error.value = "";
  busy.value = true;
  try {
    if (action === "import") {
      if (
        !file.value ||
        !/\.zip$/i.test(file.value.name) ||
        file.value.size > 52428800
      )
        throw Error("Select a ZIP up to 50 MB.");
      await request(
        "?name=" + encodeURIComponent(name.value),
        "POST",
        file.value,
      );
      query.value = "";
      modal.value.close();
    } else if (action === "delete") {
      if (!confirm("Delete " + p.name + " and its local files?")) return;
      await request(p.id, "DELETE");
      modal.value.close();
    } else if (action === "build") {
      await request(p.id + "/build", "POST");
      mode.value = "Build log";
    } else {
      const a = document.createElement("a");
      a.href = URL.createObjectURL(await request(p.id + "/dist"));
      a.download = p.name + "-dist.zip";
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    }
    await refresh();
  } catch (e) {
    error.value = e.message;
  } finally {
    busy.value = false;
  }
}
</script>
<template>
  <AddProject ref="importer" :ids="list.map((p) => p.catalogId || p.id)" />
  <div v-if="runnerPage" class="runner-page">
    <div class="runner-nav">
      <a :href="locationPath">← Projects</a>
      <strong>{{ selected?.name || "Opening project…" }}</strong>
      <template v-if="selected?.url">
        <a
          :href="
            pages
              ? './' + selected.id + '.zip'
              : '/api/' + selected.id + '/source'
          "
          download
          >App source</a
        >
        <button @click="act('dist', selected)">App build</button>
      </template>
    </div>
    <p v-if="error || runnerFailure" role="alert">
      {{ error || runnerFailure }}
    </p>
    <iframe
      v-if="selected?.url"
      ref="preview"
      @load="connectRunner"
      :src="selected.url"
      sandbox="allow-scripts allow-same-origin allow-downloads allow-forms"
      :allowfullscreen="isRunner(selected)"
      title="Interactive preview"
    ></iframe>
    <p v-else-if="!error && !runnerFailure" role="status">
      Preparing the workspace…
    </p>
  </div>
  <template v-else>
    <header>
      <nav>
        <img src="/mark.svg" width="29" alt="" />Mini Project Hub
        <small
          >● &nbsp; {{ pages ? "Project gallery" : "Local workspace" }}</small
        >
        <button
          style="margin-left: auto"
          class="primary"
          title="Add project"
          aria-label="Add project"
          @click="importer.open()"
        >
          <Plus />
        </button>
      </nav>
    </header>
    <main>
      <section>
        <h1>
          Projects <span>{{ list.length }}</span>
        </h1>
        <button v-if="!pages" class="primary" @click="open()">
          <Plus />Preview ZIP
        </button>
      </section>
      <label class="search"
        ><Search /><input
          type="search"
          placeholder="Search projects"
          v-model="query"
      /></label>
      <p v-if="error" role="alert">{{ error }}</p>
      <div class="grid">
        <button class="card" v-for="p in shown" :key="p.id" @click="open(p)">
          <div class="shot">
            <iframe
              v-if="p.url"
              :src="p.url"
              :key="p.version"
              loading="lazy"
              inert
              tabindex="-1"
              sandbox="allow-scripts allow-same-origin"
              :title="p.name"
            ></iframe
            ><template v-else>{{ p.status }} · View build log</template>
          </div>
          <section>
            <strong>{{ p.name }}</strong><ArrowUpRight />
          </section>
          <div v-if="p.tags?.length" class="tags">
            <span
              v-for="tag in p.tags"
              :key="tag"
              :class="{ required: tag.toLowerCase() === 'required' }"
              >{{ tag }}</span
            >
          </div>
          <p v-if="p.description" class="summary">{{ p.description }}</p>
          <section class="meta">
            {{ p.stack }}<b :class="p.status">● {{ p.status }}</b>
          </section>
        </button>
      </div>
      <p v-if="!shown.length">
        {{ query ? "No matching projects." : "No projects available." }}
      </p>
    </main>
    <dialog
      ref="modal"
      :class="{ wide: selected }"
      @close="
        disconnectRunner();
        id = null;
        error = '';
      "
    >
      <section>
        <h2>{{ selected?.name || "Import project" }}</h2>
        <button aria-label="Close" @click="modal.close()"><X /></button>
      </section>
      <template v-if="selected"
        ><p v-if="selected.description">
          {{ selected.description }} · {{ selected.release }}
        </p>
        <footer>
          <button
            v-for="tab in pages ? ['Preview'] : ['Preview', 'Build log']"
            :class="{ primary: mode === tab }"
            @click="mode = tab"
          >
            {{ tab }}</button><a
            v-if="selected.url"
            :href="isRunner(selected) ? '?preview=build-and-run' : selected.url"
            target="_blank"
            rel="noopener"
            >Open tab <ArrowUpRight
          /></a>
        </footer>
        <iframe
          v-if="mode === 'Preview' && selected.url"
          :key="selected.version"
          :src="selected.url"
          sandbox="allow-scripts allow-same-origin allow-downloads allow-forms"
          title="Interactive preview"
        ></iframe>
        <pre v-else
          >{{ selected.status }} · {{ selected.duration || 0 }} ms
{{ selected.log }}</pre>
        <footer>
          <button
            v-if="!pages"
            :disabled="busy || pending(selected)"
            @click="act('build', selected)"
          >
            <RotateCw />Rebuild</button
          ><a
            :href="
              pages
                ? './' + selected.id + '.zip'
                : '/api/' + selected.id + '/source'
            "
            :download="selected.name + '.zip'"
            >Source ZIP</a
          ><button v-if="selected.url" @click="act('dist', selected)">
            <Download />Build ZIP</button
          ><button
            aria-label="Delete project"
            v-if="!pages && !selected.sample"
            :disabled="busy || pending(selected)"
            @click="act('delete', selected)"
          >
            <Trash2 />
          </button>
        </footer>
      </template>
      <form v-else @submit.prevent="act('import')">
        <label
          class="drop"
          @dragover.prevent
          @drop.prevent="choose($event.dataTransfer.files[0])"
          ><Archive />{{ file?.name || "Drop ZIP here or click to browse"
          }}<input
            hidden
            type="file"
            accept=".zip"
            @change="choose($event.target.files[0])"
        /></label>
        Project name<input required maxlength="80" v-model="name" />
        <p>
          Local preview only. Use + to test and add a project to the catalog.
          Trusted ZIPs with index.html only. Maximum 50 MB.
        </p>
        <button class="primary" :disabled="busy || !file">
          {{ busy ? "Importing…" : "Import and build" }}
        </button>
      </form>
      <p role="alert" v-if="error">{{ error }}</p>
    </dialog>
  </template>
</template>

<style scoped>
.runner-page {
  display: flex;
  flex-direction: column;
  height: 100dvh;
  background: #101215;
}
.runner-page iframe {
  flex: 1;
  min-height: 0;
  border-radius: 0;
}
.runner-nav {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 9px 16px;
  border-bottom: 1px solid #303237;
}
.runner-nav strong {
  flex: 1;
}
.runner-nav a,
.runner-nav button {
  font-size: 13px;
  padding: 7px 10px;
}
.runner-page p {
  padding: 0 16px;
}
@media (max-width: 560px) {
  .runner-nav {
    gap: 5px;
    padding: 8px;
  }
  .runner-nav strong {
    display: none;
  }
  .runner-nav a:first-child {
    margin-right: auto;
  }
}

.summary {
  margin: 8px 18px;
  text-align: left;
  font-size: 14px;
}
</style>
