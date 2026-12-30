# Automated preview and admission checks

## Objective

Bind eligibility to the same source revision, execution plan and required results.

## Current constraint

The Hub form and passing-preview handoff must agree on what was tested.

## Dependencies

All Phase 2 execution and cleanup contracts. See the Phase 2 plan under #22.

## Implementation checklist

- [ ] Invalidate prior approval on source, lockfile or command changes. Preserve explicit pending local tests.
- [ ] Unify result evaluation for the Hub form and runner while keeping the Hub responsible for writing.

## Acceptance criteria

- [ ] Both paths approve the same passing fixture and show which checks were completed.
- [ ] Failed, cancelled, stale and pending checks cannot place a project in the live catalog.

## Verification

Test both entry points with changed source, saved copies, metadata-only edits and a failed npm suite.

## Out of scope

Automatic commits or publishing.

## Definition of done

- [ ] Attach reproducible evidence for the success and failure paths.
- [ ] Update affected documentation and record any deferred work in Phase 2.

[App architecture](https://github.com/HimanshuHD/mini-project-hub/blob/main/projects/build-and-run/ARCHITECTURE.md) · [Implementation guide](https://github.com/HimanshuHD/mini-project-hub/blob/main/projects/build-and-run/CODE_ARCHITECTURE.md)
