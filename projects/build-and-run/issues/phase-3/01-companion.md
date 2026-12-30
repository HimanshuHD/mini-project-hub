# Optional local Node.js companion service

## Objective

Prototype a separately installed, opt-in local execution service for trusted projects.

## Current constraint

A browser cannot supply every host-specific runtime feature.

## Dependencies

Approved host execution design and pairing policy. See the Phase 3 plan under #22.

## Implementation checklist

- [ ] Define version negotiation, readiness and a narrow operation protocol bound to loopback.
- [ ] Create disposable per-project workspaces with resource limits and controlled shutdown.

## Acceptance criteria

- [ ] A paired client can start and stop one reviewed fixture and inspect its status.
- [ ] An unpaired request or unsupported version cannot start work.

## Verification

Exercise missing service, version mismatch, restart and teardown with a mock client.

## Out of scope

A network-wide shell or persistent daemon enabled by default.

## Definition of done

- [ ] Attach reproducible evidence for the success and failure paths.
- [ ] Update affected documentation and record any deferred work in Phase 3.

[App architecture](https://github.com/HimanshuHD/mini-project-hub/blob/main/projects/build-and-run/ARCHITECTURE.md) · [Implementation guide](https://github.com/HimanshuHD/mini-project-hub/blob/main/projects/build-and-run/RUNTIME_ARCHITECTURE.md)
