# MeetControl

Local Wi-Fi meeting controller: a tiny Node.js server on your Windows laptop sends Google Meet hotkeys (`Ctrl+D` / `Ctrl+E`) while your phone shows two large buttons for mute and camera.

## Requirements

- **Node.js** v18 or newer
- **Windows** laptop (PowerShell + .NET `System.Windows.Forms` for keystrokes)
- **Google Meet** open in **Chrome** on the laptop
- Phone and laptop on the **same Wi-Fi**

## Setup

No npm install. From this folder:

```bash
node server.js
```

The console prints a **Network** URL like `http://192.168.x.x:8080`.

## Usage

1. Join a Meet call in Chrome on the laptop.
2. Keep the **Meet tab focused** (active window) so shortcuts go to Meet.
3. On your phone, open the printed **Network** URL in the browser.
4. Use **Unmuted / Muted** and **Cam On / Cam Off** — state is best-effort and syncs with each tap from the phone (manual changes on the laptop are not detected).

## Hotkeys (Google Meet on Windows)

| Action        | Shortcut   |
|---------------|------------|
| Toggle mute   | `Ctrl + D` |
| Toggle camera | `Ctrl + E` |

## Troubleshooting

### Keystroke not working

- The **Google Meet Chrome tab** must be the **focused** window on the laptop. The server does not focus Chrome; `SendKeys` goes to whatever is in the foreground.
- Try toggling mute/camera once from the laptop to confirm shortcuts work in your Meet session.

### Phone cannot open the URL

- Confirm the phone and laptop use the **same Wi-Fi** (guest networks often block device-to-device traffic).
- **Windows Firewall** may block inbound TCP on port 8080. Allow Node.js for private networks, or add a rule, for example:

```bat
netsh advfirewall firewall add rule name="MeetControl" dir=in action=allow protocol=TCP localport=8080
```

Run Command Prompt **as Administrator** if the rule is rejected.

### Wrong mute/camera state on the phone

- Server state toggles on each successful command only. If you change mic/camera from the laptop or another device, the phone UI can drift until the next tap.

## Project layout

```
meetcontrol/
├── server.js
├── public/
│   └── index.html
└── README.md
```
