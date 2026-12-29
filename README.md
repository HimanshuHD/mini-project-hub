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

## Add a repository project

Copy projects/solar for plain HTML or projects/orbit for Vite. Rename the directory and set a new stable lowercase id in project.json. Keep that id across folder or title changes. Restart the local server or rebuild Pages to refresh the catalog. No registry edit is needed.

Schema 1 requires id, title, visibility (listed or private), runtime (static or vite), entry (index.html) and files. List every source and asset path relative to the folder in files. The manifest is included automatically. Nested paths are supported. Symlinks and parent paths are rejected. Description and version default to empty strings, stack defaults to the runtime, and order defaults to 100. The terminal identifies skipped folders. Keep secrets outside exports. Private hides a project from Pages only and does not change repository access.

Local startup matches existing sample caches by stable ID or legacy title and keeps their local IDs. User imports stay in HUB_DATA with their original ZIPs. Repository projects are managed on disk. The previous sample apps now live under projects/focus, projects/orbit and projects/solar. Pages preserves their URLs, id.zip sources and id-build.zip runnable builds. Vite builds use the Hub toolchain, so add any required dependencies to the Hub too.

The shared catalog reads metadata and packages allowlisted files without running project code. The separate local compiler and Pages builder process trusted code. Keep this single Hub while projects share one catalog and release cycle. Consider separate workspaces for incompatible toolchains or independently deployed frontends when teams need independent runtime releases.
