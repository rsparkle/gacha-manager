# GachaManager
![Latest release](https://img.shields.io/github/v/release/rsparkle/gacha-manager)

An all-in-one app for your gacha routine. Track dailies and resets across games and accounts, follow upcoming characters, patches and livestreams, and keep track of your pull history.

**[Try it in your browser →](https://rsparkle.github.io/gacha-manager/)**

**Built with:** Electron + Vue 3 + Vite

**Platform:** Windows desktop app, plus a web version for PC and mobile

---
## Download
Grab the latest installer from [Releases](https://github.com/rsparkle/gacha-manager/releases/latest).

Windows SmartScreen may warn about an unrecognized app since the installer isn't code-signed. Click **More info → Run anyway**.

### Verify the Download
Starting with 2.1.1, installers are built by [GitHub Actions](.github/workflows/release.yml) from the source in this repo. To check that an installer came from there, run this with the [GitHub CLI](https://cli.github.com):

```bash
gh attestation verify "Gacha.Manager.Setup.2.1.1.exe" --repo rsparkle/gacha-manager
```

## Web Version
The web version has every feature except Game Detection, which is desktop-only. Use **Settings → Accounts backup** to move account data between browsers or devices, or to and from the desktop app. It can also be installed as an app, which iPhone and iPad need for push notifications.

## Currently Supported Games
- Genshin Impact
- Honkai: Star Rail
- Zenless Zone Zero
- Neverness To Everness
- Infinity Nikki
- Silver Palace

## Features

### Setup
<img width="900" alt="Setup screen with game and server selection" src="https://github.com/user-attachments/assets/ba06aed2-5dd9-45fc-9352-e04366fc8323" />

- **Multi-Server Support:** Every server of every game is supported. This means that reset times will accurately match the account's region.

### Tasks
<img width="1280" height="763" alt="Task list with dailies, weeklies and reset countdowns" src="https://github.com/user-attachments/assets/fd718b11-cdcf-4a09-8c3f-969fbd4ad02d" />

- **Per-Game Task Tracking:** Track dailies, weeklies, events and more for each game.
- **Multi-Account Support:** You can add as many accounts as you want, each with their own server, UID and label.
- **Server-Aware Reset Timers:** Each task counts down to its real reset on the account's server, including games whose resets shift with daylight saving time, like NTE.
- **Notifications:** Optional Windows or browser alerts when unfinished tasks are about to reset or monthly subscriptions about to run out. The web version can also send push notifications while the site is closed.
- **Game Detection** *(desktop only)*: Optionally completes your dailies automatically while the game is running.

### Schedule
<img width="1280" height="761" alt="Calendar showing patch releases, banners and livestreams" src="https://github.com/user-attachments/assets/921f16b0-d34f-4d9b-b258-3ceb524c05da" />

- **Patch Calendar:** Releases, drip marketing, character trailers and livestreams with countdowns. A server-selection is included for non-global events, like some 2nd phase events.

### Pulls
<img width="1279" height="761" alt="Pull tracker with badges, statistics, pull planner and history" src="https://github.com/user-attachments/assets/43bb1a60-4ea9-4607-9849-75d01804feba" />

- **Pull History:** Track your wish/warp/signal history for Genshin Impact, Honkai: Star Rail, Zenless Zone Zero, Neverness To Everness and Silver Palace, per account.
- **Easy Import:** Import straight from the game *(desktop only, certain games)*, by copying the records page *(Silver Palace)*, or from a file exported by major pull websites.
- **Stats and Charts:** Pity per banner, pulls per patch, pity trail, pity histogram and a luck line.
- **Pull Planner:** Enter your currency and tickets to see your odds, starting from your current pity.
- **Compare and Share:** Compare two accounts side by side, earn badges and export a share card.

### Character Themes
<img width="900" alt="Theme picker with character themes from each game" src="https://github.com/user-attachments/assets/b6258195-689b-44a0-b81e-24c93fb25d1d" />

- Character themes from across the supported games, with more on the way.

## Building from source
```bash
# Clone the repo
git clone https://github.com/rsparkle/gacha-manager.git
cd gacha-manager

# Install dependencies
npm install

# Run or build the desktop app
npm start
npm run make

# Run the desktop app with a fresh temporary profile (your accounts and settings aren't touched)
npm run start:clean

# Run the desktop app with game data and images from a local gacha-manager-assets clone
# (defaults to ../gacha-manager-assets, or set GAME_DATA_DIR, or pass --local-data=<path>)
npm run start:local
npm run start:local -- --local-data=D:/path/to/gacha-manager-assets

# Both together
npm run start:clean -- --local-data

# Run or build the web version
npm run web:dev
npm run web:build
```

## Privacy
Once a day, the desktop app and the web version send an anonymous count with only the app version and the platform (desktop, web or mobile). There's no ID, account data or anything else that could identify you. It's just how I know if people are using it.

If you turn on push notifications in the web version, a small server gets your browser's notification address and the times of your reminders, nothing else. Your accounts, games and tasks stay on your device.

Everything else stays on your device. Reports are only sent when you submit one.

## Credits
Big thanks to [Enka.Network](https://github.com/EnkaNetwork/API-docs), [StarRailRes](https://github.com/Mar-7th/StarRailRes), [nanoka](https://nanoka.cc) and [NTE_Assets](https://github.com/Waifus-Grace/NTE_Assets) for the item data and icons.

## Disclaimer
GachaManager is an unofficial fan project and is not affiliated with or endorsed by any of the developers or publishers of the games it supports.

All game assets, characters and imagery are the property of their respective owners. This project is non-commercial and intended for personal use.
