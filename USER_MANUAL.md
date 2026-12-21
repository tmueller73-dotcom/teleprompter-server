# Studio Teleprompter — User Manual

Welcome to **Studio Teleprompter**, a local-network multi-device teleprompter built for studios, broadcasts, and video shoots. One Windows PC hosts the scripts, and any number of PCs, iPads, or phones on the same Wi-Fi network can connect simultaneously as an **Operator**, **Prompter Display**, or **Handheld Remote**.

---

## 1. Quick Start (2 Minutes)

### Starting the Server on the Host PC
1. Open the `Teleprompter` folder on the Windows PC.
2. Double-click **`StudioTeleprompter.exe`** (or **`start-teleprompter.bat`**).
   - A black server window will open showing the PC's local network address (for example: `http://10.10.10.70:3000`). **Keep this window open** while using the teleprompter.
   - Your web browser will automatically open to the **Studio Hub** (`http://localhost:3000`).
3. **First-time Firewall Prompt**: If Windows Defender Firewall pops up, check **Private networks** and click **Allow access**. This lets iPads on your Wi-Fi connect to the PC.

### Connecting an iPad or Phone
1. Make sure the iPad/phone is on the **same Wi-Fi network** as the Windows PC.
2. On the PC, click **Pair iPad / QR** (in the Studio Hub or top bar of the Operator view).
3. Choose whether you want the iPad to open **Prompter Display**, **Handheld Remote**, or the **Studio Hub**.
4. Point the iPad's Camera app at the **QR code** and tap the link banner.
   - *Tip:* On iPad Safari, tap **Share → Add to Home Screen** if you want a full-screen app icon without browser toolbars.

---

## 2. Understanding the Three Roles

Every script can be opened in three synchronized views at the same time:

| Role | Best Device | What It Does |
|---|---|---|
| **Operator** | Host PC (or Producer iPad) | Full script library, show rundowns, live rich-text editor, inset mirrored preview, playback controls, typography settings, connected-device controls, and PIN lock. |
| **Prompter Display** | On-Rig iPad or Secondary Monitor | Clean, distraction-free full-screen scrolling text with per-device H/V mirroring, eye-line guide, 3-2-1 countdown, screen wake lock, and touch lock. |
| **Handheld Remote** | Producer / Talent iPad or Phone | Oversized touch-friendly **PLAY/PAUSE**, **REVERSE**, speed slider, **Touch Jog/Scrub Pad**, cue quick-jump buttons, and rundown segment switching. |

---

## 3. Operator Guide

### Managing Scripts & File Import/Export
- **Create a Script**: Click **+ New** in the left **SCRIPTS** panel (or from the Hub).
- **Rename a Script**: Click the script title in the top-left bar, type a new name, and click outside to save.
- **Import Scripts**: Click **Import** and choose any **`.docx` (Word), `.txt`, `.md`, `.pdf`, or `.rtf`** file. Formatting (bold, italic, underline, paragraphs) is preserved automatically.
- **Export / Backup**: Click **`.DOCX`** or **`.TXT`** at the bottom of the left sidebar to download a copy of the current script.
- **Switching Scripts**: Clicking another script in the left sidebar automatically switches all connected Prompter Displays and Handheld Remotes to that script.

### Using Show Rundowns (Playlists)
Use a Rundown to chain multiple scripts/segments together for a full show:
1. From the **Studio Hub**, click **+ New Rundown** to create a playlist.
2. In the **Operator** view, switch the left sidebar tab to **RUNDOWN**.
3. Use the **+ Add script to rundown...** dropdown at the bottom to add segments.
4. Use the **Up / Down** arrows to reorder segments, or click any segment to push it live to every connected iPad.

### Editing Scripts Live (Even While Rolling!)
- You can edit text in the center editor **while the teleprompter is rolling**. Changes automatically sync to all connected displays within ~0.2 seconds.
- **Formatting Toolbar**:
  - **B / I / U**: Bold, Italic, Underline.
  - **Palette / Highlighter**: Change text color or highlight key phrases.
  - **CAPS**: Toggle ALL CAPS display on all Prompter Displays without changing the underlying text.
  - **Cue Marker**: Inserts a blue quick-jump bookmark (e.g., `[INTRO]`, `[CAMERA 2]`, `[SEGMENT 2]`). Every cue marker automatically appears as a clickable jump button on both the Operator and Handheld Remote screens.
  - **Speaker**: Inserts a color-coded talent tag (`ANCHOR 1`, `ANCHOR 2`, `GUEST`, `REPORTER`).
  - **Stage Note**: Inserts a yellow bracketed production cue (e.g., `[PAUSE 2s]`, `[GRAPHIC UP]`). Stage notes are styled distinctly so talent knows not to read them aloud, and they are **automatically excluded** from spoken word count and remaining-time estimates.

### Playback, Timing & Inset Mirror Preview (Right Panel)
- **Inset Mirror Preview**: Shows a live, real-time miniature view of what talent sees on the beam-splitter glass. Use the **H** / **V** buttons to preview horizontal/vertical flip, or click the **Eye** icon to hide/show it.
- **Play / Pause / Reverse**: Start, stop, or reverse scroll direction.
- **3-2-1 Countdown** (timer icon): Displays a large `3 - 2 - 1` overlay on all displays and automatically begins scrolling when it hits zero.
- **Reset to Top** (rewind-arrow icon): Pauses, resets scroll to the top, and resets the elapsed timer.
- **Timers**:
  - **ELAP**: Elapsed rolling time (`MM:SS`).
  - **REM**: Estimated remaining read time based on spoken word count and current scroll speed.
- **Speed Slider**: Adjusts reading pace smoothly (speed `3.0` ≈ 150 words per minute).
- **Typography & Eye-Line**: Font size (up to 220px for distant or large-screen prompters), line height, side margins, color theme (`White/Black`, `Yellow/Black`, `Green/Black`, `Black/White`), eye-line vertical position, and guide style (`Arrow + Band`, `Arrows Only`, `Band Only`, `None`) sync across all displays in real time.

### Connected Devices & Remote iPad Control
- The **CONNECTED DEVICES** list at the bottom-right shows every connected PC and iPad.
- For any connected **Prompter Display**, the Operator can remotely click **H** (Mirror Horizontal), **V** (Mirror Vertical), or the **Lock** icon without walking over to the camera rig.

### Studio PIN Lock (Optional)
- Click the **Lock** icon in the top-right header to set a 4-digit Studio PIN.
- When enabled, any other PC or iPad trying to edit scripts or use Handheld Remote controls must enter the PIN. Prompter Displays remain view-only without needing to type a PIN.

---

## 4. Prompter Display Guide (On-Rig iPad / Monitor)

The Prompter Display is designed to stay clean and hands-free during a shoot.
- **Auto-Hiding Controls**: Tap or move the mouse to reveal the bottom-right toolbar (it automatically hides after 3 seconds).
- **Mirror H / Mirror V**: Flip horizontally for beam-splitter teleprompter glass (or vertically if mounted upside down). Each display remembers its own mirror setting independently.
- **Fullscreen**: Click the expand icon (or add to iPad Home Screen) for edge-to-edge text.
- **Touch Lock**: Tap **Lock** so accidental bumps or handling on the rig never trigger anything. To unlock on the iPad, **press and hold** the subtle `Locked (Hold 2s)` button in the bottom-right corner for 2 seconds (or unlock remotely from the Operator PC).
- **Auto-Reconnect**: If Wi-Fi drops briefly, a red reconnecting banner appears; once Wi-Fi returns, the display automatically snaps back to the live scroll position.

---

## 5. Handheld Remote Guide (Controller iPad / Phone)

Ideal for a producer, director, or talent controlling their own pace over Wi-Fi:
- **PLAY / PAUSE** & **REVERSE**: Oversized buttons at the top for eyes-free tapping.
- **Speed Slider & Presets**: Drag the slider, tap **`-` / `+`** for fine steps, or tap quick presets (`1.5x`, `3.0x`, `4.5x`, `6.0x`).
- **Track Pad & Side-by-Side Shuttle Wheel**:
  - **Track Pad**: A large pad (at least a third of the screen). Press and drag **up** to advance or **down** to go back, with **iOS-style momentum**: a slow flick eases gently to a stop, a fast flick coasts further before decelerating smoothly, and touching the pad again catches and stops it immediately. Motion is smoothed at 60fps on every Prompter Display.
  - **Sensitivity**: Tap **Fine**, **Normal**, or **Fast** to set how far each swipe moves the script. Each phone/iPad remembers its own setting.
  - **Side-by-Side Shuttle Wheel**: Located right next to the Track Pad for variable speed and direction. Center is **STOP**; slide up (`FWD ▲`) for forward speed and down (`▼ REV`) for reverse. Tap the **Hold / Spring** button below the wheel to choose whether it holds the speed you dial or springs back to **STOP** when you lift your finger.
  - **Full Screen mode**: Tap **Full Screen** to expand both the Track Pad and Shuttle Wheel to fill the entire screen—ideal for iPhones and heavy manual scrolling. A **PLAY/PAUSE** button, sensitivity toggle, and **✕** (exit) button stay at the top, with position % and elapsed/remaining times in the center.
- **Prompter Font − / +**: Make the text on every Prompter Display smaller or larger (28–220px) directly from the remote.
- **Jump to Cue**: Tap any cue chip (`INTRO`, `CAMERA 2`, etc.) to jump all displays directly to that section.
- **Rundown Navigation**: If opened from a Show Rundown, use **Prev Segment / Next Segment** at the bottom to advance the entire studio to the next script.

---

## 6. Keyboard, Foot Pedal, Presenter & Gamepad Controls

You can control playback from the Operator PC or Remote using a keyboard, Bluetooth presenter clicker, USB foot pedal, or Gamepad/Shuttle controller.

> **Note:** Keyboard shortcuts automatically pause while your cursor is inside the text editor so you can type freely. Click outside the text editor to resume keyboard playback shortcuts.

### Default Keyboard Shortcuts (Customizable)
Click the **Keyboard** icon in the Operator top bar to rebind any action to your preferred key, Bluetooth clicker button, or USB foot pedal:

| Action | Default Key |
|---|---|
| Play / Pause | `Space` |
| Speed Up / Slow Down | `Arrow Up` / `Arrow Down` |
| Toggle Reverse | `R` |
| Reset to Top | `Home` |
| Next Cue / Previous Cue | `Page Down` / `Page Up` |
| Start 3-2-1 Countdown | `C` |
| Nudge Forward / Backward | `Arrow Right` / `Arrow Left` |

### Gamepad / Shuttle Controller (Plug & Play)
Plug in any USB/Bluetooth gamepad and press a button to activate:
- **A / Cross**: Play / Pause
- **B / Circle**: Reverse Toggle
- **X / Square**: 3-2-1 Countdown
- **Y / Triangle**: Reset to Top
- **LB / RB**: Previous / Next Cue
- **D-Pad Up / Down**: Speed Up / Slow Down
- **Left Analog Stick (Up/Down)**: Smooth Jog Nudge

---

## 7. Moving to Another PC & Backing Up Scripts

- **100% Portable**: Copy the entire `Teleprompter` folder (including `runtime\`, `dist\`, `node_modules\`, and `data\`) to any 64-bit Windows PC and double-click **`start-teleprompter.bat`**. No Node.js installation or internet connection is required.
- **Backing Up Scripts**: All your saved scripts, rundowns, and settings live inside the **`data\`** folder as plain JSON files. Copy the `data\` folder to back up or transfer your script library.

---

## 8. Troubleshooting

| Issue | Fix |
|---|---|
| **iPad cannot load the QR code URL** | 1. Confirm the PC and iPad are on the **same Wi-Fi/LAN network** (not Guest Wi-Fi with client isolation).<br>2. Make sure Windows Firewall allowed `node.exe` on **Private networks**.<br>3. If the PC has multiple network adapters (e.g., Ethernet + VPN), check the other LAN IPs listed at the bottom of the QR Pairing popup or in the black server window. |
| **Server window says `EADDRINUSE` on port 3000** | Studio Teleprompter is already running in another window. Close the existing black server window first, or open `http://localhost:3000` directly. |
| **iPad screen goes to sleep** | In iPad **Settings → Display & Brightness → Auto-Lock**, set Auto-Lock to **Never** during shoots (Safari may restrict automatic Wake Lock on local `http://` LAN addresses). |
| **Forgot the Studio PIN** | Stop the server, open `data\settings.json` in Notepad, change `"pinEnabled": true` to `"pinEnabled": false`, save, and restart `start-teleprompter.bat`. |
