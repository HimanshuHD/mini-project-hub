// This function runs inside the sandbox. It must not depend on the host scope.
export function relay() {
  let count = 0;
  setInterval(() => {
    count = 0;
  }, 1000);
  const documentURL = location.href.split("#")[0];
  const bounded = (value, limit) => {
    try {
      let text = String(value);
      // Opaque data URLs can contain the entire built application.
      if (documentURL.startsWith("data:"))
        text = text.replaceAll(documentURL, "preview-document");
      return text.slice(0, limit);
    } catch {
      return "[value]";
    }
  };
  const send = (level, values) => {
    if (++count > 80) return;
    const message = values
      .slice(0, 12)
      .map((value) => {
        try {
          return bounded(value?.stack || value, value?.stack ? 1500 : 500);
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
    (event) =>
      send("error", [
        event.error?.stack || event.message || "Resource failed to load",
      ]),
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

// Nodepod artifacts already have a restrictive CSP. Keep it before every
// injected diagnostic/console script, and leave the exported HTML unchanged.
export function instrumentArtifact(html) {
  const doc = new DOMParser().parseFromString(html, "text/html");
  const policy = doc.querySelector(
    'meta[http-equiv="Content-Security-Policy" i]',
  );
  if (!policy) throw Error("Nodepod artifact is missing its preview policy");
  const script = doc.createElement("script");
  script.textContent = "(" + relay.toString() + ")()";
  policy.after(script);
  return "<!doctype html>" + doc.documentElement.outerHTML;
}
