# Mini Project Hub handoff

Read [AGENTS.md](AGENTS.md) first. See [README.md](README.md) for setup.

## Goal and stack

Manage independently runnable projects in a Vue 3 + Vite hub with a local Node.js service and a static GitHub Pages gallery. Repository apps ship with an authored `project.json`. Reserve Add Project for external folders and ZIPs, generating metadata from the form. Both `package.json` and npm commands are optional. See [architecture #4](https://github.com/HimanshuHD/mini-project-hub/issues/4).

## Snapshot · 30 Dec 2026

- **On main** — PR #7 added the issue-first workflow, #2 added Build and Run and #8 added catalog discovery.
- **Catalog** — Nearby supports manual pairing and a portable Node service (node portable.mjs). Test host-only observations on physical networks under #5. Desktop packaging is deferred under #13. Build and Run now lives in projects/build-and-run with standalone tests and its own project.json. The Pages + shortcut uses externalImport and ?add=1.
- **Open bugs and checks** — No confirmed bug recorded here. Test browser permissions and persistence (#2), mobile gallery and deployment (#8), and transfers between real devices (#3).
- **Next** — Extend the + form for external imports. Defer editing existing project metadata to a later workflow. Verify a plain HTML ZIP imports without npm and a package-based folder offers editable script suggestions.

## Switching tools

Check [live PRs](https://github.com/HimanshuHD/mini-project-hub/pulls) and the linked issue before editing. Use separate branches for parallel tasks. Record unfinished work and checks in the issue. At handoff, refresh only changed lines against the latest main and preserve other contributors’ updates.

Build and Run is tagged Required. Use the + shortcut for external imports. Projects with npm tests stage in .hub-pending/ until npm run admit -- <slug> succeeds. Check all listed projects with npm run check:projects.
