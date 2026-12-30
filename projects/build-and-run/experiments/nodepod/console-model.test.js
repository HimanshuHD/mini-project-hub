import test from "node:test";
import assert from "node:assert/strict";
import { createConsoleModel, activityFor } from "./console-model.js";
import { errorDetails, formatDiagnostic, tail } from "./diagnostics.js";
test("ANSI spinner redraw updates one live row and preserves errors", () => {
  const m = createConsoleModel();
  m.message("Command: npm ci");
  for (let i = 0; i < 500; i++)
    m.write("stdout", "\x1b[2K\r\x1b[36m⠋\x1b[0m Resolving package-" + i);
  assert.equal(m.snapshot().text, "Command: npm ci");
  assert.equal(m.snapshot().activity.label, "Resolving package-499");
  assert.equal(m.snapshot().activity.value, null);
  m.write("stdout", "\x1b[2K\r⠋ Resolving error-stack-parser");
  assert.equal(m.snapshot().activity.label, "Resolving error-stack-parser");
  m.write("stdout", "\x1b[2K\r✖ Failed to fetch package\n");
  m.write("stderr", "npm ERR! Failed to fetch\n");
  m.message("Exit: npm ci: 1");
  assert.match(
    m.snapshot().text,
    /✖ Failed to fetch package\nstderr: npm ERR!/,
  );
  assert.equal(m.snapshot().activity, null);
  assert.doesNotMatch(m.snapshot().text, /package-498|\x1b/);
});
test("percentage and bytes update a determinate bar, not history", () => {
  const m = createConsoleModel();
  m.write("stdout", "Downloading foo 10%\n");
  m.write("stdout", "Downloading foo 60%\n");
  assert.equal(m.snapshot().activity.value, 60);
  assert.equal(m.snapshot().text, "");
  m.write("stdout", "Downloading foo 1 MiB / 2 MiB\n");
  assert.equal(m.snapshot().activity.value, 50);
  assert.equal(activityFor("Resolving dependency"), null);
  assert.equal(activityFor("Downloading 120%"), null);
  m.message("Exit: npm ci: 0");
  assert.equal(m.snapshot().activity, null);
  assert.match(m.snapshot().text, /1 MiB \/ 2 MiB/);
});
test("split CRLF, ANSI sequences, and ordinary chunked stdout/stderr", () => {
  const m = createConsoleModel();
  m.write("stdout", "first");
  m.write("stdout", " line\r");
  m.write("stdout", "\n\x1b[");
  m.write("stdout", "31msecond\x1b[0");
  m.write("stdout", "m line\n");
  m.write("stderr", "error");
  m.write("stderr", " detail\n");
  m.message("Command: next");
  assert.equal(
    m.snapshot().text,
    "stdout: first line\nstdout: second line\nstderr: error detail\nCommand: next",
  );
  m.reset();
  assert.deepEqual(m.snapshot(), { text: "", activity: null });
});
test("bounded history and diagnostics retain the latest provider text and real cause", () => {
  const m = createConsoleModel(3);
  for (let i = 0; i < 10; i++) m.write("stdout", "line " + i + "\n");
  assert.equal(
    m.snapshot().text,
    "stdout: line 7\nstdout: line 8\nstdout: line 9",
  );
  const e = new Error("outer", { cause: new TypeError("inner") });
  const d = errorDetails(e);
  assert.match(d.stack, /Error: outer/);
  assert.match(d.cause.stack, /TypeError: inner/);
  const record = formatDiagnostic({
    command: "npm ci",
    exitCode: 1,
    elapsedMs: 40,
    stderr: "provider error",
    error: d,
  });
  assert.match(record, /Exit code: 1/);
  assert.match(record, /provider error/);
  assert.match(record, /TypeError: inner/);
  assert.equal(tail("x".repeat(70000)).length, 65536);
});

test("readable report suppresses redraws while raw copy preserves provider output", () => {
  const record = {
    stage: "Command",
    stdout: "\x1b[2K\r⠋ Resolving one\x1b[2K\r⠋ Resolving two\n",
    stderr: "\x1b[31mError: details\x1b[0m\n",
  };
  const clean = formatDiagnostic(record);
  assert.doesNotMatch(clean, /Resolving one|\x1b/);
  assert.match(clean, /Resolving two/);
  assert.match(clean, /Error: details/);
  assert.match(
    formatDiagnostic(record, { raw: true }),
    /\x1b\[2K\r⠋ Resolving one/,
  );
});
