import { lstat, readdir, readFile } from "node:fs/promises";

async function directory(path) {
  if (!(await lstat(path)).isDirectory())
    throw Error("Expected a directory, not a symlink: " + path);
}
async function brief(path) {
  if (!(await lstat(path)).isFile())
    throw Error("Expected a regular file: " + path);
  const text = (await readFile(path, "utf8")).replaceAll("\r\n", "\n").trim();
  const [first, ...lines] = text.split("\n");
  const title = first.match(/^# (.+)$/)?.[1].trim();
  const ref = lines[0]?.match(/^<!-- issue: ([1-9]\d*) -->$/);
  if (ref) lines.shift();
  const body = lines.join("\n").trim();
  if (
    !title ||
    title.length > 240 ||
    !body ||
    body.length > 64000 ||
    /<!--\s*(mini-hub-tree|issue):/i.test(body)
  )
    throw Error("Invalid title, body or reserved marker in " + path);
  const number = ref ? Number(ref[1]) : undefined;
  if (ref && !Number.isSafeInteger(number))
    throw Error("Invalid issue number in " + path);
  return { title, body, number, path, children: [] };
}

export async function projectPlan(
  project,
  phase = "",
  only = false,
  base = "projects",
) {
  if (!/^[a-z][a-z0-9-]{0,62}$/.test(project) || !/^([1-9]\d*)?$/.test(phase))
    throw Error("Invalid project slug or phase number");
  const dir = base + "/" + project + "/issues";
  await directory(base);
  await directory(base + "/" + project);
  await directory(dir);
  const root = await brief(dir + "/parent.md");
  root.key = root.number ? "issue-" + root.number : "project-" + project;
  const folders = (await readdir(dir)).sort((a, b) =>
    a.localeCompare(b, "en", { numeric: true }),
  );
  for (const folder of folders) {
    if (folder === "parent.md" || folder === "README.md") continue;
    const id = folder.match(/^phase-([1-9]\d*)$/)?.[1];
    if (!id) throw Error("Unexpected project plan entry: " + folder);
    if (phase && phase !== id) continue;
    const path = dir + "/" + folder;
    await directory(path);
    const group = await brief(path + "/phase.md");
    group.key = folder;
    root.children.push(group);
    if (only) continue;
    for (const name of (await readdir(path)).sort()) {
      if (name === "phase.md") continue;
      if (!/^[a-z0-9][a-z0-9-]*\.md$/.test(name))
        throw Error("Unexpected task filename: " + name);
      group.children.push(await brief(path + "/" + name));
    }
  }
  if (!root.children.length) throw Error("No matching phase folders");
  return root;
}
