# Phase 2 — Dependency-aware execution

## Objective

Run compatible projects from clean source and stream trustworthy progress into the existing split workspace.

## Context and dependencies

The browser can bundle supported imports and check startup. It cannot yet install arbitrary dependencies, manage child processes or verify project scripts. Use the Phase 1 decision and its compatibility matrix. If browser npm is deferred, implement only approved adapters and preserve local admission.

## Proposed flow

```mermaid
flowchart TD
  A["Review commands"] --> B["Prepare workspace"] --> C["Execute and verify"] --> D["Release preview"]
```

## Work breakdown

- [ ] Virtual project filesystem
- [ ] Independent dependency installation
- [ ] Package manager and lockfile support
- [ ] Real-time terminal output
- [ ] Build and test command execution
- [ ] Development server lifecycle
- [ ] Process cancellation and cleanup
- [ ] Automated preview and admission checks

## Acceptance criteria

- [ ] A clean supported ZIP reaches a ready preview. Failure, cancellation or changed source prevents approval and stale messages cannot revive a run.
- [ ] Preserve standalone exports and the separate Hub add form.
- [ ] Record unresolved constraints and assign follow-up work before closing the phase.

## Verification

Exercise a locked app, dependency failure, failing tests, a slow server, cancellation during install and a changed ZIP after a pass.

## Out of scope

A general-purpose shell, silent host execution and automatic publication.

## Definition of done

Review each child result, link its evidence and record the phase decision in the architecture documentation. Confirm the next phase can proceed or explicitly defer it.

Parent #22 · [App architecture](https://github.com/HimanshuHD/mini-project-hub/blob/main/projects/build-and-run/ARCHITECTURE.md) · [Implementation guide](https://github.com/HimanshuHD/mini-project-hub/blob/main/projects/build-and-run/CODE_ARCHITECTURE.md)
