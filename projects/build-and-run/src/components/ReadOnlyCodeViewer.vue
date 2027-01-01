<script setup>
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from "vue";
import { EditorState } from "@codemirror/state";
import {
  EditorView,
  lineNumbers,
  highlightActiveLineGutter,
  drawSelection,
} from "@codemirror/view";
import { bracketMatching, foldGutter } from "@codemirror/language";
import { lintGutter, setDiagnostics } from "@codemirror/lint";
import {
  Code2,
  AlignLeft,
  Undo2,
  AlertCircle,
  WrapText,
} from "lucide-vue-next";
import { languageFor, styleDiagnostics } from "../services/sourceExplorer.js";
import {
  codeHighlight,
  languageExtension,
  syntaxDiagnostics,
} from "../services/codeLanguage.js";
import { formatCode } from "../services/codeFormatting.js";

const props = defineProps({ document: { type: Object, required: true } });
const editor = ref(),
  formatted = ref(false),
  formatting = ref(false),
  formattedText = ref(""),
  formatError = ref(""),
  diagnostics = ref([]),
  syntaxStatus = ref(""),
  wrap = ref(false);
const language = computed(() => languageFor(props.document.path));
const displayed = computed(() =>
  formatted.value ? formattedText.value : props.document.text,
);
const errors = computed(
  () => diagnostics.value.filter((d) => d.severity === "error").length,
);
const warnings = computed(
  () => diagnostics.value.filter((d) => d.severity !== "error").length,
);
const showProblems = ref(false);
let view,
  operation = 0,
  disposed = false,
  renderSequence = 0;
const theme = EditorView.theme(
  {
    "&": {
      height: "100%",
      color: "#d6e1ed",
      backgroundColor: "#101318",
      fontSize: "13px",
      fontFamily: "ui-monospace, SFMono-Regular, Consolas, monospace",
    },
    ".cm-scroller": {
      overflow: "auto",
      fontFamily: "inherit",
      lineHeight: "1.6",
    },
    ".cm-content": { padding: "8px 0", caretColor: "#d6e1ed" },
    ".cm-gutters": {
      backgroundColor: "#151920",
      color: "#8793a2",
      border: "none",
    },
    ".cm-activeLineGutter": { backgroundColor: "#252c35" },
    ".cm-selectionBackground, &.cm-focused .cm-selectionBackground, ::selection":
      { backgroundColor: "#33524c" },
    ".cm-lintRange-error": { textDecoration: "underline wavy #ff938f" },
    ".cm-lintRange-warning": { textDecoration: "underline wavy #e7c783" },
    ".cm-tooltip": {
      backgroundColor: "#20252e",
      border: "1px solid #434a56",
      color: "#edf1f5",
    },
  },
  { dark: true },
);
function rebuild() {
  const seq = ++renderSequence;
  nextTick(() => {
    if (disposed || seq !== renderSequence) return;
    view?.destroy();
    view = null;
    diagnostics.value = [];
    syntaxStatus.value = "";
    if (
      !editor.value ||
      props.document.error ||
      typeof displayed.value !== "string"
    )
      return;
    const state = EditorState.create({
      doc: displayed.value,
      extensions: [
        EditorState.readOnly.of(true),
        EditorView.editable.of(false),
        EditorView.contentAttributes.of({
          "aria-label": "Read-only source code",
          tabindex: "0",
          "aria-readonly": "true",
        }),
        lineNumbers(),
        highlightActiveLineGutter(),
        foldGutter(),
        drawSelection(),
        bracketMatching(),
        lintGutter(),
        theme,
        codeHighlight,
        languageExtension(language.value.mode),
        ...(wrap.value ? [EditorView.lineWrapping] : []),
      ],
    });
    view = new EditorView({ state, parent: editor.value });
    const parsed = syntaxDiagnostics(view.state, language.value.mode);
    syntaxStatus.value = parsed.status;
    const style = styleDiagnostics(view.state.doc.toString());
    const all = [...parsed.diagnostics, ...style].sort(
      (a, b) => a.from - b.from,
    );
    diagnostics.value = all.map((d) => ({
      ...d,
      line: view.state.doc.lineAt(d.from).number,
      column: d.from - view.state.doc.lineAt(d.from).from + 1,
    }));
    view.dispatch(setDiagnostics(view.state, all));
  });
}
watch(
  () => props.document,
  () => {
    operation++;
    formatted.value = false;
    formatting.value = false;
    formattedText.value = "";
    formatError.value = "";
    showProblems.value = false;
    rebuild();
  },
  { flush: "post" },
);
watch([formatted, wrap], rebuild, { flush: "post" });
onMounted(rebuild);
onUnmounted(() => {
  disposed = true;
  operation++;
  view?.destroy();
});
async function formatView() {
  if (formatted.value) {
    formatted.value = false;
    formatError.value = "";
    return;
  }
  const key = ++operation;
  formatting.value = true;
  formatError.value = "";
  try {
    const text = await formatCode(props.document.text, language.value.parser);
    if (key !== operation || disposed) return;
    formattedText.value = text;
    formatted.value = true;
  } catch (e) {
    if (key === operation && !disposed)
      formatError.value =
        "Cannot format this view: " + String(e.message || e).slice(0, 400);
  } finally {
    if (key === operation && !disposed) formatting.value = false;
  }
}
function jump(d) {
  if (!view) return;
  view.dispatch({
    selection: { anchor: d.from, head: d.to },
    effects: EditorView.scrollIntoView(d.from, { y: "center" }),
  });
  view.focus();
}
</script>
<template>
  <section class="code-viewer" aria-label="Read-only file viewer">
    <div class="code-heading">
      <Code2 /><span :title="document.path">{{ document.path }}</span
      ><small>Read-only</small>
    </div>
    <div v-if="document.error" class="files-message" role="status">
      {{ document.error }}
    </div>
    <template v-else>
      <div class="code-tools">
        <span>{{ language.label }}</span>
        <span v-if="formatted" class="formatted-tag">Formatted view</span>
        <button
          :disabled="
            formatting || !language.parser || document.bytes > 128 * 1024
          "
          @click="formatView"
          :title="
            formatted
              ? 'Show original bytes'
              : 'Format a temporary display copy'
          "
        >
          <component :is="formatted ? Undo2 : AlignLeft" />{{
            formatting ? "Formatting…" : formatted ? "Original" : "Format view"
          }}
        </button>
        <button
          :aria-pressed="wrap"
          aria-label="Toggle word wrap"
          title="Word wrap"
          @click="wrap = !wrap"
        >
          <WrapText />
        </button>
      </div>
      <div v-if="formatError" class="code-format-error" role="alert">
        {{ formatError }}
      </div>
      <div ref="editor" class="editor-host"></div>
      <div class="code-status">
        <button
          :aria-expanded="showProblems"
          @click="showProblems = !showProblems"
        >
          <AlertCircle /> {{ errors }} errors · {{ warnings }} hints
        </button>
        <span :title="syntaxStatus">{{ syntaxStatus }}</span>
      </div>
      <div
        v-if="showProblems"
        class="code-problems"
        aria-label="Advisory file diagnostics"
      >
        <p v-if="!diagnostics.length">
          No detected syntax or style problems in this view.
        </p>
        <button
          v-for="(d, i) in diagnostics"
          :key="i"
          :class="d.severity"
          @click="jump(d)"
        >
          <span>{{ d.line }}:{{ d.column }}</span> {{ d.source }}:
          {{ d.message }}
        </button>
        <p>Advisory checks only; no project ESLint rules or type checking.</p>
      </div>
    </template>
  </section>
</template>
