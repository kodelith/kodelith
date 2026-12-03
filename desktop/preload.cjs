const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("kodelithDesktop", {
  checkForUpdates: () => ipcRenderer.invoke("kodelith:check-update"),
  installUpdate: () => ipcRenderer.invoke("kodelith:install-update"),
  onUpdateStatus: callback => {
    if (typeof callback !== "function") return;
    ipcRenderer.on("kodelith:update-status", (_event, status) => callback(status));
  }
});
