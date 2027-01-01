// Vite emits both assets relative to the standalone app's deployment base.
import workerUrl from "../../../node_modules/@r1ck404/nodepod/dist/__worker__.js?url&no-inline";
import licenseUrl from "../../../node_modules/@r1ck404/nodepod/LICENSE?url&no-inline";
export { licenseUrl };
export async function bootNodepod(options) {
  const { Nodepod, createBrowserHost, setRuntimeHost } =
    await import("@r1ck404/nodepod");
  setRuntimeHost(createBrowserHost());
  return Nodepod.boot({
    ...options,
    workerUrl: new URL(workerUrl, document.baseURI).href,
  });
}
