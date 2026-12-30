# Common execution engine interface

## Objective

Introduce a provider-independent run contract while retaining both callers.

## Current constraint

The shared build service currently returns compiled HTML and a pending-test flag.

## Dependencies

Capability report and existing buildService.js tests. See the Phase 1 plan under #22.

## Implementation checklist

- [ ] Describe input revision, requested operation, capability evidence and required checks.
- [ ] Wrap the existing compiler with prepare, start, stop and dispose operations and ordered events.

## Acceptance criteria

- [ ] The existing Hub form and standalone runner still receive equivalent HTML and staging results.
- [ ] An adapter failure emits one terminal result and disposal is safe to repeat.

## Verification

Run the same mock adapter against both callers and inject out-of-order events.

## Out of scope

Choosing or shipping a new provider.

## Definition of done

- [ ] Attach reproducible evidence for the success and failure paths.
- [ ] Update affected documentation and record any deferred work in Phase 1.

[App architecture](https://github.com/HimanshuHD/mini-project-hub/blob/main/projects/build-and-run/ARCHITECTURE.md) · [Implementation guide](https://github.com/HimanshuHD/mini-project-hub/blob/main/projects/build-and-run/RUNTIME_ARCHITECTURE.md)
