# Changelog

## [2.1.6] - 2026-12-31
### Changed
- Event labels in the Schedule are slightly narrower, and livestreams show as "Stream" on days where the full word would take an extra line
### Fixed
- Schedule pictures no longer look pixelated in small calendar cells

## [2.1.5] - 2026-12-30
### Changed
- Improved the mask on today's cell in Sparkle's Schedule

## [2.1.4] - 2026-12-24
### Added
- Recent Codes shows a dot next to each new code until the window is closed
### Changed
- Improved the Schedule's UI: events show the game's icon, release pictures show less text and open their details on hover or click, and birthday faces no longer cover events
- Livestreams with an unconfirmed date can show as estimated in the Schedule
### Fixed
- Honkai: Star Rail drip marketing in the Schedule shows the correct version

## [2.1.3] - 2026-12-23
### Changed
- Lost 50:50s in the Sparkle theme show as a mask outline instead of a dimmed mask, so they are easier to tell apart from wins

## [2.1.2] - 2026-12-23
### Fixed
- Pulls without a name can no longer show as blank S-rank characters

## [2.1.1] - 2026-12-22
### Added
- Silver Palace pull tracking: pulls are imported by copying the Revelation Records pages in game (Ctrl+A once per banner, then Ctrl+C on each page). The web version also needs each page pasted in the import dialog with Ctrl+V
- In the desktop app, a small window on top of the game guides that import
- Silver Palace planner and luck stats use the official soft pity, which counts from the last limited 5★; the limited character curve is marked as estimated
- Installers are built by GitHub Actions and can be verified against the source with `gh attestation verify`
### Changed
- The luck chart on a game's Pulls page shows from the first scored 5★ instead of the second

## [2.1.0] - 2026-12-15
### Added
- Silver Palace support
- Character birthdays
- Schedule events can now show a note, such as a reason why a date might be incorrect
- Task resets can now follow one-off changes for specific dates, such as a reset that is moved, extended or skipped
- Games can be reordered by dragging them in the game list (press and hold on touch screens)
- Event tasks for games without known event times use an estimated day, shown as "~3d" in their countdown
- The luck chart in the Pulls overview can now show the selected account or all accounts combined
- The pity trail shows soft and hard pity on its side
- The luck chart shows a sticker for being ahead of or behind average luck
- Pulls pages with nothing to show have a theme sticker above the "No pulls" message, and the Overview says when no game has pulls imported yet
- The game list in Tasks and Pulls can collapse to icons from a button on its right edge, and collapses on its own in narrower windows
### Changed
- A game added in Tasks or Pulls shows on the Schedule right away, even after choosing which games the Schedule shows
- The Compare pulls chart shows one bar per period with how many more pulls each side made, instead of two bars side by side
- In Compare, the second side is drawn with outlined bars and a dashed line so the two are easier to tell apart
- Banner tabs and badges fade at the edges when there's more to scroll, and the mouse wheel scrolls them sideways
- On the mobile layout, Pulls charts show fewer labels, bar counts only show on the hovered bar, badges are a single scrolling row, and the overview table shows game icons instead of names
- Importing pulls from the game shows a checklist of every banner with how many new pulls each one found
- The 50:50 record on the Pulls page and the share card uses each theme's motif
- Numbers on the Pulls page are white instead of the theme color, except the pity on the selected banner tab
- The Miyabi theme has navy backgrounds, a brighter blue and lighter chart bars
- Better layout on small screens and touch devices: taps no longer leave buttons highlighted, the mobile game list has larger icons, and Tasks keeps two columns in narrower windows
- Schedule on mobile: the layout also applies to short windows, the month has previous/next arrows, and each event in the day list shows its note and a report button instead of opening a popup
- Schedule event popups shrink their picture to fit the available space, and a "+x" opened by tapping stays open until it's tapped again
### Fixed
- Buttons at the top of Tasks no longer get cut off in narrower windows during maintenance

## [2.0.4] - 2026-12-12
### Added
- Games with every task done on all accounts show a green check in the Tasks game list
### Changed
- Confirm buttons for deleting and other destructive actions are now easier to see
- Monthly sub days edited in Settings save right away, without clicking Apply changes
- Redemption codes are marked as seen per game when its tab is opened, games with new codes show a dot on their tab, and the codes window opens on a game with new codes first
- Game data updates are picked up when the app is opened or focused (at most every 15 minutes), instead of only every 6 hours
- The app now opens on the last page used (Tasks, Pulls or Schedule)
- Turning push notifications on or off shows a spinner while it works

## [2.0.3] - 2026-12-07
### Fixed
- The pull planner no longer shows 100% before a goal is actually guaranteed

## [2.0.2] - 2026-12-07
### Changed
- When a phase has more than one new character, the schedule shows a separate trailer for each, one day apart, instead of one shared trailer
- The pity trail opens zoomed in on your last 80 5★s (20 on the mobile layout)
### Fixed
- Dragging the pity trail or luck line no longer lags with long histories

## [2.0.1] - 2026-12-07
### Added
- Push notifications, even with the site closed (web-only). 
- The web version can be installed as an app. iPhone and iPad need it for push notifications
### Changed
- Improved account settings UI 
### Fixed
- On touch screens, toggles in settings, schedule filters and task checks no longer stay highlighted after a tap

## [2.0.0] - 2026-12-06
### Added
- Pulls page
- Recent Codes shows a dot when there are new codes
- Recent Codes is now server-aware: codes that only work on some servers show which ones, and are greyed out if no existing account is on them
- Choose which games show up in the schedule from Settings
- Choose whether the schedule shows past livestreams from Settings
- After deleting every account, Tasks shows the games to pick from instead of an empty page
### Changed
- The schedule header only lists the chosen games.
- Recent Codes lists the tracked games first
- Leaving a UID, label or custom game name field empty now cancels the edit instead of showing an error
### Fixed
- Clearing the monthly sub field no longer sets it to 0 days
- Schedule events no longer get cut in half in short windows. Days with too many show a "+N" that lists the rest on hover
- Schedule event names that don't fit end in "…" instead of being cut off
- Game and character images already downloaded now update when they're replaced with a new version (desktop-only)
- Schedule days with pictures now show the hover and today outlines
- Recent Codes no longer moves up and down when switching games
- Account settings no longer lists games you have no accounts for

## [1.3.6] - 2026-11-14
### Fixed
- Two accounts of the same game can no longer share a UID when you edit it
- The schedule no longer shows trailers and drip marketing from past versions

## [1.3.5] - 2026-11-04
### Fixed
- "Starts in" no longer stretches wider than the other countdowns in the task list

## [1.3.4] - 2026-11-03
### Added
- Schedule on mobile layout: arrows next to the month let you change month with a mouse, in a narrow browser window. Touch screens still swipe
### Fixed
- The Nikki theme's paw on today's date no longer gets too big for the day in the mobile layout or in short windows

## [1.3.3] - 2026-11-03
### Fixed
- In narrower windows, the account buttons (report, notifications, automatic dailies and others) no longer get cut off when a game has maintenance. 

## [1.3.2] - 2026-11-03
### Added
- Added an anonymous daily usage count so I know how many people use the app. It only sends the app version and whether the user is on desktop, web or mobile.
- Events and endgame modes that haven't opened yet now show "Starts in", like custom Endgame tasks already did

## [1.3.1] - 2026-11-03
### Fixed
- Start Automatically in Settings now turns launching at startup on and off.
- Editing a custom task with a deadline no longer resets its progress bar or moves its deadline by a few seconds
- Deadline notifications now also cover custom Endgame tasks that haven't started yet
- Game data and images can no longer get stuck loading on a slow connection, which stopped game data from refreshing until a restart

## [1.3.0] - 2026-11-03
### Added
- Mobile support for the web version
- Tasks on mobile: the game list turns into icons and the header scrolls away with your tasks
- Schedule on mobile: swipe to change month, tap a day to see its events, server and game filters are behind the button at the bottom
- Popups stay above the keyboard
### Changed
- The Add Game picker now closes when you click outside it
### Fixed
- The Others filter no longer shows up empty in narrow windows
- Picking a category for a Daily task no longer shows a second scrollbar

## [1.2.8] - 2026-11-02
### Added
- The schedule now shows the release after the next patch, unless the game has an unpredictable schedule
### Changed
- On days with several releases, horizontal artwork is replaced by a tile in the game's color with its icon. Hovering the event shows the full image
### Fixed
- Releases whose character art is missing now use the horizontal layout for the fallback image, in the calendar and in the event details
- Characters that share a name across games, like collab characters, now show the right game's art

## [1.2.7] - 2026-11-01
- UI improvements across the app, including a cleaner Settings window
- Report button is now a flag icon next to the notification bell

## [1.2.6] - 2026-10-31
### Added
- Custom tasks can now reset on their own: pick Daily, Weekly, Monthly or Endgame as the category and set when it resets. Any other category still ends at its deadline
- Custom Daily tasks reset every day at a set time, Custom Weekly ones from a first reset every 1 to 52 weeks, and Custom Monthly ones on chosen days at a set time. Days past the end of a short month reset on its last day
- Custom Endgame tasks take a start and an end and keep cycling with the same length. Before the first start they show "Starts in"
- Edit custom tasks: hover one and click the gear next to the delete button to change its name, category or timing.
- If your accounts were saved by a newer version, you can now start fresh instead of only updating. Your current data is kept as a backup you can import later
### Changed
- The category field now always lists every category, including Daily, Weekly, Monthly and Endgame, no matter what's typed
- Categories ignore case and extra spaces, so typing "event" adds the task to Event
- Adding a task now previews when it ends or next resets
- Account backups use a new format. Older files are upgraded automatically and kept as a backup
### Fixed
- The schedule's month arrows no longer move when the month changes

## [1.2.5] - 2026-10-31
### Added
- Custom games: add your own game from "+ Add Game" and track it like any other, with accounts, UIDs and labels. Click its name to rename it
- Custom tasks: add your own tasks to any game, including the built-in ones, with a name, a category and a deadline in days, hours and minutes. Hover a custom task to delete it
- Custom tasks count down, can be marked done and trigger deadline notifications like the built-in ones. Once their deadline passes they show as Ended
### Changed
- Editing a UID, account name or monthly sub now works the same everywhere
- Switching games or accounts now starts at the top of the task list
- Account backups now include custom games and tasks.
- Switched app font to Nunito
### Fixed
- Long task lists no longer show two scrollbars. The footer now sits at the end of the task list
- Pressing Tab while renaming an account now moves on to the next account

## [1.2.4] - 2026-10-30
### Added
- Monthly Sub notifications
- Redemption codes panel listing active codes, with buttons to copy each code or redeem it on the website
- Report a problem with a code, task or schedule event: use the flag on codes and pinned events, or the Report button in Tasks. Clicking an event in the schedule now pins its details
### Changed
- Settings now has separate Tasks and Monthly Sub toggles for each account. Existing notification choices carry over to the Tasks toggle
- Account settings are now also shown in the web version, with automatic dailies marked as Windows-only

## [1.2.3] - 2026-10-29
### Added
- Added a Launch at Startup setting
- Maintenance countdown for upcoming and ongoing maintenance

## [1.2.2] - 2026-10-29
### Added
- Schedule now shows events for games the app doesn't track yet, such as launch livestreams and release dates, under a new Others filter
- Deadline notifications on desktop now have a snooze dropdown to be reminded again later
- Turning on automatic dailies from Tasks now asks for confirmation and explains what game detection does
### Changed
- A UID whose server can't be detected is now saved anyway
- Servers can now have more than one UID prefix, so Genshin's recent 10-digit UIDs pick the right server automatically
- Patch trailers without their own art now use the current patch's art before falling back to the default image
### Fixed
- Unstarring the favorite game no longer switches Tasks to a different game
- The schedule now follows the date while the app stays open

## [1.2.1] - 2026-10-29
### Added
- The schedule now goes back through every stored patch, so past months show every single stored event
- Favorite game: star a game in Tasks to have it open first
- Automatic dailies can now also be quickly toggled per account in Tasks, next to the notifications bell
### Changed
- The current patch is now worked out from today's date, so the schedule, versions and tasks move to the new patch on their own when it starts
- Tasks tied to patch dates (patchStart / patchEnd) now repeat every patch, and events with a fixed start date use the end of the patch they started in
- Schedule pictures only load for the month on screen
- Past patch events no longer fall back to the current patch's artwork
- Game data now holds a list of patches instead of previous / current / next
- Uninstalling the app now also removes the cached img assets
- UIDs can now have more than one valid length, and server detection supports longer prefixes
### Fixed
- ZZZ UIDs are now accepted and pick the right server automatically

## [1.2.0] - 2026-10-26
### Added
- Web version: the schedule and task tracking now also run in the browser, with accounts saved in the browser
- Accounts backup in Settings: export your accounts to a file and import them on another PC or in the web version
- Drip marketing dates can now be marked as confirmed per game
- UI decorations for Nikki's theme
### Changed
- Game data can now give a server a time zone instead of a fixed UTC offset
- Removed pulse animation for Furina's theme
- The schedule now shows up to two months ahead, instead of only next month
- Special phases can now be marked as confirmed or estimated per patch
### Fixed
- Resets for servers that follow daylight saving time now move with the clock change instead of being an hour off (affects NTE America/EU)
- The Sparkle theme's wave pattern now shows in the installed app
- Monthly Sub Tracking now shows the default option as selected before it's ever changed
- Schedule pictures are no longer pixelated, since the calendar now loads smaller copies made for its size

## [1.1.9] - 2026-10-22
### Added
- Special phases: extra banner phases within a patch (collabs or 3rd phases), each with its own date and characters
- Drip marketing time is now set per game
- Drip marketing can be set to a single day per game
### Changed
- Livestream dates can now be overridden per patch
- Overridden livestreams show as confirmed, and an override on the next patch shows its livestream before the patch duration is confirmed
- Patch trailers only show for patches without a livestream
- Drip marketing dates can now be anchored to the 2nd phase
- Rumored characters (marked with `?`) get a landscape trailer with the patch wallpaper

## [1.1.8] - 2026-10-21
### Added
- Previous patch data is now stored instead of being immediately wiped
- Finishing Setup now shows the loading animation instead of the screen appearing frozen

## [1.1.7] - 2026-10-20
### Added
- Nikki theme
- Versions that are no longer supported now show a message asking to update, with a button to download the latest version
- The Tasks and Setup screens now show a game's new version number and art as soon as its patch goes live, without waiting for the game data to be updated

## [1.1.6] - 2026-10-20
### Added
- The app now keeps a log file to help diagnose problems when reporting a bug
### Changed
- The accounts file now records its format version, so future updates can convert it safely
- If the accounts file was saved by a newer version of the app, a dialog now offers to download the latest version instead of treating the file as damaged
### Fixed
- Schedule images that failed to load, for example when starting offline, now load once the connection is back instead of staying blank until views are switched

## [1.1.5] - 2026-10-20
### Fixed
- Game data refreshes every 6 hours while the app is running again; since 1.1.4 it only refreshed at launch and when the PC woke from sleep
### Changed
- Updated dependencies, including security fixes for the auto-updater

## [1.1.4] - 2026-10-19
### Added
- Lacrimosa theme
- "Hardware Acceleration" setting for smoother animations at the cost of more memory; after changing it, the app offers to restart right away so it takes effect
### Changed
- The app now uses much less memory while running in the background, since hardware acceleration is off by default
- Themes are now picked from a dropdown in the top bar
- The schedule now remembers which games were toggled on or off, instead of resetting to the games with accounts created
- The app is about 5 MB smaller: theme backgrounds are compressed and unused files are no longer included
- Leftover files from interrupted image downloads are now cleaned up with the image cache
- Settings and confirmation dialogs open faster
### Fixed
- Opening the app from the tray, a notification or a second launch now restores the window when it was minimized
- A problem with one game's data could leave the whole schedule empty; now only that game's events are skipped
- If saving settings failed, the Settings window closed and showed the changes as applied anyway; it now stays open so it can be tried again

## [1.1.3] - 2026-10-18
### Added
- Miyabi theme
- "Background" button in the top bar that closes the window to save memory while the app keeps running
- Clicking a deadline notification now opens the app
- An in-app pill now tells when a new version is available, with a short summary of what changed and buttons to update or dismiss it
- When an update finishes downloading, a "Restart" button installs it right away; otherwise it installs the next time the app is closed
### Changed
- Character themes now have their own small character-inspired decorations
- The window's title bar now matches the selected theme
- The app now always checks for updates. The "Automatic Updates" setting only decides whether they download and install on their own
- The app also checks for updates every 6 hours while it's open, not only at launch
- Minimizing the window now works normally instead of sending the app to the tray

## [1.1.2] - 2026-10-14
### Changed
- Schedule events for the next patch now show that patch's art when it's available, falling back to the default art
- Old cached images are now cleaned up in the background, which will make the app start faster
### Fixed
- Task completion percentage counted inactive tasks as done, so progress could look higher than it was and show the "all done" sticker too early
- Images that failed to download (for example when starting offline) stayed broken until the app was restarted; they now load once the connection is back
- The "Game data update skipped" notification repeated every few hours while the online data stayed invalid; it now shows once per update
- Deadline notification checks could run constantly in the background in rare cases

## [1.1.1] - 2026-10-14
### Added
- Furina theme
- Themed loading sticker on the setup screen
- Game data now refreshes in the background every 6 hours and when the PC wakes from sleep, and updates apply without restarting the app
### Changed
- The app now opens instantly using the last downloaded game data instead of waiting for the network
- The schedule now appears instantly; images fill in as they load instead of showing a loading screen
- Countdowns under an hour now show as "5m" instead of "00:05"
- New accounts start on the same server as the account you're viewing, or the game's first server
- Turning on automatic updates in Settings now takes effect right away instead of after a restart
- Web links now open in your default browser, and the app window can no longer navigate to outside pages
### Fixed
- Installer and app now use a proper multi-size icon
- Tasks without an end date showed "00:00" and a broken progress bar; they now show "Ongoing"
- A single broken task in the game data could blank the whole Tasks view and stop notifications; now only that task is disabled
- Game data with invalid task dates or missing maintenance times is now rejected before it is saved
- Switching monthly sub tracking from "daily task" to "calendar" could subtract days retroactively
- Deleting an account now also removes it from notification and automatic daily settings
- Release tooltips for patches with two characters now use the portrait layout
- Deadline notifications could fail with settings saved by older versions
- Images still in use are no longer deleted by the cache cleanup

## [1.1.0] - 2026-10-13
### Added
- Calendar navigation now includes the previous month
- Game event tasks are now supported
- A notification now appears when a game data update is invalid and the last working version is used instead
- Clear error message shows when game data cannot be loaded on launch, instead of the app closing silently
### Changed
- Game data is now validated before it is saved, so a faulty update can no longer replace the last working version
- Schedule images now load in parallel, and images that don't exist are no longer requested again on every refresh
- Seasonal task dates and server time zones in game data are now checked on launch
- Removed the unused Linux and macOS packages
### Fixed
- A faulty game data update could make the app close on launch with no message
- Opening a second copy of the app now exits immediately instead of briefly opening a window
- Editing an account could clear its server or UID in some cases
- A task update that failed halfway could still be saved later with the next change
- accounts.json is now written safely; a crash or power loss while saving can no longer corrupt it
- Automatic dailies now detect the game by its exact process name
- The app's internal file protocols can no longer read files outside the app's own folders
- Tooltip portrait event detection should work properly now

## [1.0.6] - 2026-10-08
### Added
- App icon
- System tray support: minimizing sends the app to the tray, where it keeps running in the background
- Deadline notifications and automatic dailies now keep working while the app is in the tray
### Changed
- Minimizing now fully closes the window to save memory; the app reopens from the tray
- Improved overall app design
- Removed unnecessary game tags from schedule tooltips
### Fixed
- Improved tooltip portrait event detection in schedule

## [1.0.5] - 2026-10-07
### Added
- Added single-instance protection to prevent multiple app windows from running simultaneously
- Added support for reset times tied directly to an anchor timestamp via anchorTime
- Added fallback handling for unknown reset times in external task configuration, defaulting to the daily reset
- Calendar-mode monthly subscription now updates automatically when the app stays open past a daily reset
### Fixed
- Asia server reset calculations now account for the server's shifted reset day
- Deadline notifications now fire again after a task reset
- Deadline notifications are no longer suppressed across accounts with the same task
- Notifications should now appear when deleting cache
- Editing a UID or account label should no longer be interrupted by the automatic minute refresh
- Game monitoring and deadline notifications now work on every screen, not just Tasks
- Cancel in Settings now discards unsaved changes
- Game version should now be displayed in Setup
- A corrupted accounts.json is now detected on launch and the app no longer hangs silently on launch
- Windows notifications now show the app name instead of an internal identifier

## [1.0.4] - 2026-09-29
### Fixed
- Monthly subscriptions now count days according to each account's server reset

## [1.0.3] - 2026-09-28
### Added
- Monthly subscription system added
- Option to reduce the count by calendar day or when a daily task is completed
- Setting to enable or disable automatic update checks
### Fixed
- Tasks completion logic now takes into account disabled tasks 

## [1.0.2] - 2026-09-26
### Changed
- Character trailer dates are now always marked as estimated

## [1.0.1] - 2026-09-26
### Fixed
- Future character trailers not appearing due to duplicate trailer keys

## [1.0.0] - 2026-09-21
### Changed
- Game task definitions are now served remotely from the dedicated repository
- Replaced SQLite storage with JSON-based account and task-completion storage
- Reworked the reset processor to read reset rules from game-tasks.json, reducing the need for direct application updates when task schedules change
- Improved the design across all pages
- Account server can be changed manually regardless of the UID rules
- Remove the number of accounts below gacha titles for a cleaner UI
- Games without accounts are automatically hidden in the calendar by default

## [0.8.9] - 2026-09-18
### Changed
- Replaced emojis with text in calendar pills for better visiblity

## [0.8.8] - 2026-09-05
### Added
- Automatic deletion of old cached assets
- Button to delete all cached assets

## [0.8.7] - 2026-09-04
### Changed
- Calendar UI improved

## [0.8.5] - 2026-09-04
### Fixed
- Preserve version numbers in schedule

## [0.8.4] - 2026-06-21
### Added
- Support for NTE-style livestream scheduling
### Changed
- Refactored schedule processor into focused builder functions

## [0.8.3] - 2026-06-20
### Added
- Patch trailers and drip marketing dates

## [0.8.0] - 2026-05-31
### Changed
- Assets and configuration are now served remotely via a dedicated repository
- Upcoming patches are visually distinct in the schedule page
### Added
- Neverness To Everness logic, data and assets
### Removed
- Arknights Endfield data and assets

## [0.7.9] - 2026-04-16
### Changed
- Livestreams are skipped if no date or prediction is found

## [0.7.8] - 2026-03-31
### Added
- Reduced opacity for unconfirmed events

## [0.7.7] - 2026-03-31
### Fixed
- Skip falsy image paths in fallback chain

## [0.7.6] - 2026-03-31
### Improved
- Optimized asset loading by falling back to previous version images when newer ones are unavailable

## [0.7.5] - 2026-03-28
### Updated
- Updated schedule for March 28
### Added
- Persist schedule server selection
### Fixed
- Improve title list in schedule

## [0.7.4] - 2026-03-28
### Fixed
- Fixed server name and selection in setup

## [0.7.3] - 2026-03-28
### Added
- Added more tasks
### Fixed
- Fixed schedule inconsistencies for new titles

## [0.7.2] - 2026-03-25
### Updated
- Updated schedule for March 25

## [0.7.1] - 2026-03-25
### Added
- Added more games

## [0.7.0] - 2026-03-23
### Added
- Calendar Page

## [0.6.7] - 2026-03-13
### Added
- Page footer

## [0.6.2] - 2026-03-12
### Fixed
- Auto-generates latest.yml on publish for electron-updater compatibility

## [0.6.0] - 2026-03-12
### Fixed
- Switched from Squirrel to NSIS installer for reliable auto-update support

## [0.5.3] - 2026-03-11
### Fixed
- Replaces electron-updater with update-electron-app

## [0.5.1] - 2026-03-11
### Added
- Theme selection now persists between sessions

## [0.5.0] - 2026-03-11
### Added
- Auto-update and installer 

## [0.4.0] - 2026-03-11
### Added
- Completed tasks list for the current set of games

## [0.3.1] - 2026-03-10
### Fixed
- Remove accounts from the settings when deleted

## [0.3.0] - 2026-03-10
### Added
- Auto-detect running games to automatically complete daily tasks

## [0.2.1] - 2026-03-08
### Added
- Urgent pulse orb indicator on game items

## [0.2.0] - 2026-03-08
### Added
- Windows desktop notifications for urgent tasks

## [0.1.0] - 2026-03-06
### Added
- Initial release
