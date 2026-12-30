# Changelog

## Unreleased

- Produce the Pages runner and build ZIP using the standalone package scripts, dependencies and Vite configuration in a clean temporary source directory.

- Document the reusable execution core, independent runner release and temporary catalog launches. Implementation remains planned.

- Show build progress and sandbox output in a dedicated console with a resizable preview.

- Share compilation and startup checks through buildService.js while keeping the ZIP preview independent.
- Send a freshly tested source ZIP from Build and Run to the Hub’s Add Project dialog without another upload.
- Keep preview, startup tests and downloads standalone. Move Hub project setup and checkout to the dashboard.

- Package the browser ZIP runner as an independent Vue application.
