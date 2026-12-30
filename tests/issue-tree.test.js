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
