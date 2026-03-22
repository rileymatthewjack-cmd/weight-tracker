# Weight Tracker

A PWA weight loss tracker with calorie logging, exercise tracking, smart projections, and motivational dashboard.

## Features

- **Daily logging** — weight, calories, and multiple exercises per day
- **Exercise calorie estimation** — MET-based calculations for 13 exercise types at 3 intensity levels
- **Weight projection graph** — 90-day projection based on rolling 7-day calorie average vs TDEE
- **Dashboard** — current weight, progress bar, calorie deficit/surplus, ETA to target, streak counter
- **TDEE calculation** — Mifflin-St Jeor BMR × activity multiplier
- **Motivational quotes** — adapts to your progress
- **PWA** — installs as a phone app, works offline, full-screen
- **All data stored locally** — nothing leaves your phone

## Quick Start

```bash
npm install
npm run dev
```

Opens at `http://localhost:5173`.

## Deploy to Vercel

```bash
git init
git add .
git commit -m "Initial commit"
```

Create a repo on github.com, then:

```bash
git remote add origin https://github.com/YOUR-USERNAME/weight-tracker.git
git branch -M main
git push -u origin main
```

Then go to vercel.com → Add New Project → Import → Deploy.

## Install as Phone App

Once deployed:

1. Open the URL in **Chrome** on your Android phone
2. Tap the **three dots** menu (top right)
3. Tap **"Add to Home Screen"** (or "Install app")
4. It appears as an app icon — launches full-screen like a native app

On iPhone: Open in Safari → Share → "Add to Home Screen".

## Tech Stack

- React 18, Vite 6, Recharts
- vite-plugin-pwa for service worker + manifest
- localStorage for persistence
- Mifflin-St Jeor equation for BMR
- MET values for exercise calorie estimation

## Licence

MIT
