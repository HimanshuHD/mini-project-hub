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

Choose GitHub Actions as the Pages source. Pushes to main or manual runs of Deploy Mini Project Hub on main publish the three bundled samples, their source and build ZIPs, and the interactive gallery. Treat the published output as public. Local imports and the Node service stay off Pages.

Run npm run build:pages to generate dist with relative URLs. Serve dist through an HTTP server to preview it. Use npm run build before switching back to npm start.
