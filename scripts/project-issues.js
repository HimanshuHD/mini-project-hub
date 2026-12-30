import { lstat, readFile } from "node:fs/promises";

export async function projectPlan(
  project,
  phase = "",
  only = false,
  base = "projects",
) {
  if (!/^[a-z][a-z0-9-]{0,62}$/.test(project) || !/^([1-9]\d*)?$/.test(phase))
    throw Error("Invalid project slug or phase number");
  const dir = base + "/" + project;
  const path = dir + "/ISSUES.md";
  for (const folder of [base, dir])
    if (!(await lstat(folder)).isDirectory())
      throw Error("Invalid directory: " + folder);
  if (!(await lstat(path)).isFile())
    throw Error("Expected regular file: " + path);
  const lines = (await readFile(path, "utf8"))
    .replaceAll("\r\n", "\n")
    .split("\n");
  const ids = new Set(),
    phases = new Set();
  let root, group, item, fence;
  const sections = [];
  for (const [index, line] of lines.entries()) {
    const fail = () => {
      throw Error(
        "Invalid issue hierarchy or metadata at " + path + ":" + (index + 1),
      );
    };
    if (fence) {
      item.lines.push(line);
      if (fence.test(line)) fence = null;
      continue;
    }
    const heading = line.match(/^(#{1,3})\s+(.+)$/);
    if (heading) {
      const level = heading[1].length;
      item = {
        title: heading[2].trim(),
        path: path + "#L" + (index + 1),
        lines: [],
        children: [],
      };
      sections.push(item);
      if (level === 1) {
        if (root) fail();
        root = item;
      } else if (level === 2) {
        const n = item.title.match(/^Phase ([1-9]\d*)\b/i)?.[1];
        if (!root || !n || phases.has(n)) fail();
        phases.add(n);
        item.key = "phase-" + n;
        root.children.push(item);
        group = item;
      } else {
        if (!group) fail();
        group.children.push(item);
      }
      continue;
    }
    if (!item) {
      if (line.trim()) fail();
      continue;
    }
    const start = line.match(/^ {0,3}(`{3,}|~{3,})/);
    if (start)
      fence = new RegExp(
        "^ {0,3}" + start[1][0] + "{" + start[1].length + ",}\\s*$",
      );
    const id = line.match(/^<!-- id: ([A-Za-z][A-Za-z0-9_-]{0,63}) -->$/);
    const ref = line.match(/^<!-- issue: ([1-9]\d*) -->$/);
    if (id) {
      if (item.identity || item.lines.length || ids.has(id[1])) fail();
      ids.add(id[1]);
      item.identity = project + "/" + id[1];
    } else if (ref) {
      if (
        item.number ||
        item.lines.length ||
        !Number.isSafeInteger(Number(ref[1]))
      )
        fail();
      item.number = Number(ref[1]);
    } else {
      if (/<!--\s*(id|issue|mini-hub-tree):/i.test(line)) fail();
      // Restore issue-local headings when extracting the GitHub description.
      item.lines.push(line.replace(/^####/, "##"));
    }
  }
  if (fence) throw Error("Unclosed code block in " + path);
  for (const section of sections) {
    section.body = section.lines.join("\n").trim();
    delete section.lines;
    if (
      !section.identity ||
      !section.title ||
      section.title.length > 240 ||
      !section.body ||
      section.body.length > 64000
    )
      throw Error("Missing ID or invalid title or body in " + section.path);
  }
  if (!root || !phases.size || (phase && !phases.has(phase)))
    throw Error("No matching phase");
  root.key = root.number ? "issue-" + root.number : "project-" + project;
  if (phase)
    root.children = root.children.filter((p) => p.key === "phase-" + phase);
  if (only) for (const p of root.children) p.children = [];
  return root;
}
