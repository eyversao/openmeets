<a id="readme-top"></a>

<div align="center">

<img src="docs/readme/media/banner-en.png" alt="OpenMeets banner: powerlifting meets, live and open. A loaded bar at 215 kg, three white lights and a new record." width="100%">

<br><br>

<a href="#readme-top"><img src="https://img.shields.io/badge/English-1F3A5F?style=for-the-badge" alt="English" height="30"></a>&nbsp;
<a href="docs/readme/README_es.md#readme-top"><img src="https://img.shields.io/badge/Espa%C3%B1ol-111111?style=for-the-badge" alt="Español" height="30"></a>&nbsp;
<a href="docs/readme/README_zh.md#readme-top"><img src="https://img.shields.io/badge/%E7%AE%80%E4%BD%93%E4%B8%AD%E6%96%87-111111?style=for-the-badge" alt="简体中文" height="30"></a>

<br><br>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="marca/logotipo-blanco.svg">
  <img src="marca/logotipo-horizontal.svg" alt="OpenMeets" height="56">
</picture>

### Run a powerlifting meet live, from one laptop at the table.

**Free and open source. Use it on the web, or install it at the venue and run the whole meet without internet.**

[![Version 1.3.2](https://img.shields.io/badge/version-1.3.2-1F3A5F)](CHANGELOG.md)
[![License: MIT](https://img.shields.io/badge/license-MIT-111111)](LICENSE)
[![Try it online](https://img.shields.io/badge/try%20it-openmeets.web.app-1F3A5F)](https://openmeets.web.app)
[![Windows installer](https://img.shields.io/badge/Windows-OpenMeets--Setup.exe-111111?logo=windows&logoColor=white)](https://github.com/eyversao/openmeets/releases/latest)
[![Server in Rust](https://img.shields.io/badge/server-Rust-111111?logo=rust&logoColor=white)](#how-it-works)
[![Works offline](https://img.shields.io/badge/works-offline-1F3A5F)](#get-started)

[Get started](#get-started) · [Why OpenMeets](#why-openmeets) · [Features](#features) · [Federations](#federations) · [Development](#development) · [FAQ](#faq) · [Documentation](docs/index.html)

<br>

<img src="docs/readme/media/openmeets-en.gif" alt="OpenMeets live scoreboard: plates load to 215 kg, the lifter squats, three white lights come on with Good lift, the lifter moves up to first in the standings and a New record card blinks." width="100%">

</div>

---

## What is OpenMeets

One computer runs the table. The three judges vote from their phones, and the lights come up at the same moment on the stage screen, in the stream overlay and on every phone in the room. Lifters, coaches and the audience follow the meet live from their own phones.

Version **1.2.0** turns it into a complete meet-day system: it organizes the meet by phases and staff positions, runs the platform screen and the broadcast almost by itself, lets coaches declare attempts from their phone, and closes the meet with an official PDF report.

<p align="center">
  <img src="docs/readme/media/pantalla-tarima.png" alt="Platform screen: lifter, attempts, plate loading, a countdown clock, what the lifter needs to win or to reach the podium, and the estimated finish time." width="100%">
</p>

## Why OpenMeets

OpenMeets is not trying to be everything to everyone. It is built for the organizer who needs a **reliable table, a good-looking stream and no surprises when the Wi-Fi drops.** Here is an honest comparison, as of December 2026.

| | **OpenMeets** | **Spreadsheet + projector** |
| --- | --- | --- |
| Works with no internet at the venue | Yes (Windows app) | Yes |
| Source code | Open, MIT | Not applicable |
| Judges vote from phones, lights revealed together | Yes, plus Bluetooth and USB remotes | No |
| Federation rules built in | IPF, IPL, USPA, WRPF, WPC, USAPL and generic profiles | By hand |
| Stream overlay for OBS | Two designs, automatic scenes and OBS control | By hand |
| Instant replay with a camera | Yes | No |
| Coaches declare attempts from a phone | Yes, the table approves | No |
| Official results report in PDF | Automatic | By hand |
| Staff positions with PIN or QR | Yes | No |
| Spanish and English in the app | Yes | Depends |
| Maturity and size of user base | **New, small** | Everyone knows it |

Where LiftingCast is ahead today: it has years of meets behind it, a large community and a polished mobile experience for spectators. If you already run meets with it and the venue has good internet, you may not need to switch. OpenMeets is for when you want to own the software, work offline, speak Spanish at the table, or customize the broadcast.

<p align="right"><a href="#readme-top">↑ back to top</a></p>

## Get started

There are two ways to use OpenMeets. Both have the same app; they differ in where the meet lives.

| | Web | Windows app |
| --- | --- | --- |
| **Install** | Nothing | `OpenMeets-Setup.exe` or `OpenMeets-Portable.exe` |
| **Internet at the venue** | Needed | Not needed |
| **Account** | Google sign-in to organize | None |
| **Best for** | Trying it out, small meets, meets with good Wi-Fi | Competition day in a gym |

### On the web

Open [openmeets.web.app](https://openmeets.web.app) and sign in with Google to create your meets. Judges, screens and spectators just open the link you share; they never need an account. Spectators only sign in if they want to follow lifters or give a "Like", and the meet's owner is never shown on public pages.

### At the venue (Windows app)

1. Download `OpenMeets-Setup.exe` (installer, no administrator rights needed) or `OpenMeets-Portable.exe` (no install, runs from a USB drive) from the [latest release](https://github.com/eyversao/openmeets/releases/latest).
2. Run it. The installer walks you through the license, the install folder and the shortcuts.
3. Open OpenMeets on the table computer. It shows the address the phones should open and the organizer PIN.
4. Connect the judges' phones, the stage screen and anyone else to the same Wi-Fi. If the gym has no Wi-Fi, turn on the laptop's hotspot or use a phone's.

The first time it runs, Windows asks about the Firewall: allow **private networks** so the phones can connect. The [quick guide](docs/guia-rapida.html) covers the rest.

### Local network or online

- **Local network:** everything runs on the table computer. Phones and screens open its address. Nothing leaves the building unless you publish.
- **Online:** the web app at openmeets.web.app is static files on Firebase Hosting with Firestore behind them. There is no server of ours in the middle and each Google account owns the meets it creates. You can host it on your own Firebase project.

## How it works

```mermaid
flowchart LR
  M["Table computer<br/>OpenMeets server"] -- Wi-Fi --> J["3 judges<br/>phones"]
  J -- white / red --> M
  M --> S["Platform screen<br/>+ stream overlay"]
  M --> P["Lifters, coaches<br/>and audience"]
  M --> O["OBS: scenes,<br/>replay, social cards"]
```

The server is a single Rust executable with the web app inside, so an ordinary laptop can serve every phone in the gym. Meets are saved as plain JSON files on that computer, and the app opens without a connection.

## Features

### New in 1.3.0: faster to run

- **Command palette** (Ctrl/⌘+K or `/`): search lifters, meets and sections, and make quick changes in plain words with a preview and undo, such as `rack andrés 13`, `intento 2 juan 220` or `grupo B`.
- **Keyboard shortcuts** everywhere: `g` + a letter to jump between sections and `?` to see the shortcuts of each screen.
- **Panel**: the whole meet at a glance for the organizer, with every platform live and a spreadsheet-like table of lifters and attempts you can edit in place.
- **Warm-up room** in the style of LiftingCast live, with the lifting order, the flight queue with a countdown and follow cards.
- **Phones and desktops**: bottom navigation on phones, 44 px touch targets and wider layouts on large screens.


### Before the meet: organize by phases and positions

The organizer works through four phases (**Prepare, Positions, Supervise, Close**) instead of one long list of tabs. Under **Positions**, every staff member gets their own station with a link, a **PIN** or a **QR code**: weigh-in, table, judges, loaders, warm-up and broadcast. Each person sees only what they need on their phone.

<p align="center">
  <img src="docs/readme/media/puestos.png" alt="Organize, Positions: one card per station (weigh-in, table, judges, loaders, warm-up, broadcast) with open, send to phone and create access buttons." width="100%">
</p>

- **Registration and weigh-in** inside OpenMeets, with no spreadsheet. Check-in at weigh-in, **QR credentials** for lifters and coaches, and a weigh-in that suggests a weight class change.
- **Federation profiles, equipment and lifts.** Raw, wraps, single-ply and multi-ply; full power (SBD), bench only, deadlift only, and push-pull. Bars of 20 or 25 kg by rule, with collars.
- **Day schedule:** sessions, flights with a suggested split, withdrawn and no-show lifters, and estimated start times for every flight.
- **Awards divisions:** several per lifter, a generator, masters coefficients, and LiftingCast CSV import and export.
- **Rules reviewer** that checks the meet against the federation profile before you start.

<p align="center">
  <img src="docs/readme/media/puestos-claro.png" alt="The same Positions screen in the light theme." width="80%">
</p>

### At the table

- **Table control** with a countdown clock, bar weight and plate loading, running order, attempts and results, with **Undo** on every action.
- **Table settings** ("Ajustes de tarima"), kept in sync between several tables, and the table approves coach declarations with one tap.
- **Extra attempt** for a loading error, **4th attempt** for a record, jury overturns, and how much a lifter needs for the podium.
- **Judges** vote from a phone or from Bluetooth and USB remotes. The lights show only when all three have voted. Approval can be open, by the table, or with a 6-digit code.

<p align="center">
  <img src="docs/readme/media/mesa.png" alt="Table: the lifter on the platform at 162.5 kg, the three judges, plate loading, the clock and the running order." width="100%">
</p>

### Warm-up area

- **Racks and combo-rack** for each lifter, with vector images of the safety arms and the rack height. Squat racks fold in only for the squat.
- A public warm-up screen shows who goes out and when, and a **floating window** with the live stream can be dragged, resized, docked or minimized.

<p align="center">
  <img src="docs/readme/media/calentamiento-racks.png" alt="Warm-up: rack height and combo-rack position for each lifter, with five vector options." width="100%">
  <img src="docs/readme/media/calentamiento-envivo.png" alt="Warm-up screen with the floating live-stream window." width="100%">
</p>

### Platform screen and stream

- **New platform screen:** a clock with tenths, "Needs X kg" to win or reach the podium, the next lifters and estimated times.
- **Stream HUD v3** in a liquid glass style and **HUD v2 "Night TV"** (add `&v=2` to the address) with a centered lifter card and photo, an animated **fight for the podium**, and a **summary at the end of each flight**. Overlays are translucent so the camera shows through.
- **Automatic production:** control **OBS** over its WebSocket to switch scenes, a tray of **cards for social media**, and an **instant replay** with a camera.

<p align="center">
  <img src="docs/readme/media/hud-noche-tv.jpg" alt="HUD Night TV v2 over a gym background: the best lifter card with name, club, GL points and total." width="100%">
</p>

### Lifters and coaches

- **Coach declarations from the phone:** each lifter or coach gets a code (or QR) to declare the next attempt; the table approves.
- **Lifter photo and Spotify song** (the Music position) for the walk-up.
- A **profile for each lifter** with every meet, plus personal bests and a record table that keeps who held each record before.

<p align="center">
  <img src="docs/readme/media/coach-movil.png" alt="Coach view on a phone: the lifter's name, the declared weight for the next attempt with minus and plus buttons, and a photo and song section." width="40%">
</p>

### Audience and results

- **Public page** for every meet with live, results, lifters, teams and best lifter, in the same live channel as the platform screen.
- **Follow lifters and "Like"** with a login (online version), and notifications with sound.
- **Official results report in PDF**, generated automatically, plus an official results sheet, a **record log** and export to **OpenPowerlifting**.

<p align="center">
  <img src="docs/readme/media/pagina-publica.png" alt="Public meet page in the dark theme: live platform with the lifter, next lifters and the schedule." width="100%">
</p>

<table>
  <tr>
    <td width="50%"><img src="docs/readme/media/informe-portada.png" alt="Cover of the official PDF report."></td>
    <td width="50%"><img src="docs/readme/media/informe-numeros.png" alt="PDF report page with the meet in numbers."></td>
  </tr>
</table>

### New look

A new identity, **night blue and steel**, across the app, the stream, the PDF and the brand manual ([`marca/`](marca/LEEME.md)), with a light and a dark theme.

## Federations

OpenMeets ships profiles with the age groups, weight classes, record rules and fourth-attempt rules of each federation: **IPF, IPL, USPA, WRPF, WPC and USAPL**, plus generic profiles. Each profile also sets weigh-in timing, the bar and plates, and the scoring formula (GL, DOTS, Wilks). Profiles marked as not confirmed (GPC, FCLP) are conservative guesses: always check them against your federation's current rulebook. The sources are in [`docs/federaciones-reglas.md`](docs/federaciones-reglas.md).

## Requirements

- **Web:** a recent Chrome, Edge, Safari or Firefox.
- **Windows app:** Windows 10 or 11 for the table computer. Phones and screens only need a browser.
- Bluetooth and USB judge remotes need desktop Chrome or Edge. OBS control needs OBS 28 or later with its WebSocket enabled.

## Development

```bash
npm install
npm start          # development server (Node.js) at the printed address
npm test           # test suite against the Node server
npm run nativo     # build the native Windows app (Rust server)
OPENMEETS_SERVIDOR=rust npm test   # same tests against the Rust server
```

The specification is in [`docs/ESPECIFICACION.md`](docs/ESPECIFICACION.md). The [`docs/`](docs/index.html) folder is a static site: setup, organizing a meet, registration and weigh-in, the table, judges and remotes, the platform screen and OBS, the broadcast, records, federation mode, and technical notes (API and data model). Open `docs/index.html` in a browser and keep the folders together.

## FAQ

<details>
<summary><strong>Do I need internet at the venue?</strong></summary>

Not with the Windows app. The table computer serves everything over the gym's network. The web version does need a connection.
</details>

<details>
<summary><strong>What do the judges need?</strong></summary>

A phone on the same Wi-Fi as the table. If you prefer physical remotes, the `mandos/` folder has Arduino and ESP32 sketches to build them.
</details>

<details>
<summary><strong>How do I stop strangers from voting?</strong></summary>

Use the **table** approval mode, where the table approves each judge's phone with one tap, or the **code** mode, where the table gives out a 6-digit code. Changing the code locks out every phone that had the old one.
</details>

<details>
<summary><strong>Where is my data, and how do I back it up?</strong></summary>

In the Windows app, under `%LOCALAPPDATA%\OpenMeets\datos`. Copy that folder to back it up. Uninstalling OpenMeets leaves it alone unless you tick the box that deletes it. On the web, your meets are stored with your Google account.
</details>

<details>
<summary><strong>Is OpenMeets affiliated with LiftingCast or any federation?</strong></summary>

No. It takes ideas from LiftingCast, but it isn't affiliated with LiftingCast, the IPF or any other federation.
</details>

## License

[MIT](LICENSE) © 2026 Eyver Gomez. You can use it, copy it and change it, including for paid meets.

## Credits

Made by **Eyver Gomez** ([@eyversao](https://instagram.com/eyversao) · [GitHub](https://github.com/eyversao)). See also the [credits page](docs/creditos.html).

<p align="right"><a href="#readme-top">↑ back to top</a></p>
