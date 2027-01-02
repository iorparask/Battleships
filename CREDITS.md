# Media Asset Credits & Licenses

All photographic textures, ship sprites, and fire animation frames in `assets/` are derived from Public Domain or Creative Commons media hosted on Wikimedia Commons, processed (cropped, background-removed, scaled, and color-graded) for the 20×20 New Battleships (Salvo) edition.

## Ocean Surface, Animated Waves & Fire
- `assets/ocean-400m.jpg`: Derived from *Atlantic Ocean surface* (Wikimedia Commons, **CC0 / Public Domain**), seamlessly tiled and contrast-reduced for ~400m aerial proportion.
- `assets/wave.gif`, `assets/wave-2.gif`, `assets/wave-3.gif`: Three distinct 18-frame slow-rolling ocean swell GIFs textured from *Atlantic Ocean surface* (CC0 / Public Domain).
- `assets/fire.webp`: 45-frame true 32-bit RGBA animated WebP derived from *Blender volumetric fire simulation* (Wikimedia Commons, **CC BY-SA**), alpha-extracted with continuous 8-bit emission transparency.

## Sound Effects (bundled in `js/sfx-data.js`)
Pre-bundled as Base64 inside `js/sfx-data.js` for zero-CORS playback across `file://`, HTTPS, offline PWA, and Android APK:
- **CC0 1.0 Public Domain** (`lavender-cc0-sounds` via [Robj1925/free-sfx-library](https://github.com/Robj1925/free-sfx-library) & [wyzowl/sfx-kit](https://github.com/wyzowl/sfx-kit)):
  - `classicBass`: `wyzowl/sfx-kit` `booms-and-bass/boom-hit-strong.wav` (resampled mono 22.05 kHz WAV)
  - `modernCrack`: `25-CC0-bang-sfx/bang_04.ogg`
  - `classicHitBoom`: `sci-fi-sounds/Audio/explosionCrunch_001.ogg`
  - `woodCrash`: `100-CC0-wood-metal-SFX/wood_breaking_01.ogg`
  - `metalCrash`: `75-cc0-breaking-falling-hit-sfx/bfh1_metal_hit_02.ogg`
- **MIT License** ([Aaron-RN/JS-BattleShips-V2](https://github.com/Aaron-RN/JS-BattleShips-V2)):
  - `classicFire`: `src/audio/sfx/fx_fire3.ogg` (deep bass-boosted black-powder blast segment)
  - `modernFire`: `src/audio/sfx/fx_fire2.ogg` (crisp modern blast segment)
  - `shipHit`: `src/audio/sfx/fx_shipHit.wav` (resampled mono 22.05 kHz WAV)
  - `waterSplash`: `src/audio/sfx/fx_Splash.wav` (resampled mono 22.05 kHz WAV)
- **Public Domain** (Wikimedia Commons):
  - `sunkBoom`: `File:Explosion 10.ogg`

## Modern Fleet Sprites (`assets/ships/modern-*.png`)
All 7 modern fleet sprites are derived from official U.S. Navy photographs (**Public Domain — PD-USGov-Military-Navy**):
- `modern-carrier.png`: USS *Gerald R. Ford* (CVN-78)
- `modern-battleship.png`: USS *Missouri* (BB-63)
- `modern-cruiser.png`: USS *Bunker Hill* (CG-52)
- `modern-submarine.png`: USS *Florida* (SSGN-728)
- `modern-corvette.png`: USS *Gabrielle Giffords* (LCS-10)
- `modern-destroyer.png`: USS *Stockdale* (DDG-106)
- `modern-patrol.png`: USS *Tempest* (PC-2)

## Classic 19th-Century Fleet Sprites (`assets/ships/classic-*.png`)
Derived from Wikimedia Commons photographs (Public Domain / CC BY-SA):
- `classic-carrier.png`: Four-masted barque *Kruzenshtern* (Wikimedia Commons, CC BY-SA)
- `classic-battleship.png`: Full-rigged ship *Dar Młodzieży* (Wikimedia Commons, CC BY-SA)
- `classic-cruiser.png`: Replica frigate *L'Hermione* (Wikimedia Commons, CC BY-SA)
- `classic-submarine.png`: Copper-graded vintage hull derived from U.S. Navy submarine photography (PD-USGov-Military-Navy)
- `classic-corvette.png`: Replica galleon *Batavia* (Wikimedia Commons, CC BY-SA)
- `classic-destroyer.png`: Brigantine *Eye of the Wind* (Wikimedia Commons, CC BY-SA)
- `classic-patrol.png`: Topsail schooner *Californian* (Wikimedia Commons, CC BY-SA)

## Third-Party JavaScript Libraries (bundled for 100% offline PWA use)
- `js/vendor/jsqr.min.js`: [jsQR](https://github.com/cozmo/jsQR) v1.4.0 (**Apache-2.0 License**) — pure JavaScript QR code decoder used as an offline camera fallback for 2-device WebRTC pairing on browsers without native `BarcodeDetector` (including iOS Safari and Firefox).
