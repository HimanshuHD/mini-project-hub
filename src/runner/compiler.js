import * as esbuild from "esbuild-wasm";
import wasmURL from "esbuild-wasm/esbuild.wasm?url";
import vue from "vue/dist/vue.esm-browser.prod.js?raw";
import pinia from "../../node_modules/pinia/dist/pinia.mjs?raw";
import { bundle, resolveFile } from "./bundle";
import { strFromU8, strToU8 } from "fflate";
import { lookup } from "mrmime";
let init;
const vendors = {
  vue,
  pinia,
  "@vue/devtools-api": "export function setupDevtoolsPlugin(){}",
};
export async function compile(files) {
  const doc = new DOMParser().parseFromString(
    strFromU8(files["index.html"]),
    "text/html",
  );
  doc.querySelectorAll("base,meta[http-equiv]").forEach((e) => e.remove());
  const external = (s) => /^(?:[a-z]+:|\/\/|#)/i.test(s);
  for (const el of doc.querySelectorAll(
    'img[src],audio[src],video[src],source[src],link[rel="stylesheet"][href],link[rel="icon"][href]',
  )) {
    const key = el.tagName === "LINK" ? "href" : "src",
      path = el.getAttribute(key);
    if (external(path)) continue;
    if (el.rel === "icon") {
      el.remove();
      continue;
    }
    const file = resolveFile(files, path);
    const data = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(
        new Blob([files[file]], {
          type: lookup(file) || "application/octet-stream",
        }),
      );
    });
    el.setAttribute(key, data);
  }
  let i = 0;
  for (const script of doc.querySelectorAll("script")) {
    const src = script.getAttribute("src");
    if (src && external(src)) continue;
    if (script.type === "module") {
      init ??= esbuild.initialize({ wasmURL });
      await init;
      const entry = src || "__entry" + ++i + ".js";
      const result = await bundle(
        esbuild.build,
        src ? files : { ...files, [entry]: strToU8(script.textContent) },
        entry,
        vendors,
      );
      script.removeAttribute("src");
      script.textContent = result.js.replace(/<\/script/gi, "<\\/script");
      if (result.css)
        doc.head.appendChild(doc.createElement("style")).textContent =
          result.css;
    } else if (src) {
      script.textContent = strFromU8(files[resolveFile(files, src)]).replace(
        /<\/script/gi,
        "<\\/script",
      );
      script.removeAttribute("src");
    }
  }
  return "<!doctype html>" + doc.documentElement.outerHTML;
}
