# Build and Run

Use Node 22.13+ or 24+. Run npm ci, npm test and npm run dev from this folder. For a static build run npm run build and serve dist over HTTP with npm run preview.

Choose a trusted ZIP containing one index.html. Supports HTML, JavaScript modules, Vue SFCs with plain CSS and Pinia. The browser compiler does not install arbitrary dependencies or execute custom Vite plugins. Scripts may contact external services. The first module build loads WebAssembly. Browser copies use IndexedDB on the current origin.

Build and test checks for rendered content and startup errors in a sandbox. It does not run npm scripts. When opened through the Hub, click **Add to Mini Hub** after a fresh passing build to send only the source ZIP and title to the Hub for review. Rebuild saved copies first. Independent exports retain the Source ZIP download without requiring a Hub connection. Both dialogs call src/runner/buildService.js for compilation and startup checks. Only the Hub manages metadata and checkout. This standalone app has no dependency on the Hub.
