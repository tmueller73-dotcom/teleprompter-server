# Studio Teleprompter Server

A local-network teleprompter that runs on a Windows PC and lets you use iPads, phones, and other computers as prompter displays and remotes. Every device connected to a script stays in sync over your studio Wi-Fi. It doesn't need the internet or a cloud account.

## Features

- **Three synced views per script**
  - **Operator**: script library, rundowns, rich-text editor, playback controls, typography settings, a list of connected devices, and a small mirrored preview of what talent sees.
  - **Prompter Display**: a clean fullscreen view with mirroring set per device (horizontal/vertical), an eye-line guide you can move, a 3-2-1 countdown, a touch lock, and screen wake lock.
  - **Handheld Remote**: big touch buttons for play/pause and reverse, a speed slider, a large **momentum track pad** (smooth flick coasting + Fine/Normal/Fast sensitivity) paired with a side-by-side **Shuttle Wheel** (forward/stop/reverse with Hold & Spring modes), a **full-screen track pad & wheel mode** (great on iPhones), prompter font −/+, cue quick-jump buttons, and rundown next/previous.
- **Smooth sync across devices**: each device scrolls itself from a shared, clock-synced playback state, so Wi-Fi jitter doesn't make the text jump.
- **Edit while it's rolling**: fix a typo on the Operator PC and the change shows up on every display without losing the reading position.
- **Script markup**: bold, italic, underline, colors, highlights, ALL CAPS, cue/bookmark markers you can jump to, color-coded speaker tags, and stage notes that aren't read aloud (they're left out of the timing).
- **Import and export**: import `.docx`, `.txt`, `.md`, `.pdf`, and `.rtf`. Export `.docx` and `.txt`.
- **Rundowns**: put scripts in order for a full show and move every device to the next segment at once.
- **Hardware control**: keyboard shortcuts you can rebind, Bluetooth presenter clickers, USB foot pedals, and gamepads (through the browser Gamepad API).
- **Easy pairing and access control**: QR code and LAN URL for joining, plus an optional PIN that's required to edit or control.
- **Timing tools**: elapsed timer and an estimate of the reading time left.

## Quick Start (Windows)

### Option A: Portable folder
If your copy of the folder includes `runtime\node.exe`, `dist\`, and `node_modules\`, just double-click **`StudioTeleprompter.exe`** (or **`start-teleprompter.bat`**). You don't need to install anything.

### Option B: From this repository
Requires [Node.js](https://nodejs.org) 20 or newer.

```bash
git clone https://github.com/tmueller73-dotcom/teleprompter-server.git
cd teleprompter-server
npm install
npm run build
npm start
```

Or just double-click `start-teleprompter.bat`. It installs and builds automatically the first time.

When the server starts, it prints addresses like these:

```
Local PC:   http://localhost:3000
LAN / iPad: http://192.168.x.x:3000
```

> **Windows Firewall:** the first time you run it, allow Node.js on **Private networks** so iPads on your Wi-Fi can connect.

### Connecting an iPad
1. Put the iPad on the same Wi-Fi network as the PC.
2. In the Hub or Operator view, click **Pair iPad / QR**.
3. Scan the QR code with the iPad camera and choose **Prompter Display** or **Handheld Remote**.

## Making It Portable (No Node.js Install)

To run it on a PC that doesn't have Node.js, copy your `node.exe` into a `runtime\` folder in the project:

```powershell
mkdir runtime
copy (Get-Command node).Source runtime\node.exe
```

`start-teleprompter.bat` uses `runtime\node.exe` automatically when it's there. Copy the whole folder (including `dist\`, `node_modules\`, and `runtime\`) to any 64-bit Windows PC.

## Documentation

The full end-user guide comes in three formats:
- [USER_MANUAL.md](USER_MANUAL.md)
- [USER_MANUAL.html](USER_MANUAL.html) (printable, or save it as a PDF)
- [USER_MANUAL.docx](USER_MANUAL.docx) (Word)

## Default Keyboard Shortcuts

| Action | Key |
|---|---|
| Play / Pause | `Space` |
| Speed up / down | `↑` / `↓` |
| Reverse | `R` |
| Reset to top | `Home` |
| Next / Previous cue | `Page Down` / `Page Up` |
| 3-2-1 countdown | `C` |
| Nudge forward / back | `→` / `←` |

You can rebind all of these from the keyboard icon in the Operator view.

## Development

```bash
npm run dev     # Backend (tsx watch, port 3000) + Vite dev server (port 5173)
npm run build   # Build the client into dist/client and the server into dist/server
npm start       # Run the production server on 0.0.0.0:3000
npm test        # Vitest unit + Socket.IO integration tests
```

Set the `PORT` environment variable to use a different port.

### Tech Stack
- **Backend:** Node.js, Express, Socket.IO, Multer, Mammoth (`.docx`), pdf-parse, marked, docx
- **Frontend:** React 19, Vite, TypeScript, TipTap editor, React Router, lucide-react, qrcode
- **Storage:** JSON files in `data/` (created on first run, not committed)

### Project Structure

```
client/           React frontend (Hub, Operator, Display, Remote pages)
server/           Express + Socket.IO server, storage, importers/exporters
shared/           Types and sync/timing math shared by client and server
tests/            Vitest test suite
start-teleprompter.bat   One-click Windows launcher
```

## Data & Backups

Scripts, rundowns, and settings are saved as plain JSON in the `data/` folder. To back up or move your library, copy that folder.

**Forgot the PIN?** Stop the server, set `"pinEnabled": false` in `data/settings.json`, and restart.

## License

[MIT](LICENSE) © 2026 tmueller73-dotcom
