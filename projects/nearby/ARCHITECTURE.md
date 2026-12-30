# Nearby architecture

**Status** — Proposed migration. The implementation baseline is 1.2.1. [Nearby #5](https://github.com/HimanshuHD/mini-project-hub/issues/5) owns the roadmap. [README](./README.md) covers running the current app.

## Decision and rationale

Move Nearby to Vue 3, Vite and TypeScript in three independently reviewable phases. Today one HTML file coordinates rendering, pairing, timers, file buffers and acknowledgements. Those operations have different lifetimes. A transfer should survive switching views, while a dismissed dialog should release its listeners. This distinction justifies the migration more than the number of screens does.

Keep other Hub projects free to choose their own stack. Nearby remains independently runnable. Its source lives in `projects/nearby/`, with an authored `project.json` and stable ID `nearby`. The Hub discovers it without the external Add Project form. Coordinate build changes with [Hub architecture #4](https://github.com/HimanshuHD/mini-project-hub/issues/4).

## Current behavior to preserve

| Mode | Pairing | Data and limits |
| --- | --- | --- |
| Browser or Pages | Sender generates an offer, receiver applies it and returns an answer. Exchange fresh codes privately for each batch. | Direct WebRTC data channel. No Node requirement on client devices. |
| Local service | Node serves the UI and exchanges room presence and signaling messages. A complete invitation URL joins the room. | File bytes travel between peers. The loopback host may view cached IPv4 neighbours and passive mDNS announcements. |
| Portable service | Running `node portable.mjs` generates `Nearby.mjs`. | One file plus Node 22 or later. No separate Hub, UI files or npm installation at runtime. |

The current cap is 50 files and 256 MiB per batch with one transfer per tab. Receivers buffer files in memory. Retry starts over. A receipt means the receiver assembled the expected sizes. Saving is a separate user action. The existing automated tests simulate delivery. Real-device results must be recorded separately.

## Proposed component boundaries

| Location | Owns | Constraint |
| --- | --- | --- |
| src/main.ts, router/, layouts/ | App initialization, navigation, shared shell | Create the transfer coordinator once per tab. Use hash routes for static hosting only after handling existing invitation fragments. |
| src/modules/ | Dashboard, devices, pairing, transfers, history, settings | Feature views own presentation, forms and local validation. Devices and pairing are reusable panels. |
| src/shared/ and src/styles/ | Controls, composables, types, utilities, SCSS tokens, themes, Lucide Vue icons | Keep business logic out of shared controls. Provide text labels for status and accessible names for icons. |
| src/stores/ | Pinia device, connection, transfer and settings snapshots | Store serializable view state and actions. Keep live resources and secrets out of persisted state. |
| src/services/ | Framework-independent TypeScript signaling, discovery, WebRTC, transfer and storage adapters | Inject transports, clock and storage. Avoid Vue, Pinia and Hub imports. |
| server/ | Optional Node HTTP room service and host-only observations | Keep network access separate from browser code. Retain current startup commands or provide compatibility wrappers. |
| scripts/ and tests/ | Packaging, unit tests, integration fixtures and browser checks | Use Vitest for engine tests and Playwright for user flows. Keep existing Node checks until equivalent coverage passes. |

Vue Router provides navigation and Pinia exposes shared UI state. TypeScript models messages and transfer states. Vite builds relative assets. SCSS provides scoped styles and theme tokens. A client-rendered app needs no SSR, central database or mandatory cloud service. Defer additional CSS frameworks until there is a concrete need.

### Transfer flow and ownership

1. A view sends an intent to a store action. The coordinator validates selection, limits and recipient availability. It assigns unique transfer and peer IDs.
2. The selected signaling adapter exchanges an offer and answer, manually or through the room. The engine creates a reliable WebRTC channel and sends file metadata.
3. The receiver accepts or declines. Begin byte delivery only after acceptance. Enforce limits on both ends, throttle the sender when its channel buffer fills and reject unexpected messages.
4. Publish per-file and batch progress. Distinguish bytes queued, bytes received, verified receipt and user save. Show speed and approximate ETA only when meaningful.
5. Transition from preparing to pairing, awaiting approval, transferring and awaiting receipt. End with delivered, declined, cancelled or failed. Phase 3 adds paused and reconnecting. Ignore late events from superseded attempts.
6. Navigation detaches view listeners. The coordinator owns channels, files, object URLs, timers and cancellation. Release transport resources on terminal states. Retain received download URLs until dismissal or teardown.

### Trust and privacy

Room names and mDNS names are unverified. Only joined peers are selectable. Cached addresses can be stale and never prove presence or authorization. Keep the observations endpoint restricted to the loopback host and valid room key. No router password, active scanning or consent bypass.

Use the HTTP service only on trusted private networks. Keep the full invitation private. Avoid writing room keys, SDP codes or file contents to logs, analytics or history. A QR code grants the same access as its link. Use the Wi-Fi address for invitations and preserve the host-only loopback URL. A new server session invalidates old room links. Do not promise an internet relay or background delivery.

## Phase 1 · Architecture migration

**Gate before implementation:** agree how the Hub builds independent projects. Verify dependencies and lockfiles, tool versions, path aliases, plugin support, test admission and optional server boundaries in a small build experiment. Compare the Hub builder with the standalone build. Decide which settings the Hub honors. Do not assume custom Vite configuration or package scripts run automatically.

Extract typed contracts and services behind the current workflows. Move the app to Vue only after characterization tests cover manual and room pairing, rejection, timeouts, cancellation and receipt. Preserve caps, compatible signaling and launch modes. Parse existing room fragments before routing. Avoid exposing secrets in route paths or query strings. Refreshing a route must not silently select another room.

| Distribution | Target output | Verification |
| --- | --- | --- |
| Standalone source | nearby.zip or equivalent source archive | Include manifest, assets, tests, package file, lockfile, instructions and server sources. Install, test and build outside the Hub. |
| Browser build | nearby-build.zip and Pages under the repository prefix | Use relative URLs. Verify nested paths, manual pairing and direct entry. Preserve offline double-click HTML through a self-contained build unless a change is explicitly approved. |
| Portable Node service | Nearby.mjs | Embed compiled assets, including lazy chunks or inline equivalents. Launch in an empty folder with only Node installed. Verify invitations and the host boundary. |

Keep the current static manifest until the new distribution passes. Prefer the existing Hub build tools when compatible. Dependencies needed by exported apps must be declared locally, even when the Hub shares a build cache. Avoid coupling to the Hub runtime. Retain the last verified static build as rollback until parity is confirmed.

## Phase 2 · UX redesign

Plan five primary views. Small interactions stay in accessible panels or dialogs. A view change must not interrupt an active transfer.

| View | Priority | Main behavior |
| --- | --- | --- |
| Dashboard | P0 | Show mode, joined devices, connection health and quick actions. Separate host observations from send targets. |
| Send & Receive | P0 | Choose files and recipient, review size limits, pair, accept or decline and save individual files. |
| Transfers | P0 | Monitor active work, rate and ETA. Offer cancellation and restart. Expose resume only when supported. |
| History | P1 | Show session outcomes and allow clearing. Durable history arrives in Phase 3. |
| Settings | P1 | Device name, discovery preferences, appearance and supported transfer defaults. |

Provide manual code pairing, QR invitations, device details, network observations, approval, troubleshooting, safe file preview and completion summaries as secondary interfaces. Use local QR generation with a copy-link fallback. Keep manual codes editable on input and read-only on output. Verify keyboard access, focus restoration, narrow screens, dark/light themes and reduced motion.

## Phase 3 · Advanced transfers

Introduce versioned capability negotiation. Older peers keep current limits. Enable larger files only where bounded reads, receiver storage and integrity verification are available. Test zero-byte files, low storage and failed writes. Pause and resume from confirmed offsets only. Require matching file identity and a valid peer session before resuming. Explain when reselection or restart is necessary.

Add bounded scheduling, simultaneous recipients, individual cancellation and bandwidth controls. Isolate failures and require each recipient to approve. Persist minimal history in IndexedDB only with consent. Keep sensitive metadata out by default and support retention, deletion, quota failure and session-only fallback.

## Validation and follow-ups

For each phase link test results and remaining gaps to #5 through its phase issue. Include a desktop-to-phone and phone-to-desktop run over trusted Wi-Fi, byte equality, interruption behavior and measured rates. Distinguish simulated results from live evidence. Recheck source, Pages and portable outputs before each release.

Folder and clipboard sharing, trusted-device identity and PWA installation need separate design reviews. [Desktop packaging #13](https://github.com/HimanshuHD/mini-project-hub/issues/13) remains deferred. No phase introduces a native desktop dependency.
