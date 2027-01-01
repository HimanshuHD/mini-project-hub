import { computed, ref, shallowRef, onUnmounted } from "vue";
import { unpack } from "../utils/files.js";
import { sourceTree, readSourceFile } from "../services/sourceExplorer.js";

export function useSourceInspection() {
  const files = shallowRef(null),
    tree = shallowRef([]),
    selected = ref(""),
    loading = ref(false),
    error = ref(""),
    tab = ref("console");
  let epoch = 0;
  function clear() {
    epoch++;
    files.value = null;
    tree.value = [];
    selected.value = "";
    loading.value = false;
    error.value = "";
    tab.value = "console";
  }
  function setFiles(next) {
    // Do not publish a partly constructed tree on a malformed source path.
    const nodes = sourceTree(next);
    epoch++;
    files.value = next;
    tree.value = nodes;
    if (selected.value && !Object.hasOwn(next, selected.value))
      selected.value = "";
    loading.value = false;
    error.value = "";
  }
  async function inspect(input) {
    clear();
    if (!input) return;
    const key = epoch;
    tab.value = "files";
    loading.value = true;
    try {
      if (input.size > 50 * 1024 ** 2) throw Error("Choose a ZIP up to 50 MB.");
      const bytes = new Uint8Array(await input.arrayBuffer());
      if (key !== epoch) return;
      const next = unpack(bytes);
      if (key === epoch) setFiles(next);
    } catch (e) {
      if (key === epoch) error.value = e.message || String(e);
    } finally {
      if (key === epoch) loading.value = false;
    }
  }
  const document = computed(() => {
    if (!selected.value || !files.value) return null;
    try {
      return {
        path: selected.value,
        ...readSourceFile(files.value, selected.value),
      };
    } catch (e) {
      return { path: selected.value, error: e.message || String(e) };
    }
  });
  onUnmounted(clear);
  return {
    files,
    tree,
    selected,
    loading,
    error,
    tab,
    document,
    clear,
    inspect,
    setFiles,
  };
}
