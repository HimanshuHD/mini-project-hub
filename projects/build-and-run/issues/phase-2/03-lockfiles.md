# Package manager and lockfile support

## Objective

Select an explicit reproducible package manager strategy.

## Current constraint

Ambiguous lockfiles can silently produce a different dependency tree.

## Dependencies

Project detection and runtime capabilities. See the Phase 2 plan under #22.

## Implementation checklist

- [ ] Inspect packageManager, supported manager versions and lockfile names at the selected root.
- [ ] Use a clean locked install for npm. Report conflicts and missing locks without rewriting source.

## Acceptance criteria

- [ ] One valid npm lock yields a deterministic command plan. Static HTML requires no install.
- [ ] Conflicting or unsupported lockfiles explain what must change before continuing.

## Verification

Snapshot command plans for npm, missing locks, multiple managers and workspace roots.

## Out of scope

Implementing every package manager in the first release.

## Definition of done

- [ ] Attach reproducible evidence for the success and failure paths.
- [ ] Update affected documentation and record any deferred work in Phase 2.

[App architecture](https://github.com/HimanshuHD/mini-project-hub/blob/main/projects/build-and-run/ARCHITECTURE.md) · [Implementation guide](https://github.com/HimanshuHD/mini-project-hub/blob/main/projects/build-and-run/CODE_ARCHITECTURE.md)
