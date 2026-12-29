// The one bridge between the Shubhora page and the shell (sandboxed; nothing of Node reaches the page). The web app looks for
// window.shubhoraDesktop (src/lib/pc.ts isDesktopShell) and, when it is there, prints bills silently to the default printer.
"use strict";
const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("shubhoraDesktop", {
  version: "1.0.0",
  platform: process.platform,
  /** print({ paper: "58" | "80" | "a5" | "a4", silent?: boolean, copies?: number, printer?: string }) → true when the printer took it. */
  print: (opts) => ipcRenderer.invoke("shubhora:print", opts && typeof opts === "object" ? opts : {}),
  /** The printers the computer knows: [{ name, isDefault }]. */
  printers: () => ipcRenderer.invoke("shubhora:printers"),
});
