// Single-entry trusted fixture output only. Never serve another app's origin,
// dev server, arbitrary assets, or dynamic chunks through this experiment.
export const policy =
  "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; connect-src 'none'; base-uri 'none'; form-action 'none'";
const root = "/home/project/dist/";
// Nodepod 1.11.2 has emitted ".assets/..." for Vite's base "./".
// Recognize only this exact missing-slash form and normal sibling paths;
// never resolve arbitrary URLs or paths outside the built assets directory.
export function resolveArtifactPath(path, extension) {
  if (extension !== "css" && extension !== "js")
    throw Error("Unsupported artifact extension");
  if (typeof path !== "string")
    throw Error("Unsupported artifact path: " + path);
  const normalized = path.replace(/^\.\/?assets\//, "assets/");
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
  return "<!doctype html>" + doc.documentElement.outerHTML;
}

export function probeFixture(html, signal) {
  return new Promise((resolve, reject) => {
    const frame = document.createElement("iframe"),
      token = crypto.randomUUID();
    frame.setAttribute("sandbox", "allow-scripts");
    frame.style.cssText =
      "position:fixed;left:-200vw;top:0;width:800px;height:600px";
    const finish = (error) => {
      window.removeEventListener("message", receive);
      signal.removeEventListener("abort", abort);
      clearTimeout(timer);
      frame.remove();
      error ? reject(error) : resolve();
    };
    const abort = () => finish(signal.reason);
    const receive = (e) => {
      if (
        e.source === frame.contentWindow &&
        e.origin === "null" &&
        e.data?.token === token
      )
        finish(e.data.ready ? null : Error("Fixture readiness marker missing"));
    };
    const timer = setTimeout(
      () => finish(Error("Fixture startup timed out")),
      12000,
    );
    window.addEventListener("message", receive);
    signal.addEventListener("abort", abort, { once: true });
    if (signal.aborted) {
      abort();
      return;
    }
    frame.srcdoc = html.replace(
      "</body>",
      '<script>addEventListener("load",()=>setTimeout(()=>parent.postMessage({token:' +
        JSON.stringify(token) +
        ',ready:document.querySelector(\'[data-testid="ready"]\')?.textContent.trim()==="Fixture ready"},"*"),600));</script></body>',
    );
    document.body.append(frame);
  });
}
