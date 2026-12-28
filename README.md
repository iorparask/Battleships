# Battleships

Naval combat featuring two complete, isolated editions built with zero-dependency HTML5, CSS3, Vanilla JavaScript, Canvas 2D, and Web Audio API. Runs on **Desktop**, as an **Offline Mobile PWA (Android & iOS)**, and as a native **Android `.apk`** via Capacitor—all from the same codebase.

## Two Editions (Switchable from Match Setup)
- **Classic Battleships (`index.html`)**: Traditional 10×10 Hasbro rules (`A–J` × `1–10`, 5 ships, 17 squares), optional *Play again on Hit*, *No touching*, *Coin toss*, and *Confirm before firing*. Portrait mobile uses face-to-face stacked seas with automatic `180°` top-sea rotation.
- **New Battleships — Amiga 20×20 Salvo (`salvo.html`)**: Inspired by Elite Systems' 1987 Commodore Amiga *Battle Ships*:
  - True **20×20 grid** (`A–T` × `1–20`, 400 squares) and **7-ship fleet (33 squares)** including non-linear shapes (`2×5` Carrier/Grand Flagship, `T-5` Submarine/Nautilus, `L-4` Assault Corvette/Galleon) and **diagonal placement** (`H`/`V`/`↘`/`↗`) for linear ships.
  - **Custom Salvo Firepower** (scale `1–6`, default `2`) in **Ship-Class Weighted** mode (default: up to 14 shots at scale 2, up to 24 at Amiga-max scale 4, shrinking as each ship sinks) or **Uniform per Ship** mode.
  - **Rapid-Fire Overlapping Barrage** animation, **zero-cheating 20×20 CPU AI** (Easy / Medium / Hard with probability heatmap & spatial salvo spreading), and **Portrait Mobile Single-Sea + `👁 Peek My Sea`** toggle.

## Play Immediately
- **Desktop**: Open `index.html` (or `salvo.html`) directly in any browser — no build step or server required.
- **Android / iOS (PWA)**: Open the GitHub Pages URL on your phone and tap **Install / Add to Home Screen** for fullscreen offline play.
- **Android `.apk`**: Download `Battleships-android-apk` from the latest **Actions → Build Android APK** workflow run, or build locally (Node 20 + Java 17 + Android SDK):
  ```bash
  npm install
  npm run android:prepare
  cd android && ./gradlew assembleDebug
  ```

## Shared Features
- **Classic (19th-Century Sail & Oak Cannon)** and **Modern (Steel Warships & Single-Barrel Naval Turret + Boat-Tail Shell)** eras.
- **8 Color Palettes**: *Classic Board* (default), *Deep Navy*, *Light Blue*, *Orange*, *Green*, *Grey*, *Beige*, and *Sugar White* — each with distinct blue/red Player 1 & Player 2 sea borders.
- **Touch-First Deployment**: Drag from anywhere on a ship (including the centered `↻` rotate button), proportional vertical fleet status sidebar, and procedural Web Audio SFX.

## License
MIT — see [LICENSE](LICENSE).
