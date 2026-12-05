const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("kodelithDesktop", {
  checkForUpdates: () => ipcRenderer.invoke("kodelith:check-update"),
  installUpdate: () => ipcRenderer.invoke("kodelith:install-update"),
  onUpdateStatus: callback => {
    if (typeof callback !== "function") return;
    const listener = (_event, status) => callback(status);
    ipcRenderer.on("kodelith:update-status", listener);
    return () => ipcRenderer.removeListener("kodelith:update-status", listener);
  }
});
