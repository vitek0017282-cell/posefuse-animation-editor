const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld("poseFuse", {
  dirty(value) {
    if (typeof value === "boolean") ipcRenderer.send("dirty", value);
  },
});
