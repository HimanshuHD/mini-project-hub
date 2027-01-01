// Prettier runs only its pinned browser parsers, never uploaded plugins,
// configuration files, package scripts or project code.
export async function formatCode(text, parser) {
  if (!parser) throw Error("Formatting is unavailable for this file type.");
  if (new TextEncoder().encode(text).length > 128 * 1024)
    throw Error("Formatting is limited to 128 KiB of text.");
  const { format } = await import("prettier/standalone");
  const plugins = [];
  const add = async (promise) => plugins.push((await promise).default);
  if (
    ["babel", "typescript", "json", "vue", "html", "markdown"].includes(parser)
  ) {
    await add(import("prettier/plugins/babel"));
    await add(import("prettier/plugins/estree"));
  }
  if (["typescript", "vue", "html", "markdown"].includes(parser))
    await add(import("prettier/plugins/typescript"));
  if (["css", "scss", "less", "vue", "html", "markdown"].includes(parser))
    await add(import("prettier/plugins/postcss"));
  if (["vue", "html", "markdown"].includes(parser))
    await add(import("prettier/plugins/html"));
  if (parser === "markdown") await add(import("prettier/plugins/markdown"));
  if (["yaml", "markdown"].includes(parser))
    await add(import("prettier/plugins/yaml"));
  return format(text, {
    parser,
    plugins,
    tabWidth: 2,
    printWidth: 100,
    endOfLine: "lf",
  });
}
