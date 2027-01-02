# Battleships

![Battleships — Classic 10×10 & 20×20 Amiga Salvo](assets/og-preview.png)

Zero-dependency naval combat built with vanilla HTML5, CSS3, JavaScript, Canvas 2D, Web Audio API, and serverless WebRTC. Runs on **Desktop**, as an **Offline Mobile PWA (Android & iOS)**, and as an **Android `.apk`** via Capacitor — with **no backend server** required.

▶ **Play Live:** [Classic Battleships (10×10)](https://iorparask.github.io/Battleships/) · [New Battleships — 20×20 Amiga Salvo](https://iorparask.github.io/Battleships/salvo.html)

---

## Two Editions (Switchable from Match Setup)

### 1. Classic Battleships (`index.html`)
- **Official 10×10 Hasbro Rules** (`A–J` × `1–10`, 5 ships, 17 squares) with optional *Play again on Hit* (default on), *No touching*, *Coin toss*, and *Confirm before firing* (direct tap default).
- **Top-Down Ballistic Cannon** with parabolic trajectory scaling, impact shake, flaming sunken ships, and persistent parked cannon on hit streaks.
- **Face-to-Face Tabletop Mobile Mode** (same-device): stacked vertical seas with automatic `180°` top-sea rotation and active-player-oriented sunk notifications.

### 2. New Battleships — 20×20 Amiga Salvo (`salvo.html`)
Inspired by Elite Systems' 1987 Commodore Amiga *Battle Ships*:
- **True 20×20 Sea** (`A–T` × `1–20`, 400 squares) and **7-Ship Armada (33 squares)**:
  - Non-linear hulls: `2×5` Carrier / Grand Flagship (10 sq), `T-5` Submarine / Nautilus (5 sq), `L-4` Assault Corvette / Galleon (4 sq) rotating in `90°` steps.
  - Linear hulls: `5`, `4`, `3`, and `2` squares supporting horizontal (`H`), vertical (`V`), and **diagonal (`↘` / `↗`)** placement with diagonal X-crossing prevention and default 1-square water gap.
- **Shrinking Salvo Firepower**: Custom scale `1–6` (default **Scale 3 = 18 max weighted shots**: `4·3·3·2·2·2·2`, up to 24 at Amiga-max Scale 4) in **Ship-Class Weighted** or **Uniform per Ship** mode; losing a warship reduces your salvo on the next turn.
- **Per-Ship Rolling Barrage**: Surviving ships line up in the firing strip and launch their own shells with recoil; early-victory cutoff holds redundant shells once the final enemy ship sinks.
- **Photorealistic Visuals & Living Ocean**:
  - Side-profile raster sprites for both **Modern** (U.S. Navy) and **Classic 19th-Century** fleets (including the 1888 *Peral* submarine), blue/red player waterlines, and proportional polyomino shape badges on the fleet rail.
  - Seamless 400m aerial ocean tile, 3 independently staggered animated wave variants, era-matched buoys, and occasional breaching dolphins/whales.
- **Precision Touch & Touchscreen Laptop Support**: Zero-latency GPU row/column crosshair, drag-to-adjust salvo pins, `PointerEvents` + `setPointerCapture` aiming, and slop-tolerant buttons.

---

## Game Modes

| Mode | Description |
| :--- | :--- |
| **👥 Same Device** | Local 2-player pass-and-play with opaque deployment privacy curtain (and 180° face-to-face phone layout). |
| **🤖 vs CPU** | Zero-cheating AI in **Easy**, **Medium**, and **Hard** (probability heatmap + spatial salvo spreading + 4-axis diagonal lock). Respects touching/no-touching rules. |
| **📡 2 Devices (QR)** | **Serverless peer-to-peer WebRTC** over local Wi-Fi or mobile hotspot — no accounts, no cloud server. |

### How 2-Device QR Multiplayer Works
1. Both players pick **📡 2 Devices (QR)** in either Classic 10×10 or Salvo 20×20.
2. **Host** configures rules and displays a compact **Offer QR** (~200-byte `BS1:` SDP code).
3. **Guest** scans Host's Offer QR and displays an **Answer QR** (uses native `BarcodeDetector`, bundled offline `jsQR` fallback for iOS Safari/Firefox, or manual Copy/Paste code).
4. **Host** scans Guest's Answer QR — the `RTCDataChannel` connects directly.
5. **Fair Play & Rematches**:
   - Both players deploy simultaneously with upright screens; hidden ship coordinates never leave the device.
   - Locking a fleet exchanges a **SHA-256 commitment** (`placements + random salt`), automatically verified and revealed at `GAME_OVER`.
   - In Salvo P2P, the defending player sees a live plotting countdown (`X left to plot`, count only) and can toggle **`👁 View <Opponent>'s Sea`** while waiting.
   - **Play Again** starts an instant rematch over the existing Wi-Fi link without re-scanning QR codes.
6. **Network Note**: Works 100% offline on the same home Wi-Fi or one phone's mobile hotspot (enterprise/hotel guest Wi-Fi with AP client isolation blocks direct LAN P2P). Across separate home networks with internet, Copy/Paste codes also embed STUN `srflx` candidates for non-symmetric NATs.

---

## Visuals, Audio & Performance
- **Two Eras**: **Classic** (19th-century sailing ships, oak cannon, black-powder blast & wood-splinter hits) and **Modern** (steel warships, single-barrel naval turret, boat-tail shells, crisp blast & metallic hits).
- **8 Color Palettes**: *Classic Board* (default), *Deep Navy*, *Light Blue*, *Orange*, *Green*, *Grey*, *Beige*, and *Sugar White*, each with distinct blue/red player borders.
- **Zero-CORS Bundled Audio**: Pre-bundled Base64 sound effects (`js/sfx-data.js`) play reliably under `file://`, HTTPS, offline PWA, and Android APK.
- **Mobile Optimization**: Single shared Canvas 2D 16-frame RGBA fire sprite-atlas (`assets/fire-atlas.webp`) with auto-sleep, `O(1)` per-impact DOM updates, Web Animations API shakes, GPU `translate3d` waves, offscreen CannonFX sprite caching, and adaptive DPR / `perf-lite` mode for lower-end Android devices.

---

## Run Locally or Build Android APK
- **Desktop**: Open `index.html` or `salvo.html` directly in any browser — no build step required.
- **Install as Offline PWA**:
  - **Android (Chrome / Brave / Edge)**: Open the GitHub Pages URL → menu → **Install app / Add to Home screen**.
  - **iPhone / iPad (Safari)**: Open in Safari → **Share** → **Add to Home Screen**.
- **Android `.apk`**: Download `Battleships-android.apk` directly from the latest **[GitHub Release](https://github.com/iorparask/Battleships/releases)** (no login required) or **Actions → Build Android APK**, or build locally (Node 20 + Java 17 + Android SDK):
  ```bash
  npm install
  npm run android:prepare
  cd android && ./gradlew assembleDebug
  ```

## Credits & License
- Media, sound, and third-party library attributions (`jsQR`, Wikimedia Commons, U.S. Navy PD sprites, CC0/MIT SFX): see [CREDITS.md](CREDITS.md).
- Licensed under the **MIT License** — see [LICENSE](LICENSE).
