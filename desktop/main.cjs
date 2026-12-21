const {
  app,
  BrowserWindow,
  ipcMain,
  dialog,
  session,
  Menu,
} = require("electron");
const path = require("node:path");
const fs = require("node:fs");
let server,
  win,
  dirty = false;
app.setName("PoseFuse");
const qa = /^[a-f0-9-]{36}$/.test(process.env.POSEFUSE_QA_ID);
const profile = qa
  ? path.join(app.getPath("temp"), "PoseFuse-" + process.env.POSEFUSE_QA_ID)
  : path.join(app.getPath("appData"), "PoseFuse");
app.setPath("userData", profile);
if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on("second-instance", () => {
    if (win) {
      win.restore();
      win.focus();
    }
  });
  app.on("window-all-closed", () => app.quit());
  app.on("will-quit", () => server?.close());
  app
    .whenReady()
    .then(async () => {
      const workspace = app.isPackaged
        ? path.join(profile, "Workspace")
        : app.getAppPath();
      fs.mkdirSync(workspace, { recursive: true, mode: 0o700 });
      if (!fs.lstatSync(workspace).isDirectory())
        throw Error("Invalid workspace");
      process.chdir(workspace);
      process.env.POSEFUSE_RESOURCES = __dirname;
      delete process.env.POSEFUSE_PROJECTS;
      delete process.env.KEYFRAME_PROJECTS;
      server = await require("./server.cjs").listen(__dirname, app.isPackaged);
      const ses = session.defaultSession;
      ses.setPermissionRequestHandler((_wc, _perm, cb) => cb(false));
      ses.setPermissionCheckHandler(() => false);
      ses.on("will-download", (event, item) => {
        if (!item.getURL().startsWith("blob:" + server.origin + "/"))
          return event.preventDefault();
        const name = path.basename(item.getFilename());
        if (!/\.(json|webm|mp4|png|jpg|glb|gltf)$/i.test(name))
          return event.preventDefault();
        item.setSaveDialogOptions({ defaultPath: name });
      });
      Menu.setApplicationMenu(
        process.platform === "darwin"
          ? Menu.buildFromTemplate([{ role: "appMenu" }, { role: "editMenu" }])
          : null,
      );
      win = new BrowserWindow({
        width: 1440,
        height: 900,
        minWidth: 960,
        minHeight: 640,
        title: "PoseFuse",
        backgroundColor: "#191c28",
        icon: path.join(__dirname, "icon.png"),
        webPreferences: {
          nodeIntegration: false,
          contextIsolation: true,
          sandbox: true,
          webSecurity: true,
          preload: path.join(__dirname, "preload.cjs"),
        },
      });
      const wc = win.webContents;
      ses.webRequest.onBeforeSendHeaders((details, cb) => {
        const url = new URL(details.url);
        if (
          url.host === "127.0.0.1:5186" &&
          ["http:", "ws:"].includes(url.protocol)
        ) {
          details.requestHeaders["X-PoseFuse-Window"] = server.browserKey;
        }
        cb({ requestHeaders: details.requestHeaders });
      });
      wc.setWindowOpenHandler(() => ({ action: "deny" }));
      for (const event of [
        "will-navigate",
        "will-redirect",
        "will-attach-webview",
      ])
        wc.on(event, (e) => e.preventDefault());
      ipcMain.on("dirty", (event, value) => {
        if (
          event.senderFrame === wc.mainFrame &&
          event.senderFrame.url === server.origin + "/" &&
          typeof value === "boolean"
        ) {
          dirty = value;
          win.setTitle(dirty ? "PoseFuse *" : "PoseFuse");
        }
      });
      win.on("close", (e) => {
        if (
          dirty &&
          dialog.showMessageBoxSync(win, {
            type: "warning",
            buttons: ["Cancel", "Discard changes"],
            cancelId: 0,
            defaultId: 0,
            message: "Close PoseFuse without saving?",
          }) !== 1
        )
          e.preventDefault();
      });
      win.maximize();
      await win.loadURL(server.origin + "/");
    })
    .catch((e) => {
      dialog.showErrorBox(
        "PoseFuse",
        e.code === "EADDRINUSE"
          ? "Port 5186 is busy. Close the other editor."
          : e.message,
      );
      app.quit();
    });
}
