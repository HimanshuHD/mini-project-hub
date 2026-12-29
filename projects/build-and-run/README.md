# Build and Run

Use Node 22.13+ or 24+. Run npm ci, npm test and npm run dev from this folder. For a static build run npm run build and serve dist over HTTP with npm run preview.

Choose a trusted ZIP containing one index.html. Supports HTML, JavaScript modules, Vue SFCs with plain CSS and Pinia. The browser compiler does not install arbitrary dependencies or execute custom Vite plugins. Scripts may contact external services. The first module build loads WebAssembly. Browser copies use IndexedDB on the current origin.

Use ?add=1 to open the external import flow. Exporting to a Hub checkout is optional. Review files before publishing. Browsers without directory access can download a folder ZIP.
