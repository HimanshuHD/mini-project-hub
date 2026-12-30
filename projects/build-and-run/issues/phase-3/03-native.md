# Native dependency compatibility

## Objective

Detect incompatible native requirements before attempting a local run.

## Current constraint

Native extensions depend on host OS, architecture and Node ABI.

## Dependencies

Local companion and Phase 1 capability matrix. See the Phase 3 plan under #22.

## Implementation checklist

- [ ] Record supported OS, CPU, Node versions and build-tool prerequisites.
- [ ] Route native workloads only after explicit host approval and display remediation for incompatible targets.

## Acceptance criteria

- [ ] A supported fixture records the exact environment and loads its intended dependency.
- [ ] An incompatible binary stops before preview and does not trigger automatic system changes.

## Verification

Use a known compatible fixture and simulated ABI and platform mismatches.

## Out of scope

Global compiler installation or bundling host binaries into Pages.

## Definition of done

- [ ] Attach reproducible evidence for the success and failure paths.
- [ ] Update affected documentation and record any deferred work in Phase 3.

[App architecture](https://github.com/HimanshuHD/mini-project-hub/blob/main/projects/build-and-run/ARCHITECTURE.md) · [Implementation guide](https://github.com/HimanshuHD/mini-project-hub/blob/main/projects/build-and-run/RUNTIME_ARCHITECTURE.md)
