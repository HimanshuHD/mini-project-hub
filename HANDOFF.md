# Mini Project Hub handoff

Read [AGENTS.md](AGENTS.md) first. See [README.md](README.md) for setup.

## Goal and stack

Manage independently runnable projects in a Vue 3 + Vite hub with a local Node.js service and a static GitHub Pages gallery. The Hub generates `project.json` from the Add Project form. Inputs can be a folder or ZIP. Both `package.json` and npm commands are optional. See [architecture #4](https://github.com/HimanshuHD/mini-project-hub/issues/4).

## Snapshot · 30 Dec 2026

- **On main** — PR #7 added the issue-first workflow and #2 added Build and Run.
- **Pending** — PR #8 adds catalog discovery and #3 adds Nearby with standalone export.
- **Open bugs and checks** — No confirmed bug recorded here. Test browser permissions and persistence (#2), mobile gallery and deployment (#8), and transfers between real devices (#3).
- **Next** — Verify #8 checkout metadata generation, then extend the + form with folder input and editable details. Verify a plain HTML ZIP imports without npm and a package-based folder offers editable script suggestions.

## Switching tools

Check [live PRs](https://github.com/HimanshuHD/mini-project-hub/pulls) and the linked issue before editing. Use separate branches for parallel tasks. Record unfinished work and checks in the issue. At handoff, refresh only changed lines against the latest main and preserve other contributors’ updates.
