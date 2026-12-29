# Mini Project Hub handoff

Read [AGENTS.md](AGENTS.md) first. See [README.md](README.md) for setup.

## Goal and stack

Manage independently runnable projects in a Vue 3 + Vite hub with a local Node.js service and a static GitHub Pages gallery. Repository apps ship with an authored `project.json`. Reserve Add Project for external folders and ZIPs, generating metadata from the form. Both `package.json` and npm commands are optional. See [architecture #4](https://github.com/HimanshuHD/mini-project-hub/issues/4).

## Snapshot · 30 Dec 2026

- **On main** — PR #7 added the issue-first workflow, #2 added Build and Run and #8 added catalog discovery.
- **On main** — PR #3 integrated Nearby via its manifest. The optional Node server handles room discovery.
- **Open bugs and checks** — No confirmed bug recorded here. Test browser permissions and persistence (#2), mobile gallery and deployment (#8), and transfers between real devices (#3).
- **In review (#4)** — Header + imports external folders and ZIPs, with optional package suggestions and checkout or ZIP output. Verify native permissions, mobile layout and deployment after merge. Existing metadata editing remains separate.

## Switching tools

Check [live PRs](https://github.com/HimanshuHD/mini-project-hub/pulls) and the linked issue before editing. Use separate branches for parallel tasks. Record unfinished work and checks in the issue. At handoff, refresh only changed lines against the latest main and preserve other contributors’ updates.
