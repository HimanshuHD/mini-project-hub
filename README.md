# Mini Project Hub

Local Vue 3 + Vite workspace for trusted frontend ZIPs. Use Node 22.13+ (22.x) or Node 24+.

    npm ci
    npm run dev

Open http://127.0.0.1:5173 and choose Import ZIP. Click a project for interactive preview, build logs, rebuild, download or deletion. For production run npm run build followed by npm start. Run npm test for the local integration test. Set TEST_ZIP to test a specific archive.

## Import limits

Include one project with index.html at its root or in a wrapper folder. Static HTML is copied directly. Module projects use the hub's Vite, Vue plugin, @ alias for src and shared dependencies. Add any missing dependencies to the hub before rebuilding. Project install scripts and custom Vite configs are skipped. No backend apps. Limit 50 MB compressed, 150 MB expanded and 5,000 entries.

Use only trusted code. Builds run with your local permissions and projects execute in the browser, including card previews. Separate localhost ports do not provide a security sandbox. Keep the service local. Source ZIPs are retained unchanged, so remove secrets before importing.

Data lives under ~/.mini-project-hub or HUB_DATA. Deleting a project removes its local source and output. Preview ports can change on restart.

## GitHub Pages

Choose GitHub Actions as the Pages source. Pushes to main or manual runs of Deploy Mini Project Hub on main publish the listed repository projects, their source and build ZIPs, and the interactive gallery. Treat the published output as public. Local imports and the Node service stay off Pages.

Run npm run build:pages to generate dist with relative URLs. Serve dist through an HTTP server to preview it. Use npm run build before switching back to npm start.

### Run a ZIP on Pages

Choose **Build and Run** and select a trusted ZIP containing one index.html. The first module build loads the WebAssembly compiler. The hub stores the filtered source and compiled HTML in IndexedDB for this browser. Clearing site data deletes these copies. Download Source ZIP or Build ZIP for backups. Imported scripts run in a sandboxed iframe with scripts enabled and can still make network requests.

Supported inputs include static pages, local JS/TS modules, Vue single-file components with plain CSS, Pinia, JSON and imported assets. The browser runner uses esbuild with bundled Vue and Pinia. It does not install npm packages, run Vite plugins or provide a server. Dynamic asset paths, relative URLs inside linked CSS, storage-dependent apps, custom dependencies and backends may require the local runner or code changes.

### Publish a new project

1. Clone the repo and switch to a working branch.
2. Use **+** in the local or hosted header for an external folder or ZIP. Select the directory containing index.html when several are present. Review the title, destination, description, runtime and optional icon from the source. The initial folder becomes the stable ID for new projects. A root package.json or separate package file can suggest fields and commands. A separate file is included only when the root has none. Commands are informational and never run on import. Use **Build and Run** separately for a browser preview, then **Add to checkout** to open the same form.
3. Choose the checkout root containing the hub package.json. Grant write access only to this checkout. If the directory picker is unavailable, extract the provided folder ZIP at the checkout root. A new projects/<slug>/ folder contains the source, without the wrapper folder, hidden files, node_modules, build outputs and common key files. The Hub adds project.json for new projects and preserves existing manifests. No package.json is required. Existing folders are refused by the picker. Review any partial folder if a write fails.
4. Inspect all files for secrets and licensing. The hosted gallery publishes source ZIPs and compiled output. Test with npm run build:pages, commit the new folder and merge to main. The site never handles Git credentials or pushes for you.

The Pages workflow builds projects from their checked-in source with shared dependencies. Use unique lowercase hyphenated folder names. Keep dependencies and generated files out of projects/. Only commit trusted projects since published apps share the Pages origin.

## Add a repository project

Copy projects/solar for plain HTML or projects/orbit for Vite. Rename the directory and set a new stable lowercase id in project.json. Keep that id across folder or title changes. Restart the local server or rebuild Pages to refresh the catalog. No registry edit is needed.

Schema 1 requires id, title, visibility (listed or private), runtime (static or vite), entry (index.html) and files. List every source and asset path relative to the folder in files. The manifest is included automatically. Nested paths are supported. Symlinks and parent paths are rejected. Description and version default to empty strings, stack defaults to the runtime, and order defaults to 100. The terminal identifies skipped folders. Keep secrets outside exports. Private hides a project from Pages only and does not change repository access.

Local startup matches existing sample caches by stable ID or legacy title and keeps their local IDs. User imports stay in HUB_DATA with their original ZIPs. Repository projects are managed on disk. The previous sample apps now live under projects/focus, projects/orbit and projects/solar. Pages preserves their URLs, id.zip sources and id-build.zip runnable builds. Vite builds use the Hub toolchain, so add any required dependencies to the Hub too.

The shared catalog reads metadata and packages allowlisted files without running project code. The separate local compiler and Pages builder process trusted code. Keep this single Hub while projects share one catalog and release cycle. Consider separate workspaces for incompatible toolchains or independently deployed frontends when teams need independent runtime releases.
