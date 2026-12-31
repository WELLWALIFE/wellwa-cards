// Run: node --test src/lib/pc.test.mjs
// "Shubhora on the PC" (29 Dec 2026): the keyboard map of the bill screen, the platform and browser read from a user agent, the
// web+shubhora:// links, the print rules, the manifest (a valid JSON with the PC lines and icons that exist), the service worker's offline
// pages, and the Electron folder's configuration files.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createJiti } from "jiti";

const jiti = createJiti(import.meta.url, { interopDefault: true, alias: { "@": new URL("../", import.meta.url).pathname } });
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1")), "..", "..");
const pc = await jiti.import("./pc.ts");
const pp = await jiti.import("./print-page.ts");

const WIN_CHROME = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
const WIN_EDGE = `${WIN_CHROME} Edg/131.0.0.0`;
const MAC_SAFARI = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15";
const MAC_CHROME = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
const ANDROID = "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36";
const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1";
const FIREFOX = "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:133.0) Gecko/20100101 Firefox/133.0";
const LINUX = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
const CROS = "Mozilla/5.0 (X11; CrOS x86_64 14541.0.0) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

test("the keyboard: Ctrl+N / Alt+N new, Ctrl+P print, F2 search, Ctrl+S save; ⌘ is Ctrl; Shift, repeats and Ctrl+Alt are not ours", () => {
  const m = pc.matchShortcut;
  assert.equal(m({ key: "n", ctrlKey: true }), "new");
  assert.equal(m({ key: "N", ctrlKey: true }), "new");
  assert.equal(m({ key: "n", altKey: true }), "new");
  assert.equal(m({ key: "n", metaKey: true }), "new");
  assert.equal(m({ key: "p", ctrlKey: true }), "print");
  assert.equal(m({ key: "F2" }), "search");
  assert.equal(m({ key: "s", ctrlKey: true }), "save");
  assert.equal(m({ key: "s" }), null, "a plain s is typing");
  assert.equal(m({ key: "n" }), null);
  assert.equal(m({ key: "s", ctrlKey: true, shiftKey: true }), null);
  assert.equal(m({ key: "n", ctrlKey: true, altKey: true }), null, "AltGr (Ctrl+Alt) types letters on some keyboards");
  assert.equal(m({ key: "s", ctrlKey: true, repeat: true }), null, "a held key saves once");
  assert.equal(m({ key: "p", altKey: true }), null);
  assert.equal(m({ key: "F2", ctrlKey: true }), null);
  // Every action in the map has a label the hint can show, and every label is unique.
  const labels = pc.BILL_SHORTCUTS.map((s) => s.label);
  assert.equal(new Set(labels).size, labels.length);
  assert.deepEqual([...new Set(pc.BILL_SHORTCUTS.map((s) => s.action))].sort(), ["new", "print", "save", "search"]);
});

test("platform and browser from the user agent", () => {
  assert.equal(pc.platformOf(WIN_CHROME), "windows");
  assert.equal(pc.platformOf(WIN_EDGE), "windows");
  assert.equal(pc.platformOf(MAC_SAFARI), "mac");
  assert.equal(pc.platformOf(MAC_CHROME, true), "ios", "a touch Mac is an iPad");
  assert.equal(pc.platformOf(ANDROID), "android");
  assert.equal(pc.platformOf(IPHONE), "ios");
  assert.equal(pc.platformOf(LINUX), "linux");
  assert.equal(pc.platformOf(CROS), "chromeos", "ChromeOS says X11 too but is not Linux");
  assert.equal(pc.platformOf(""), "other");
  assert.equal(pc.browserOf(WIN_CHROME), "chrome");
  assert.equal(pc.browserOf(WIN_EDGE), "edge", "Edge says Chrome too; Edg/ wins");
  assert.equal(pc.browserOf(MAC_SAFARI), "safari", "Safari says Safari without Chrome");
  assert.equal(pc.browserOf(MAC_CHROME), "chrome");
  assert.equal(pc.browserOf(FIREFOX), "firefox");
  assert.equal(pc.browserOf(""), "other");
  assert.equal(pc.ctrlWord("mac"), "⌘");
  assert.equal(pc.ctrlWord("windows"), "Ctrl");
});

test("web+shubhora:// links go to pages of the app only", () => {
  const r = pc.routeOfProtocol;
  assert.equal(r("web+shubhora://bill"), "/poster/mobile/bill");
  assert.equal(r("web+shubhora://bill/"), "/poster/mobile/bill");
  assert.equal(r("web+shubhora://bill/abc-123"), "/poster/mobile/bill/abc-123");
  assert.equal(r("web%2Bshubhora%3A%2F%2Fcrm"), "/poster/crm", "Chrome sends it percent-encoded");
  assert.equal(r("web+shubhora://crm/lead9"), "/poster/crm?lead=lead9");
  assert.equal(r("web+shubhora://whatsapp"), "/poster/leads?tab=wa");
  assert.equal(r("web+shubhora://poster"), "/poster");
  assert.equal(r("web+shubhora://items"), "/poster/mobile/items");
  assert.equal(r("web+shubhora://repair"), "/poster/mobile/repairs");
  assert.equal(r("web+shubhora://repair/r1"), "/poster/mobile/repair/r1");
  assert.equal(r("web+shubhora://bill/../../admin"), null, "no path tricks");
  assert.equal(r("web+shubhora://bill/x?y=1"), null);
  assert.equal(r("https://evil.example/"), null);
  assert.equal(r("web+other://bill"), null);
  assert.equal(r(""), null);
  assert.equal(r("web+shubhora://bill/" + "a".repeat(65)), null, "an id is at most 64 signs");
});

test("print: the paper's real width on the screen, the page's width on paper, the right @page size", () => {
  assert.equal(pp.paperWidth("58"), "58mm");
  assert.equal(pp.paperWidth("80"), "80mm");
  assert.equal(pp.paperWidth("a5"), "148mm");
  assert.equal(pp.paperWidth("a4"), "210mm");
  assert.equal(pp.pageSize("58"), "", "a roll has no @page size: `58mm auto` is not valid CSS");
  assert.equal(pp.pageSize("80"), "");
  assert.equal(pp.pageSize("a5"), "A5");
  assert.equal(pp.pageSize("a4"), "A4");
  for (const p of ["58", "80", "a5", "a4"]) {
    const css = pp.printCss(p);
    assert.match(css, /@media print/);
    assert.match(css, /body \* \{ visibility: hidden/, "only the slip prints");
    assert.doesNotMatch(css, /mm auto/, "no invalid size");
  }
  for (const p of ["a5", "a4"]) {
    assert.match(pp.printCss(p), /\.ms-doc \{[^}]*width: 100% !important/, "on a sheet the slip takes the page's width");
    assert.match(pp.printCss(p), new RegExp(`@page \\{ size: ${pp.pageSize(p)}; margin: 8mm; \\}`));
  }
  assert.match(pp.printCss("58"), /\.ms-doc \{[^}]*width: 58mm !important; max-width: 100% !important;[^}]*padding-left: 5mm !important; padding-right: 5mm !important/, "a 58 mm roll: its own width, 5 mm at the sides");
  assert.match(pp.printCss("80"), /\.ms-doc \{[^}]*width: 80mm !important; max-width: 100% !important;[^}]*padding-left: 4mm !important; padding-right: 4mm !important/, "an 80 mm roll: its own width, 4 mm at the sides");
  assert.match(pp.printCss("58"), /@page \{ margin: 0; \}/, "a roll: no size line, no page margin");
  assert.match(pp.printCss("58"), /margin: 0;/, "a roll gets no page margin");
  assert.match(pp.printCss("a4"), /margin: 8mm;/);
});

test("the manifest: valid JSON with the PC lines; every icon and shortcut page exists", async () => {
  const mod = await jiti.import("../app/manifest.ts");
  const manifest = (typeof mod === "function" ? mod : mod.default)();
  const json = JSON.parse(JSON.stringify(manifest));
  assert.equal(json.id, "/dashboard", "the id must not change or installed phones lose the app");
  assert.equal(json.start_url, "/poster");
  assert.equal(json.display, "standalone");
  assert.deepEqual(json.display_override, ["window-controls-overlay", "standalone"]);
  assert.equal(json.orientation, "portrait", "a phone stays upright");
  assert.ok(Array.isArray(json.shortcuts) && json.shortcuts.length === 4);
  assert.deepEqual(json.shortcuts.map((s) => s.name), ["New bill", "Today's poster", "CRM", "WhatsApp"]);
  for (const s of json.shortcuts) {
    assert.ok(s.url.startsWith("/"), s.url);
    const file = s.url.split("?")[0];
    const dir = file === "/poster" ? "src/app/poster" : `src/app${file}`;
    assert.ok(fs.existsSync(path.join(root, dir, "page.tsx")), `page of ${s.url}`);
  }
  for (const i of json.icons) assert.ok(fs.existsSync(path.join(root, "public", i.src)), i.src);
  assert.deepEqual(json.file_handlers, [{ action: "/poster/mobile/items", accept: { "text/csv": [".csv"] } }]);
  assert.deepEqual(json.protocol_handlers, [{ protocol: "web+shubhora", url: "/open?u=%s" }]);
  assert.ok(fs.existsSync(path.join(root, "src/app/open/page.tsx")));
  assert.ok(fs.existsSync(path.join(root, "src/app/(marketing)/pc/page.tsx")));
  assert.equal(json.theme_color, "#2f5bf5");
});

test("the service worker keeps every PC offline page, and the offline bar warms the same list", () => {
  const sw = fs.readFileSync(path.join(root, "public/sw.js"), "utf8");
  const msPage = new Function("p", sw.match(/const msPage = (\(p\) => [^\n]+);/)[1].replace(/^\(p\) => /, "return ") + ";");
  for (const p of pc.PC_OFFLINE_PAGES) assert.ok(msPage(p), `${p} is kept`);
  assert.ok(msPage("/poster/mobile/bill/abc"));
  assert.ok(msPage("/poster/crm/x"));
  assert.ok(!msPage("/poster"), "the home page is not kept (it is not a counter screen)");
  assert.ok(!msPage("/poster/crmx"));
  assert.ok(!msPage("/api/mobile/bills"), "no API answer is ever kept");
  const standIn = new Function("p", sw.match(/const msStandIn = (\(p\) => [^\n]+);/)[1].replace(/^\(p\) => /, "return ") + ";");
  assert.equal(standIn("/poster/mobile/bill/abc"), null, "a bill's own page has no stand-in");
  assert.equal(standIn("/poster/crm/x"), "/poster/crm");
  assert.equal(standIn("/poster/mobile/items"), "/poster/mobile/items");
  assert.equal(standIn("/poster/mobile/bills"), "/poster/mobile/bill");
  const bar = fs.readFileSync(path.join(root, "src/components/mobile/offline-bar.tsx"), "utf8");
  assert.match(bar, /PC_OFFLINE_PAGES/);
});

test("the Electron folder: package.json and the builder file are complete, nothing is run from the web build", () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(root, "desktop/package.json"), "utf8"));
  assert.equal(pkg.main, "main.js");
  assert.ok(pkg.devDependencies.electron && pkg.devDependencies["electron-builder"]);
  assert.ok(pkg.scripts["dist:win"].includes("nsis") && pkg.scripts["dist:mac"].includes("dmg"));
  for (const f of ["main.js", "preload.js", "electron-builder.yml", "README.md", "LICENSE.txt", "assets/icon.png", "assets/tray.png"]) assert.ok(fs.existsSync(path.join(root, "desktop", f)), f);
  const yml = fs.readFileSync(path.join(root, "desktop/electron-builder.yml"), "utf8");
  assert.match(yml, /appId: com\.shubhora\.desktop/);
  assert.match(yml, /publish: null/, "auto-update stays off");
  assert.match(yml, /target: nsis/);
  assert.match(yml, /target: dmg/);
  const preload = fs.readFileSync(path.join(root, "desktop/preload.js"), "utf8");
  assert.match(preload, /exposeInMainWorld\("shubhoraDesktop"/);
  assert.match(preload, /"shubhora:print"/);
  const main = fs.readFileSync(path.join(root, "desktop/main.js"), "utf8");
  assert.match(main, /ipcMain\.handle\("shubhora:print"/);
  assert.match(main, /contextIsolation: true/);
  assert.match(main, /sandbox: true/);
  assert.match(main, /partition: "persist:shubhora"/, "the login stays");
  for (const url of pc.PC_SHORTCUT_PAGES.map((s) => s.url)) assert.ok(main.includes(`\${SITE}${url}`), `menu has ${url}`);
  // The web project's TypeScript and the deploy must not pick desktop/ up: no .ts there, and deploy.sh copies only the Next build.
  assert.ok(!fs.readdirSync(path.join(root, "desktop")).some((f) => /\.tsx?$/.test(f)));
});

test("the desktop bridge is seen only when it has print(); without it printDoc opens the browser's box", async () => {
  globalThis.window = { print() { this.printed = (this.printed || 0) + 1; }, shubhoraDesktop: undefined };
  assert.equal(pc.isDesktopShell(), false);
  assert.equal(await pc.printDoc("a4"), "dialog");
  assert.equal(globalThis.window.printed, 1);
  globalThis.window.shubhoraDesktop = { version: "1", platform: "win32", print: async (o) => { globalThis.window.got = o; return true; } };
  assert.equal(pc.isDesktopShell(), true);
  assert.equal(await pc.printDoc("58"), "silent");
  assert.deepEqual(globalThis.window.got, { paper: "58", silent: true });
  assert.equal(globalThis.window.printed, 1, "no box when the printer took it");
  globalThis.window.shubhoraDesktop.print = async () => false;
  assert.equal(await pc.printDoc("80"), "dialog", "the printer refused: the browser's box");
  assert.equal(globalThis.window.printed, 2);
  delete globalThis.window;
});
