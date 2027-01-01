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
    generation = ref(0),
    engine = ref(""),
    nodepodFrame = ref(false),
    startupVisible = ref(false),
    canStop = ref(false),
    activity = ref(null);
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
    engine,
    nodepodFrame,
    startupVisible,
    canStop,
    activity,
    working,
  };
});
