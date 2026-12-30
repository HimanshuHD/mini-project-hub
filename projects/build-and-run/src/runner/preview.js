// This function runs inside the sandbox. It must not depend on the host scope.
export function relay() {
  let count = 0;
  setInterval(() => {
    count = 0;
  }, 1000);
  const send = (level, values) => {
    if (++count > 80) return;
    const message = values
      .slice(0, 12)
      .map((value) => {
        try {
          return String(value).slice(0, 500);
        } catch {
          return "[value]";
        }
      })
      .join(" ");
    parent.postMessage({ type: "runner:console", level, message }, "*");
  };
  for (const level of ["log", "info", "warn", "error"]) {
    const original = console[level].bind(console);
    console[level] = (...values) => {
      original(...values);
      send(level, values);
    };
  }
  addEventListener(
    "error",
    (event) => send("error", [event.message || "Resource failed to load"]),
    true,
  );
  addEventListener("unhandledrejection", (event) =>
    send("error", [event.reason]),
  );
}
export function instrument(html) {
  return html.replace(
    /<head\b[^>]*>/i,
    (head) => head + "<script>(" + relay.toString() + ")()</script>",
  );
}
