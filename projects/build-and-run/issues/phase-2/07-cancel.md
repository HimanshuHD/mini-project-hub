# Process cancellation and cleanup

## Objective

Guarantee cancellation and cleanup at every lifecycle stage.

## Current constraint

An abandoned run can retain processes and report success after another upload.

## Dependencies

Lifecycle contract and server adapter. See the Phase 2 plan under #22.

## Implementation checklist

- [ ] Propagate a run-scoped cancellation signal through setup, install, tests and preview.
- [ ] Dispose timers, message channels, URLs, child processes and temporary files. Ignore late results.

## Acceptance criteria

- [ ] Cancelling twice is safe and a new run starts without receiving previous output.
- [ ] A cleanup failure is reported and cannot silently grant an admission result.

## Verification

Cancel during install, test and server readiness. Assert no active handles remain in the test adapter.

## Out of scope

Deleting intentional user saves.

## Definition of done

- [ ] Attach reproducible evidence for the success and failure paths.
- [ ] Update affected documentation and record any deferred work in Phase 2.

[App architecture](https://github.com/HimanshuHD/mini-project-hub/blob/main/projects/build-and-run/ARCHITECTURE.md) · [Implementation guide](https://github.com/HimanshuHD/mini-project-hub/blob/main/projects/build-and-run/CODE_ARCHITECTURE.md)
