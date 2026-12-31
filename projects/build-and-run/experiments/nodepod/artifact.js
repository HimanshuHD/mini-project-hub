// Single-entry trusted fixture output only. Never serve another app's origin,
// dev server, arbitrary assets, or dynamic chunks through this experiment.
export const policy =
  "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; connect-src 'none'; base-uri 'none'; form-action 'none'";
const root = "/home/project/dist/";
// Nodepod 1.11.2 has emitted ".assets/..." for Vite's base "./".
// Vite also defaults to base "/" (e.g. React/TypeScript without a config).
// Interpret exactly these four forms as local build references, not URLs.
// Never resolve arbitrary URLs or paths outside the built assets directory.
export function resolveArtifactPath(path, extension) {
  if (extension !== "css" && extension !== "js")
    throw Error("Unsupported artifact extension");
  if (typeof path !== "string")
    throw Error("Unsupported artifact path: " + path);
  const normalized = path.replace(/^(?:\.\/?|\/)?assets\//, "assets/");
  if (
    !new RegExp("^assets/[a-zA-Z0-9_.-]+\\." + extension + "$").test(normalized)
  )
    throw Error("Unsupported artifact path: " + path);
  return root + normalized;
}
async function readAsset(fs, path, extension) {
  const resolved = resolveArtifactPath(path, extension);
  try {
    return await fs.readFile(resolved, "utf8");
  } catch (cause) {
    throw new Error(
      "Built artifact missing or unreadable: " +
        path +
        " (resolved to " +
        resolved +
        ")",
      { cause },
    );
  }
}
// Serialized into each sandbox document. This is deliberately a small,
// method-based, per-document facade, not the host's persistent Storage API.
function installPreviewStorage() {
  if (window.origin !== "null") return;
  try {
    if (window.localStorage) return;
  } catch (error) {
    if (error.name !== "SecurityError") throw error;
  }
  const entries = new Map();
  let chars = 0;
  const storage = Object.freeze({
    get length() {
      return entries.size;
    },
    key(index) {
      return [...entries.keys()][Number(index) >>> 0] ?? null;
    },
    getItem(key) {
      return entries.get(String(key)) ?? null;
    },
    setItem(key, value) {
      key = String(key);
      value = String(value);
      const old = entries.get(key);
      const size =
        chars -
        (old === undefined ? 0 : key.length + old.length) +
        key.length +
        value.length;
      if (size > 65536 || (old === undefined && entries.size >= 256))
        throw new DOMException(
          "Preview storage limit exceeded",
          "QuotaExceededError",
        );
      entries.set(key, value);
      chars = size;
    },
    removeItem(key) {
      key = String(key);
      if (entries.has(key)) {
        chars -= key.length + entries.get(key).length;
        entries.delete(key);
      }
    },
    clear() {
      entries.clear();
      chars = 0;
    },
  });
  Object.defineProperty(window, "localStorage", {
    value: storage,
    configurable: false,
    writable: false,
  });
}

export async function artifactHTML(fs) {
  const doc = new DOMParser().parseFromString(
    await fs.readFile(root + "index.html", "utf8"),
    "text/html",
  );
  if (doc.querySelector("base,iframe,object,embed,meta[http-equiv]"))
    throw Error("Unsupported artifact markup");
  const scripts = [...doc.querySelectorAll("script")];
  if (
    scripts.length !== 1 ||
    scripts[0].type !== "module" ||
    !scripts[0].hasAttribute("src")
  )
    throw Error("Expected a single built module");
  for (const link of doc.querySelectorAll("link")) {
    if (link.rel !== "stylesheet")
      throw Error("Unsupported artifact link: " + link.rel);
    const css = await readAsset(fs, link.getAttribute("href"), "css");
    if (/<\/style/i.test(css)) throw Error("Unsafe style content");
    const style = doc.createElement("style");
    style.textContent = css;
    link.replaceWith(style);
  }
  const js = await readAsset(fs, scripts[0].getAttribute("src"), "js");
  if (/<\/script/i.test(js)) throw Error("Unsafe script content");
  scripts[0].removeAttribute("src");
  scripts[0].removeAttribute("crossorigin");
  scripts[0].textContent = js;
  const meta = doc.createElement("meta");
  meta.httpEquiv = "Content-Security-Policy";
  meta.content = policy;
  doc.head.prepend(meta);
  // Same bootstrap in the hidden readiness probe and displayed artifact.
  // The CSP is already in force, and nothing is sent to the host document.
  const bootstrap = doc.createElement("script");
  bootstrap.textContent = "(" + installPreviewStorage.toString() + ")();";
  scripts[0].before(bootstrap);
  return "<!doctype html>" + doc.documentElement.outerHTML;
}

// srcdoc inherits its parent's base URL. Hash routers then try to update
// the parent's URL and may reload it inside the iframe on History errors.
// A data document is self-contained and intrinsically opaque, unlike a
// host-created blob URL. Inline assets are already validated/extracted above.
export function artifactDocumentURL(html) {
  const bytes = new TextEncoder().encode(html);
  if (bytes.length > 8 * 1024 * 1024)
    throw Error("Built preview exceeds 8 MiB document limit");
  const chunks = [];
  for (let i = 0; i < bytes.length; i += 32768)
    chunks.push(String.fromCharCode(...bytes.subarray(i, i + 32768)));
  return "data:text/html;charset=utf-8;base64," + btoa(chunks.join(""));
}

export function showArtifact(frame, html = null, hash = "") {
  const url = html === null ? "about:blank" : artifactDocumentURL(html);
  frame.setAttribute("sandbox", "allow-scripts");
  frame.removeAttribute("srcdoc");
  frame.src =
    url +
    (html !== null && typeof hash === "string" && hash.startsWith("#")
      ? hash.slice(0, 2048)
      : "");
}

// Runs inside the opaque-origin probe frame, before the app module executes.
// Keep this function self-contained: its source is serialized into the preview document.
function frameStartup(token, requireMarker) {
  const diagnostics = [];
  let fatal = false,
    loadedAt = null,
    finished = false;
  const started = performance.now();
  const documentURL = location.href.split("#")[0];
  // Do not dump a base64 copy of the application into diagnostic stacks.
  const bounded = (value) =>
    String(value ?? "")
      .replaceAll(documentURL, "preview-document")
      .slice(0, 1500);
  function send(phase, details = {}) {
    parent.postMessage(
      { type: "nodepod-fixture-startup", token, phase, ...details },
      "*",
    );
  }
  send("started");
  addEventListener(
    "pagehide",
    () => {
      if (!finished) send("navigation", { diagnostics });
    },
    { once: true },
  );
  function record(kind, message, stack, isFatal = false) {
    if (isFatal) fatal = true;
    if (diagnostics.length >= 8) diagnostics.shift();
    diagnostics.push({
      kind,
      message: bounded(message),
      stack: bounded(stack),
    });
  }
  addEventListener(
    "error",
    (event) => {
      record(
        "runtime error",
        event.message || "Resource/module loading failed",
        event.error?.stack ||
          [event.filename, event.lineno, event.colno].join(":"),
        true,
      );
    },
    true,
  );
  addEventListener("unhandledrejection", (event) => {
    record(
      "unhandled rejection",
      event.reason?.message || event.reason,
      event.reason?.stack,
      true,
    );
  });
  addEventListener("securitypolicyviolation", (event) => {
    record(
      "CSP violation",
      event.violatedDirective + ": " + event.blockedURI,
      "",
    );
  });
  // Frameworks can catch an exception and log it instead of bubbling it.
  for (const level of ["error", "warn"]) {
    const original = console[level];
    console[level] = (...args) => {
      record(
        "console." + level,
        args.map((arg) => bounded(arg?.message ?? arg)).join(" "),
        args.find((arg) => arg?.stack)?.stack,
      );
      original.apply(console, args);
    };
  }
  addEventListener(
    "load",
    () => {
      loadedAt = performance.now();
      send("loaded");
    },
    { once: true },
  );
  function inspect() {
    const marker = document.querySelector('[data-testid="ready"]');
    const ready = requireMarker
      ? marker?.textContent.trim() === "Fixture ready"
      : Boolean(
          document.body &&
          (document.body.innerText.trim() ||
            document.body.querySelector("canvas,svg,img,video,input,button")),
        );
    const settled = loadedAt !== null && performance.now() - loadedAt >= 600;
    const expired = performance.now() - started >= 8500;
    if (finished || !(expired || (settled && (ready || fatal)))) return;
    finished = true;
    clearInterval(timer);
    send("result", {
      ready: Boolean(ready && settled && !fatal),
      fatal,
      marker: marker ? bounded(marker.textContent.trim()) : null,
      loaded: loadedAt !== null,
      mountChildren: document.querySelector("#app")?.childElementCount ?? null,
      diagnostics,
    });
  }
  const timer = setInterval(inspect, 100);
}

export function probeFixture(html, signal, { requireMarker = true } = {}) {
  return new Promise((resolve, reject) => {
    const frame = document.createElement("iframe"),
      token = crypto.randomUUID();
    frame.setAttribute("sandbox", "allow-scripts");
    frame.style.cssText =
      "position:fixed;left:-200vw;top:0;width:800px;height:600px";
    let bridgeStarted = false,
      bridgeLoaded = false,
      frameLoads = 0,
      loadTimer,
      settled = false;
    const finish = (error) => {
      if (settled) return;
      settled = true;
      window.removeEventListener("message", receive);
      signal.removeEventListener("abort", abort);
      clearTimeout(timer);
      clearTimeout(loadTimer);
      frame.removeEventListener("load", onFrameLoad);
      frame.remove();
      error ? reject(error) : resolve();
    };
    const abort = () => finish(signal.reason || Error("Startup cancelled"));
    function onFrameLoad() {
      // The iframe load event also fires after a document replacement. The
      // active bridge must confirm its own document load. Ignore an initial
      // blank load before the bridge starts; allow message delivery ordering.
      if (bridgeStarted) frameLoads++;
      clearTimeout(loadTimer);
      loadTimer = setTimeout(() => {
        if (bridgeStarted && (!bridgeLoaded || frameLoads > 1))
          finish(
            Error(
              "Fixture left the preview document before readiness (loaded without matching sandbox bridge)",
            ),
          );
      }, 1200);
    }
    const receive = (e) => {
      const data = e.data;
      if (
        e.source !== frame.contentWindow ||
        e.origin !== "null" ||
        data?.token !== token ||
        data.type !== "nodepod-fixture-startup"
      )
        return;
      if (data.phase === "started") {
        bridgeStarted = true;
        return;
      }
      if (data.phase === "loaded") {
        bridgeLoaded = true;
        return;
      }
      if (data.phase === "navigation") {
        return finish(
          Error(
            "Fixture left the preview document before readiness (full-document navigation is unsupported)",
          ),
        );
      }
      if (data.phase !== "result") return;
      if (data.ready === true) return finish();
      const evidence = [
        "Document loaded: " + (data.loaded === true),
        "Readiness marker: " +
          (data.marker === null
            ? "missing"
            : JSON.stringify(String(data.marker).slice(0, 1500))),
        "Mount children: " +
          (Number.isInteger(data.mountChildren)
            ? data.mountChildren
            : "unknown"),
        ...(Array.isArray(data.diagnostics)
          ? data.diagnostics
              .slice(0, 8)
              .map(
                (d) =>
                  String(d?.kind).slice(0, 100) +
                  ": " +
                  String(d?.message).slice(0, 1500) +
                  (d?.stack ? "\n" + String(d.stack).slice(0, 1500) : ""),
              )
          : []),
      ];
      finish(
        new Error(
          data.fatal
            ? "Fixture runtime error"
            : requireMarker
              ? "Fixture readiness marker missing or incorrect"
              : "Uploaded artifact did not render visible content",
          { cause: new Error(evidence.join("\n")) },
        ),
      );
    };
    const timer = setTimeout(
      () =>
        finish(
          Error(
            bridgeStarted
              ? "Fixture startup timed out: diagnostic bridge started but did not finish"
              : "Fixture startup timed out: no response from sandbox diagnostic bridge",
          ),
        ),
      12000,
    );
    window.addEventListener("message", receive);
    frame.addEventListener("load", onFrameLoad);
    signal.addEventListener("abort", abort, { once: true });
    if (signal.aborted) return abort();
    const doc = new DOMParser().parseFromString(html, "text/html");
    const bridge = doc.createElement("script");
    bridge.textContent =
      "(" +
      frameStartup.toString() +
      ")(" +
      JSON.stringify(token) +
      "," +
      JSON.stringify(requireMarker) +
      ");";
    // Run after the existing CSP meta, before any application script.
    const firstScript = doc.querySelector("script");
    if (firstScript) firstScript.before(bridge);
    else doc.head.append(bridge);
    try {
      showArtifact(frame, "<!doctype html>" + doc.documentElement.outerHTML);
      document.body.append(frame);
    } catch (error) {
      finish(error);
    }
  });
}

// A display-only virtual address, never a browser protocol or HTTP proxy.
export function virtualAddress(id, hash = "") {
  return (
    "nodepod-app://" +
    encodeURIComponent(id || "project") +
    "/" +
    (typeof hash === "string" && hash.startsWith("#")
      ? hash.slice(0, 2048)
      : "")
  );
}
function previewRouteBridge(token) {
  const send = () =>
    parent.postMessage(
      { type: "nodepod-preview-route", token, hash: location.hash },
      "*",
    );
  addEventListener("hashchange", send);
  addEventListener("popstate", send);
  addEventListener("load", send, { once: true });
  // pushState/replaceState do not fire hashchange. Observe the fragment
  // without modifying application History methods.
  let previous = location.hash;
  const timer = setInterval(() => {
    if (location.hash !== previous) {
      previous = location.hash;
      send();
    }
  }, 250);
  addEventListener("pagehide", () => clearInterval(timer), { once: true });
}
export function withPreviewRoute(html, token) {
  const doc = new DOMParser().parseFromString(html, "text/html");
  const script = doc.createElement("script");
  script.textContent =
    "(" + previewRouteBridge.toString() + ")(" + JSON.stringify(token) + ");";
  const first = doc.querySelector("script");
  if (first) first.before(script);
  else doc.head.append(script);
  return "<!doctype html>" + doc.documentElement.outerHTML;
}
