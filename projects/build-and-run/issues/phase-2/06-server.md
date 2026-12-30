# Development server lifecycle

## Objective

Connect the preview only when the intended server and app are ready.

## Current constraint

A spawned command may still be compiling or waiting for a free port.

## Dependencies

Command runner and terminal events. See the Phase 2 plan under #22.

## Implementation checklist

- [ ] Capture the server endpoint from the selected runtime and validate its ownership.
- [ ] Separate process start, port readiness, first response and application startup.

## Acceptance criteria

- [ ] The right pane displays the current stage until a working preview loads.
- [ ] A port collision, startup timeout or early exit shows a recoverable error without stale content.

## Verification

Test delayed readiness, occupied ports, wrong origin, process crash and a second launch.

## Out of scope

Keeping background services alive after the workspace closes.

## Definition of done

- [ ] Attach reproducible evidence for the success and failure paths.
- [ ] Update affected documentation and record any deferred work in Phase 2.

[App architecture](https://github.com/HimanshuHD/mini-project-hub/blob/main/projects/build-and-run/ARCHITECTURE.md) · [Implementation guide](https://github.com/HimanshuHD/mini-project-hub/blob/main/projects/build-and-run/CODE_ARCHITECTURE.md)
