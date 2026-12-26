# Battleships

Traditional 10×10 *Battleship* naval combat built with zero-dependency HTML5, CSS3, Vanilla JavaScript, Canvas 2D, and Web Audio API. Runs on **Desktop**, as an **Offline Mobile PWA (Android & iOS)**, and as a native **Android `.apk`** via Capacitor—all from the same codebase.

## Play Immediately
- **Desktop**: Open `index.html` directly in any browser (no build step or server required).
- **Android / iOS (PWA)**: Enable GitHub Pages on `main` (`/`) in repository Settings, open the URL in Chrome/Safari, and tap **Add to Home Screen** for fullscreen offline play.
- **Android `.apk`**: Download `Battleships-android-apk` directly from the latest run under the **Actions → Build Android APK** tab in GitHub, or build locally (requires Node 20 + Java 17 + Android SDK):
  ```bash
  npm install
  npm run android:prepare
  cd android && ./gradlew assembleDebug
  ```

## Features
- **Official Hasbro Classic Rules**: 10×10 grid (`A–J` × `1–10`), 5-ship fleet (Carrier 5, Battleship 4, Cruiser 3, Submarine 3, Destroyer 2 = 17 squares), red Hit pegs, white Miss pegs, and sunk-ship announcements.
- **Optional House & Control Rules**: *Play again on Hit*, *No touching ships*, *Coin toss for first turn*, and *Confirm before firing* (default: direct tap/click).
- **Desktop & Portrait Mobile Modes**:
  - **Desktop**: Widescreen side-by-side seas with `H`/`V`/`R` keyboard shortcuts and mouse placement.
  - **Mobile Vertical Tabletop**: Stacked top/bottom seas where Player 2's top sea and center turn bar automatically rotate `180°` for face-to-face play (kept right-side-up in vs-CPU mode), touch-drag ship placement, and a centered **`↻` rotate button** right on the middle of each placed ship.
- **1 Player vs CPU**: Three zero-cheating AI tiers—**Easy** (random hunt + basic target), **Medium** (dynamic parity + axis-lock), and **Hard** (marginal Bayesian probability heatmap).
- **Top-Down Big Cannon & FX**: Classic Naval Cannon or Modern Battleship Twin-Barrel Turret, persistent across hit streaks, top-down cannonball flight, flames & popup on sunk ships, and Web Audio SFX.
- **8 Color Palettes**: *Deep Navy*, *Classic Board* (light blue sea + blue/red player cases), *Light Blue*, *Orange*, *Green*, *Grey*, *Beige*, and *Sugar White*.

## License
MIT — see [LICENSE](LICENSE).
