# Project type and capability detection

## Objective

Return a deterministic requirements report for each input before selecting an engine.

## Current constraint

A package file alone cannot distinguish a static frontend from a server.

## Dependencies

Existing archive filter and Hub runtime detection. See the Phase 1 plan under #22.

## Implementation checklist

- [ ] Inventory entry points, dependency declarations, scripts and lockfiles without executing them.
- [ ] Report the chosen root, required capabilities, evidence paths and unresolved ambiguities.

## Acceptance criteria

- [ ] HTML without npm and a Vue project with bundled imports stay on the lightweight path.
- [ ] A multi-root workspace or native requirement is flagged with a specific reason.

## Verification

Run table-driven fixtures with reordered files and compare the resulting reports.

## Out of scope

Installing packages or changing the Hub publishing runtime.

## Definition of done

- [ ] Attach reproducible evidence for the success and failure paths.
- [ ] Update affected documentation and record any deferred work in Phase 1.

[App architecture](https://github.com/HimanshuHD/mini-project-hub/blob/main/projects/build-and-run/ARCHITECTURE.md) · [Implementation guide](https://github.com/HimanshuHD/mini-project-hub/blob/main/projects/build-and-run/RUNTIME_ARCHITECTURE.md)
