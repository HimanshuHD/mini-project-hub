# Virtual project filesystem

## Objective

Mount a clean project-scoped filesystem for every approved execution.

## Current constraint

Different projects can contain the same paths and must never share stale files.

## Dependencies

Phase 1 execution contract. See the Phase 2 plan under #22.

## Implementation checklist

- [ ] Normalize archive and folder inputs under one root and enforce path and size limits.
- [ ] Separate source, dependency cache and generated output. Dispose only the active run workspace.

## Acceptance criteria

- [ ] Two consecutive runs with identical filenames resolve their own content.
- [ ] Rejected paths and oversized archives leave no partial workspace.

## Verification

Test nested assets, binary round trips, duplicate paths and cleanup after a failed mount.

## Out of scope

Persisting project dependency directories across users.

## Definition of done

- [ ] Attach reproducible evidence for the success and failure paths.
- [ ] Update affected documentation and record any deferred work in Phase 2.

[App architecture](https://github.com/HimanshuHD/mini-project-hub/blob/main/projects/build-and-run/ARCHITECTURE.md) · [Implementation guide](https://github.com/HimanshuHD/mini-project-hub/blob/main/projects/build-and-run/CODE_ARCHITECTURE.md)
