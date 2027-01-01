# Mini Project Hub handoff

Read [AGENTS.md](AGENTS.md) first. See [README.md](README.md) for setup.

## Goal and stack

Manage independently runnable projects in a Vue 3 + Vite hub with a local Node.js service and a static GitHub Pages gallery. Repository apps ship with an authored `project.json`. Reserve Add Project for external folders and ZIPs, generating metadata from the form. Both `package.json` and npm commands are optional. See [architecture #4](https://github.com/HimanshuHD/mini-project-hub/issues/4).

## Approved next architecture

See [Hub architecture](ARCHITECTURE.md) and [Build and Run roadmap](projects/build-and-run/ISSUES.md). Hub and Required runner remain permanent independent builds. Consumers (including Nearby) use temporary on-demand sessions; main Pages builds only infrastructure and packages reviewed visible source archives. Existing deployment behavior remains until the launch path is verified. Start #29, evaluate #32 in parallel, follow #30 and Phase 1 decision #34. #49–#51 track the Pages split, runtime migration and validation.

The first #49 implementation slice introduces a separate Vue app root, view, focused components, Pinia workspace store, composables and independent services. Hub package commands use build-and-run:install/dev/test/build/preview. It builds the Required runner independently inside `npm run build:pages`: extract the published source ZIP to OS temp, run its own npm ci/test/build, copy dist into the Pages artifact. The transitional consumer checks and builds remain until on-demand launching is verified. The #29 implementation introduces a deterministic source capability report via projectAnalyzer.js, shared by Hub suggestions and buildAndTest. The report remains advisory; no engine selection or consumer-launch changes. #32 baseline found Pages lacks cross-origin isolation and shared memory (desktop Chromium and Pixel 7 emulation); controlled loopback with isolation headers exposes both. PR #54 merged and #29 closed after live Pages, source and build ZIP verification. #30 introduces runtimeContract.js and browserEngine.js behind the compatible build service, with source digest, operation, sequenced events, required checks and lifecycle teardown; PR #55 merged; #30 closed after live direct/embedded preview, Hub admission and source/build archive verification. Next evaluate #31–#33 before Phase 1 decision #34. Multi-engine direction approved; #31 repository-only fixtures and experimental WebContainer adapter exist, 5/9 lightweight fixture previews passed and all 8 npm fixtures passed local locked builds/tests. Controlled isolated host exposes shared memory, but provider external TLS/service-worker access is blocked in the execution environment. Repeat actual provider test from trusted network; no provider or consumer-launch migration yet.

#57 initially evaluated Nodepod reduced mode in a separate fixture-only Pages lab. Chromium without isolation booted and completed a Node command; npm registry metadata fetch failed under the environment TLS certificate restrictions, so no real npm build/test/preview passed. Separate package, contract adapter, fixture selection, artifact probe and docs; no production provider change. Verify deployed lab from a trusted network, attach #57 to Phase 1 with the native issue workflow and keep open until evidence is complete.

## Latest implementation · 31 Dec 2026

User confirmed the PR #68 lab fix on Pages. #40 integrates Nodepod 1.11.2 into the existing standalone Build and Run workspace (trusted personal/noncommercial npm preview only; no Hub admission expansion). Shared adapter/artifact/dependency/console/diagnostic modules live under src/services/nodepod; lab wrappers re-export them. Actual storyboard ZIP passed in local embedded browser with same visible frame, app ready flag and canvas. The Pages/live Windows recheck remains pending; #33–34 license/resource decisions, #41 dev, #43 admission and #49 on-demand launch migration remain open. Later increment: file explorer/viewer, Preview/Terminal/Logs tabs, manual commands. See [runtime architecture](projects/build-and-run/RUNTIME_ARCHITECTURE.md#standalone-nodepod-integration-40--31-dec-2026).

## Source inspection increment · 1 Jan 2027

#36 adds Files/Console switching in the current left pane, ZIP/saved-copy source browsing before execution, lazy CodeMirror language highlighting and advisory syntax/whitespace diagnostics, reversible Prettier view formatting, bounded safe reads and independent scrolling. No source mutations, uploaded lint config execution, provider retention or admission changes. Next: runtime file/session lifecycle and the Preview/Terminal/Logs redesign after live verification.

## Tabbed workspace and preview focus · 1 Jan 2027

#71 follows merged #70. Source explorer and read-only viewer remain mounted; the output workspace has Preview/Terminal/Logs tabs, virtual display address and explicit artifact reload. Focus fills the runner; native fullscreen is enabled for the trusted Hub runner host only, with CSS fallback. Tabs and focus preserve the sandbox and execution instance, reload resets document state without commands. Interactive shell, runtime-generated files and route-aware navigation are deferred. See runner runtime architecture. Live Pages smoke test after merge.

## Snapshot · 30 Dec 2026

- **On main** — PR #7 added the issue-first workflow, #2 added Build and Run and #8 added catalog discovery.
- **Catalog** — Nearby supports manual pairing and a portable Node service (node portable.mjs). Test host-only observations on physical networks under #5. Desktop packaging is deferred under #13. Build and Run now lives in projects/build-and-run with standalone tests and its own project.json. The Hub + opens an in-place dialog.
- **Open bugs and checks** — No confirmed bug recorded here. Test browser permissions and persistence (#2), mobile gallery and deployment (#8), and transfers between real devices (#3).
- **PR #12 merged · #4 follow-up** — The Hub + starts with folder, files and ZIP drop or selection. New imports derive runtime from index.html. The Hub and standalone ZIP preview use the same buildService.js. Test the selected source before saving. Packages declaring npm tests still require local admission. Verify browser permissions and mobile layout after merge. Existing metadata editing remains separate.

## Switching tools

Check [live PRs](https://github.com/HimanshuHD/mini-project-hub/pulls) and the linked issue before editing. Use separate branches for parallel tasks. Record unfinished work and checks in the issue. At handoff, refresh only changed lines against the latest main and preserve other contributors’ updates.

Build and Run is tagged Required. Use + for external imports or Add to Mini Hub after a passing Build and Run preview. Both paths share the Hub form. Projects with npm tests stage in .hub-pending/ until npm run admit -- <slug> succeeds. Check all listed projects with npm run check:projects.

Issue #16 moves Build and Run to the dedicated ?preview=build-and-run page. Keep + in the Hub. The runner reports browser operations through an optional build service callback. Verify the divider, startup failures and the passing preview handoff on Pages after merge.

Issue #23 adds a manual native sub-issue workflow. For #22, select project mode with build-and-run to use the full briefs in `projects/build-and-run/ISSUES.md`. Preview before applying. Existing issue bodies are preserved. See .github/issue-plans/README.md for phase selection, preview and retry guidance.
