# Galactic Defender — Design

## What makes the genre leaders work (research synthesis)

| Pillar | Seen in | What we take from it |
|---|---|---|
| **Readable battlefield** — distinct enemy silhouettes/colors that tell you HP & properties at a glance | Bloons TD 6 (color = HP/properties), Kingdom Rush | Hostile ships are magenta/crimson, friendly towers gunmetal + one accent color per tower; status shown as shields bubbles, armor plates, cloak shimmer, freeze tint. Clear glowing lanes with flow chevrons. |
| **Few towers, deep branching upgrades** | Kingdom Rush (4 towers → 2 specializations), BTD6 (3 paths) | 6 towers × 3 levels → choose 1 of 2 specializations, each changes *how* the tower plays, not just numbers. |
| **Hero you steer** | Kingdom Rush, BTD6 heroes | The *Vanguard* interceptor: tap to select, tap to fly; levels up during a mission; special ability. |
| **Active abilities = agency between builds** | Kingdom Rush (reinforcements, rain of fire) | Orbital Strike, Stasis Field, Hero Overdrive — cooldown buttons with radial timers. |
| **Enemy properties force diverse builds** | Armored / magic-resist / flying / camo in KR & BTD | Armor (kinetic & explosive are reduced; energy & railgun ignore), Shields (energy deals double), Cloak (needs detection: Railgun / Hunter Sentinel / Hero), Splitters, Healers, Carriers, Disruptors (EMP towers), Bosses. |
| **Gentle on-ramp, steep mastery** | BTD6 early game is easy | Sector 1 is a guided tutorial; new towers & threats introduced one at a time with "NEW THREAT" cards. |
| **Risk/reward pacing** | KR "call wave early" | Call next wave early for bonus credits & ability cooldown reduction; 1×/2×/3× speed. |
| **Replayability & meta progression** | BTD6 Monkey Knowledge, KR stars & upgrades | 3 stars per sector (+1 Veteran star), stars spent in a Tech Tree; Endless "Last Stand" mode with high scores; Databank encyclopedia. |
| **Fair, offline, no paywall** | Lists praise games without ads/IAP | No ads, no IAP, fully offline. |
| **Juice** | Every top title | Additive glow, particles, screen shake, hit flashes, crit pops, wave banners, synth SFX + adaptive music. |

## Core loop
Choose sector → build towers on orbital sockets → survive waves heading to **Aegis Station** → earn stars → research tech → next sector.

## Content
- **Towers**: Pulse Turret, Railgun, Plasma Mortar, Cryo Projector, Tesla Coil, Missile Pod (each: L1–3 + 2 specializations).
- **Enemies**: Skitter, Raider, Mite, Bulwark, Warden, Wraith, Brood Pod, Mender, Carrier, Lancer, Disruptor, Titan. **Bosses**: Ravager, Hive Mother, Void Leviathan.
- **Sectors**: 10 handcrafted maps + Endless mode.
- **Damage model**: kinetic / energy / explosive / cryo vs armor %, shield pool, cloak, slow & stun.

## Tech
Plain HTML5 Canvas 2D (world) + DOM/CSS (UI) + WebAudio (synth audio), no runtime dependencies. Game logic (`sim.js`) is DOM-free so a headless Node bot can play every sector to balance it. Wrapped in a native Android WebView app (`android/`). Sprites are rendered in Blender (`tools/blender/`).
