import { analyzeProject } from "./projectAnalyzer.js";

// This selector is used only by the standalone preview, not Hub admission.
// Real scripts are run only after the UI asks permission for trusted source.
export function selectStandaloneEngine(files, zipSize = 0) {
  const analysis = analyzeProject(files);
  if (analysis.ambiguities.length)
    throw Error("Project requires review: " + analysis.ambiguities.join("; "));
  if (
    analysis.requiredCapabilities.some((c) =>
      ["native-host", "host-review", "workspace"].includes(c),
    )
  )
    throw Error(
      "Native, host or workspace requirements need a local Node.js environment.",
    );
  const pkg = files["package.json"]
    ? JSON.parse(new TextDecoder().decode(files["package.json"]))
    : null;
  if (
    pkg?.scripts &&
    Object.hasOwn(pkg.scripts, "build") &&
    typeof pkg.scripts.build !== "string"
  )
    throw Error("Invalid npm build script.");
  if (!files["package.json"] || !Object.hasOwn(analysis.scripts, "build")) {
    if (analysis.previewCandidate === "lightweight-browser")
      return "lightweight-browser";
    throw Error(
      "This project needs a supported npm build script or a local Node.js environment.",
    );
  }
  if (!analysis.scripts.build.trim()) throw Error("Invalid npm build script.");
  if (analysis.packageManager && analysis.packageManager !== "npm")
    throw Error(
      "Nodepod supports npm only; use a local environment for other package managers.",
    );
  if (analysis.lockfiles.some((name) => name !== "package-lock.json"))
    throw Error("Nodepod supports npm package-lock.json v2/v3 or no lockfile.");
  const sizes = Object.values(files);
  if (
    zipSize > 20 * 1024 ** 2 ||
    sizes.length > 1500 ||
    sizes.reduce((total, bytes) => total + bytes.length, 0) > 50 * 1024 ** 2
  )
    throw Error("Nodepod limits: 20 MiB ZIP, 1,500 files and 50 MiB expanded.");
  const paths = Object.keys(files);
  if (paths.filter((p) => /(^|\/)package\.json$/.test(p)).length !== 1)
    throw Error("Nodepod requires one npm project.");
  for (const path of paths) {
    const parts = path.split("/");
    for (let i = 1; i < parts.length; i++)
      if (Object.hasOwn(files, parts.slice(0, i).join("/")))
        throw Error("Conflicting ZIP paths.");
  }
  if (files["package-lock.json"]) {
    const lock = JSON.parse(
      new TextDecoder("utf-8", { fatal: true }).decode(
        files["package-lock.json"],
      ),
    );
    if (!lock?.packages || ![2, 3].includes(lock.lockfileVersion))
      throw Error("Expected npm lockfile version 2 or 3.");
  }
  return "nodepod";
}
