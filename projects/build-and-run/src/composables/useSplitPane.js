import { computed, onMounted, onUnmounted, ref } from "vue";
import { leftMin, split } from "../utils/layout.js";

export function useSplitPane() {
  const container = ref(),
    width = ref(0),
    ratio = ref(0.45),
    dragging = ref(false);
  const layout = computed(() => split(width.value, ratio.value));
  let observer;
  onMounted(() => {
    observer = new ResizeObserver(([e]) => {
      width.value = e.contentRect.width;
    });
    observer.observe(container.value);
  });
  onUnmounted(() => observer?.disconnect());
  function move(event) {
    if (!dragging.value || !layout.value) return;
    resize(event.clientX - container.value.getBoundingClientRect().left - 7);
  }
  function resize(px) {
    const { space, max } = layout.value;
    ratio.value = Math.max(leftMin, Math.min(max, px)) / space;
  }
  function key(e) {
    const { left, max } = layout.value;
    const px = {
      ArrowLeft: left - 24,
      ArrowRight: left + 24,
      Home: leftMin,
      End: max,
    }[e.key];
    if (px !== undefined) {
      e.preventDefault();
      resize(px);
    }
  }
  return { container, ratio, dragging, layout, move, key };
}
