import { nextTick, onMounted, onUnmounted, ref } from "vue";

// The preview stays in its original DOM position. CSS focus is always
// available, including in sandboxed Hub hosts where Fullscreen is denied.
export function usePreviewFocus(focused, panel) {
  const native = ref(false),
    exitButton = ref(),
    focusButton = ref();
  let alive = true,
    pending = false,
    previous;
  async function enter() {
    if (!focused.value) previous = document.activeElement;
    focused.value = true;
    await nextTick();
    exitButton.value?.focus({ preventScroll: true });
  }
  async function fullscreen() {
    if (pending || native.value) return;
    pending = true;
    // Request synchronously on the originating click to keep user activation.
    const request =
      document.fullscreenEnabled && panel.value?.requestFullscreen;
    let result;
    try {
      if (request) result = panel.value.requestFullscreen();
    } catch {}
    await enter();
    try {
      if (result) {
        await result;
        if (!alive || !focused.value) {
          if (document.fullscreenElement === panel.value)
            await document.exitFullscreen();
        }
      }
    } catch {
      // Stay in the CSS focus view if unavailable or denied.
    } finally {
      pending = false;
    }
  }
  async function exit() {
    focused.value = false;
    if (document.fullscreenElement === panel.value) {
      try {
        await document.exitFullscreen();
      } catch {}
    }
    await nextTick();
    (previous?.isConnected && previous.offsetParent !== null
      ? previous
      : focusButton.value
    )?.focus({ preventScroll: true });
    previous = null;
  }
  function changed() {
    const was = native.value;
    native.value = document.fullscreenElement === panel.value;
    if (was && !native.value && focused.value) void exit();
  }
  function key(event) {
    if (focused.value && !native.value && event.key === "Escape") {
      event.preventDefault();
      void exit();
    }
  }
  onMounted(() => {
    document.addEventListener("fullscreenchange", changed);
    document.addEventListener("keydown", key);
  });
  onUnmounted(() => {
    alive = false;
    document.removeEventListener("fullscreenchange", changed);
    document.removeEventListener("keydown", key);
    if (document.fullscreenElement === panel.value)
      document.exitFullscreen().catch(() => {});
  });
  return { native, exitButton, focusButton, enter, fullscreen, exit };
}
