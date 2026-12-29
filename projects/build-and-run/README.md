# Build and Run

Use Node 22.13+ or 24+. Run npm ci, npm test and npm run dev from this folder. For a static build run npm run build and serve dist over HTTP with npm run preview.

Choose a trusted ZIP containing one index.html. Supports HTML, JavaScript modules, Vue SFCs with plain CSS and Pinia. The browser compiler does not install arbitrary dependencies or execute custom Vite plugins. Scripts may contact external services. The first module build loads WebAssembly. Browser copies use IndexedDB on the current origin.

Use ?add=1 or Add project to import a folder or ZIP. Choose a root containing index.html. Edit the suggested title, folder, description, tags, version, runtime and commands. Select an icon from included images. The destination folder supplies the initial ID. Existing manifests are preserved. A separate package.json supplies suggestions and is included only when the root has none. Fix malformed package files before testing. Build and test again after changing the form. Exporting to a Hub checkout is optional. Review files before publishing. Browsers without directory access can download a folder ZIP.

Checkout requires a fresh successful build and sandboxed startup test. The test checks for rendered content, resource and runtime errors, and rejected promises during startup. It times out after 12 seconds. Existing browser copies must be rebuilt to enable checkout. Browser startup checks cannot verify all app behavior.

An import declaring npm test is staged in .hub-pending/ instead of projects/. Review the scripts and run npm run admit -- <slug> from your Hub checkout. This step runs trusted code locally and adds the project only on success.
