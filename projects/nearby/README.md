# Nearby

**Current release · 1.3.1** — Use the browser directly or run the optional Node service on a trusted local network. The instructions below apply to this release.

## Architecture and roadmap

- [App architecture](./ARCHITECTURE.md) covers application flow, feature complexity, five proposed screens and the issue hierarchy.
- [Code architecture](./CODE_ARCHITECTURE.md) covers the current implementation, recommended stack, folder structure, transfer lifecycle and build flow.

[Nearby #5](https://github.com/HimanshuHD/mini-project-hub/issues/5) tracks all three phases.

1. **Architecture migration** — preserve existing sharing and export workflows while separating the transfer engine from the UI.
2. **UX redesign** — introduce five views, responsive layouts and room-link QR invitations.
3. **Advanced transfers** — add streaming, recovery, concurrent transfers and opt-in local history.

These are planned changes. The current browser app still runs without npm. Desktop packaging is [deferred under #13](https://github.com/HimanshuHD/mini-project-hub/issues/13).

## Mini Project Hub

Nearby is discovered from project.json. No import or build is needed. Open the card and use Open tab for a full browser window. For automatic discovery download the source ZIP, extract it and start the local server. The Hub never starts the server for you.

## Browser only

Open index.html in a WebRTC-capable browser on each device, or open Nearby from the Hub on both. No installation or build required. The dashboard thumbnail is non-interactive. Use Open tab. The first field accepts the other device’s full code, not a PIN. Choose files and press Send files to generate your own read-only offer. Use the icon at the right end of a field to copy it. Copy the full offer to the receiver through a private channel. The receiver pastes it and clicks Apply code, then returns the generated answer. Apply the answer on the sender and accept the request on the receiver. Codes contain connection details. Repeat for each batch. If a mobile file viewer blocks scripts, use the hosted Hub page or the server below.

### Exchange browser codes by QR

1. On the sender choose files, press **Send files**, then **Generate QR** next to Copy.
2. On the receiver select **Scan QR**. Use the camera or choose a saved QR image. Press **Apply code** to generate the answer.
3. Generate the answer QR on the receiver. Scan it on the sender and press **Apply code**. The receiver still needs to accept and save the files.

Use Nearby’s scanner on both devices. A QR contains private WebRTC connection details, not a web link. Encoding and decoding happen locally. If the camera is blocked, use an HTTPS top-level tab or import an image. For long codes that do not fit, use Copy. Never share QR screenshots publicly.

## Join by six-digit code

On the computer running Nearby, open the host-only link from the terminal. Choose **Connect a device**, select the Wi-Fi adapter if prompted and press **Generate 6-digit code**. On the other device open the displayed address ending in `/join`, enter all six digits and choose **Join room**. Each code works once within two minutes and allows five attempts. A new code replaces the previous one. Joining gives access to the full room link until the service restarts. Share only with trusted people.

Select a participant, add files and send. The recipient must accept and save. The server passes WebRTC offers and answers between browsers automatically. The static GitHub Pages app has no shared lookup service, so it still needs the manual exchange described above.

## Automatic discovery

Use a trusted private Wi-Fi network. Run Node 22+ on one laptop. No npm install.
Double-click Start.cmd on Windows or run node server.mjs in this directory.
Keep the terminal open. On the host open the printed 127.0.0.1 link. Use Connect a device to copy a Wi-Fi link, or use the terminal. On other devices open the printed Wi-Fi IPv4 link with the same # portion. Choose the address matching the host Wi-Fi adapter. Do not share the loopback address. Allow private-network access if prompted. Stop with Ctrl+C. A restart creates a new link.

Each open tab is a participant. Compare the four-character suffix before sending. The list updates about every second and removes inactive tabs after about 12–14 seconds. Pick a participant, add files, send, then accept and save each download on the receiving device. Dismiss after saving. Refresh loses unsaved files and history.

## Portable service

From the extracted source folder run node portable.mjs once. Copy only Nearby.mjs to any folder and run node Nearby.mjs with Node 22+. It embeds the UI and discovery code. Rebuild after source changes. No dependency install, Hub, credentials or other project files are needed. Running the source directly requires server.mjs, network.mjs and index.html together.

## Network devices

Open Network devices on the host loopback link to begin passive listening. Refresh reads the local IPv4 neighbour cache and recently announced mDNS host names, without sending probes. The panel refreshes every 15 seconds while expanded. The listener runs until the service stops. The host-only endpoint requires the room key and loopback access. Room participants only see other participants.

Windows and macOS use the system ARP table. Linux reads /proc/net/arp. Private IPv4 addresses can include other network adapters and stale entries. This is not the router client list. Names are unverified, shown only for matching IPv4 announcements and expire within two minutes. Some networks and operating systems restrict multicast or cache access. An unavailable source does not prevent sharing.

## Limits

The HTTP room server exchanges names and WebRTC connection information. Anyone with the link and network access can join. Names are self-reported. HTTP does not authenticate the host or protect signaling from interception. Use only on trusted networks. Never expose this port publicly. No external relay or discovery service is configured. Guest Wi-Fi isolation, VPNs, firewalls or browser restrictions can prevent connections. Keep tabs awake and in the foreground.

One transfer per tab, 50 files and 1 GB (1,000,000,000 bytes) total per batch. Use smaller batches on low-memory phones. The receiver keeps Blob data until dismissal. Both peers should use 1.3.1 or newer above the old 256 MiB limit. This is not streaming to disk. Sender progress measures data queued locally, receiver progress measures incoming bytes. Speed is the average since acceptance and ETA is approximate. Delivered means the receiver assembled the expected sizes in memory. Retry restarts the batch. No background resume or persistent history.

## If a connection fails

Try a small text file first, with both devices awake, on the same trusted non-guest network. Open Nearby in separate full browser tabs. Allow local network access if prompted. Check whether the receiver sees Accept.

- Before Accept, a room listing or QR exchange confirms signaling only. No WebRTC address means the browser found no route to advertise. Check browser permissions, reload and generate a fresh offer. Never reuse a previous answer.
- If the direct connection fails, verify that the Wi-Fi network permits devices to communicate. The six-digit room service does not relay file bytes.
- After Accept, note the last progress percentage and which device stopped. If the sender lacks a receipt, check the receiver for a saved or pending download before restarting.

## Checks

For an optional memory-intensive receiver test, set NEARBY_LARGE_TEST=1 and run npm test. It feeds a simulated channel exactly one billion bytes and checks every byte.

Run `npm test` from this folder, or run `node network-test.mjs`, `node check.mjs` and `node transfer-test.mjs` individually. The transfer test uses simulated channels.
On two physical devices, try decline, cancel and retry, then send the same 100 MiB file three times each way. Compare saved file hashes with the original. Record receiver times from acceptance to receipt. Divide 100 by seconds for MiB/s and compare the median and slowest run. Test closing one tab and checking that it disappears. No physical network benchmark is bundled.
