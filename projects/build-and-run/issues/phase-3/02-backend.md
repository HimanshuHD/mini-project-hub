# Backend application support

## Objective

Support a reviewed backend and mixed frontend/API workspace locally.

## Current constraint

Static previews cannot run a persistent application API.

## Dependencies

Companion protocol and explicit session permissions. See the Phase 3 plan under #22.

## Implementation checklist

- [ ] Identify service entry points, readiness requirements and client API configuration.
- [ ] Start dependencies in order and connect a validated endpoint to the browser preview.

## Acceptance criteria

- [ ] A mixed fixture renders data returned by its own service.
- [ ] An unavailable API yields a clear status and prevents a false success.

## Verification

Test an API-only fixture, a paired frontend, refused connections and a service restart.

## Out of scope

Public API hosting or production secrets.

## Definition of done

- [ ] Attach reproducible evidence for the success and failure paths.
- [ ] Update affected documentation and record any deferred work in Phase 3.

[App architecture](https://github.com/HimanshuHD/mini-project-hub/blob/main/projects/build-and-run/ARCHITECTURE.md) · [Implementation guide](https://github.com/HimanshuHD/mini-project-hub/blob/main/projects/build-and-run/RUNTIME_ARCHITECTURE.md)
