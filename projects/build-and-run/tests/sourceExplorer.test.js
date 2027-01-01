import test from "node:test";
import assert from "node:assert/strict";
import { EditorState } from "@codemirror/state";
import { strToU8, zipSync } from "fflate";
import {
  sourceTree,
  visibleRows,
  readSourceFile,
  languageFor,
  styleDiagnostics,
  viewerLimit,
} from "../src/services/sourceExplorer.js";
import {
  languageExtension,
  syntaxDiagnostics,
  codeHighlight,
} from "../src/services/codeLanguage.js";
import { formatCode } from "../src/services/codeFormatting.js";
import { unpack } from "../src/utils/files.js";

test("normalized tree shows folders first and only expanded descendants, no filtered dependencies", () => {
  const files = unpack(
    zipSync({
      "app/src/App.vue": strToU8("<template/>"),
      "app/src/nested/main.ts": strToU8("const a=1"),
      "app/index.html": strToU8("<html/>"),
      "app/.env": strToU8("secret"),
      "app/node_modules/test/index.js": strToU8("package"),
    }),
  );
  const tree = sourceTree(files);
  assert.deepEqual(
    tree.map((n) => n.name),
    ["src", "index.html"],
  );
  assert.deepEqual(
    visibleRows(tree, new Set()).map((n) => n.path),
    ["src", "index.html"],
  );
  assert.deepEqual(
    visibleRows(tree, new Set(["src", "src/nested"])).map((n) => n.path),
    ["src", "src/nested", "src/nested/main.ts", "src/App.vue", "index.html"],
  );
});
test("safe text reads preserve source bytes and reject unavailable, binary, oversized, unsafe and conflicting paths", () => {
  const files = {
    "index.html": strToU8("<script>alert(1)</script>"),
    bin: new Uint8Array([0, 255]),
    large: new Uint8Array(viewerLimit + 1),
  };
  assert.equal(
    readSourceFile(files, "index.html").text,
    "<script>alert(1)</script>",
  );
  for (const path of ["../test", "node_modules/x", "absent", "bin", "large"])
    assert.throws(() => readSourceFile(files, path));
  assert.throws(
    () => sourceTree({ src: strToU8("file"), "src/a": strToU8("child") }),
    /Conflicting/,
  );
  assert.throws(() => sourceTree({ "../x": strToU8("x") }), /Unsupported/);
  assert.equal(
    readSourceFile(files, "index.html").text,
    "<script>alert(1)</script>",
  );
});
test("language detection covers Vue, JS/TS, JSX/TSX, JSON, HTML, CSS, SCSS, Markdown, YAML and unknown files", () => {
  for (const [path, mode] of [
    ["App.vue", "vue"],
    ["index.js", "js"],
    ["main.cjs", "js"],
    ["main.ts", "ts"],
    ["App.jsx", "jsx"],
    ["App.tsx", "tsx"],
    ["pkg.json", "json"],
    ["index.html", "html"],
    ["main.css", "css"],
    ["main.scss", "scss"],
    ["README.md", "md"],
    ["test.yml", "yaml"],
    ["README", "text"],
  ])
    assert.equal(languageFor(path).mode, mode);
});
function inspect(text, mode) {
  const state = EditorState.create({
    doc: text,
    extensions: [
      languageExtension(mode),
      codeHighlight,
      EditorState.readOnly.of(true),
    ],
  });
  return syntaxDiagnostics(state, mode);
}
test("syntax parser flags bad JavaScript and JSON, supports Vue and excludes unsupported dialects", () => {
  assert.equal(inspect("const abc = ;", "js").diagnostics[0].severity, "error");
  assert.equal(inspect('{"abc":}', "json").diagnostics[0].severity, "error");
  assert.equal(
    inspect(
      '<template><p>{{ msg }}</p></template><script setup>const msg="ok"</script>',
      "vue",
    ).diagnostics.length,
    0,
  );
  assert.match(inspect("$var: 3px;", "scss").status, /unavailable/);
});
test("style diagnostics are bounded and use original line offsets", () => {
  const hints = styleDiagnostics("const a=1;  \nconst b=2;");
  assert.equal(hints[0].from, 10);
  assert.equal(hints[0].severity, "warning");
  assert.equal(hints[1].message, "Missing final newline");
  assert.equal(styleDiagnostics("a  \n".repeat(1000)).length, 80);
});
test("Prettier formats display copy without changing source bytes and rejects invalid or unsupported syntax", async () => {
  const bytes = strToU8("const x={a:1}"),
    files = { "main.js": bytes };
  const original = readSourceFile(files, "main.js").text;
  assert.equal(await formatCode(original, "babel"), "const x = { a: 1 };\n");
  assert.equal(readSourceFile(files, "main.js").text, original);
  assert.equal(await formatCode('{"a":1}', "json"), '{ "a": 1 }\n');
  assert.match(
    await formatCode("<template><p>{{msg}}</p></template>", "vue"),
    /{{ msg }}/,
  );
  await assert.rejects(formatCode("const x=;", "babel"));
  await assert.rejects(formatCode("plain", null));
});
