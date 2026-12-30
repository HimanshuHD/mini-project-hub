import { computed, ref, shallowRef } from "vue";
import { defineStore } from "pinia";

// One transient workspace per app instance, independent of Hub state.
export const useWorkspaceStore = defineStore("workspace", () => {
  const entry = shallowRef(null),
    items = shallowRef([]),
    file = shallowRef(),
    name = ref(""),
    passed = ref(false),
    staged = ref(false),
    busy = ref(false),
    lines = ref([]),
    phase = ref(""),
    detail = ref(""),
    failure = ref(""),
    loading = ref(false),
    generation = ref(0);
  const working = computed(() => busy.value || loading.value);
  return {
    entry,
    items,
    file,
    name,
    passed,
    staged,
    busy,
    lines,
    phase,
    detail,
    failure,
    loading,
    generation,
    working,
  };
});
