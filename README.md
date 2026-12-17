<div align="center">

# Shappire Stickers

**An offline-first Android app to create, edit, and manage WhatsApp sticker packs.**

Built with React, TypeScript, Capacitor, and native Android integration — no account, no backend, and no internet connection required.

![Platform](https://img.shields.io/badge/Platform-Android-3DDC84?style=flat-square&logo=android&logoColor=white)
![React](https://img.shields.io/badge/React-TypeScript-61DAFB?style=flat-square&logo=react&logoColor=111)
![Capacitor](https://img.shields.io/badge/Capacitor-Native%20Plugin-119EFF?style=flat-square&logo=capacitor&logoColor=white)
![Offline-First](https://img.shields.io/badge/Architecture-Offline--First-111111?style=flat-square)
![License](https://img.shields.io/badge/License-MIT-blue?style=flat-square)

</div>

---

## Overview

**Shappire Stickers** is a privacy-focused mobile studio designed for crafting WhatsApp stickers entirely on your device. Every step of the workflow — from editing images and removing backgrounds to exporting packs and adding them directly to WhatsApp — runs locally with zero external dependencies.

## Features

- **512×512 Sticker Studio** — Layer-based editing with custom text, freehand drawing, precision cropping, and on-device background removal.
- **Local Pack & Project Management** — Organize, edit, and reuse sticker projects and packs saved directly on your device.
- **WhatsApp-Compliant Export** — Automatically formats stickers and tray assets to meet WhatsApp's strict size and specification requirements.
- **Native WhatsApp Integration** — Publish sticker packs straight to WhatsApp via a custom native Android Capacitor plugin.
- **100% Offline Core Workflow** — Works without accounts, cloud servers, or an internet connection.

## Tech Stack

| Layer | Technology |
|-------|------------|
| **UI & State** | React, TypeScript |
| **Native Bridge** | Capacitor (Android) |
| **WhatsApp Integration** | Custom native Android plugin |
| **Storage** | Local on-device internal storage |

## Prerequisites

Make sure the following tools are installed before running or building the project:

- **Node.js** `20+`
- **npm** `10+`
- **Android SDK** *(required for syncing and building the Android APK)*

## Getting Started

Clone the repository, install dependencies, and start the development server:

```bash
npm install
npm run app:dev
```

## Building for Android

To compile the web bundle, sync Capacitor assets, and generate a debug APK:

```bash
npm run build
npm run cap:sync
npm run android:debug
```

Once the build completes, the debug APK is generated at:

```text
apps/app/android/app/build/outputs/apk/debug/app-debug.apk
```

## Project Structure

```text
.
├── apps/
│   └── app/          # React + TypeScript + Capacitor application (single monorepo package)
└── LICENSE
```

## Privacy & Offline Guarantee

Shappire Stickers is built with a strict **local-first** model:

- All images, projects, and sticker packs remain exclusively in the app's internal device storage.
- No user accounts or authentication required.
- No cloud synchronization or remote storage.
- No external API calls on startup.

## License

This project is licensed under the **MIT License** — see the [LICENSE](./LICENSE) file for details.
