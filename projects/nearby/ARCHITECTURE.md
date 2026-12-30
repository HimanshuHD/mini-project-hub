# Nearby app architecture

**Status** — Proposed migration. The implementation baseline is 1.4.0. [Nearby #5](https://github.com/HimanshuHD/mini-project-hub/issues/5) owns the roadmap. [README](./README.md) covers running the current app.

## Decision and rationale

Move Nearby to Vue 3, Vite and TypeScript in three independently reviewable phases. Today one HTML file coordinates rendering, pairing, timers, file buffers and acknowledgements. Those operations have different lifetimes. A transfer should survive switching views, while a dismissed dialog should release its listeners. This distinction justifies the migration more than the number of screens does.

Keep other Hub projects free to choose their own stack. Nearby remains independently runnable. Its source lives in `projects/nearby/`, with an authored `project.json` and stable ID `nearby`. The Hub discovers it without the external Add Project form. Coordinate build changes with [Hub architecture #4](https://github.com/HimanshuHD/mini-project-hub/issues/4).

## Current behavior to preserve

The dashboard opens Local file transfer (Send or Receive), server setup or invitations, Network settings and Transfers. Changing views keeps the active transfer in this tab.

| Mode | Pairing | Data and limits |
| --- | --- | --- |
| Browser or Pages | Send generates a connection string on selection. Receive creates the answer and confirms after the sender applies it. Exchange fresh codes privately by text or by two QR scans per batch. | Direct WebRTC data channel. No Node requirement on client devices. |
| Local service | Node serves the UI and exchanges room presence and signaling messages. A complete invitation URL or a six-digit code entered at the local /join address joins the room. | File bytes travel between peers. The loopback host may view cached IPv4 neighbours and passive mDNS announcements. |
| Portable service | Running `node portable.mjs` generates `Nearby.mjs`. | One file plus Node 22 or later. No separate Hub, UI files or npm installation at runtime. |

The current cap is 50 files and 1 GB (1,000,000,000 bytes) per batch with one transfer per tab. Receivers buffer files in memory. Retry starts over. A receipt means the receiver assembled the expected sizes. Saving is a separate user action. The existing automated tests simulate delivery. Real-device results must be recorded separately.

## Application flow

The optional room server helps browsers find one another and exchange connection details. File bytes travel directly between browsers after the receiver accepts. Manual pairing works without a room server.

```mermaid
flowchart TD
    App["Nearby · Vue application"] --> Views["Views and shared controls"]
    Views --> State["Pinia stores"]
    State --> Services["Application services"]
    Services --> Transport["WebRTC transfer engine"]
    Services --> Pairing["Signaling and discovery"]
    Services --> Storage["Storage adapter"]
    Pairing --> Manual["Manual offer and answer"]
    Pairing --> Room["Optional Node room service"]
    Room --> Observations["Host-only network observations"]
    Room --> Presence["Joined devices and signaling"]
    Transport <-->|Approved file transfer| Peer["Peer browser"]
    Storage --> Session["Session history"]
    Storage -.-> Local["IndexedDB · Phase 3 opt-in"]
```

See [Code architecture](./CODE_ARCHITECTURE.md) for the proposed stack, folder layout, event flow, resource ownership and build outputs.

## Feature complexity

These estimates describe engineering risk. The phase column identifies when to preserve or introduce each capability. A high rating reflects coordination across devices, asynchronous failures or data integrity requirements.

| Feature | Complexity | Phase | Main concern |
| --- | --- | --- | --- |
| File selection and drag-and-drop | Low | 1 | Enforce file and batch limits before pairing. |
| Joined device discovery | Medium | 1 | Expire stale sessions and distinguish identical device names. |
| Manual WebRTC pairing | High | 1 | Handle invalid, expired and out-of-order offers and answers. |
| Automatic room pairing | High | 1 | Match signaling messages with the correct peer and attempt. |
| Network device list | Medium | 1 | Preserve host-only access and distinguish stale observations. |
| Transfer state and acknowledgements | High | 1 | Avoid duplicate delivery and premature success. |
| Speed, progress and ETA | Medium | 1–2 | Distinguish bytes queued from bytes received. |
| Incoming approval and file saving | Medium | 1–2 | Maintain explicit consent and clear save status. |
| Error handling and retry | High | 1 | Clean up channels and prevent late events from reviving a transfer. |
| Local Node service and portable build | High | 1 | Preserve room isolation and a single-file launch. |
| QR invitations | Medium | 2 | Choose the correct Wi-Fi address and protect the private room URL. |
| Responsive screens and themes | Medium | 2 | Keep navigation accessible during a transfer. |
| Large files and streaming | High | 3 | Bound memory and handle storage failures. |
| Pause, resume and reconnection | High | 3 | Validate file identity and confirmed offsets. |
| Multiple recipients and bandwidth controls | High | 3 | Isolate consent, failures and progress for each peer. |
| Persistent history | Medium | 3 | Respect retention choices, quota and local data deletion. |

## Issue hierarchy

[Parent issue #5](https://github.com/HimanshuHD/mini-project-hub/issues/5) tracks Nearby. P1–P3 and their task codes refer to the planned issue drafts. Each arrow represents a parent–child relationship. Tasks under the same phase are siblings.

```mermaid
flowchart LR
    Root["#5 · Nearby"] --> P1["P1 · Architecture migration"]
    Root --> P2["P2 · UX redesign"]
    Root --> P3["P3 · Advanced transfers"]
    P1 --> A1["P1.1 · Hub compatibility"]
    P1 --> A2["P1.2 · Transfer engine"]
    P1 --> A3["P1.3 · Vue shell and workflows"]
    P1 --> A4["P1.4 · Standalone exports"]
    P2 --> B1["P2.1 · Dashboard and devices"]
    P2 --> B2["P2.2 · Send, receive and QR"]
    P2 --> B3["P2.3 · Active transfers"]
    P2 --> B4["P2.4 · History and settings"]
    P3 --> C1["P3.1 · Streaming"]
    P3 --> C2["P3.2 · Resume and reconnect"]
    P3 --> C3["P3.3 · Concurrent transfers"]
    P3 --> C4["P3.4 · Persistence and release"]
```

## Trust and privacy

Room names and mDNS names are unverified. Only joined peers are selectable. Cached addresses can be stale and never prove presence or authorization. Keep the observations endpoint restricted to the loopback host and valid room key. No router password, active scanning or consent bypass.

Use the HTTP service only on trusted private networks. Keep the full invitation private. Avoid writing room keys, SDP codes or file contents to logs, analytics or history. Manual QR codes carry a single offer or answer. A future room-link QR would grant the same access as its link. Use the Wi-Fi address for invitations and preserve the host-only loopback URL. A new server session invalidates old room links. Do not promise an internet relay or background delivery.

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

### Proposed screens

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
