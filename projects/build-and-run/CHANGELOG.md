# Changelog

## Unreleased

- Keep source inspection visible beside Preview/Terminal/Logs tabs, add virtual preview address and explicit artifact reload, preview-only focus/native fullscreen with fallback, and runtime stack details; preserve the active frame and admission boundary (#71).

- Add a collapsible source file explorer and lazy read-only CodeMirror viewer with language colors, line numbers, bounded syntax/style diagnostics and an optional reversible Prettier formatted view; preserve source bytes and preview lifecycle (#36).

- Integrate the proven Nodepod reduced-mode engine into standalone Build and Run for explicitly trusted npm previews, including install/build/test, visible startup, Stop, progress and diagnostics; share the same core with the lab and retain the existing lightweight/admission path (#40).

- Validate uploaded Nodepod apps in the actual visible, isolated preview; retain the successful instance, allow a bounded 60-second startup window for uploads, and show diagnostic checkpoints without relaxing readiness or error checks (#57).

- Resolve Vite 6.4.6 + Vue plugin 5.2.4 CommonJS parseAst compatibility in Nodepod’s disposable installed package manifest for ESM projects; retain the original source, dependency versions and real build/startup checks (#57).

- Accept trusted npm ZIPs without a package-lock.json, selecting npm install with a reproducibility warning; retain npm ci for valid locks and preserve original source bytes (#57).
- Compact the Nodepod lab into a fixed viewport workspace with independently scrolling panels, grouped controls, mobile panel switching and actionable warning/error notices (#57).

- Diagnose and recover mismatched React/React DOM packages using verified lockfile archives before Nodepod builds (#57).
- Add trusted locked project ZIP import, independent file viewer, Preview/Terminal/Logs tabs, and a virtual nodepod-app address with reload in the experimental workspace (#57).

- Support native hash routing in isolated Nodepod artifact previews using self-contained opaque data documents; diagnose document replacement during startup (#57).

- Set production mode for Nodepod build commands only and support bounded document-local temporary preview storage for trusted fixtures, without granting host-origin storage access (#57).

- Resolve Vite root-style `/assets/` JS/CSS references inside the Nodepod fixture build directory, retaining strict path confinement and startup verification (#57).

- Capture actual sandbox startup diagnostics and wait for delayed fixture readiness without weakening the startup gate; report failed startup check details (#57).

- Fix the Nodepod built-artifact preview for the observed malformed relative `.assets/` Vite resource references while preserving confined asset resolution and startup validation (#57).

- Add a Nodepod-only portable fixture assertion, retain the native node test-runner probe, and add clickable read-only source/runtime files and manifest-derived npm command suggestions (#57).

- Add a fixture source/runtime file tree, editable reviewed-command prompt, reusable manual Nodepod workspace, stop/reset controls and explicit manual built-artifact preview (#57).

- Render Nodepod streaming download progress in one live indicator and provide copyable, bounded command diagnostics with available exception stacks (#57).

- Add an opt-in Nodepod reduced-mode feasibility lab and locked source fixtures, without changing the production runtime or admission (#57).

- Introduce a provider-independent execution contract, source revision, ordered events, required checks and disposable browser engine; preserve the existing preview and staging workflow.

- Inventory source roots, dependencies, scripts, lockfiles and runtime capability evidence before preview; retain existing compiler and test gate.

- Separate the app root, view, console, preview, toolbar and footer. Manage workspace state in Pinia and isolate split-pane and Hub bridge composables. Keep standalone and Hub verification behavior equivalent.

- Produce the Pages runner and build ZIP using the standalone package scripts, dependencies and Vite configuration in a clean temporary source directory.

- Document the reusable execution core, independent runner release and temporary catalog launches. Implementation remains planned.

- Show build progress and sandbox output in a dedicated console with a resizable preview.

- Share compilation and startup checks through buildService.js while keeping the ZIP preview independent.
- Send a freshly tested source ZIP from Build and Run to the Hub’s Add Project dialog without another upload.
- Keep preview, startup tests and downloads standalone. Move Hub project setup and checkout to the dashboard.

- Package the browser ZIP runner as an independent Vue application.
