# Changelog

All notable changes to OpenMeets. Versions follow [Semantic Versioning](https://semver.org).

## [1.3.2] - 2026-12-02

### Screens
- **Stage display, new layout.** When a lifter is called: name on top, lift and attempt, category; three empty judge rings in the middle; clock, weight and the loaded bar along the bottom. When the three judges have voted, the same screen turns into the decision: large lit lights and GOOD LIFT / NO LIFT in big letters, with the name, attempt and weight above.
- **Loaders screen, redesigned.** Two halves with huge weights and the current loaded-bar drawing: the lifter on the platform on top and the next one below, with the "change" warning. On a meet with two platforms and no platform in the link, each half shows one platform.

### Faster
- The cloud version starts downloading Firebase together with the app instead of after it, and the fonts used on first paint are preloaded.

## [1.3.1] - 2026-12-02

### Table
- **Automatic lift order.** When a group finishes a lift, the table moves on by itself to the next group or lift (squat of every flight, then bench, then deadlift) and skips any lift nobody in the group does, so full power, bench-only and deadlift-only lifters fall into the right queue without picking the lift by hand. The attempts grid only lists the lifters who do the current lift.

### Weights
- Attempt weights take one decimal at most (62.5, not 62.25): there are no plates for hundredths. Checked at the table, weigh-in, lifters, panel, quick commands, coach declarations and online registration.

### Phones
- Short labels stay on one line: segmented options wrap to a new row instead of breaking words, judge status, table cells and section titles no longer split.

## [1.3.0] - 2026-12-02

### Faster to run
- **Command palette** (Ctrl/⌘+K, or «/»): search lifters, meets and sections, and make quick changes in plain words with a preview and undo, for example «rack andrés 13», «peso lucía 62,5», «intento 2 juan 220», «grupo B», «escena clasificación».
- **Keyboard shortcuts** everywhere: «g» + a letter to jump between sections, «?» to see the shortcuts of each screen, and per-station keys (table, weigh-in, warm-up, broadcast).
- **Panel**: a new first tab for the organizer that shows the whole meet at a glance (status, every platform live, weigh-in, judges, broadcast, rule warnings, live podiums and recent activity) with a spreadsheet-like table of lifters and attempts that can be edited in place.

### Screens
- **Stage display**: larger bar drawing, clock and judge lights that always fit the screen; a clearer «If it's good» card with a medal and plain-language place change. Attempt boxes, the plate strip and the «needs» card were removed from this screen.
- **Warm-up room** in the style of LiftingCast live: lifting order with «up in ~N attempts · ~M min», the queue of upcoming flights with a countdown, and follow cards for lifters.

### Mobile and desktop
- Bottom navigation on phones, sticky tabs below the header, bottom sheets for dialogs, 44 px touch targets, no horizontal scrolling, wider layouts on large screens, and a table-first layout on phones.

## [1.2.0] - 2026-12-02

### Organizing
- **Phases and positions.** The organizer works in four phases (Prepare, Positions, Supervise, Close). Each staff member gets a station (weigh-in, table, judges, loaders, warm-up, broadcast, music) with a link, a PIN or a QR code.
- **Federation profiles** for IPF, IPL, USPA, WRPF, WPC and USAPL, plus generic ones. Equipment (raw, wraps, single-ply, multi-ply) and lifts (full power, bench only, deadlift only, push-pull). 20 or 25 kg bars by rule, and collars.
- **Rules reviewer**, record log and export to OpenPowerlifting.
- **Weigh-in** with check-in and **QR credentials**; **coach declarations** from the phone, approved by the table.
- Lifter **photo** and **Spotify song** (Music position).

### Table and platform screen
- **Table settings** ("Ajustes de tarima"), synced between tables.
- **New platform screen:** clock with tenths, "Needs X kg" for the win or the podium, estimated start times.
- **Warm-up** with racks and combo-rack (vector images; folding arms only in the squat) and a **floating window** for the live stream.

### Broadcast
- **HUD v3** (liquid glass) and **HUD v2 "Night TV"** (`&v=2`) with a centered lifter card with photo, an animated fight for the podium and a summary at the end of each flight. Translucent overlays.
- **Automatic production:** OBS WebSocket control, a tray of social media cards and an instant replay with a camera.

### Audience
- **Official results report in PDF**, generated automatically.
- Follow lifters and "Like" with a login (online), and notifications with sound.

### Look
- New identity: **night blue and steel**.

### Docs
- READMEs (English, Spanish, Simplified Chinese) rewritten with current screenshots.

## [1.1.1] - 2026-11-30

### Fixed
- **Attempt grid on the table.** The 2nd and 3rd attempts were stacked under the 1st and the total sat under the wrong column; each attempt is back in its own column.
- **Lifter panel on the table.** A weight typed in the attempt grid now updates the lifter on the platform and the plate loading as soon as you press Enter or leave the field. Before, the panel kept the old weight until something else changed.
- **English labels.** The Divisions and Tools tabs, the default break text on the HUD, and the notice for attempts with no declared weight (it said body weight).

## [1.1.0] - 2026-11-29

### Meet day
- **Day schedule.** Sessions with date, time and platform, flights with a suggested split and a maximum per flight, withdrawn and no-show lifters (with reinstate), and a weigh-in that proposes a weight class change.
- **Public screens.** Loaders, warm-up, lights, board, roster and a public page for each lifter, on the same live channel as the stage screen.
- **Table.** Extra attempt for a loading mistake, 4th attempt for a record, how much a lifter needs for the podium, jury overturns, and a public forecast of totals and places.
- **Awards divisions.** Several divisions per lifter, a generator, masters age coefficient, and import and export of LiftingCast CSV files (divisions, lifters, records).
- **Tools.** Printable sheets, stats (pace and estimated finish), medals, an anti-doping draw helper, a problem checker, pounds and a running total.

### Broadcast
- Full-screen **countdown** in the HUD (minutes or until a session starts) with optional beeps, **pin or repeat a scene**, seconds per scene, a **background per scene** and a **transition clip** by URL, **chroma key** (green or magenta), three overlay styles, a **PNG per flight** for social media and the lifter's **photo** on the lifter card.
- Backgrounds and clips are web addresses only: the servers do not host media files.

### Compatibility
- New optional fields (`foto` on lifters; `seg`, `fondos`, `trans`, `croma`, `estilo` and `cuenta` in the broadcast state) pass the same allow-lists in the Node server, the Rust server and the Firestore rules. Existing meets open unchanged.

## [1.0.0] - 2026-11-23

First public release.

### Two ways to run it
- **Windows app, no internet needed.** `OpenMeets-Setup.exe` installs OpenMeets without administrator rights, adds Start menu and optional desktop shortcuts, and uninstalls from Windows Apps with an option to delete your data. The server is a single Rust executable with the web app inside, and data stays in `%LOCALAPPDATA%\OpenMeets\datos`.
- **Online at [openmeets.web.app](https://openmeets.web.app).** Firebase Hosting, Firestore and Google sign-in, with no server of your own. Each account runs only the meets it created (up to 50), the account is never shown on public pages, and spectators and judges never need one. Firestore rules are the security, and you can host it on your own Firebase project.
- A Node.js development server (`npm start`) for any operating system, which the test suite runs against. The Rust server passes the same tests (`OPENMEETS_SERVIDOR=rust npm test`).

### Running a meet
- Table control with clock, bar weight and plate loading, running order, results, and Undo on every action.
- Judges vote from a phone or from Bluetooth/USB remotes, and the three lights reveal together. Judge approval can be open, by the table, or with a 6-digit code.
- Stage screen with large lights and a transparent HUD strip for OBS. The broadcast desk chooses what the HUD shows and exports social images with the meet's branding.

### Before and after the meet
- Registration and weigh-in inside OpenMeets, with no spreadsheet or CSV.
- A profile for each lifter with every meet on the server, and a record table that keeps who holds each record and who held it before.
- Federation mode: a PIN per staff member, a panel with every platform, an announcer sheet, a change log, and official exports (OpenPowerlifting CSV and results sheet).

### For the audience
- A LiftingCast-style list of live, upcoming and past meets, rankings by category, division and club, personal bests, records, and applause for each lifter.
- Follow your lifters in a public LiftingCast meet.

### Platform
- Works with no internet on a local network: real-time updates over SSE, data in plain JSON files, and a service worker for offline use.
- Spanish and English in the app. READMEs in English, Spanish and Simplified Chinese.

[1.0.0]: https://github.com/eyversao/openmeets/releases/tag/v1.0.0
