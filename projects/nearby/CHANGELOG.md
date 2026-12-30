# Nearby

## 1.4.0 · 2026-12-30

- Add dashboard navigation, separate Send and Receive views, automatic connection strings and tab-local transfers.
- Defer manual receiver address checks until confirmation, show pairing time beside the QR and distinguish expiry from connection failure. Room pairing stays automatic.

## 1.3.1 · 2026-12-30

- Wait up to 12 seconds for WebRTC address gathering and reject empty connection details. Distinguish pairing, approval, transfer and receipt failures. Cap messages at 16 KiB or the negotiated maximum if smaller.

## 1.3.0 · 2026-12-30

- Generate and scan browser offer and answer QR codes locally, with camera, image and text options.

- Join the local room with a one-use six-digit code. Keep direct invitations and browser-only manual pairing.
- Raise the cumulative batch cap to 1 GB and retain 50 files. Reject excess bytes per file, reduce progress updates and collect incoming chunks as Blobs.

## 1.2.1 · 2026-12-30

- Put the editable incoming code first, reveal the generated code when ready and add inline copy controls. Show Wi-Fi invitation links instead of loopback. Refresh room state when following a new room link.

## 1.2.0 · 2026-12-30

- Add a single-file Node service export and host-only cache and passive mDNS view. Keep file offers limited to joined participants.

- Use the Hub catalog for discovery and standalone exports. The browser app runs without a build step.

## 1.1.0

- Add manual browser pairing alongside optional local room discovery.
