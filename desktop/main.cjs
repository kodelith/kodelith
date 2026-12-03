const { app, BrowserWindow, ipcMain, shell } = require("electron");
const { autoUpdater } = require("electron-updater");

let mainWindow;
let updateReady = false;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 920,
    minWidth: 900,
    minHeight: 620,
    title: "Kodelith",
    backgroundColor: "#1c1430",
    webPreferences: {
      preload: require("path").join(__dirname, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });

  mainWindow.loadURL("https://kodelith.github.io/kodelith/");
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith("https://") || url.startsWith("http://")) shell.openExternal(url);
    return { action: "deny" };
  });
}

app.whenReady().then(() => {
  autoUpdater.autoDownload = true;
  autoUpdater.autoInstallOnAppQuit = true;
  autoUpdater.on("update-available", () => mainWindow?.webContents.send("kodelith:update-status", "Downloading update…"));
  autoUpdater.on("update-not-available", () => mainWindow?.webContents.send("kodelith:update-status", "You're up to date"));
  autoUpdater.on("update-downloaded", () => { updateReady = true; mainWindow?.webContents.send("kodelith:update-status", "Update ready — click Update again to restart"); });
  autoUpdater.on("error", error => {
    console.error("Kodelith updater:", error);
    mainWindow?.webContents.send("kodelith:update-status", "Update check failed");
  });

  ipcMain.handle("kodelith:check-update", async () => {
    try {
      await autoUpdater.checkForUpdates();
      return "Checking for updates…";
    } catch (error) {
      console.error(error);
      return "Update check failed";
    }
  });
  ipcMain.handle("kodelith:install-update", () => {
    if (updateReady) autoUpdater.quitAndInstall();
  });

  createWindow();
  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});
