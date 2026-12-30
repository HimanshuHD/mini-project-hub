import { projectPlan } from "./project-issues.js";
import { createHash } from "node:crypto";
import { readFile, appendFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";

const norm = (s) => s.trim().replace(/\s+/g, " ").toLowerCase();
const digest = (s) => createHash("sha256").update(s).digest("hex").slice(0, 32);
const number = (s) => {
  if (!/^[1-9]\d*$/.test(s) || !Number.isSafeInteger(Number(s)))
    throw Error("Enter a positive issue or phase number");
  return Number(s);
};
function node(title) {
  title = title.trim();
  if (!title || title.length > 240 || /[\r\n]/.test(title))
    throw Error("Use a single title between 1 and 240 characters");
  return /^#\d+$/.test(title)
    ? { number: number(title.slice(1)), children: [] }
    : { title, children: [] };
}

// Only phase sections are actionable. Ignore unrelated checklists and code samples.
export function phases(markdown, filter = "", only = false) {
  const results = [],
    seen = new Set();
  let current,
    stack = [],
    fence = "";
  for (const line of markdown.split(/\r?\n/)) {
    const code = line.match(/^\s*(`{3,}|~{3,})/);
    if (code) {
      if (!fence) fence = code[1];
      else if (code[1].startsWith(fence)) fence = "";
      continue;
    }
    if (fence) continue;
    if (/^#{1,6}\s/.test(line)) {
      current = null;
      stack = [];
      const match = line.match(/^##\s+(Phase\s+(\d+)\b.*)$/i);
      if (!match) continue;
      const id = number(match[2]);
      if (seen.has(id)) throw Error("Duplicate phase " + id);
      seen.add(id);
      if (filter && id !== number(filter)) continue;
      current = { ...node(match[1]), key: "phase-" + id };
      results.push(current);
      continue;
    }
    if (!current || only) continue;
    const task = line.match(/^(\s*)[-*+]\s+\[([ xX])\]\s+(.+?)\s*$/);
    if (!task) continue;
    if (task[1].length % 2 || task[1].includes("\t"))
      throw Error("Indent tasks by two spaces per level");
    const depth = task[1].length / 2;
    if (depth > stack.length) throw Error("Missing parent task");
    stack.length = depth;
    const parent = depth ? stack[depth - 1] : current;
    const item = task[2] === " " && parent ? node(task[3]) : null;
    if (item) parent.children.push(item);
    stack.push(item);
  }
  if (!results.length) throw Error("No matching ## Phase N headings");
  return results;
}

export async function planFor(input, lookup, read = readFile) {
  const {
    source = "issue",
    phase = "",
    parent = "",
    plan = "",
    child = "",
    phases_only = false,
  } = input;
  if (source === "project") {
    if (parent || child || plan)
      throw Error(
        "Project mode uses only the project slug and optional phase filters",
      );
    return projectPlan(input.project || "", phase, phases_only);
  }
  if (input.project) throw Error("Project slug requires project mode");
  if (source === "plan") {
    if (parent || child || !/^[a-z0-9][a-z0-9-]{0,70}$/.test(plan))
      throw Error("Use a plan name only, without a path or extension");
    const md = await read(".github/issue-plans/" + plan + ".md", "utf8");
    const first = md
      .trimStart()
      .split(/\r?\n/)[0]
      .match(/^# (.+)$/);
    if (!first) throw Error("Plan must start with # Title or # #123");
    const root = node(first[1]);
    return {
      ...root,
      key: root.number ? "issue-" + root.number : "plan-" + plan,
      children: phases(md, phase, phases_only),
    };
  }
  if (plan || !["single", "issue"].includes(source))
    throw Error("Unexpected mode or plan name");
  const id = number(parent.trim());
  const root = { number: id, key: "issue-" + id };
  if (source === "single") {
    if (phase || phases_only)
      throw Error("Choose a single child without phase filters");
    return { ...root, children: [node(child)] };
  }
  if (child) throw Error("Child input is for single mode");
  return {
    ...root,
    children: phases(lookup(id).body || "", phase, phases_only),
  };
}

export async function sync(input, api, report, loadPlan = planFor) {
  const issues = [];
  for (let page = 1; ; page++) {
    const batch = await api("?state=all&per_page=100&page=" + page);
    issues.push(...batch.filter((i) => !i.pull_request));
    if (batch.length < 100) break;
  }
  function lookup(id) {
    const issue = issues.find((i) => i.number === id);
    if (!issue)
      throw Error("Issue #" + id + " is missing or is a pull request");
    return issue;
  }
  const root = await loadPlan(input, lookup);
  const used = new Set(),
    keys = new Set(),
    rows = [];
  async function resolve(item, parent, depth) {
    if (depth > 7 || item.children.length > 100 || rows.length >= 100)
      throw Error("Plan too large. Select one phase or reduce nesting.");
    const part =
      item.key || (item.number ? "issue-" + item.number : norm(item.title));
    const key = digest(JSON.stringify([parent?.key, part]));
    const marker = "<!-- mini-hub-tree:" + key + " -->";
    if (keys.has(key)) throw Error("Duplicate sibling title or key");
    keys.add(key);
    // Keep the original title-based marker for compatibility and a stable ID for title and order edits.
    const idMarker = item.identity
      ? "<!-- mini-hub-tree:id-" + digest(item.identity) + " -->"
      : null;
    const matches = issues.filter(
      (i) =>
        i.body?.includes(marker) || (idMarker && i.body?.includes(idMarker)),
    );
    if (matches.length > 1)
      throw Error("Duplicate automation markers. Inspect the affected issues.");
    if (item.number && matches.length && matches[0].number !== item.number)
      throw Error(
        "Explicit issue conflicts with existing marker in " + item.path,
      );
    let issue = item.number ? lookup(item.number) : matches[0];
    if (!issue) {
      const same = issues.filter((i) => norm(i.title) === norm(item.title));
      if (same.length) {
        // A user-created issue may be reused automatically only under the intended parent.
        const linked = [];
        for (const candidate of same) {
          if (
            parent?.issue &&
            (await api("/" + candidate.number + "/parent"))?.id ===
              parent.issue.id
          )
            linked.push(candidate);
        }
        if (linked.length !== 1)
          throw Error(
            "Title already exists. Reference the intended issue explicitly with #" +
              same[0].number +
              " or choose a unique title.",
          );
        issue = linked[0];
      }
    }
    if (issue && used.has(issue.id))
      throw Error("Repeated issue or cycle at #" + issue.number);
    if (issue) used.add(issue.id);
    let attach = !!parent;
    if (parent && issue) {
      const existing = await api("/" + issue.number + "/parent");
      if (existing && existing.id !== parent.issue?.id)
        throw Error(
          "#" +
            issue.number +
            " belongs to another parent. No automatic reparenting.",
        );
      attach = !existing;
    }
    if (parent?.issue?.state === "closed" && attach)
      throw Error("Cannot add to closed parent #" + parent.issue.number);
    const row = { key, idMarker, marker, item, parent, depth, issue, attach };
    rows.push(row);
    for (const sub of item.children) await resolve(sub, row, depth + 1);
  }
  await resolve(root, null, 0);
  // Check the existing ancestry before creating or linking anything.
  if (rows[0].issue) {
    let ancestor = await api("/" + rows[0].issue.number + "/parent"),
      offset = 0;
    while (ancestor) {
      if (used.has(ancestor.id) || ++offset > 7)
        throw Error("Cycle or excessive depth");
      if (
        ancestor.repository_url &&
        ancestor.repository_url !== rows[0].issue.repository_url
      )
        throw Error("Review cross-repository ancestry manually");
      ancestor = await api("/" + ancestor.number + "/parent");
    }
    if (rows.some((r) => r.depth + offset > 7))
      throw Error("Existing ancestry exceeds nesting limit");
  }
  for (const row of rows) {
    const { parent, item, marker, depth } = row;
    const action = !row.issue ? "Create" : row.attach ? "Attach" : "Reuse";
    if (input.apply === true) {
      if (!row.issue) {
        const body = item.body
          ? [marker, row.idMarker, "", item.body].join("\n")
          : [
              marker,
              "",
              item.children.length
                ? "## Scope\n\n" +
                  item.children
                    .map((c) => "- " + (c.title || "#" + c.number))
                    .join("\n")
                : "## Scope\n\n" + item.title,
              "",
              "## Completion",
              "- [ ] Confirm scope and acceptance criteria",
              "- [ ] Record verification or decision evidence",
              "- [ ] Resolve follow-ups or track them separately",
            ].join("\n");
        row.issue = await api("", { title: item.title, body });
        await report(
          depth,
          "Created",
          row.issue.number,
          row.issue.title,
          item.path,
        );
      }
      if (row.attach)
        await api("/" + parent.issue.number + "/sub_issues", {
          sub_issue_id: row.issue.id,
          replace_parent: false,
        });
    }
    if (input.apply !== true || action !== "Create" || row.attach)
      await report(
        depth,
        input.apply === true && row.attach ? "Attached" : action,
        row.issue?.number,
        row.issue?.title || item.title,
        item.path,
      );
  }
  return rows;
}

async function run() {
  const {
    GITHUB_SERVER_URL,
    GITHUB_SHA,
    GH_TOKEN,
    GITHUB_API_URL,
    GITHUB_REPOSITORY,
    GITHUB_STEP_SUMMARY,
    TREE_INPUT,
  } = process.env;
  const input = JSON.parse(TREE_INPUT);
  const url = GITHUB_API_URL + "/repos/" + GITHUB_REPOSITORY + "/issues";
  async function api(path, body) {
    const response = await fetch(url + path, {
      method: body ? "POST" : "GET",
      redirect: "error",
      headers: {
        Authorization: "Bearer " + GH_TOKEN,
        Accept: "application/vnd.github+json",
        "X-GitHub-Api-Version": "2026-03-10",
        "Content-Type": "application/json",
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    if (response.status === 404 && path.endsWith("/parent")) return null;
    if (!response.ok)
      throw Error(
        "GitHub " +
          response.status +
          " at /issues" +
          path +
          " — " +
          (await response.json()).message,
      );
    return response.json();
  }
  const write = (line) => appendFile(GITHUB_STEP_SUMMARY, line + "\n");
  await write(
    input.apply === true
      ? "## Apply issue hierarchy"
      : "## Preview only · no writes",
  );
  await sync(input, api, (depth, action, id, title, path) =>
    write(
      "  ".repeat(depth) +
        "- " +
        action +
        " " +
        (id ? "#" + id + " " : "") +
        "`" +
        title.replace(/[\r\n`]/g, " ") +
        "`" +
        (path
          ? " · [Read brief](" +
            GITHUB_SERVER_URL +
            "/" +
            GITHUB_REPOSITORY +
            "/blob/" +
            GITHUB_SHA +
            "/" +
            path +
            ")"
          : ""),
    ),
  );
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  run().catch((e) => {
    console.error("Issue hierarchy stopped:", e.message);
    process.exitCode = 1;
  });
