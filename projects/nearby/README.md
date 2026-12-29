# Nearby

## Mini Project Hub

Nearby is discovered from project.json. No import or build is needed. Open the card and use Open tab for a full browser window. For automatic discovery download the source ZIP, extract it and start the local server. The Hub never starts the server for you.

 
## Browser only

Open index.html in a WebRTC-capable browser on each device, or open Nearby from the Hub on both. No installation or build required. Choose files and press Send files. Copy the full offer to the receiver through a private channel. The receiver pastes it and clicks Apply code, then returns the generated answer. Apply the answer on the sender and accept the request on the receiver. Codes contain connection details. Repeat for each batch. If a mobile file viewer blocks scripts, use the hosted Hub page or the server below.

## Automatic discovery

Use a trusted private Wi-Fi network. Run Node 22+ on one laptop. No npm install.
Double-click Start.cmd on Windows or run node server.mjs in this directory.
Keep the terminal open. Open the printed Wi-Fi IPv4 link including the # portion on both devices. Choose the address matching your Wi-Fi adapter, not 127.0.0.1 or a VPN. Allow private-network access if prompted. Stop with Ctrl+C. A restart creates a new link.

Each open tab is a participant. Compare the four-character suffix before sending. The list updates about every second and removes inactive tabs after about 12–14 seconds. Pick a participant, add files, send, then accept and save each download on the receiving device. Dismiss after saving. Refresh loses unsaved files and history.

## Limits

The HTTP room server exchanges names and WebRTC connection information. Anyone with the link and network access can join. Names are self-reported. HTTP does not authenticate the host or protect signaling from interception. Use only on trusted networks. Never expose this port publicly. No external relay or discovery service is configured. Guest Wi-Fi isolation, VPNs, firewalls or browser restrictions can prevent connections. Keep tabs awake and in the foreground.

One transfer per tab, 50 files and 256 MiB total per batch. Use smaller batches on low-memory phones. Receiver buffers files. Sender progress measures data queued locally, receiver progress measures incoming bytes. Speed is the average since acceptance and ETA is approximate. Delivered means the receiver assembled the expected sizes in memory. Retry restarts the batch. No background resume or persistent history.

## Checks

Run node check.mjs and node transfer-test.mjs from this folder. The latter uses simulated channels.
On two physical devices, try decline, cancel and retry, then send the same 100 MiB file three times each way. Compare saved file hashes with the original. Record receiver times from acceptance to receipt. Divide 100 by seconds for MiB/s and compare the median and slowest run. Test closing one tab and checking that it disappears. No physical network benchmark is bundled.
