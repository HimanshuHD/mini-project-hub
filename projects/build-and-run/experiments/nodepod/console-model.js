// A small streaming terminal model, not a full ANSI emulator. Provider output
// is rendered as text only; animations and carriage-return redraws stay live.
const MAX_LINE = 4000;
const SPINNER = /[⠋⠙⠹⠸⠼⠴⠦⠧⠇⠏]/gu;
const ACTIVITY =
  /\b(download(?:ing|ed)?|fetch(?:ing|ed)?|resolving|install(?:ing|ed)?|extract(?:ing|ed)?|progress|packages|building|compiling)\b/i;
export function activityFor(text, redraw = false) {
  const spinning = /[⠋⠙⠹⠸⠼⠴⠦⠧⠇⠏]/u.test(text);
  const label = text.replace(SPINNER, "").trim();
  if (
    /^(?:[✖✗]|(?:npm\s+)?(?:(?:error|failed|failure|warning|warn)\b|ERR!))|\bfailed to\b/i.test(
      label,
    )
  )
    return null;
  if (
    !label ||
    (!spinning &&
      !ACTIVITY.test(label) &&
      !(redraw && /\d+(?:\.\d+)?\s*%/.test(label)))
  )
    return null;
  // Only report a percentage explicitly emitted by the tool or numeric counts
  // with a common unit. Unknown work is always shown as indeterminate.
  const percent = label.match(/(?:^|[\s\[(:|])(\d+(?:\.\d+)?)\s*%/);
  const counts = label.match(
    /(\d+(?:\.\d+)?)\s*(B|KiB|MiB|GiB|KB|MB|GB)?\s*\/\s*(\d+(?:\.\d+)?)\s*(B|KiB|MiB|GiB|KB|MB|GB|packages|files)?\b/i,
  );
  const units = {
    b: 1,
    kb: 1000,
    mb: 1e6,
    gb: 1e9,
    kib: 1024,
    mib: 1048576,
    gib: 1073741824,
  };
  let value = null;
  if (percent && Number(percent[1]) <= 100) value = Number(percent[1]);
  else if (
    counts &&
    Number(counts[3]) > 0 &&
    (counts[4] || ACTIVITY.test(label))
  ) {
    const numerator =
      Number(counts[1]) *
      (units[counts[2]?.toLowerCase()] || units[counts[4]?.toLowerCase()] || 1);
    const denominator =
      Number(counts[3]) * (units[counts[4]?.toLowerCase()] || 1);
    if (numerator <= denominator) value = (100 * numerator) / denominator;
  }
  // Newline-delimited ordinary messages such as "installed 12 packages" are
  // history; spinner, redraw, or explicit progress is transient.
  if (!redraw && !spinning && value === null) return null;
  return { label, value };
}

export function createConsoleModel(limit = 300) {
  let history = [],
    streams = {},
    active = null;
  const append = (line) => {
    history.push(String(line).slice(0, MAX_LINE));
    if (history.length > limit) history.shift();
  };
  const stateFor = (channel) =>
    (streams[channel] ??= { line: "", cr: false, escape: "", redraw: false });
  function commit(channel, s) {
    const text = s.line.trimEnd();
    const activity = activityFor(text, s.redraw);
    if (activity) active = { ...activity, channel };
    else if (text) {
      active = null;
      append(channel + ": " + text);
    }
    s.line = "";
    s.cr = false;
    s.redraw = false;
  }
  function write(channel, chunk) {
    const s = stateFor(channel);
    for (const ch of String(chunk)) {
      if (s.escape) {
        s.escape += ch;
        if (s.escape === "\x1b[") continue;
        if (s.escape.startsWith("\x1b[")) {
          if (/[\x40-\x7e]/.test(ch)) {
            if (ch === "K") {
              s.line = "";
              s.redraw = true;
            }
            s.escape = "";
          } else if (s.escape.length > 64) s.escape = "";
          continue;
        }
        // OSC and other unsupported escapes are ignored, never interpreted
        // as HTML. Skip OSC payload until BEL or ST, with bounded state.
        if (s.escape.startsWith("\x1b]")) {
          if (
            ch === "\x07" ||
            s.escape.endsWith("\x1b\\") ||
            s.escape.length > 4096
          )
            s.escape = "";
          continue;
        }
        s.escape = "";
        continue;
      }
      if (ch === "\x1b") {
        s.escape = ch;
        continue;
      }
      if (ch === "\n") {
        commit(channel, s);
        continue;
      }
      if (ch === "\r") {
        s.cr = true;
        continue;
      }
      if (s.cr) {
        s.line = "";
        s.cr = false;
        s.redraw = true;
      }
      if (ch === "\b") {
        s.line = s.line.slice(0, -1);
        continue;
      }
      if (ch >= " " || ch === "\t") s.line = (s.line + ch).slice(0, MAX_LINE);
    }
    const activity = activityFor(s.line, s.redraw || s.cr);
    if (activity) active = { ...activity, channel };
    else if (s.line && active?.channel === channel) active = null;
  }
  function flush() {
    for (const [channel, s] of Object.entries(streams)) {
      if (s.line && !activityFor(s.line, s.redraw || s.cr))
        append(channel + ": " + s.line);
      else if (s.line)
        active = { ...activityFor(s.line, s.redraw || s.cr), channel };
    }
    if (active) append(active.channel + ": " + active.label);
    active = null;
    streams = {};
  }
  return {
    write,
    message(line) {
      flush();
      append(line);
    },
    reset() {
      history = [];
      streams = {};
      active = null;
    },
    snapshot() {
      const partials = Object.entries(streams)
        .filter(([, s]) => s.line && !activityFor(s.line, s.redraw || s.cr))
        .map(([channel, s]) => channel + ": " + s.line);
      return { text: [...history, ...partials].join("\n"), activity: active };
    },
  };
}
