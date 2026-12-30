# Real-time terminal output

## Objective

Stream real process output with enough context to diagnose failures.

## Current constraint

Current console rows describe compiler activity and preview events, not live package processes.

## Dependencies

Common execution contract and current console. See the Phase 2 plan under #22.

## Implementation checklist

- [ ] Normalize stdout, stderr, phase, run ID, monotonic sequence and elapsed time.
- [ ] Bound retained lines, redact sensitive output and preserve manual scroll position.

## Acceptance criteria

- [ ] Interleaved streams stay ordered and a terminal row includes the process exit status.
- [ ] Late messages from a replaced run cannot change the new console.

## Verification

Replay split lines, Unicode, high-volume output, a synthetic secret and out-of-order events.

## Out of scope

An interactive unrestricted terminal.

## Definition of done

- [ ] Attach reproducible evidence for the success and failure paths.
- [ ] Update affected documentation and record any deferred work in Phase 2.

[App architecture](https://github.com/HimanshuHD/mini-project-hub/blob/main/projects/build-and-run/ARCHITECTURE.md) · [Implementation guide](https://github.com/HimanshuHD/mini-project-hub/blob/main/projects/build-and-run/CODE_ARCHITECTURE.md)
