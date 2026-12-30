# Nearby code architecture

**Proposed design** · [App architecture](./ARCHITECTURE.md) · [Current setup](./README.md) · [Tracker #5](https://github.com/HimanshuHD/mini-project-hub/issues/5)

## Current implementation and migration boundary

Version 1.4.0 is a self-contained HTML and JavaScript client. It uses browser WebRTC data channels, a manual offer and answer exchange or optional HTTP polling for room signaling. A host-issued six-digit code can be redeemed once at /join for the existing room link. The Node service handles the signaling exchange. The browser needs no build step. Node serves the room UI and provides local observations. Only the host can view them.

Hash routes keep the optional room key before the route and work from file URLs. Manual Receive retains the offer’s ICE credentials, queues candidate lines by media index and withholds the end marker. Confirmation releases the candidates via addIceCandidate. An earlier data channel opening skips confirmation. Each manual tab starts its own five-minute timer. Room signaling uses the full description unchanged.

| Existing source | Responsibility today | Migration target |
| --- | --- | --- |
| `index.html` | Markup, CSS, DOM state, file selection, pairing and transfer lifecycle | Thin entry, Vue views, stores and typed services |
| `server.mjs`, `network.mjs` | Room membership, signaling and host observations | Optional server modules with compatible entry points |
| `portable.mjs`, `Start.cmd` | Embed current client and start the local service | Bundle compiled assets and preserve existing launch commands |
| `network-test.mjs`, `check.mjs`, `transfer-test.mjs` | Discovery, room access and simulated transfer checks | Keep as regression checks until replacement coverage is proven |
| `project.json`, `package.json` | Hub discovery, export allowlist, version and commands | Preserve stable ID and independent packaging through migration |

## Recommended technology stack

| Technology | Recommendation | Use and constraints |
| --- | --- | --- |
| Vue 3 with Composition API | Adopt in Phase 1 | Feature views and local UI state. Keep navigation independent of transfer lifetime. |
| Vite | Adopt in Phase 1 | Standalone dev server, relative asset paths and production builds. Validate Hub compatibility first. |
| TypeScript in strict mode | Adopt in Phase 1 | Typed messages, discriminated transfer states and adapter contracts. Validate inbound data at runtime. |
| Vue Router | Adopt in Phase 1 | Five views. Resolve existing invitation fragments before initializing routes. |
| Pinia | Adopt in Phase 1 | Shared snapshots and actions. Never persist live peer connections. |
| SCSS and Lucide Vue | Adopt in Phase 1 | Scoped styles, tokens and accessible controls. Expand themes in Phase 2. |
| WebRTC data channels | Retain | Peer-to-peer delivery, ordered chunks, buffering and receipts. |
| Node.js and HTTP polling | Retain as optional | Room presence, signaling and host-only network information. Browser-only mode remains available. |
| Vitest | Adopt in Phase 1 | Deterministic engine tests with fake clock, transport and storage. |
| Playwright | Adopt in Phase 1 | Two browser contexts, mobile layouts, pairing, consent, errors and download verification. |
| Local QR encoding and decoding | Retain | Browser offers and answers use the embedded qr 0.7.3 library. Room-link QR invitations remain a Phase 2 option. |
| IndexedDB | Introduce in Phase 3 | Opt-in history and storage migrations with quota recovery. |
| Tailwind CSS | Optional, deferred | Reassess only if shared controls and SCSS prove insufficient. |
| Nuxt, SSR and central database | Outside scope | The static client and optional local service cover the planned use cases. |
| Tauri | Deferred under [#13](https://github.com/HimanshuHD/mini-project-hub/issues/13) | Preserve platform-independent services for later evaluation. |

## Proposed folder structure

Paths are relative to `projects/nearby/`. Create feature directories as they become useful. Keep compatibility entry points until existing launch and export tests pass.

```text
projects/nearby/
  ARCHITECTURE.md
  CODE_ARCHITECTURE.md
  README.md
  CHANGELOG.md
  project.json
  package.json
  package-lock.json
  vite.config.ts
  tsconfig.json
  index.html
  Start.cmd
  server.mjs
  portable.mjs
  public/
    assets/
  src/
    main.ts
    App.vue
    router/
      index.ts
    layouts/
      AppShell.vue
    modules/
      dashboard/DashboardView.vue
      devices/DeviceList.vue
      pairing/PairingPanel.vue
      transfers/SendReceiveView.vue
      transfers/TransfersView.vue
      history/HistoryView.vue
      settings/SettingsView.vue
    shared/
      components/
      composables/
      utilities/
      types/
    services/
      coordinator.ts
      webrtc.service.ts
      discovery.service.ts
      signaling.service.ts
      transfer.service.ts
      storage.service.ts
    stores/
      device.store.ts
      connection.store.ts
      transfer.store.ts
      settings.store.ts
    styles/
      variables/
      themes/
      base/
      main.scss
  server/
    index.mjs
    discovery.mjs
    signaling.mjs
  scripts/
    portable.mjs
  tests/
    unit/
    integration/
    e2e/
```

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

### Transfer flow and ownership

1. A view sends an intent to a store action. The coordinator validates selection, limits and recipient availability. It assigns unique transfer and peer IDs.
2. The selected signaling adapter exchanges an offer and answer, manually or through the room. The engine creates a reliable WebRTC channel and sends file metadata.
3. The receiver accepts or declines. Begin byte delivery only after acceptance. Enforce limits on both ends, throttle the sender when its channel buffer fills and reject unexpected messages.
4. Publish per-file and batch progress. Distinguish bytes queued, bytes received, verified receipt and user save. Show speed and approximate ETA only when meaningful.
5. Transition from preparing to pairing, awaiting approval, transferring and awaiting receipt. End with delivered, declined, cancelled or failed. Phase 3 adds paused and reconnecting. Ignore late events from superseded attempts.
6. Navigation detaches view listeners. The coordinator owns channels, files, object URLs, timers and cancellation. Release transport resources on terminal states. Retain received download URLs until dismissal or teardown.

## Pairing and delivery flow

```mermaid
flowchart TD
    Intent["Send to selected peer"] --> Validate{"Selection valid?"}
    Validate -->|No| Feedback["Show selection error"]
    Validate -->|Yes| Mode{"Room available?"}
    Mode -->|Yes| Room["Exchange room signaling"]
    Mode -->|No| Codes["Exchange offer and answer"]
    Room --> Channel["Open data channel"]
    Codes --> Channel
    Channel --> Consent{"Receiver accepts metadata?"}
    Consent -->|No| Declined["Decline and release resources"]
    Consent -->|Yes| Stream["Send bounded chunks"]
    Stream --> Verify{"Receipt verified?"}
    Verify -->|Yes| Done["Mark delivered and offer Save"]
    Verify -->|No| Failed["Fail attempt and offer retry"]
    Done --> Release["Revoke download URLs on dismissal"]
```

## State and resource ownership

```mermaid
flowchart TD
    View["Feature view"] -->|Intent| Store["Pinia action"]
    Store --> Coordinator["Tab-scoped coordinator"]
    Coordinator -->|Owns| Live["Channels, buffers and timers"]
    Coordinator -->|Publishes| Event["Typed event with attempt ID"]
    Event --> Match{"Current attempt?"}
    Match -->|No| Drop["Ignore stale event"]
    Match -->|Yes| State["Update serializable snapshot"]
    State -->|Render| View
    State --> Consent{"History enabled?"}
    Consent -->|Phase 3 opt-in| Storage["Store minimal outcome in IndexedDB"]
    Consent -->|No| Memory["Session only"]
```

Keep pause, recovery and bandwidth policies inside the coordinator and transfer service. Do not tie retry timers to a mounted component. Treat metadata, files and signaling values as separate data classes. Never serialize room secrets, SDP or file content into history.

## Build and export flow

```mermaid
flowchart TD
    Sources["Project sources and manifest"] --> Checks["Validate allowlist, tests and versions"]
    Checks --> Source["Independent source ZIP"]
    Checks --> Vite["Vue and Vite production build"]
    Vite --> Web["Relative static assets"]
    Web --> Pages["Hub preview and GitHub Pages"]
    Web --> Zip["Browser build ZIP"]
    Web --> Embed["Embed UI and assets"]
    Server["Node room and discovery modules"] --> Embed
    Embed --> Portable["Nearby.mjs"]
```

Before switching the manifest to Vite, verify the standalone toolchain and the Hub builder against the same fixture. Check aliases, plugins, shared dependency versions, lockfile installation, SCSS, nested URLs and test admission. Prefer shared tooling only where it preserves independent exports. Do not assume the Hub executes custom Vite configs or package scripts.

Build the portable output from compiled assets. The existing script embeds the current inline HTML and cannot be assumed to cover split JavaScript, CSS, fonts or icons. Verify every asset loads from the portable server in an empty folder. Preserve direct HTML opening with an inline build or obtain explicit approval for a change. Keep the static release available for rollback.

## Verification by layer

| Layer | Required evidence |
| --- | --- |
| Contracts and engine | Invalid metadata, stale attempts, zero-byte files, chunk boundaries, denial, cancellation, timeout, retry and receipt checks |
| Service integration | Host-only observations, invalid room keys, peer expiry, unsupported network APIs and optional-server failure |
| Browser flows | Manual offer and answer, link entry, narrow viewport, keyboard access, navigation during delivery, saving and dismissal |
| Distribution | Fresh source install, relative Pages launch, offline HTML, extracted build and single-file Node launch |
| Physical devices | Both directions on trusted Wi-Fi, byte comparison, interrupted transfers, throughput and platform limitations |

Follow the release gates in [App architecture](./ARCHITECTURE.md). Record test environment and skipped scenarios in the relevant phase issue. Simulated channels do not establish physical-device interoperability.


## Browser pairing QR

The static client embeds the MIT-licensed qr 0.7.3 browser bundle in index.html so direct HTML and portable launches do not fetch scripts or transmit pairing codes to a third party. Rebuild the bundle with esbuild using IIFE format, global name NearbyQR, and the default exports of qr and qr/decode.js named encode and decode. Preserve the inline license. Scan only after a user action. Stop camera tracks on dialog close or page hide. Scanning populates the editable field and requires Apply code. Receiver approval is separate.
