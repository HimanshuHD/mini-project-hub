import test from "node:test";
import assert from "node:assert/strict";
import { suggestions, verifyImport } from "../src/importProject.js";
import { strToU8 } from "fflate";
const html = { "index.html": strToU8("<p>Demo</p>") };
const { fields } = suggestions(html, "demo");
const compile = async (files) => new TextDecoder().decode(files["index.html"]);
const pass = async (page) => assert.equal(page, "<p>Demo</p>");
test("failed startup prevents checkout", async () => {
  await assert.rejects(
    verifyImport(html, fields, compile, async () => {
      throw Error("startup failed");
    }),
    /startup failed/,
  );
});
test("HTML goes to projects and a separate package with tests requires admission", async () => {
  const direct = await verifyImport(html, fields, compile, pass);
  assert.equal(direct.base, "projects/");
  const source = {
    ...html,
    "package.json": strToU8('{"scripts":{"test":"node --test"}}'),
  };
  const pending = await verifyImport(source, fields, compile, pass);
  assert.equal(pending.base, ".hub-pending/");
  assert.equal(pending.staged, true);
  assert.equal(pending.output["package.json"], source["package.json"]);
  await assert.rejects(
    verifyImport({ ...direct.output, ...source }, fields, compile, pass),
    /Include package.json/,
  );
});
