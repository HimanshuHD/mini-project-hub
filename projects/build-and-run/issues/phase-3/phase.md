# Phase 3 — Local Node execution and deployment

## Objective

Provide an explicit path for host-dependent projects and publish only independently verified deliverables.

## Context and dependencies

A static gallery cannot run a persistent backend. Host-level needs and browser previews need separate permissions and release targets. Use the Phase 2 execution contract and gate results. Review host privileges and delivery ownership before enabling local execution.

## Proposed flow

```mermaid
flowchart TD
  A["Pair trusted client"] --> B["Verify locally"] --> C["Build independently"] --> D["Publish approved artifacts"]
```

## Work breakdown

- [ ] Optional local Node.js companion service
- [ ] Backend application support
- [ ] Native dependency compatibility
- [ ] Local service pairing and permissions
- [ ] Independent project build pipelines
- [ ] Static and backend deployment classification
- [ ] Production artifact validation

## Acceptance criteria

- [ ] Demonstrate a static app, a mixed frontend and API, and a local-only service. Confirm cleanup, access boundaries and rollback to a previous working artifact.
- [ ] Preserve standalone exports and the separate Hub add form.
- [ ] Record unresolved constraints and assign follow-up work before closing the phase.

## Verification

Test denied pairing, revoked sessions, unavailable native binaries, absent API endpoints, bad asset paths and a failed release.

## Out of scope

Public remote code execution, automatic infrastructure provisioning and publishing credentials.

## Definition of done

Review each child result, link its evidence and record the phase decision in the architecture documentation. Confirm the next phase can proceed or explicitly defer it.

Parent #22 · [App architecture](https://github.com/HimanshuHD/mini-project-hub/blob/main/projects/build-and-run/ARCHITECTURE.md) · [Implementation guide](https://github.com/HimanshuHD/mini-project-hub/blob/main/projects/build-and-run/RUNTIME_ARCHITECTURE.md)
