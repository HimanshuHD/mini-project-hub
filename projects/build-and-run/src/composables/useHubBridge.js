import { onUnmounted, shallowRef } from "vue";

export function useHubBridge({ entry, passed, busy, previewFrame, log }) {
  const hub = shallowRef(null);
  function receiveLog(event) {
    if (
      !previewFrame() ||
      event.source !== previewFrame().contentWindow ||
      event.data?.type !== "runner:console"
    )
      return;
    const { level, message } = event.data;
    if (
      !["info", "log", "warn", "error"].includes(level) ||
      typeof message !== "string"
    )
      return;
    log("console." + level, message.slice(0, 6000), level, "preview");
  }
  function connect(event) {
    if (
      parent === window ||
      event.source !== parent ||
      event.data?.type !== "hub:connect" ||
      !event.ports[0]
    )
      return;
    hub.value?.close();
    hub.value = event.ports[0];
  }
  window.addEventListener("message", receiveLog);
  window.addEventListener("message", connect);
  onUnmounted(() => {
    window.removeEventListener("message", connect);
    window.removeEventListener("message", receiveLog);
    hub.value?.close();
  });
  function addToHub() {
    if (
      !passed.value ||
      busy.value ||
      !entry.value ||
      entry.value.engine === "nodepod" ||
      !hub.value
    )
      return;
    hub.value.postMessage({
      type: "hub:add",
      name: entry.value.name,
      source: entry.value.source,
    });
  }
  return { hub, addToHub };
}
