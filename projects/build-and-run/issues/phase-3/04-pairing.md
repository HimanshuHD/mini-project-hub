# Local service pairing and permissions

## Objective

Authorize one reviewed origin and workspace for a limited session.

## Current constraint

A website must not be able to start local processes just by reaching a port.

## Dependencies

Host boundary design. Complete before enabling companion execution. See the Phase 3 plan under #22.

## Implementation checklist

- [ ] Define explicit pairing, scoped capabilities, expiration, revocation and user-visible approval.
- [ ] Validate origin, session and operation on every request. Keep credentials out of logs and shared artifacts.

## Acceptance criteria

- [ ] A paired client can perform only the approved workspace operations.
- [ ] Expired, revoked and unrelated origins are rejected without side effects.

## Verification

Run permission tests for origin changes, session expiry, path boundaries and denial of LAN access.

## Out of scope

Permanent shared credentials and unrestricted host filesystem access.

## Definition of done

- [ ] Attach reproducible evidence for the success and failure paths.
- [ ] Update affected documentation and record any deferred work in Phase 3.

[App architecture](https://github.com/HimanshuHD/mini-project-hub/blob/main/projects/build-and-run/ARCHITECTURE.md) · [Implementation guide](https://github.com/HimanshuHD/mini-project-hub/blob/main/projects/build-and-run/RUNTIME_ARCHITECTURE.md)
