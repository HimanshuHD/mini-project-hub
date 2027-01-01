import test from "node:test";
import assert from "node:assert/strict";
import {
  previewAddress,
  isDiagnostic,
  isTerminal,
} from "../src/utils/outputWorkspace.js";

test("addresses are display-only, bounded, and engine specific", () => {
  assert.equal(
    previewAddress("nodepod", "My Vue App"),
    "nodepod-app://my-vue-app/",
  );
  assert.equal(previewAddress("browser", "My App"), "browser-app://my-app/");
  assert.equal(previewAddress("", ""), "");
  assert.equal(
    previewAddress("nodepod", "https://example.com/#foo"),
    "nodepod-app://https-example-com-foo/",
  );
  assert.match(previewAddress("nodepod", "😃"), /^nodepod-app:\/\/project\/$/);
  assert.ok(previewAddress("nodepod", "x".repeat(1000)).length < 90);
});
test("runtime streams and errors are labelled without inventing a shell", () => {
  const rows = [
    { title: "$ npm install", kind: "info", channel: "terminal" },
    { title: "build failed", kind: "error", channel: "terminal" },
    { title: "warning", kind: "warn", channel: "terminal" },
    { title: "console.log", kind: "log", channel: "preview" },
    { title: "startup evidence", kind: "info", channel: "diagnostic" },
  ];
  assert.deepEqual(rows.filter(isTerminal), rows.slice(0, 3));
  assert.deepEqual(rows.filter(isDiagnostic), rows.slice(1));
});
