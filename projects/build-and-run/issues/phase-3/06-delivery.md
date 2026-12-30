# Static and backend deployment classification

## Objective

Classify static, local-only, server-backed and mixed delivery explicitly.

## Current constraint

A project can have a static UI and still require a separately hosted service.

## Dependencies

Phase 1 detection and runtime decision. See the Phase 3 plan under #22.

## Implementation checklist

- [ ] Define required metadata, supported defaults and detection evidence for each delivery type.
- [ ] Determine which entries receive a preview, local instructions or a separately approved endpoint.

## Acceptance criteria

- [ ] Static apps retain current URLs and local-only apps clearly explain their prerequisites.
- [ ] Missing backend targets block a mixed release instead of publishing a broken preview.

## Verification

Validate old manifests, ambiguous entries, a missing API target and a complete mixed fixture.

## Out of scope

Provisioning infrastructure or selecting a paid provider.

## Definition of done

- [ ] Attach reproducible evidence for the success and failure paths.
- [ ] Update affected documentation and record any deferred work in Phase 3.

[App architecture](https://github.com/HimanshuHD/mini-project-hub/blob/main/projects/build-and-run/ARCHITECTURE.md) · [Implementation guide](https://github.com/HimanshuHD/mini-project-hub/blob/main/projects/build-and-run/RUNTIME_ARCHITECTURE.md)
