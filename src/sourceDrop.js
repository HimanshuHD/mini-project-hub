// Browser drag data must be captured synchronously, before the first await.
export async function droppedFiles(transfer) {
  const items = Array.from(transfer.items || []).filter(
    (item) => item.kind === "file",
  );
  const entries = items.map((item) => item.webkitGetAsEntry?.());
  if (!entries.some((entry) => entry?.isDirectory))
    return { files: Array.from(transfer.files) };
  if (entries.length !== 1) throw Error("Drop one project folder at a time.");
  const files = [];
  async function visit(entry, path) {
    if (entry.isFile) {
      if (files.length >= 5000) throw Error("Limit is 5000 files.");
      const file = await new Promise((resolve, reject) =>
        entry.file(resolve, reject),
      );
      files.push({
        name: file.name,
        webkitRelativePath: path,
        size: file.size,
        arrayBuffer: () => file.arrayBuffer(),
      });
      return;
    }
    const reader = entry.createReader();
    while (true) {
      const batch = await new Promise((resolve, reject) =>
        reader.readEntries(resolve, reject),
      );
      if (!batch.length) break;
      for (const item of batch) await visit(item, path + "/" + item.name);
    }
  }
  await visit(entries[0], entries[0].name);
  return { files, folderName: entries[0].name };
}
