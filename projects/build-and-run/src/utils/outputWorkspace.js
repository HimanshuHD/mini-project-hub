// Display-only virtual addresses; never assign these to iframe.src.
export function previewAddress(engine, name) {
  if (!name) return "";
  const id =
    String(name)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 64) || "project";
  return (
    (engine === "nodepod" ? "nodepod-app" : "browser-app") + "://" + id + "/"
  );
}
export function isDiagnostic(line) {
  return (
    line.channel === "preview" ||
    line.channel === "diagnostic" ||
    line.kind === "error" ||
    line.kind === "warn"
  );
}
export function isTerminal(line) {
  return line.channel !== "preview" && line.channel !== "diagnostic";
}
