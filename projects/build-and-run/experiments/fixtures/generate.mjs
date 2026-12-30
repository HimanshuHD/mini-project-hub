// Source-only repeatable fixtures. Run from anywhere: node generate.mjs --output /tmp/runner-fixtures
// Intentional unsupported features compare browser compiler and actual npm engine.
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { resolve, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { zipSync, strToU8 } from "fflate";
const exec = promisify(execFile);
const here = dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const oi = args.indexOf("--output");
if (oi < 0 || !args[oi + 1])
  throw Error("Pass --output <new or existing fixture output directory>");
const output = resolve(args[oi + 1]);
const refresh = args.includes("--refresh-locks");
const portable = args.includes("--nodepod-portable-tests");
if (portable && refresh)
  throw Error("Portable lab fixtures reuse the original locks");
const versions = {
  vite: "7.3.8",
  vue: "3.5.48",
  pinia: "3.0.4",
  "@vitejs/plugin-vue": "6.1.2",
  "vue-router": "4.6.4",
  react: "19.2.0",
  "react-dom": "19.2.0",
  sass: "1.97.0",
};
const html = (title, main = "/src/main.js") =>
  `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title></head><body><main id="app"></main><script type="module" src="${main}"></script></body></html>`;
const logic = "export const next = (count) => count + 1;\n";
const test =
  'import test from "node:test";\nimport assert from "node:assert/strict";\nimport { next } from "../src/logic.mjs";\ntest("increment",()=>assert.equal(next(4),5));\n';
const css =
  "body{font:18px system-ui;background:#edf3fa;color:#182b42;padding:24px}button{padding:10px;border:1px solid #234;border-radius:6px;background:white}";
const vueApp = (title) =>
  `<script setup>import {ref} from "vue";import {next} from "./logic.mjs";const count=ref(0)</script><template><h1>${title}</h1><button @click="count=next(count)">Count: {{count}}</button><p data-testid="ready">Fixture ready</p></template><style>${css}</style>\n`;
const vueConfig =
  'import {defineConfig} from "vite";import vue from "@vitejs/plugin-vue";export default defineConfig({plugins:[vue()],base:"./"});\n';
const vueMain =
  'import {createApp} from "vue";import App from "./App.vue";createApp(App).mount("#app");\n';
function npmFixture(id, title, dependencies, dev, extra) {
  return {
    id,
    title,
    files: {
      "index.html": html(title),
      "package.json":
        JSON.stringify(
          {
            name: id,
            version: "1.0.0",
            private: true,
            type: "module",
            scripts: {
              dev: "vite --host 0.0.0.0",
              build: "vite build",
              test: portable
                ? "node scripts/check-increment.mjs"
                : "node --test",
              ...(portable ? { "test:node": "node --test" } : {}),
            },
            dependencies: Object.fromEntries(
              dependencies.map((x) => [x, versions[x]]),
            ),
            devDependencies: Object.fromEntries(
              dev.map((x) => [x, versions[x]]),
            ),
          },
          null,
          2,
        ) + "\n",
      "src/logic.mjs": logic,
      "test/logic.test.mjs": test,
      ...(portable
        ? {
            "scripts/check-increment.mjs":
              'import { next } from "../src/logic.mjs";\nconst actual = next(4);\nif (actual !== 5) throw new Error("increment: expected 5, received " + actual);\nconsole.log("PASS increment: next(4) === 5");\n',
          }
        : {}),
      ...extra,
    },
  };
}
function vueFixture(id, title, deps = [], extra = {}) {
  return npmFixture(
    id,
    title,
    ["vue", ...deps],
    ["vite", "@vitejs/plugin-vue"],
    {
      "vite.config.js": vueConfig,
      "src/main.js": vueMain,
      "src/App.vue": vueApp(title),
      ...extra,
    },
  );
}
const fixtures = [
  {
    id: "vanilla",
    title: "Vanilla HTML/CSS/JS",
    files: {
      "index.html":
        '<!doctype html><html><head><meta charset="utf-8"><title>Vanilla HTML/CSS/JS</title><link rel="stylesheet" href="style.css"></head><body><h1>Vanilla HTML/CSS/JS</h1><button id="counter">Count: 0</button><p data-testid="ready">Fixture ready</p><script src="script.js"></script></body></html>',
      "style.css": css,
      "script.js":
        'let count=0;document.querySelector("#counter").addEventListener("click",e=>e.target.textContent="Count: "+(++count));',
    },
  },
  vueFixture("vue-vite", "Vue 3 + Vite", [], {
    "src/main.js":
      vueMain +
      'if(document.querySelector("[data-testid=ready]")?.textContent==="Fixture ready") window.parent.postMessage({type:"runner-fixture-ready"},"*");\n',
  }),
  vueFixture("vue-pinia", "Vue + Pinia", ["pinia"], {
    "src/main.js":
      'import {createApp} from "vue";import {createPinia} from "pinia";import App from "./App.vue";createApp(App).use(createPinia()).mount("#app");',
    "src/App.vue":
      '<script setup>import {defineStore} from "pinia";import {next} from "./logic.mjs";const useCounter=defineStore("counter",{state:()=>({count:0}),actions:{inc(){this.count=next(this.count)}}});const store=useCounter()</script><template><h1>Vue + Pinia</h1><button @click="store.inc()">Count: {{store.count}}</button><p data-testid="ready">Fixture ready</p></template>',
  }),
  vueFixture("vue-router", "Vue + Vue Router", ["vue-router"], {
    "src/main.js":
      'import {createApp,h} from "vue";import {createRouter,createWebHashHistory} from "vue-router";import App from "./App.vue";const router=createRouter({history:createWebHashHistory(),routes:[{path:"/",component:{render:()=>h("p","Home route")}},{path:"/about",component:{render:()=>h("p","About route")}}]});createApp(App).use(router).mount("#app");',
    "src/App.vue":
      '<template><h1>Vue + Vue Router</h1><router-link to="/">Home</router-link> <router-link to="/about">About</router-link><router-view/><p data-testid="ready">Fixture ready</p></template>',
  }),
  npmFixture("react-jsx", "React + JSX", ["react", "react-dom"], ["vite"], {
    "index.html": html("React + JSX", "/src/main.jsx"),
    "src/main.jsx":
      'import React,{useState} from "react";import {createRoot} from "react-dom/client";import {next} from "./logic.mjs";function App(){const [count,setCount]=useState(0);return <><h1>React + JSX</h1><button onClick={()=>setCount(next(count))}>Count: {count}</button><p data-testid="ready">Fixture ready</p></>}createRoot(document.getElementById("app")).render(<App/>);',
  }),
  npmFixture("typescript", "TypeScript", [], ["vite"], {
    "index.html": html("TypeScript", "/src/main.ts"),
    "src/main.ts":
      'import {next} from "./logic.mjs";const root:HTMLElement=document.getElementById("app")!;let count:number=0;root.innerHTML="<h1>TypeScript</h1><button>Count: 0</button><p data-testid=ready>Fixture ready</p>";root.querySelector("button")!.onclick=(e)=>{(e.target as HTMLButtonElement).textContent="Count: "+(count=next(count));};',
  }),
  npmFixture("scss", "SCSS", ["vue"], ["vite", "@vitejs/plugin-vue", "sass"], {
    "vite.config.js": vueConfig,
    "src/main.js": vueMain,
    "src/App.vue": vueApp("SCSS").replace(
      "<style>" + css,
      '<style lang="scss">$accent: #174c7a; main { color: $accent; button { border: 2px solid $accent; } }',
    ),
  }),
  npmFixture("custom-vite", "Custom Vite plugins", [], ["vite"], {
    "vite.config.js": `import {defineConfig} from "vite"; export default defineConfig({base:"./",plugins:[{name:"fixture-virtual",resolveId(id){if(id==="virtual:fixture-message")return "fixture:message"},load(id){if(id==="fixture:message")return 'export default "Virtual module ready"'}}]});`,
    "src/main.js":
      'import message from "virtual:fixture-message";document.querySelector("#app").innerHTML="<h1>Custom Vite plugins</h1><p>"+message+"</p><p data-testid=ready>Fixture ready</p>";',
  }),
  npmFixture("large-project", "Large project", [], ["vite"], {
    "src/main.js":
      Array.from(
        { length: 320 },
        (_, i) => `import {value as v${i}} from "./modules/m${i}.js";`,
      ).join("\n") +
      "\nconst total=[" +
      Array.from({ length: 320 }, (_, i) => "v" + i).join(",") +
      '].reduce((a,b)=>a+b,0);document.querySelector("#app").innerHTML="<h1>Large project</h1><p>320 modules, checksum "+total+"</p><p data-testid=ready>Fixture ready</p>";',
    ...Object.fromEntries(
      Array.from({ length: 320 }, (_, i) => [
        `src/modules/m${i}.js`,
        `export const value = ${i};\n`,
      ]),
    ),
  }),
];
await mkdir(output, { recursive: true });
async function generate(f) {
  const safe = f.title.replaceAll("/", "-");
  const dir = join(output, f.id);
  await mkdir(dir, { recursive: true });
  f.files["README.md"] =
    `# ${f.title}\n\nBuild and Run feasibility fixture; source only, no credentials or node_modules.\n\n${f.files["package.json"] ? "Run npm ci, npm test, npm run build, npm run dev locally. The test checks shared increment logic; the browser preview separately verifies rendering." : "Open index.html or upload this ZIP. No npm commands needed."}\n\nExpected heading: ${f.title}. Ready marker: Fixture ready.\n${portable && f.files["package.json"] ? "\nNodepod variant: npm test executes the same assertion directly, without the native Node test-runner CLI. npm run test:node probes the original node --test capability separately.\n" : ""}`;
  for (const [path, data] of Object.entries(f.files)) {
    await mkdir(dirname(join(dir, path)), { recursive: true });
    await writeFile(join(dir, path), data);
  }
  if (f.files["package.json"]) {
    const lockPath = join(here, "locks", f.id + ".json");
    if (refresh) {
      await exec(
        "npm",
        [
          "install",
          "--package-lock-only",
          "--ignore-scripts",
          "--no-audit",
          "--no-fund",
        ],
        { cwd: dir, timeout: 120000 },
      );
      const lock = JSON.parse(
        await readFile(join(dir, "package-lock.json"), "utf8"),
      );
      await writeFile(lockPath, JSON.stringify(lock) + "\n");
    }
    f.files["package-lock.json"] = await readFile(lockPath, "utf8");
    await writeFile(
      join(dir, "package-lock.json"),
      f.files["package-lock.json"],
    );
  }
  const archive = zipSync(
    Object.fromEntries(
      Object.entries(f.files)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([p, d]) => [p, strToU8(d)]),
    ),
  );
  await writeFile(join(output, safe + ".zip"), archive);
  return {
    id: f.id,
    title: f.title,
    filename: safe + ".zip",
    files: Object.keys(f.files).length,
    bytes: archive.length,
  };
}
const results = await Promise.all(fixtures.map(generate));
await writeFile(
  join(output, "fixtures.json"),
  JSON.stringify(results, null, 2) + "\n",
);
console.log(results);
