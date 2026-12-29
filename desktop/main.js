// Shubhora Desktop — the Electron shell (29 Dec 2026, "Shubhora on the PC"). It opens https://shubhora.com in a window of its own with a
// login that stays (a persistent session on disk), a native menu with the counter's shortcuts, a tray icon, and ONE thing a browser
// cannot do: print a thermal receipt to the default printer with no print box (window.shubhoraDesktop.print(), preload.js). The web
// app sees that bridge and prints silently; everything else is the website as it is. No code of the shop runs here: the page is the
// live site, so the shell seldom needs a new version, and auto-update is deliberately OFF (see README.md).
"use strict";
const { app, BrowserWindow, Menu, Tray, shell, ipcMain, nativeImage, dialog } = require("electron");
const path = require("node:path");

const SITE = process.env.SHUBHORA_SITE || "https://shubhora.com";
const HOME = `${SITE}/poster`;
/** The pages of the menu (the same four as the installed web app's icon menu, src/lib/pc.ts PC_SHORTCUT_PAGES). */
const PAGES = {
  bill: `${SITE}/poster/mobile/bill`,
  poster: `${SITE}/poster`,
  crm: `${SITE}/poster/crm`,
  whatsapp: `${SITE}/poster/leads?tab=wa`,
};
const PROTOCOL = "web+shubhora";

let win = null;
let tray = null;
let quitting = false;

/** Only the site itself (and its subdomains) stays in the window; any other address opens in the computer's browser. */
function ours(url) {
  try { const u = new URL(url); const h = new URL(SITE).hostname; return u.hostname === h || u.hostname.endsWith(`.${h}`); } catch { return false; }
}

/** A web+shubhora:// link from the command line or the second instance: the site's own /open page turns it into a screen. */
function openProtocolUrl(url) {
  if (!url || !url.startsWith(`${PROTOCOL}:`) || !win) return;
  win.loadURL(`${SITE}/open?u=${encodeURIComponent(url)}`);
  show();
}

function show() {
  if (!win) return;
  if (win.isMinimized()) win.restore();
  win.show();
  win.focus();
}

/** Presses a key on the page as the keyboard would (the bill screen listens for Ctrl+N / Ctrl+P / Ctrl+S / F2, src/components/pc/shortcuts.tsx).
 *  Resolves true when the page took it (preventDefault), false when nobody listened — the caller then does the plain thing. */
async function pressKey(key, ctrl) {
  if (!win) return false;
  const js = `!window.dispatchEvent(new KeyboardEvent("keydown", { key: ${JSON.stringify(key)}, ctrlKey: ${ctrl ? "true" : "false"}, bubbles: true, cancelable: true }))`;
  try { return !!(await win.webContents.executeJavaScript(js, true)); } catch { return false; }
}

async function go(which) {
  if (!win) return;
  const url = PAGES[which];
  // Already on the bill screen: Ctrl+N there asks before it throws a half-made bill away; loading the page anew would not.
  if (which === "bill" && win.webContents.getURL().startsWith(url) && (await pressKey("n", true))) { show(); return; }
  win.loadURL(url);
  show();
}

async function printFromMenu() {
  if (!win) return;
  if (await pressKey("p", true)) return;          // a bill screen prints itself (silently, through the bridge)
  win.webContents.print({ silent: false, printBackground: true }, () => undefined);
}

function buildMenu() {
  const isMac = process.platform === "darwin";
  const template = [
    ...(isMac ? [{ role: "appMenu" }] : []),
    {
      label: "Shubhora",
      submenu: [
        { label: "New bill", accelerator: "CmdOrCtrl+N", click: () => void go("bill") },
        { label: "Today's poster", accelerator: "CmdOrCtrl+Shift+T", click: () => void go("poster") },
        { label: "CRM", accelerator: "CmdOrCtrl+Shift+C", click: () => void go("crm") },
        { label: "WhatsApp", accelerator: "CmdOrCtrl+Shift+W", click: () => void go("whatsapp") },
        { type: "separator" },
        { label: "Print", accelerator: "CmdOrCtrl+P", click: () => void printFromMenu() },
        { label: "Printers…", click: () => void showPrinters() },
        { type: "separator" },
        { label: "Home", accelerator: "Alt+Home", click: () => { if (win) { win.loadURL(HOME); show(); } } },
        { label: "Reload", accelerator: "CmdOrCtrl+R", click: () => win && win.webContents.reload() },
        { type: "separator" },
        isMac ? { role: "close" } : { label: "Quit Shubhora", accelerator: "CmdOrCtrl+Q", click: () => { quitting = true; app.quit(); } },
      ],
    },
    { role: "editMenu" },
    {
      label: "View",
      submenu: [
        { role: "zoomIn" }, { role: "zoomOut" }, { role: "resetZoom" },
        { type: "separator" },
        { role: "togglefullscreen" },
      ],
    },
    {
      label: "Help",
      submenu: [
        { label: "Shubhora for Windows / Mac (shubhora.com/pc)", click: () => shell.openExternal(`${SITE}/pc`) },
        { label: "Help & WhatsApp support", click: () => shell.openExternal(`${SITE}/contact`) },
        { type: "separator" },
        { label: `Shubhora Desktop ${app.getVersion()}`, enabled: false },
      ],
    },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

async function showPrinters() {
  if (!win) return;
  const list = await win.webContents.getPrintersAsync();
  const lines = list.length ? list.map((p) => `${p.isDefault ? "● " : "   "}${p.name}`).join("\n") : "No printer is set up on this computer.";
  await dialog.showMessageBox(win, { type: "info", title: "Printers", message: "Printers this computer knows", detail: `${lines}\n\n● = the default printer. Receipts print there with no box. Change the default in Windows Settings → Printers (or System Settings on a Mac).` });
}

function buildTray() {
  const icon = nativeImage.createFromPath(path.join(__dirname, "assets", "tray.png")).resize({ width: 16, height: 16 });
  tray = new Tray(icon);
  tray.setToolTip("Shubhora");
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: "Open Shubhora", click: show },
    { label: "New bill", click: () => void go("bill") },
    { type: "separator" },
    { label: "Quit", click: () => { quitting = true; app.quit(); } },
  ]));
  tray.on("click", show);
  tray.on("double-click", show);
}

function createWindow() {
  win = new BrowserWindow({
    width: 1280, height: 800, minWidth: 960, minHeight: 600,
    title: "Shubhora",
    icon: path.join(__dirname, "assets", "icon.png"),
    backgroundColor: "#ffffff",
    autoHideMenuBar: false,
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      // The login stays between starts: a named, persistent session on disk (cookies, local storage, the service worker's offline copy).
      partition: "persist:shubhora",
      spellcheck: false,
    },
  });
  win.loadURL(HOME);

  // Links to other sites open in the computer's browser; the window itself stays on shubhora.com.
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (ours(url)) { win.loadURL(url); return { action: "deny" }; }
    shell.openExternal(url);
    return { action: "deny" };
  });
  win.webContents.on("will-navigate", (e, url) => {
    if (ours(url)) return;
    // Razorpay, Google and Meta logins open on their own pages inside the window: they come back to the site. Anything else: the browser.
    if (/^https:\/\/(api\.razorpay\.com|checkout\.razorpay\.com|accounts\.google\.com|www\.facebook\.com|m\.facebook\.com)\//.test(url)) return;
    e.preventDefault();
    shell.openExternal(url);
  });
  // The page failed to load (no internet before the service worker had a copy): a plain page with a Retry, not Chromium's grey one.
  win.webContents.on("did-fail-load", (_e, code, desc, url, isMainFrame) => {
    if (!isMainFrame || code === -3) return;
    const html = `<!doctype html><meta charset="utf-8"><title>Shubhora</title><body style="font-family:Segoe UI,Arial,sans-serif;display:grid;place-items:center;height:100vh;margin:0;background:#fff;color:#111"><div style="text-align:center;max-width:420px;padding:24px"><p style="font-size:40px;margin:0">📶</p><h1 style="font-size:20px;margin:8px 0">इंटरनेट नहीं है</h1><p style="color:#555">Shubhora could not be reached (${desc}). Check the internet and try again. Bills made earlier without internet are safe on this computer.</p><button onclick="location.href=${JSON.stringify(url)}" style="margin-top:12px;padding:10px 20px;border:0;border-radius:10px;background:#2f5bf5;color:#fff;font-weight:600;font-size:15px;cursor:pointer">Try again</button></div></body>`;
    win.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(html)}`);
  });
  // Closing the window keeps Shubhora in the tray (Windows / Linux) so a bill is one click away; Quit is in the menu and the tray.
  win.on("close", (e) => {
    if (quitting || process.platform === "darwin") return;
    e.preventDefault();
    win.hide();
    if (tray && !app.isQuitting && !global.__toldTray) { global.__toldTray = true; tray.displayBalloon?.({ title: "Shubhora", content: "Still running here. Click the icon to open; Quit is in its menu." }); }
  });
  win.on("closed", () => { win = null; });
}

/* ---- The bridge the web app uses (preload.js → window.shubhoraDesktop) ---- */
/** Print the page as it stands. `paper`: "58" | "80" (a roll: no margins, the printer's own paper size), "a5" | "a4" (that sheet). */
ipcMain.handle("shubhora:print", async (event, opts = {}) => {
  const wc = event.sender;
  const roll = opts.paper === "58" || opts.paper === "80";
  const printers = await wc.getPrintersAsync().catch(() => []);
  if (!printers.length) return false;
  const want = typeof opts.printer === "string" && printers.find((p) => p.name === opts.printer);
  const dev = want ? want.name : (printers.find((p) => p.isDefault) || printers[0]).name;
  return new Promise((resolve) => {
    wc.print({
      silent: opts.silent !== false,
      printBackground: true,
      deviceName: dev,
      copies: Math.min(5, Math.max(1, Number(opts.copies) || 1)),
      margins: { marginType: roll ? "none" : "default" },
      ...(roll ? {} : { pageSize: opts.paper === "a5" ? "A5" : "A4" }),
    }, (ok, reason) => { if (!ok && reason) console.error("print:", reason); resolve(!!ok); });
  });
});
ipcMain.handle("shubhora:printers", async (event) => (await event.sender.getPrintersAsync()).map((p) => ({ name: p.name, isDefault: !!p.isDefault })));

/* ---- One copy of the app; web+shubhora:// links ---- */
if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on("second-instance", (_e, argv) => { show(); openProtocolUrl(argv.find((a) => a.startsWith(`${PROTOCOL}:`))); });
  app.on("open-url", (e, url) => { e.preventDefault(); if (win) openProtocolUrl(url); else app.once("browser-window-created", () => setTimeout(() => openProtocolUrl(url), 800)); });
  app.setAppUserModelId("com.shubhora.desktop");
  if (process.defaultApp) { if (process.argv.length >= 2) app.setAsDefaultProtocolClient(PROTOCOL, process.execPath, [path.resolve(process.argv[1])]); }
  else app.setAsDefaultProtocolClient(PROTOCOL);

  app.whenReady().then(() => {
    createWindow();
    buildMenu();
    buildTray();
    openProtocolUrl(process.argv.find((a) => a.startsWith(`${PROTOCOL}:`)));
    app.on("activate", () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); else show(); });
  });
  app.on("before-quit", () => { quitting = true; });
  app.on("window-all-closed", () => { if (process.platform !== "darwin") app.quit(); });
}
