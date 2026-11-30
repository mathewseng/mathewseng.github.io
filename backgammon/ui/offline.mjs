// SPDX-License-Identifier: GPL-3.0-or-later
const releaseVersion = () => {
  const asset = document.querySelector('[src*="?bgv="], [href*="?bgv="]');
  return asset && new URL(asset.src || asset.href).searchParams.get("bgv");
};
// Every page saves the whole app and engine in the background without starting
// GNUbg. Files are saved one at a time, so an interrupted download resumes.
let keeping, keepTimer;
export function keepOffline() {
  if (keeping || !("serviceWorker" in navigator)) return;
  keeping = true;
  let saved = false, asking = false, failures = 0;
  async function save() {
    if (saved || asking || document.hidden || !navigator.onLine) return;
    asking = true;
    clearTimeout(keepTimer);
    const channel = new MessageChannel();
    let limit;
    try {
      const { active } = await navigator.serviceWorker.ready;
      saved = await new Promise((resolve) => {
        channel.port1.onmessage = ({data}) => resolve(data.saved);
        // Mobile browsers can stop a worker without answering. Ask again.
        limit = setTimeout(() => resolve(false), 60000);
        active.postMessage({type: "BACKGAMMON_SAVE_ENGINE", version: releaseVersion()}, [channel.port2]);
      });
    } catch {}
    clearTimeout(limit);
    channel.port1.close();
    asking = false;
    if (saved) {
      // Ask the browser not to evict an installed app's files. Never prompt.
      if (navigator.standalone || matchMedia("(display-mode: standalone)").matches)
        navigator.storage?.persist?.().catch(() => {});
      dispatchEvent(new Event("backgammon-offline-ready"));
    } else keepTimer = setTimeout(save, Math.min(60000, 3000 * 2 ** failures++));
  }
  document.addEventListener("visibilitychange", save);
  addEventListener("online", save);
  save();
}
export function installOfflineDownload() {
  const button = document.getElementById("download-offline"),
    status = document.getElementById("offline-status");
  if (!button || !status) return;
  if (!("serviceWorker" in navigator)) {
    button.disabled = true;
    status.textContent = "Offline downloads aren’t available in this browser.";
    return;
  }
  const showReady = () => {
    status.dataset.state = "ready";
    status.textContent = "Ready for offline play here. Online friend rooms need internet.";
    button.textContent = "Refresh offline files";
    button.title = "Verify saved app files and download anything missing.";
  };
  // Each visit asks the controlling worker whether this release is already
  // saved, from the cache alone, so this also works without a connection.
  const worker = navigator.serviceWorker.controller,
    release = document.querySelector('link[href*="styles.css?bgv="]');
  if (worker && release) {
    const check = new MessageChannel();
    check.port1.onmessage = ({data}) => {
      check.port1.close();
      if (data.ready && !status.dataset.state) showReady();
    };
    worker.postMessage({type: "BACKGAMMON_OFFLINE_STATUS", version: new URL(release.href).searchParams.get("bgv")}, [check.port2]);
  }
  addEventListener("backgammon-offline-ready", () => {
    if (status.dataset.state !== "downloading") showReady();
  });
  button.addEventListener("click", async () => {
    button.disabled = true;
    button.textContent = "Saving offline files…";
    status.textContent = "Downloading the app and computer engine… Keep this window open.";
    status.dataset.state = "downloading";
    const channel = new MessageChannel();
    let timer;
    try {
      const result = await Promise.race([
        (async () => {
          const registration = await navigator.serviceWorker.ready;
          const version = new URL(document.querySelector('link[href*="styles.css?bgv="]').href).searchParams.get("bgv");
          return new Promise((resolve, reject) => {
            channel.port1.onmessage = ({data}) => {
              if (data.status === "ready" && data.version === version) resolve(data);
              else reject(new Error(data.message || "Refresh Backgammon and try again."));
            };
            registration.active.postMessage({type: "BACKGAMMON_PREPARE_OFFLINE", version}, [channel.port2]);
          });
        })(),
        new Promise((_, reject) => {
          timer = setTimeout(() => reject(new Error("Download timed out. Stay online and try again.")), 120000);
        }),
      ]);
      if (result.status === "ready") showReady();
    } catch (error) {
      status.dataset.state = "error";
      status.textContent = error.message;
      button.textContent = "Retry offline download";
    } finally {
      clearTimeout(timer);
      channel.port1.close();
      channel.port2.close();
      button.disabled = false;
    }
  });
}
