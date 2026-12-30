import test from "node:test";
import assert from "node:assert/strict";
import { sync, phases, planFor } from "../scripts/issue-tree.js";
const body =
  "## Overview\n- [ ] Ignore\n## Phase 1 — Design\n- [ ] Analyze\n  - [ ] Verify\n- [x] Done\n## Phase 2 — Implement\n- [ ] Develop\n## Definition of done\n- [ ] Ignore";
function fixture() {
  const issues = [{ number: 22, id: 9022, title: "Runner", body }];
  const parents = new Map(),
    writes = [],
    log = [];
  const api = async (path, data) => {
    if (path.startsWith("?")) return issues;
    const id = Number(path.split("/")[1]);
    if (!data) return issues.find((i) => i.number === parents.get(id)) || null;
    writes.push([path, data]);
    if (!path) {
      const item = {
        number: 22 + issues.length,
        id: 9022 + issues.length,
        ...data,
      };
      issues.push(item);
      return item;
    }
    assert.equal(path, "/" + id + "/sub_issues");
    assert.equal(data.replace_parent, false);
    const child = issues.find((i) => i.id === data.sub_issue_id);
    assert.ok(child);
    parents.set(child.number, id);
    return child;
  };
  return {
    issues,
    parents,
    writes,
    log,
    api,
    run: (options = {}, fn = api) =>
      sync({ source: "issue", parent: "22", ...options }, fn, (...row) =>
        log.push(row),
      ),
  };
}
test("preview ignores unrelated, completed and fenced items, no writes", async () => {
  const f = fixture();
  f.issues[0].body += "\n~~~\n## Phase 3\n- [ ] Fenced\n~~~";
  assert.equal((await f.run()).length, 6);
  assert.equal(f.writes.length, 0);
  assert.deepEqual(
    f.log.map((x) => x[0]),
    [0, 1, 2, 3, 1, 2],
  );
});
test("phase scaffold then expand only one branch, with native numeric IDs and no overwrite on retry", async () => {
  const f = fixture();
  await f.run({ phases_only: true, apply: true });
  assert.equal(f.issues.length, 3);
  f.issues[1].title = "Edited by owner";
  await f.run({ phase: "1", apply: true });
  assert.deepEqual(
    [...f.parents],
    [
      [23, 22],
      [24, 22],
      [25, 23],
      [26, 25],
    ],
  );
  f.issues.at(-1).state = "closed";
  const count = f.writes.length;
  await f.run({ phase: "1", apply: true });
  assert.equal(f.writes.length, count);
  assert.equal(f.issues[1].title, "Edited by owner");
});
test("a failed attachment is repaired without creating another issue", async () => {
  const f = fixture();
  const options = { source: "single", child: "Check workflow", apply: true };
  await assert.rejects(
    f.run(options, (p, d) => {
      if (p.endsWith("sub_issues")) throw Error("interrupted");
      return f.api(p, d);
    }),
    /interrupted/,
  );
  await f.run(options);
  assert.equal(f.issues.length, 2);
  assert.equal(f.parents.get(23), 22);
});
test("single existing issue is attached once, never moved or made its own ancestor", async () => {
  const f = fixture();
  f.issues.push(
    { number: 50, id: 150, title: "Existing" },
    { number: 51, id: 151, title: "Other" },
  );
  const options = { source: "single", child: "#50", apply: true };
  await f.run(options);
  await f.run(options);
  assert.equal(f.writes.length, 1);
  await assert.rejects(f.run({ ...options, parent: "51" }), /another parent/);
  await assert.rejects(
    f.run({ ...options, parent: "50", child: "#22" }),
    /Cycle/,
  );
  assert.equal(f.writes.length, 1);
});
test("saved Markdown creates a new root and nested children and supports reruns", async () => {
  const f = fixture(),
    opts = { source: "plan", plan: "example", parent: "", apply: true };
  await f.run(opts);
  assert.equal(f.issues.length, 9);
  assert.equal(f.parents.size, 7);
  await f.run(opts);
  assert.equal(f.issues.length, 9);
});
test("invalid inputs and ambiguous titles fail before writes", async () => {
  const f = fixture();
  await assert.rejects(f.run({ parent: "0" }));
  await assert.rejects(f.run({ phase: "99" }));
  await assert.rejects(planFor({ source: "plan", plan: "../private" }));
  assert.throws(() => phases("## Phase 1\n    - [ ] Wrong"));
  f.issues.push({ number: 43, id: 143, title: "Develop" });
  await assert.rejects(f.run({ apply: true }), /already exists/);
  assert.equal(f.writes.length, 0);
});
test("existing unmarked child is reused by title under its own parent", async () => {
  const f = fixture();
  f.issues.push({ number: 23, id: 44, title: "Existing" });
  f.parents.set(23, 22);
  await f.run({ source: "single", child: "Existing", apply: true });
  assert.equal(f.writes.length, 0);
});

const detailed = { source: "project", project: "build-and-run", parent: "" };
test("project mode previews full briefs and sends them unchanged under the existing parent", async () => {
  const f = fixture();
  const rows = await f.run(detailed);
  assert.equal(rows.length, 25);
  assert.deepEqual(
    rows[0].item.children.map((p) => p.children.length),
    [6, 8, 7],
  );
  assert.equal(f.writes.length, 0);
  await f.run({ ...detailed, apply: true });
  assert.equal(f.issues.length, 25);
  assert.equal(f.parents.size, 24);
  assert.equal(f.issues[0].body, body);
  for (const row of rows.slice(1)) {
    const created = f.issues.find((i) => i.title === row.item.title);
    assert.ok(created.body.endsWith(row.item.body));
    assert.match(created.body, /## Acceptance criteria/);
    assert.match(created.body, /## Verification/);
    assert.doesNotMatch(created.body, /Confirm scope and acceptance criteria/);
  }
  assert.match(f.issues[1].body, /```mermaid/);
  const count = f.writes.length;
  f.issues[2].body += "\nManual edit";
  await f.run({ ...detailed, apply: true });
  assert.equal(f.writes.length, count);
  assert.ok(f.issues[2].body.endsWith("Manual edit"));
});
test("phase-only and legacy checklist runs share the same issue identities", async () => {
  const f = fixture();
  const root = await planFor(detailed);
  f.issues[0].body = root.children
    .map(
      (c) =>
        "## " +
        c.title +
        "\n" +
        c.children.map((t) => "- [ ] " + t.title).join("\n"),
    )
    .join("\n");
  await f.run({ apply: true, phases_only: true });
  const original = f.issues[1].body;
  await f.run({ ...detailed, phase: "1", apply: true });
  assert.equal(f.issues.length, 10);
  assert.equal(f.issues[1].body, original);
  await f.run({ apply: true, phase: "1" });
  assert.equal(f.issues.length, 10);
  const preview = await f.run({ ...detailed, phases_only: true });
  assert.equal(preview.length, 4);
});
test("rejects unsafe project names and mixed modes before writes", async () => {
  const f = fixture();
  for (const input of [
    { project: "../demo" },
    { phase: "4" },
    { parent: "22" },
    { child: "new" },
    { plan: "example" },
    { source: "issue" },
  ]) {
    await assert.rejects(f.run({ ...detailed, apply: true, ...input }));
  }
  assert.equal(f.writes.length, 0);
});

import { mkdtemp, writeFile, mkdir, rm } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { projectPlan } from "../scripts/project-issues.js";
test("new parent templates, optional references and malformed task bodies", async (t) => {
  const base = await mkdtemp(join(tmpdir(), "briefs-"));
  t.after(() => rm(base, { recursive: true, force: true }));
  const dir = join(base, "demo/issues");
  await mkdir(join(dir, "phase-2"), { recursive: true });
  await writeFile(join(dir, "parent.md"), "# Demo\n\nA full parent body.");
  await writeFile(
    join(dir, "phase-2/phase.md"),
    "# Second phase\n<!-- issue: 123 -->\n\nKeep original.",
  );
  const path = join(dir, "phase-2/task.md");
  await writeFile(path, "# Task\n");
  await assert.rejects(projectPlan("demo", "", false, base), /Invalid title/);
  await writeFile(path, "# Task\n\n## Goal\n\n- [ ] Test");
  const root = await projectPlan("demo", "", false, base);
  assert.equal(root.number, undefined);
  assert.equal(root.body, "A full parent body.");
  assert.equal(root.children[0].number, 123);
  assert.equal(root.children[0].children[0].body, "## Goal\n\n- [ ] Test");
});
