import { javascript } from "@codemirror/lang-javascript";
import { css } from "@codemirror/lang-css";
import { html } from "@codemirror/lang-html";
import { vue } from "@codemirror/lang-vue";
import { json } from "@codemirror/lang-json";
import { markdown } from "@codemirror/lang-markdown";
import { yaml } from "@codemirror/lang-yaml";
import {
  ensureSyntaxTree,
  HighlightStyle,
  syntaxHighlighting,
} from "@codemirror/language";
import { tags } from "@lezer/highlight";

export function languageExtension(mode) {
  switch (mode) {
    case "js":
      return javascript();
    case "jsx":
      return javascript({ jsx: true });
    case "ts":
      return javascript({ typescript: true });
    case "tsx":
      return javascript({ typescript: true, jsx: true });
    case "vue":
      return vue();
    case "html":
      return html();
    case "css":
    case "scss":
      return css();
    case "json":
      return json();
    case "md":
      return markdown();
    case "yaml":
      return yaml();
    default:
      return [];
  }
}
export const codeHighlight = syntaxHighlighting(
  HighlightStyle.define([
    {
      tag: [tags.keyword, tags.controlKeyword, tags.moduleKeyword],
      color: "#c6a5f7",
    },
    { tag: [tags.string, tags.special(tags.string)], color: "#a8d5a0" },
    { tag: [tags.number, tags.bool, tags.null, tags.atom], color: "#f3bd82" },
    {
      tag: [tags.comment, tags.docComment],
      color: "#8994a4",
      fontStyle: "italic",
    },
    {
      tag: [tags.variableName, tags.definition(tags.variableName)],
      color: "#d6e1ed",
    },
    {
      tag: [tags.function(tags.variableName), tags.function(tags.propertyName)],
      color: "#8fbfff",
    },
    { tag: [tags.propertyName, tags.attributeName], color: "#e7c783" },
    {
      tag: [tags.typeName, tags.className, tags.namespace, tags.tagName],
      color: "#79d8cf",
    },
    { tag: [tags.operator, tags.punctuation, tags.bracket], color: "#aab6c8" },
    { tag: tags.meta, color: "#ef9bc8" },
    { tag: tags.heading, color: "#8fbfff", fontWeight: "bold" },
    { tag: tags.link, color: "#79d8cf", textDecoration: "underline" },
    { tag: tags.invalid, color: "#ff938f", textDecoration: "underline" },
  ]),
);
// Lezer's parser detects syntax, not type-checking or ESLint rules. Avoid
// false diagnostics for SCSS/Less (CSS approximation) and prose.
export function syntaxDiagnostics(state, mode, cap = 80) {
  if (["text", "md", "scss"].includes(mode))
    return {
      diagnostics: [],
      status: "Syntax check unavailable for this language",
    };
  const tree = ensureSyntaxTree(state, state.doc.length, 120);
  if (!tree)
    return { diagnostics: [], status: "Syntax scan incomplete (time limit)" };
  const diagnostics = [];
  tree.iterate({
    enter(node) {
      if (!node.type.isError || diagnostics.length >= cap) return;
      const from = node.from,
        to = Math.min(state.doc.length, Math.max(node.to, from + 1));
      diagnostics.push({
        from,
        to,
        severity: "error",
        message: "Possible syntax error",
        source: "Parser",
      });
    },
  });
  return {
    diagnostics,
    status:
      diagnostics.length >= cap
        ? "Syntax diagnostics capped"
        : "Syntax checked",
  };
}
