# Mini Project Hub

[Approved target architecture](ARCHITECTURE.md) — only the Hub and Required Build and Run will be permanently built by Pages. Other mini projects will launch on demand from approved source through Build and Run. The instructions below describe the current implementation until #49–#51 migrate it.

For planning, use the [native sub-issue workflow](.github/issue-plans/README.md) to publish full Markdown briefs from each project’s `ISSUES.md`, expand a roadmap or add one child.

Local Vue 3 + Vite workspace for trusted frontend ZIPs. Use Node 22.13+ (22.x) or Node 24+.

    npm ci
    npm run dev

Open http://127.0.0.1:5173 and choose Preview ZIP. Click a project for interactive preview, build logs, rebuild, download or deletion. For production run npm run build followed by npm start. Run npm test for the local integration test. Set TEST_ZIP to test a specific archive.

## Import limits

Include one project with index.html at its root or in a wrapper folder. Static HTML is copied directly. Module projects use the hub's Vite, Vue plugin, @ alias for src and shared dependencies. Add any missing dependencies to the hub before rebuilding. Project install scripts and custom Vite configs are skipped. No backend apps. Limit 50 MB compressed, 150 MB expanded and 5,000 entries.

Use only trusted code. Builds run with your local permissions and projects execute in the browser, including card previews. Separate localhost ports do not provide a security sandbox. Keep the service local. Source ZIPs are retained unchanged, so remove secrets before importing.

Data lives under ~/.mini-project-hub or HUB_DATA. Deleting a project removes its local source and output. Preview ports can change on restart.

## GitHub Pages

Choose GitHub Actions as the Pages source. Pushes to main or manual runs of Deploy Mini Project Hub on main publish the listed repository projects, their source and build ZIPs, and the interactive gallery. Treat the published output as public. Local imports and the Node service stay off Pages.

Run npm run build:pages to generate dist with relative URLs. The Required Build and Run is installed, tested and built independently from the same allowlisted source ZIP that is published, in an isolated temporary directory outside the Hub repository. Its own package.json, lockfile and Vite config are used; no prebuilt runner directory is required. Pages assembles its output under dist/projects/build-and-run/ alongside the Hub. Serve dist through an HTTP server to preview it. Use npm run build before switching back to npm start.

### Run a ZIP on Pages

Open **Build and Run** from the dashboard or append `?preview=build-and-run` to the Hub URL, then select a trusted ZIP containing one index.html. The first module build loads the WebAssembly compiler. The hub stores the filtered source and compiled HTML in IndexedDB for this browser. Clearing site data deletes these copies. Download Source ZIP or Build ZIP for backups. Imported scripts run in a sandboxed iframe with scripts enabled and can still make network requests.

Supported inputs include static pages, local JS/TS modules, Vue single-file components with plain CSS, Pinia, JSON and imported assets. The browser runner uses esbuild with bundled Vue and Pinia. It does not install npm packages, run Vite plugins or provide a server. Dynamic asset paths, relative URLs inside linked CSS, storage-dependent apps, custom dependencies and backends may require the local runner or code changes.

Run the browser regression after building Pages with `node tests/add-project.browser.mjs` and Playwright Chromium installed.

### Publish a new project

1. Clone the repo and switch to a working branch.
2. Use **+** to open Add Project within the Hub. Enter title, description, category, tags and other details before or after dropping or choosing a folder, individual files or a ZIP. Use a folder or ZIP for nested paths. The Hub suggests metadata from package.json, with the HTML title and description as fallbacks. The destination folder name supplies the initial ID. Choose the root containing index.html and click **Build and test**. Manual fields take priority over suggestions. Alternatively, open **Build and Run** from the dashboard, build a ZIP or rebuild a saved copy and click **Add to Mini Hub** after startup passes. The same dialog receives the source and checks it automatically. Review the details before saving. Changes require another check. A separate package.json can supply suggestions. It is included only when the source has none. Other JSON app configs supply suggestions only. Supported top-level fields are title or name, description, folder, category, tags or keywords, version, buildCommand and runCommand. For new manifests the Hub detects Vite from module scripts in index.html and uses static HTML otherwise. Runtime is read-only and recalculated on save. Existing valid manifests retain their declared runtime.
3. Choose the checkout root containing the hub package.json. Grant write access only to this checkout. If the directory picker is unavailable, extract the provided folder ZIP at the checkout root. The exported folder contains the source, without the wrapper folder, hidden files, node_modules, build outputs and common key files. The Hub adds project.json for new projects and preserves existing manifests. No package.json is required. Existing folders are refused by the picker. Review any partial folder if a write fails.
4. A sandboxed startup test must render content without startup errors before checkout is enabled. For imports without an npm test script, checkout writes directly to `projects/<slug>/`. Imports with npm tests go into `.hub-pending/<slug>/` instead. Inspect the source and scripts, then run `npm run admit -- <slug>` at the Hub root. This executes trusted project scripts on your computer. With a lockfile the command installs dependencies using npm ci with install scripts disabled. Only a passing project is copied to projects/. The staged copy remains available for inspection.
5. Inspect all files for secrets and licensing. The hosted gallery publishes source ZIPs and compiled output. Test with npm run build:pages, commit the new folder and merge to main. The site never handles Git credentials or pushes for you.

During the transition, the Pages workflow runs `npm run check:projects -- --skip-required-runner` on listed consumer manifests before building. It checks entry files and runs declared npm test scripts from the manifest source. The runner performs its own tests in its independent build step. Local Preview ZIP imports stay in HUB_DATA and do not publish. Consumer builds still use shared dependencies until on-demand launch is verified in #49–#51. Use unique lowercase hyphenated folder names. Keep dependencies and generated files out of projects/. Only commit trusted projects since published apps share the Pages origin.

## Add a repository project

Copy projects/solar for plain HTML or projects/orbit for Vite. Rename the directory and set a new stable lowercase id in project.json. Keep that id across folder or title changes. Restart the local server or rebuild Pages to refresh the catalog. No registry edit is needed.

Use the optional `tags` array for searchable card chips. For example, `"tags": ["Sample"]`. Required marks Build and Run as the provider of the compiler and startup checks.

Schema 1 requires id, title, visibility (listed or private), runtime (static or vite), entry (index.html) and files. List every source and asset path relative to the folder in files. The manifest is included automatically. Nested paths are supported. Symlinks and parent paths are rejected. Description and version default to empty strings, stack defaults to the runtime, and order defaults to 100. The terminal identifies skipped folders. Keep secrets outside exports. Private hides a project from Pages only and does not change repository access.

Build and Run lives in projects/build-and-run as an independent Vue/Vite app with App.vue, views, components, Pinia state, composables and shared services. Its project.json controls its tile and order. From the Hub root use npm run build-and-run:install, npm run build-and-run:dev, npm run build-and-run:test, npm run build-and-run:build or npm run build-and-run:preview; these delegate to its own package. The Hub owns the + dialog, metadata and checkout. It imports the runner’s file readers, compiler and startup checks directly. Browser copies appear inside the app.

Local startup matches existing sample caches by stable ID or legacy title and keeps their local IDs. User imports stay in HUB_DATA with their original ZIPs. Repository projects are managed on disk. The previous sample apps now live under projects/focus, projects/orbit and projects/solar. Pages preserves their URLs, id.zip sources and id-build.zip runnable builds. Legacy consumer Vite builds use the Hub toolchain until migration; the Required runner uses its own lockfile and Vite config.

The shared catalog reads metadata and packages allowlisted files without running project code. The separate local compiler and Pages builder process trusted code. Keep this single Hub while projects share one catalog and release cycle. Consider separate workspaces for incompatible toolchains or independently deployed frontends when teams need independent runtime releases.
