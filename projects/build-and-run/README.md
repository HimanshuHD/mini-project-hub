# Build and Run

[Approved Hub architecture](https://github.com/HimanshuHD/mini-project-hub/blob/main/ARCHITECTURE.md) · [Implementation roadmap](https://github.com/HimanshuHD/mini-project-hub/blob/main/projects/build-and-run/ISSUES.md). Build and Run remains an independently buildable and downloadable application. In the target architecture, consumer projects launch on demand through its shared core. The main Pages pipeline only builds the Hub and runner. The usage guide below describes current capabilities until the migration is implemented.

[Open the workspace](https://himanshuhd.github.io/mini-project-hub/?preview=build-and-run) · [App architecture](ARCHITECTURE.md) · [Code architecture](CODE_ARCHITECTURE.md) · [Execution and isolation](RUNTIME_ARCHITECTURE.md) · [Change history](CHANGELOG.md)

Build and Run is the Mini Project Hub's required preview tool. It also runs as a standalone Vue 3 and Vite application. Use it to try a trusted frontend ZIP, inspect build output, and decide whether to add the project to the Hub.

## Try a project

1. Select **Choose ZIP** or drag a ZIP into the workspace. Include one project with an index.html entry. A wrapper folder is fine. Omit node_modules.
2. The source explorer and viewer remain on the left. Expand a folder or select a file to inspect it; no file is selected by default. Check the project title and select **Build and test**.
3. The **Preview** tab shows the active operation and then the running app. Switch to **Terminal** for command output/progress or **Logs** for runtime messages, warnings and diagnostics. On failure, use **View logs**, retry or choose a corrected ZIP.
4. Use **Saved projects** to reopen a browser copy. Select **Rebuild and test** to verify again. Only the existing lightweight route can initiate Hub admission.

Drag the divider or use the arrow keys, Home and End while it has focus. The source panel keeps at least 300 px and output 360 px. Double-click to restore 45/55. Below 674 px of available pane width the output workspace moves beneath source. Each pane scrolls independently; on narrow screens the stacked workspace may scroll vertically.

## Inspect a project's source

The left pane shows the filtered source tree of the selected ZIP or saved copy before any code runs. Select a file for a read-only CodeMirror viewer with line numbers, folding, word wrap, and syntax colors for keywords, strings, comments, numbers, tags, functions, types and attributes. Supported highlighting includes JavaScript/JSX, TypeScript/TSX, Vue, HTML, CSS, JSON, Markdown and YAML; SCSS/Less use approximate CSS highlighting. Other UTF-8 files are plain text.

**Format view** lazily runs the pinned Prettier browser parser with built-in defaults, on a temporary display copy only (128 KiB input limit). **Original** restores the original presentation. Syntax diagnostics and simple trailing-whitespace/final-newline hints are advisory and clickable; no project ESLint config, plugins or scripts execute, and the viewer does not perform type checking. Syntax parsing is bounded, and unsupported languages or incomplete scans report their limitation. The read-only viewer accepts up to 256 KiB of UTF-8 text; binary or larger files show a notice rather than being rendered. The filtered source bytes, build input, saved ZIP and admission checks are unchanged by formatting or viewing.

The source tree and selected viewer remain available during execution and tab switching. Runtime-generated files and interactive commands are future increments. Browser unit checks: from Hub root after building the runner, run `CHROMIUM_PATH=<chromium> node projects/build-and-run/tests/sourceExplorer.browser.mjs` (repository-only Playwright check).

## Preview controls

The output tabs remain mounted; changing tabs does not restart an application. **Reload preview** opens the existing build from its original entry (not the current SPA route), resets transient document state, and does not run npm commands, tests or change exported files. The read-only address is a virtual label: nodepod-app:// for Nodepod or browser-app:// for the lightweight engine. It is not a real protocol or editable URL. **Focus preview** hides the runner chrome and fills the runner viewport; **Fullscreen preview** requests browser fullscreen for the preview section only, falling back to focus if denied. Exit using the visible Exit control or Escape (when the runner has keyboard focus; native fullscreen also supports browser Escape). The dedicated trusted runner host permits fullscreen, without granting it to uploaded app frames. The same sandbox and app instance are retained during focus/tab changes.

## What runs today

| Input | Behavior |
| --- | --- |
| HTML, CSS and classic JavaScript | Inline supported local resources and launch a sandboxed preview. |
| Supported JS or TS modules, Vue components and Pinia | Bundle with esbuild WebAssembly and the bundled Vue compiler. Use plain CSS. |
| A supported single-root npm frontend with a build script | Confirm trust; Nodepod reduced mode installs dependencies, executes build and declared test, and verifies the actual visible static preview. |
| A lightweight package with tests but no build script | Run the browser startup check and flag the remaining local npm test. |
| Native modules, workspaces, other package managers, server or unsupported build output | Use a compatible local environment. The standalone console is not an interactive shell yet. |

Limits are 50 MiB compressed, 150 MiB expanded and 5,000 entries. The importer filters hidden files, dependency folders, common key files and build outputs. Keep the original ZIP as a backup. Remove secrets before import. Project scripts can still make network requests. A startup pass only checks initial rendering and startup errors.

### Nodepod in the standalone workspace (#40)

The runner selects Nodepod 1.11.2 for a single HTML-entry npm project with a declared build script, subject to capability and archive validation. It asks for explicit trust on every run; use only personal/noncommercial trusted source without secrets. The provider worker and its intact MIT with Commons Clause license are shipped with the standalone app, loaded from its own deployment base. Unlocked installs use npm install and show a reproducibility warning; supplied v2/v3 npm locks use npm ci. Both skip install lifecycle scripts. Real build/test exit codes and the visible startup check are required, with no fallback that masks a failure. Stop cancels a Nodepod run. The console displays bounded command output, live progress and error diagnostics. No custom shell/dev/HMR; the tabbed workspace is described above.

Nodepod limits: 20 MiB ZIP, 1,500 selected files, 50 MiB expanded selected source and 8 MiB self-contained preview. Output must be the supported single-entry static dist shape. The sandbox has temporary document-local storage, no same-origin grant and restrictive CSP. Browser worker execution is not an untrusted-code security boundary. Nodepod previews are saved/exportable but cannot authorize Hub admission; the existing Hub form/compiler flow is unchanged. Real-world compatibility and broader licensing/security review remain open.

### Optional Nodepod feasibility lab

The [separate experimental lab](https://himanshuhd.github.io/mini-project-hub/experiments/nodepod/) is deployed on Pages and uses reviewed built-in fixtures and explicitly trusted ZIP uploads. It is not an admission route. Follow [#57](https://github.com/HimanshuHD/mini-project-hub/issues/57) and the [runtime evidence](RUNTIME_ARCHITECTURE.md#nodepod-reduced-mode-experiment-57). From the repository checkout, install runner dependencies first, then:

```sh
npm --prefix projects/build-and-run/experiments/nodepod ci --ignore-scripts
npm --prefix projects/build-and-run/experiments/nodepod test
npm --prefix projects/build-and-run/experiments/nodepod run build
npm --prefix projects/build-and-run/experiments/nodepod run dev
```

The lab is repository-only; not included in the standalone runner source archive. Open localhost:4179 after building. Build success here means the lab bundles, not that a fixture's npm commands passed.

In the lab, select any fixture to inspect its source tree. Choose **Build & test automatically**, or type reviewed commands in the console: `npm ci`, `npm run build`, `npm test`, `npm run dev`, `pwd`, `ls -la`, and version checks. Manual commands reuse a temporary runtime; use **Stop command** to interrupt dev and **Reset workspace** to release dependencies and generated output. After a successful build, **Preview manual build** opens the static artifact; it does not imply that tests passed. Reduced mode cannot navigate a development server or provide HMR. Plain HTML is tree-only in this lab; use the lightweight engine for execution. Click any listed file for a bounded read-only text view. npm suggestions are derived from the fixture package.json scripts and lockfile. For Nodepod-specific fixture variants, npm test runs the same increment assertion directly; npm run test:node probes the original native runner (currently rejected by Nodepod 1.11.2). Other fixture editions retain their native test command.

## Add to Mini Hub

- **From a passing lightweight preview**, select **Add to Mini Hub**. The connected Hub receives the filtered source and title for review. Standalone exports have no connected Hub.
- **From the Hub dashboard**, select **+** to open the separate ZIP or folder form. Review the detected runtime, suggested metadata, optional JSON settings and destination folder name. Both lightweight entry points share the build and startup checks. Nodepod preview is not an admission result.

For projects with npm tests, review the staged code in `.hub-pending/<slug>/` and run `npm run admit -- <slug>` from the Hub root. This executes trusted project code locally. A failure blocks admission. Review the resulting source before committing. Publishing is a separate Git operation. The gallery makes listed source and build ZIPs public.

## Storage and downloads

Browser copies use IndexedDB on the current origin. Clearing site data removes them. **Source ZIP** exports filtered project files. **Build ZIP** exports the compiled preview as index.html. In the Hub header, **App source** and **App build** download the runner itself.

## Application structure

The runner is a complete Vue/Vite app with its own App.vue, entrypoint, views, components, Pinia store, composables, services, utilities, styles and integration modules. The Hub embeds the independently built runner; the shared build and archive services remain usable by the Hub Add Project form without importing the runner UI.

## Run from the Hub checkout

The root package.json delegates to the runner's independent package:

```sh
npm run build-and-run:install
npm run build-and-run:dev
npm run build-and-run:test
npm run build-and-run:build
npm run build-and-run:preview
```

The commands are optional developer conveniences. Install the runner before running its dev, test or build commands. Pages still uses a clean source archive and the runner's own npm commands, so a prebuilt local dist is never required.

## Run the standalone source

Use Node 22.13+ on the 22.x line or Node 24+. From the extracted source root or this directory run

```sh
npm ci
npm test
npm run dev
```

For a production check, run `npm run build` followed by `npm run preview`. The Hub Pages build also extracts this same source archive into a clean temporary directory, installs its lockfile with npm ci, runs npm test and npm run build, then places the independent dist output under the Hub’s projects/build-and-run/ URL. The source and built downloads contain no node_modules. The Hub’s dependencies are not available to the standalone package. Serve the compiled dist folder over HTTP. The runner's own dependencies are installed here once. Uploaded projects use the browser compiler separately.
