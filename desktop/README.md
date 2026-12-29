# Shubhora Desktop — the Windows / Mac installer

The same Shubhora (https://shubhora.com) in a programme of its own: an Electron shell that loads the live site with a login that
stays, a native menu with the counter's shortcuts, a tray icon, and **silent thermal printing** (the one thing a browser cannot do).
The web app detects `window.shubhoraDesktop` (preload.js) and prints bills with no print box (`src/lib/pc.ts` → `printDoc`).

Nothing of the shop's logic lives here. The page is the live site, so this shell seldom needs a new version; **auto-update is OFF**
on purpose (`publish: null` in electron-builder.yml). A new shell is only needed when main.js / preload.js change.

Most shops do not need this installer: Chrome / Edge "Install" on https://shubhora.com/pc gives the same window, shortcuts on the
icon and offline bills. This is for a shop that wants a classic Setup.exe and receipts that print with no box at all.

## Files
- `main.js` — the window, menu, tray, protocol links (`web+shubhora://…` → the site's `/open` page), the print IPC.
- `preload.js` — `window.shubhoraDesktop = { version, platform, print(opts), printers() }`.
- `electron-builder.yml` — NSIS installer (Windows x64) and DMG (Mac universal). `assets/icon.png` (512 px, from `public/icons/app-512.png`),
  `assets/tray.png`.
- `LICENSE.txt` — shown by the Windows installer.

## Build (NOT part of the web deploy; run on a developer's machine, never on the server)
Node 20+. Windows installers are built on Windows (or in WSL with wine, slower); a DMG is built on a Mac only.

```bash
cd desktop
npm install                      # electron + electron-builder, inside desktop/node_modules only (≈ 300 MB the first time)
npm start                        # try it: opens shubhora.com in the shell
npm run dist:win                 # → dist/Shubhora-Setup-1.0.0.exe      (≈ 3–5 minutes; the first run downloads Electron ≈ 100 MB)
npm run dist:mac                 # → dist/Shubhora-1.0.0.dmg            (on a Mac; unsigned: right-click → Open the first time)
```
To point the shell at a test server: `SHUBHORA_SITE=http://localhost:3000 npm start`.

Signing: Windows SmartScreen warns about an unsigned Setup.exe ("Windows protected your PC → More info → Run anyway") until a code-signing
certificate is bought (≈ ₹20,000 a year, or an Azure Trusted Signing account); a Mac needs an Apple Developer account (99 USD a year) for
notarisation. Neither is needed to build or to use the app.

## Printing
`shubhoraDesktop.print({ paper })`: `"58"` / `"80"` print with no margins on the printer's own paper size (set the roll width once in the
printer's Windows settings); `"a5"` / `"a4"` set that sheet. The default printer is used unless `printer` names another. Menu → **Printers…**
lists them. The bill screens send the paper chosen in Bills & accounts → Settings.

## Hand the installer out
Upload `dist/Shubhora-Setup-1.0.0.exe` somewhere public (e.g. `public/downloads/` of the site, or a release on GitHub) and put the link on
`/pc` (src/app/(marketing)/pc/page.tsx, the "Shubhora Desktop" box at the end says "ask us" until then).
