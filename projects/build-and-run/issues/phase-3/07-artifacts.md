# Production artifact validation

## Objective

Verify the gallery, independent downloads and rollback path before release sign-off.

## Current constraint

A successful compilation can still ship broken asset paths or incomplete source archives.

## Dependencies

Independent CI build and artifact classification. See the Phase 3 plan under #22.

## Implementation checklist

- [ ] Extract source and production ZIPs separately. Validate allowed files, exclude caches and inspect nested URLs.
- [ ] Check the published catalog, app entry, assets and download integrity against the reviewed build.

## Acceptance criteria

- [ ] A clean source install and a nested static deployment both run with the expected version.
- [ ] A corrupted archive or broken asset blocks promotion and identifies the previous known good release.

## Verification

Run an isolated deployment rehearsal with a missing file and document recovery steps and evidence.

## Out of scope

Shipping credentials, local state or dependency caches.

## Definition of done

- [ ] Attach reproducible evidence for the success and failure paths.
- [ ] Update affected documentation and record any deferred work in Phase 3.

[App architecture](https://github.com/HimanshuHD/mini-project-hub/blob/main/projects/build-and-run/ARCHITECTURE.md) · [Implementation guide](https://github.com/HimanshuHD/mini-project-hub/blob/main/projects/build-and-run/RUNTIME_ARCHITECTURE.md)
