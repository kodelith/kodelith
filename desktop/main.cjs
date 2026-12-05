const { app, BrowserWindow, ipcMain, shell } = require("electron");
const { autoUpdater } = require("electron-updater");
const path = require("node:path");

const APP_URL = "https://kodelith.github.io/kodelith/";
let mainWindow = null;
let updateStatus = "Kodelith is up to date.";

function sendUpdateStatus(message) {
  updateStatus = message;
  if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send("kodelith:update-status", message);
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1440, height: 920, minWidth: 900, minHeight: 620,
    title: "Kodelith", backgroundColor: "#f7f5ff", autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      contextIsolation: true, nodeIntegration: false, sandbox: true
    }
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith("https://") && !url.startsWith(APP_URL)) shell.openExternal(url);
    return { action: "deny" };
  });
  mainWindow.webContents.on("will-navigate", (event, url) => {
    if (!url.startsWith(APP_URL)) {
      event.preventDefault();
      if (url.startsWith("https://")) shell.openExternal(url);
    }
  });
  mainWindow.loadURL(APP_URL);
  mainWindow.on("closed", () => { mainWindow = null; });
}

autoUpdater.autoDownload = true;
autoUpdater.autoInstallOnAppQuit = true;
autoUpdater.on("checking-for-update", () => sendUpdateStatus("Checking for updates…"));
autoUpdater.on("update-available", info => sendUpdateStatus("Update downloading: " + info.version));
autoUpdater.on("update-not-available", () => sendUpdateStatus("Kodelith is up to date."));
autoUpdater.on("download-progress", progress => sendUpdateStatus("Downloading update: " + Math.round(progress.percent) + "%"));
autoUpdater.on("update-downloaded", info => sendUpdateStatus("Update ready — restart Kodelith to install " + info.version));
autoUpdater.on("error", error => sendUpdateStatus("Update check failed: " + error.message));

ipcMain.handle("kodelith:check-update", async () => {
  try { await autoUpdater.checkForUpdates(); return updateStatus; }
  catch (error) { sendUpdateStatus("Update check failed: " + error.message); return updateStatus; }
});
ipcMain.handle("kodelith:install-update", () => { autoUpdater.quitAndInstall(); return true; });

app.whenReady().then(() => {
  createWindow();
  setTimeout(() => autoUpdater.checkForUpdates().catch(error => sendUpdateStatus("Update check failed: " + error.message)), 5000);
  app.on("activate", () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
});
app.on("window-all-closed", () => { if (process.platform !== "darwin") app.quit(); });
