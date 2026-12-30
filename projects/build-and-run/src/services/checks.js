export function declaresTests(files) {
  const bytes = files["package.json"];
  if (!bytes) return false;
  const pkg = JSON.parse(new TextDecoder().decode(bytes));
  const script = pkg.scripts?.test;
  if (script === undefined) return false;
  if (typeof script !== "string" || !script.trim())
    throw Error("Invalid npm test script.");
  return true;
}

// This hook is inserted only into the test frame, never into the download.
export function probe(token) {
  const report = (error) => parent.postMessage({ token, error }, "*");
  addEventListener(
    "error",
    (e) => report(e.message || "Resource failed to load"),
    true,
  );
  addEventListener("unhandledrejection", (e) =>
    report(String(e.reason) || "Unhandled rejection"),
  );
  addEventListener("load", () =>
    setTimeout(() => {
      const body = document.body;
      const rendered =
        body?.innerText.trim() ||
        body?.querySelector(
          "img,canvas,svg,video,audio,iframe,input,button,textarea,select",
        );
      report(rendered ? null : "No visible content after startup.");
    }, 1200),
  );
}
export function smokeTest(html, signal) {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(signal.reason);
      return;
    }
    const frame = document.createElement("iframe");
    const token = crypto.randomUUID();
    frame.sandbox = "allow-scripts";
    frame.setAttribute("aria-hidden", "true");
    frame.style.cssText =
      "position:fixed;left:-200vw;top:0;width:960px;height:600px;pointer-events:none";
    const timeout = setTimeout(() => finish("Startup timed out."), 12000);
    let finished = false;
    function abort() {
      finish("Run cancelled.");
    }
    function finish(error) {
      if (finished) return;
      finished = true;
      signal?.removeEventListener("abort", abort);
      clearTimeout(timeout);
      window.removeEventListener("message", receive);
      frame.remove();
      if (error !== null) reject(Error("Startup test failed: " + error));
      else resolve();
    }
    function receive(e) {
      if (e.source === frame.contentWindow && e.data?.token === token)
        finish(e.data.error);
    }
    window.addEventListener("message", receive);
    frame.srcdoc = html.replace(
      /<head\b[^>]*>/i,
      (head) =>
        head +
        "<script>(" +
        probe.toString() +
        ")(" +
        JSON.stringify(token) +
        ")</script>",
    );
    signal?.addEventListener("abort", abort, { once: true });
    document.body.append(frame);
  });
}
