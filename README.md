# MySpace OS

A 100% local-first, offline-ready personal workspace built with React, Vite, Tailwind CSS, Lucide icons, and the Web Crypto API.

## Features
- **Customizable Overview Dashboard**: Time-of-day greeting, Quick Brain Dump bar, 7-day Upcoming Reminders strip, summary stats, pinned notes, priority tasks, and today's habit check-in (all toggleable in Settings).
- **Work & Memory Hub**: Custom emoji folders, tags, clickable URLs, inline mini-checklists, due reminders, pinning, and one-click copy.
- **Tasks, 7-Day Habits & Focus Timer**: Priority tasks (`High`/`Medium`/`Low`), 7-day habit grid with live streaks, and a Pomodoro timer (25m / 5m / 15m) with Web Audio API chime.
- **AES-256-GCM Private Vault**: Client-side encryption using PBKDF2 (100,000 iterations, SHA-256) + AES-GCM, masked secrets, password generator, 5-minute inactivity auto-lock, Master Password change, and Wipe & Reset.
- **Customize & Smart Backup**: Light/Dark mode, 6 accent color swatches, `.json` export (keeping vault encrypted), Merge/Replace restore, and 7-day backup reminder banner.
- **Command Palette (`Ctrl+K` / `Cmd+K`)**: Instant search and quick actions across the workspace.

## Development

```bash
npm install
npm run dev
npm test
npm run build
```
