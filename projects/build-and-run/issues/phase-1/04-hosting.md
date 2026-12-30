# Browser and hosting compatibility

## Objective

Document which browser and hosting combinations meet the selected engine requirements.

## Current constraint

The standalone app and its Hub iframe have different embedding constraints.

## Dependencies

Current Pages deployment and a controlled test host. See the Phase 1 plan under #22.

## Implementation checklist

- [ ] Measure secure context, isolation flags and shared memory availability at top level and in the frame.
- [ ] Check worker loading, nested preview URLs and the message channel on the Pages prefix.

## Acceptance criteria

- [ ] Each tested browser and host combination records its version, observed capabilities and outcome.
- [ ] An unsupported browser receives a clear fallback without losing the current compiler.

## Verification

Compare a direct URL and an embedded launch on desktop and mobile. Include one denied capability.

## Out of scope

Changing production hosting or adding global headers.

## Definition of done

- [ ] Attach reproducible evidence for the success and failure paths.
- [ ] Update affected documentation and record any deferred work in Phase 1.

[App architecture](https://github.com/HimanshuHD/mini-project-hub/blob/main/projects/build-and-run/ARCHITECTURE.md) · [Implementation guide](https://github.com/HimanshuHD/mini-project-hub/blob/main/projects/build-and-run/RUNTIME_ARCHITECTURE.md)
