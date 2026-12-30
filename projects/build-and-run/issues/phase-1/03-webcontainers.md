# WebContainer feasibility study

## Objective

Prove or reject an isolated WebContainer adapter using disposable fixtures.

## Current constraint

Browser npm support has not been demonstrated within the hosted runner.

## Dependencies

Engine interface and browser capability study. See the Phase 1 plan under #22.

## Implementation checklist

- [ ] Boot one runtime, mount a clean locked app and record install and test exit codes.
- [ ] Capture startup output, preview readiness, teardown and a second project run.

## Acceptance criteria

- [ ] A supported fixture renders from source with no uploaded node_modules, or the exact blocker is reproducible.
- [ ] A failed install or test cannot produce an eligible result.

## Verification

Repeat cold and warm starts and deliberately break a dependency. Attach logs without secrets.

## Out of scope

Enabling the adapter in production.

## Definition of done

- [ ] Attach reproducible evidence for the success and failure paths.
- [ ] Update affected documentation and record any deferred work in Phase 1.

[App architecture](https://github.com/HimanshuHD/mini-project-hub/blob/main/projects/build-and-run/ARCHITECTURE.md) · [Implementation guide](https://github.com/HimanshuHD/mini-project-hub/blob/main/projects/build-and-run/RUNTIME_ARCHITECTURE.md)
