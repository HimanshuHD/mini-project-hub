# Phase 1 — Runtime architecture and feasibility

## Objective

Determine which projects can run safely on each target and which require an explicit fallback.

## Context and dependencies

The shipped compiler handles a curated subset of frontend projects. A package file cannot establish whether arbitrary commands, native dependencies or a server are required. Start from the current workspace in #16. Keep its lightweight path available throughout the study.

## Proposed flow

```mermaid
flowchart TD
  A["Inspect source"] --> B["Classify needs"] --> C["Probe capability"] --> D["Record decision"]
```

## Work breakdown

- [ ] Project type and capability detection
- [ ] Common execution engine interface
- [ ] WebContainer feasibility study
- [ ] Browser and hosting compatibility
- [ ] Licensing and resource evaluation
- [ ] Architecture decision approval

## Acceptance criteria

- [ ] Every fixture has a tested route or an actionable refusal. Record technical, licensing and performance evidence before approving a provider.
- [ ] Preserve standalone exports and the separate Hub add form.
- [ ] Record unresolved constraints and assign follow-up work before closing the phase.

## Verification

Compare plain HTML, Vue with Pinia, locked npm, a missing import, native code and an API-backed project. Include a browser without isolation.

## Out of scope

Production dependency installation, host pairing and switching the default runtime.

## Definition of done

Review each child result, link its evidence and record the phase decision in the architecture documentation. Confirm the next phase can proceed or explicitly defer it.

Parent #22 · [App architecture](https://github.com/HimanshuHD/mini-project-hub/blob/main/projects/build-and-run/ARCHITECTURE.md) · [Implementation guide](https://github.com/HimanshuHD/mini-project-hub/blob/main/projects/build-and-run/RUNTIME_ARCHITECTURE.md)
