# Celular Inbox 📱

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Node.js](https://img.shields.io/badge/Node.js-18+-green.svg)](https://nodejs.org)
[![Platform](https://img.shields.io/badge/Platform-Windows%20%7C%20Android-lightgrey.svg)]()
[![GitHub Release](https://img.shields.io/github/v/release/pedrimhp777-oss/celular-inbox)](https://github.com/pedrimhp777-oss/celular-inbox/releases)

**Send files, photos, screenshots and text messages from your phone to your PC over local Wi-Fi.** No cloud, no accounts, no WhatsApp/Drive. Everything stays on your machine.

## ✨ Features

- 📤 **Upload files** from phone (photos, screenshots, PDFs, any file)
- 💬 **Send text messages** (notes, reminders, snippets)
- 📲 **PWA** — install as an app on your phone's home screen
- 📱 **Native Android app** (APK) — WebView wrapper with auto-update
- ⚡ **Real-time updates** via Server-Sent Events (SSE)
- 🔍 **Search** files by name
- 📄 **Pagination** — handles hundreds of files
- 🗜️ **Gzip compression** for text responses
- 🔒 **Optional PIN** authentication
- 🌐 **CORS** support for separate frontends
- 📁 **50 MB** max per file, 300 MB total
- 🖥️ **Auto-update** — app checks for new versions automatically

## 📸 Screenshots

> _Screenshots coming soon_

## 🚀 Quick Start

### Prerequisites
- **Node.js 18+** ([download](https://nodejs.org))
- PC and phone on the **same Wi-Fi network**

### Install & Run

```bash
# Clone the repository
git clone https://github.com/pedrimhp777-oss/celular-inbox.git
cd celular-inbox

# Start the server
node server.js
# or double-click iniciar.bat
```

The server will print your local IP:
```
no celular: http://192.168.x.x:8099
pasta: C:\Users\...\celular-inbox\arquivos
```

### Access from your phone

1. Open your phone's browser.
2. Go to `http://<your-pc-ip>:8099` (e.g., `http://192.168.3.12:8099`).
3. Upload files, send messages, view previews.

### Install as app (PWA)

1. Open the URL in Chrome/Safari on your phone.
2. Tap **"Add to Home Screen"** or **"Install app"**.
3. The "Inbox" icon appears on your home screen — opens in full-screen, no browser bar.

### Install native Android app (APK)

1. On your phone, open `http://<your-pc-ip>:8099/android`
2. Download the APK (16 KB).
3. Tap to install (allow "Unknown sources" if prompted).
4. Open "Celular Inbox" from your home screen.

## 📋 Usage

### From phone → PC
- **Files:** Tap "Escolher arquivos" or "Tirar foto agora", or drag & drop.
- **Messages:** Type in the text box and tap "Enviar recado" (or Ctrl+Enter).
- **Paste:** Paste screenshots directly (Ctrl+V on PC).

### From PC → Phone
- Files appear in `celular-inbox/arquivos/` with timestamp prefix.
- Messages are in `celular-inbox/mensagens.log` (one JSON per line).
- Open `http://localhost:8099` on the PC to view/manage.

### Agents / AI integration

This project includes an `AGENTS.md` block that AI agents (like OpenCode) can read to know where files are:

```
Arquivos: C:\Users\pedro\celular-inbox\arquivos
Recados: C:\Users\pedro\celular-inbox\mensagens.log
Servidor: http://192.168.3.12:8099
```

When you say "look at what I sent from my phone", the agent reads the latest file automatically.

## 🔧 Configuration

### PIN (optional)
Create `config.json` in the project folder:
```json
{ "pin": "1234" }
```
The phone must send `x-pin: 1234` header with requests. Without the file, PIN is disabled.

### Environment variables
| Variable | Default | Description |
|---|---|---|
| `PORT` | 8099 | Server port |

## 📡 API Reference

| Endpoint | Method | Description |
|---|---|---|
| `/` | GET | Web interface (PWA) |
| `/manifest.json` | GET | PWA manifest |
| `/sw.js` | GET | Service Worker |
| `/api/recent` | GET | List files (`?search=`, `?page=`, `?per_page=`) |
| `/api/messages` | GET | List messages (last 40) |
| `/api/messages` | POST | Send a message `{"text":"..."}` |
| `/api/messages?id=X` | DELETE | Delete a message |
| `/api/events` | GET (SSE) | Real-time updates |
| `/api/version` | GET | Server version |
| `/file/<name>` | GET | Download a file (gzip for text) |
| `/upload` | POST | Upload file (header `x-filename`) |
| `/api/file?name=X` | DELETE | Delete a file |
| `/api/clear` | POST | Delete all files |
| `/android` | GET | Download APK |

## 🏗️ Building the Android APK

Requires: Node.js, JDK 8+, Android SDK build-tools (aapt2, d8, zipalign, apksigner).

```bash
# Download SDK build-tools first (if not already)
# Then build:
node tools/build-apk.mjs

# APK output:
#   android/celularinbox.apk
#   dist/CelularInbox-1.0.0.apk
```

The APK is a WebView wrapper (~17 KB) that opens the celular-inbox web interface in full-screen.

## 📁 Project Structure

```
celular-inbox/
├── .gitignore
├── LEIA-ME.md          # Documentation (Portuguese)
├── README.md           # This file
├── server.js           # Node.js server (port 8099)
├── index.html          # Web interface (PWA-ready)
├── iniciar.bat         # Start server
├── parar.bat           # Stop server
├── config.json         # (optional) PIN config
├── package.json
├── app-android/        # Android app source (Java)
│   ├── AndroidManifest.xml
│   ├── java/com/celularinbox/MainActivity.java
│   └── res/            # Icons, strings
├── tools/
│   └── build-apk.mjs   # APK build script
├── android/            # Compiled APK (served at /android)
├── dist/               # APK for distribution
└── arquivos/           # Uploaded files (gitignored)
```

## 🔒 Security

- **No cloud** — files stay on your machine.
- **Local network only** — server binds to `0.0.0.0:8099`, accessible only on your Wi-Fi.
- **No accounts** — no login required by default.
- **Optional PIN** — add `config.json` with a PIN for basic access control.
- **No telemetry** — nothing is sent to external servers.

## 📋 Requirements

- **Windows 10/11** (server runs on Windows; Node.js is cross-platform but tested on Windows)
- **Node.js 18+**
- **Android 5.0+** (for the native app)
- Same Wi-Fi network for phone and PC

## 🤝 Contributing

Contributions are welcome! Feel free to:
- Open issues for bugs or feature requests
- Submit pull requests
- Share feedback

## 📄 License

MIT License — see [LICENSE](LICENSE) for details.

---

Made with ❤️ by [pedrimhp777-oss](https://github.com/pedrimhp777-oss)
