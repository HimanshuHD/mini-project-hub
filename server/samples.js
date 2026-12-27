import { readFile } from "node:fs/promises";
import { zipSync, strToU8 } from "fflate";

// Starter apps are archived and go through the same build queue as imports.
export async function sampleZip(name) {
  const src = await readFile(
    new URL("../samples/" + name.split(" ")[0] + ".js", import.meta.url),
  );
  const vue = name === "Focus Timer";
  const classic = name === "Solar Drift";
  const html =
    '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>' +
    name +
    '</title><style>*{box-sizing:border-box}body{margin:0;font-family:system-ui}canvas{display:block;width:100vw;height:100dvh}button,input{cursor:pointer}</style><div id="app"></div><script ' +
    (classic ? "" : 'type="module"') +
    ' src="./main.js"></script></html>';
  const files = { "index.html": strToU8(html), "main.js": src };
  if (!classic)
    files["package.json"] = strToU8(
      JSON.stringify(
        {
          name: name.toLowerCase().replace(" ", "-"),
          private: true,
          type: "module",
          scripts: { dev: "vite", build: "vite build" },
          dependencies: vue ? { vue: "^3.5.0" } : {},
          devDependencies: { vite: "^7.3.0" },
        },
        null,
        2,
      ),
    );
  return Buffer.from(zipSync(files));
}
