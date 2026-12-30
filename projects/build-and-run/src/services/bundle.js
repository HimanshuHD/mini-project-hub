import {
  parse,
  compileScript,
  compileStyle,
  compileTemplate,
} from "@vue/compiler-sfc";
import { strFromU8 } from "fflate";
export function resolveFile(files, path, from = "") {
  const base = path.startsWith("/") ? [] : from.split("/").slice(0, -1);
  for (const bit of path.split("/")) {
    if (!bit || bit === ".") continue;
    if (bit === "..") {
      if (!base.length) throw Error("Path outside project");
      base.pop();
    } else base.push(bit);
  }
  const k = base.join("/");
  for (const candidate of [
    k,
    k + ".js",
    k + ".ts",
    k + ".vue",
    k + "/index.js",
    "public/" + k,
  ])
    if (Object.hasOwn(files, candidate)) return candidate;
  throw Error("Missing file or unsupported dependency: " + path);
}
export async function bundle(build, files, entry, vendors, report = () => {}) {
  let counter = 0;
  const result = await build({
    entryPoints: [entry],
    bundle: true,
    write: false,
    outdir: "out",
    format: "iife",
    minify: true,
    logLevel: "silent",
    define: {
      "process.env.NODE_ENV": '"production"',
      "import.meta.env.BASE_URL": '"./"',
      "import.meta.env.PROD": "true",
      "import.meta.env.DEV": "false",
    },
    plugins: [
      {
        name: "zip",
        setup(ctx) {
          ctx.onResolve({ filter: /.*/ }, ({ path, importer }) => {
            if (Object.hasOwn(vendors, path))
              return { path, namespace: "vendor" };
            return {
              path: resolveFile(files, path.replace(/^@\//, "/src/"), importer),
              namespace: "project",
            };
          });
          ctx.onLoad({ filter: /.*/, namespace: "vendor" }, ({ path }) => ({
            contents: vendors[path],
          }));
          ctx.onLoad({ filter: /.*/, namespace: "project" }, ({ path }) => {
            report(
              path.endsWith(".vue")
                ? "Compile Vue component"
                : "Resolve module",
              path,
            );
            const ext = path.split(".").pop();
            if (ext === "vue") {
              const { descriptor: d, errors } = parse(strFromU8(files[path]), {
                filename: path,
              });
              if (errors.length) throw errors[0];
              const id = "data-v-" + ++counter;
              if (!d.scriptSetup && !d.script)
                d.script = {
                  type: "script",
                  content: "export default {}",
                  attrs: {},
                };
              const js = compileScript(d, {
                id,
                inlineTemplate: true,
                genDefaultAs: "__component",
              });
              let code = js.content;
              if (!d.scriptSetup && d.template) {
                const t = compileTemplate({
                  source: d.template.content,
                  filename: path,
                  id,
                  scoped: d.styles.some((s) => s.scoped),
                });
                if (t.errors.length) throw t.errors[0];
                code += "\n" + t.code + "\n__component.render=render;";
              }
              for (const style of d.styles) {
                if (style.lang) throw Error("Only plain CSS is supported.");
                const css = compileStyle({
                  source: style.content,
                  filename: path,
                  id,
                  scoped: style.scoped,
                });
                if (css.errors.length) throw css.errors[0];
                code +=
                  '\n document.head.appendChild(document.createElement("style")).textContent=' +
                  JSON.stringify(css.code) +
                  ";";
                if (style.scoped)
                  code += "\n__component.__scopeId=" + JSON.stringify(id) + ";";
              }
              return {
                contents: code + "\nexport default __component;",
                loader:
                  (d.scriptSetup || d.script)?.lang === "ts" ? "ts" : "js",
              };
            }
            return {
              contents: files[path],
              loader: ["ts", "css", "json", "jsx", "tsx"].includes(ext)
                ? ext
                : /^(js|mjs)$/.test(ext)
                  ? "js"
                  : "dataurl",
            };
          });
        },
      },
    ],
  });
  return Object.fromEntries(
    result.outputFiles.map((f) => [f.path.split(".").pop(), f.text]),
  );
}
