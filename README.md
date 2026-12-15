# Galactic Defender

Space tower defense for Android: defend Aegis Station across 10 sectors against 15 ship types and 3 capital-ship bosses.

## Play it now

**In your browser:** https://capostoli.github.io/GalacticDefender/ (on a phone, use "Add to Home screen" to install it as an offline app).

### Run it locally

```powershell
node tools/serve.js
```

Open http://localhost:8123 in a browser. On a phone on the same Wi-Fi, open `http://<this-PC's-IP>:8123` and choose "Add to Home screen": it installs as an offline app (PWA).

## Build the Android APK

The `android/` folder is a standard Android Studio project (Java WebView wrapper, minSdk 26, targetSdk 35). It packages `www/` as app assets automatically before each build.

1. Install Android Studio (it bundles a JDK and the Android SDK).
2. File → Open → select the `android` folder. Let it sync; accept the Gradle wrapper it offers to create.
3. Build → Build App Bundle(s) / APK(s) → Build APK(s). The APK lands in `android/app/build/outputs/apk/debug/`.
4. Or plug in a phone with USB debugging on and press Run.

For the Play Store, create an upload key (Build → Generate Signed Bundle) and replace the debug signing config in `android/app/build.gradle`.

## Project layout

| Path | What it is |
|---|---|
| `www/` | The game: HTML/CSS UI, Canvas renderer, WebAudio synth, no external libraries |
| `www/js/sim.js` | Deterministic simulation (no DOM), shared by the game, the balance bot and tests |
| `www/js/data.js` | All towers, enemies, sectors, waves, research, medals and Daily Ops modifiers |
| `www/assets/sprites/` | Sprites rendered in Blender |
| `tools/blender/` | Blender scripts that model and render every sprite |
| `tools/bot.js` | Balance bot: plays each sector and reports wins, stars and leaks |
| `tools/smoke.js` | Crash/NaN test across every sector, mode and modifier |
| `tools/make_icons.py` | Generates web and Android launcher icons |
| `DESIGN.md` | Research on what makes top tower defense games work, and the design that follows |
| `ITERATIONS.md` | Log of the 100 improvement iterations |

## Tests

```powershell
node tools/smoke.js
```

```powershell
node tools/bot.js --seeds 2
```

## Re-render the art

```powershell
& "C:\Program Files\Blender Foundation\Blender 5.1\blender.exe" -b --factory-startup -P tools\blender\render_sprites.py
```

## Keyboard shortcuts (desktop / Chromebook)

Space pause · F or 1/2/3 speed · Q orbital strike · W stasis · E overdrive · H select Vanguard · R reset camera · Esc cancel
