# Independent dependency installation

## Objective

Prepare a reviewed project-specific dependency installation for supported runtimes.

## Current constraint

The fixed vendor set cannot resolve every dependency in an uploaded package.

## Dependencies

Virtual filesystem and package manager policy. See the Phase 2 plan under #22.

## Implementation checklist

- [ ] Show registry use, install commands and lifecycle hook policy before starting.
- [ ] Install only inside the run workspace and capture sanitized output and exit status.

## Acceptance criteria

- [ ] A clean compatible app resolves its declared imports without changing Hub dependencies.
- [ ] Denial, registry errors and install failure stop the run before scripts or preview.

## Verification

Use approved local fixtures and simulate offline, cancelled and denied installs.

## Out of scope

Automatic private registry login or arbitrary shell access.

## Definition of done

- [ ] Attach reproducible evidence for the success and failure paths.
- [ ] Update affected documentation and record any deferred work in Phase 2.

[App architecture](https://github.com/HimanshuHD/mini-project-hub/blob/main/projects/build-and-run/ARCHITECTURE.md) · [Implementation guide](https://github.com/HimanshuHD/mini-project-hub/blob/main/projects/build-and-run/CODE_ARCHITECTURE.md)
