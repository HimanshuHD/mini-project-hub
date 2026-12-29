import { readFileSync, writeFileSync } from "node:fs";
const source = (name) => readFileSync(new URL(name, import.meta.url), "utf8");
const code = source("server.mjs")
  .replace(/import .* from ["']\.\/network\.mjs["'];?/, () =>
    source("network.mjs"),
  )
  .replace(
    /const page = readFileSync\(.*\);/,
    () =>
      'const page = Buffer.from("' +
      Buffer.from(source("index.html")).toString("base64") +
      '","base64");',
  );
if (code.includes("./network.mjs") || code.includes('new URL("index.html"'))
  throw Error("Unexpected service entry");
writeFileSync("Nearby.mjs", code);
console.log("Run node Nearby.mjs from any folder with Node 22 or later.");
