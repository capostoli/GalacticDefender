# Iteration log

Each entry is one concrete change, verified with the headless balance bot (`node tools/bot.js`), in-browser playtests at phone resolution (915×412), or both.

## Build 0 — first playable
Engine, 6 towers × 5 tiers, 15 enemy types, 10 sectors, hero, 3 abilities, tech tree, databank, synth audio, Blender sprites, Android wrapper.

## Iterations
1. Boss health bar no longer peeks out at the top of the HUD when no boss is present.
2. Vanguard starts mid-lane, pulled toward the map center, instead of half off-screen.
3. Build sockets: wider spacing (150) and separation (118) — 13–28 sockets per map instead of 18–36, so placement is a real decision.
4. Tower, socket, enemy and hero sprites drawn ~20% larger; tap tolerance 44 → 56 world px for fingers.
5. Build menu shows only unlocked towers plus a single "next unlock" teaser instead of a ring of padlocks.
6. "Armed" (tap-again-to-confirm) state shows a pulsing ✓ badge instead of hiding the tower icon.
7. Sector map re-lays nodes into the space left of the info panel so nodes never sit under it.
8. Late-sector HP multipliers flattened (1.5–1.75 → 1.2–1.35): bot went from losing sectors 8–10 on wave 4–5 to competitive.
9. Sector 10: denser sockets around the central station and Void Leviathan HP 34k → 26k so the finale is beatable with full research.
10. Wraiths now flicker out of cloak briefly every 3.5 s, so a missing railgun is punishing but not an auto-loss.
11. Balance bot reports leaks per enemy type and per wave (`--v`) to pinpoint difficulty spikes.
12. Sectors 8–10: early waves no longer open with Titans / 12 Bulwarks; elites arrive after the economy ramps.
13. Fixed Vanguard not being flagged as the hero (its kills now give bonus XP and its damage is tracked).
14. Aegis Station drawn smaller so it no longer covers the end of the lane.
15. Pinch-to-zoom and drag-to-pan camera (wheel zoom + double-click reset on desktop); lanes now drawn live so they stay crisp when zoomed.
16. Taps are resolved on release so pans/pinches never trigger accidental builds.
17. Enemies warp in (scale-up + portal ring) instead of popping into existence.
18. Defeat: Aegis Station erupts in a chain of explosions before the result screen.
19. Victory: fireworks over the station behind the results card.
20. Idle turrets slowly sweep instead of freezing in place.
21. Sector info panel compacted (Defend / Veteran / Endless) so the launch button fits on 412 px-tall phones.
22. Tapping the Vanguard (or its portrait) shows a hero card: level, XP, damage, fire rate, range, perks.
23. Wave-call buttons show the seconds left until the next wave auto-launches.
24. A selected tower draws a dashed line and crosshair to its current target.
25. Haptic feedback (hull hits, orbital impacts, boss kills, defeat) with a Vibration toggle; Android VIBRATE permission.
26. Tutorial glows the exact control it is talking about (portal button, Vanguard portrait, Orbital Strike).
27. Victory screen tells you the hull needed for 3 stars when you miss it.
28. Endless HUD shows your record wave next to the current wave.
29. Tutorial hints and glows are cleared when a mission ends.
30. **Bug fix:** kill / build / upgrade / boss events overwrote their own `type` field, so death explosions, build bursts and boss banners never fired.
31. Medals: 17 achievements, each granting +1 research star.
32. Databank "Medals" tab with earned / locked states.
33. Animated gold medal toast slides in when one is earned.
34. Arming an upgrade previews the new range in gold.
35. Thin themed scrollbars on all scrolling panels.
36. Title screen shows the Blender key art with a slow parallax drift.
37. Elite enemies (gold halo, 2.2× hull, +10% speed, 3× bounty) appear in Veteran, Endless and some Daily Ops.
38. Daily Ops: one seeded mission per day with 3 modifiers drawn from 9 (Afterburners, Hardened Hulls, Shield Doctrine, Lean Budget, Glass Station, Elite Squadrons, Comms Blackout, Supply Shortage, War Chest).
39. Daily Ops briefing card on the title screen, with today's best result; "Daily Operative" medal.
40. Credit counter rolls toward its new value instead of jumping.
41. Hull counter shakes red whenever a ship reaches the station.
42. Particle bursts are scaled down at 2×/3× speed to keep frame time stable during heavy waves.
43. Cluster-bomblet explosions are skipped when the effect list is saturated.
44. Vanguard perks: Lv4 twin shot, Lv7 missile salvo every 6th shot, Lv10 arc bolts that jump to a second ship.
45. Level-up toasts announce new Vanguard perks.
46. Selling before the first wave refunds 100% (free "undo" while planning).
47. Victory screen: animated damage report by tower type.
48. Victory screen: "New tower unlocked" / "Specializations unlocked" reveal for the next sector.
49. Title screen shows stars and medals collected.
50. New-threat cards are suppressed once a mission has ended, so they can't cover the result screen.
51. Tower value audit (damage per credit at every level): Nova Bombard damage raised to 190, Storm Spire to 70, missile L1–L3 retuned (52/54/78) so no upgrade path is a trap.
52. Headless smoke test (`tools/smoke.js`): every sector × normal/veteran/endless × all 9 Daily Ops modifiers, plus a deep endless run; fails on NaN, crashes or stuck waves.
53. Disruptor EMP is telegraphed: a charging ring grows around the ship before towers get disabled, so the player can react.
54. Menders show healing sparkles on the ships they repair, so the healer is easy to spot and prioritise.
55. Lancers leave a dash trail when they sprint.
56. Tesla coils crackle with idle arcs between shots.
57. Cryo towers project a faint frost aura showing their slow field.
58. Leviathan boss bar shows phase markers at the cloak thresholds.
59. Tested "strongest" as the default target for rail/missile towers; the balance bot lost sectors 8–9 with it, so it was reverted to "first".
60. Game speed (1×/2×/3×) carries over between missions.
61. Automatic battery saver: if more than half the frames are slow for 6 seconds, low-effects mode turns on once, with a toast.
62. Mid-mission resume: the run is saved at the start of every wave; the title screen offers "Resume · sector · wave N" after the app is closed.
63. Launcher icons rendered as PNGs for web and every Android mipmap density, plus an adaptive foreground.
64. PWA manifest and offline service worker, so the web build installs to a phone home screen and runs offline.
65. Resume label hardened against old or partial saves (no more "wave NaN"); `startWave()` defaults to the next wave.
66. Boss arrival beat: the game drops to slow motion for about 1.5 seconds and the screen shakes when a capital ship warps in.
67. Station energy shield: a hex-lattice shimmer ripples across the station each time a ship gets through.
68. Regression pass after the batch: 121 smoke runs, 0 failures; bot curve unchanged (L1–L9 won, L10 needs research).
69. "Final Wave — Hold the line" banner in gold on each sector's last wave.
70. Vibration pattern when a capital ship arrives.
71. "Hull Critical" warning (banner + alarm) the first time hull drops to 30% in a mission.
72. Last Stand milestones: every 10 waves survived pays reinforcement credits (50 × waves).
73. Restart in the pause menu needs a second tap once a wave has started.
74. Abandon mission needs a second tap too.
75. Threat databank: every ship gets a "Counter:" line with how to beat it (detection, damage type, priority).
76. Tower databank: per-level table of cost, damage and range.
77. New Records tab: lifetime kills, wraiths, bosses, stars, medals, specializations, wins/losses, and Last Stand bests per sector.
78. Rotating gameplay tips on the loading screen.
79. Pause menu shows mission stats (kills, leaked, credits earned, towers).
80. The "Screen shake" setting now also softens full-screen flashes (comfort/accessibility).
81. Tower info card shows effective damage per second for single-shot towers.
82. Multi-kill callouts: ×5 MULTI-KILL, ×10 MASSACRE, ×20 ANNIHILATION, with a chime.
83. Music ducks while the game is paused.
84. New medal "Unbreakable": survive 30 waves of Last Stand (18 medals total).
85. More hotkeys: H selects the Vanguard, R resets the camera, 1/2/3 set game speed.
86. Elite kills pop a gold "ELITE DOWN" callout and ring, with a larger bounty number.
87. Debug `tick()` hook so the game can be stepped and tested when the window is hidden; the frame loop is split into `step()` + `frame()`.
88. Frame time is clamped to never go negative (a clock jump could run effects backwards and crash a canvas arc).
89. Effects clamp their progress to 0–1 as a second guard against the same crash.
90. Daily Ops briefing shows your current daily streak.
91. Gold chevrons bob above every tower you can afford to upgrade right now.
92. Ability buttons have accessible names with their hotkeys.
93. "Skip" button on every tutorial prompt.
94. Service worker pre-caches the core game on install, so the home-screen app works offline from the first launch.
95. README with play, Android Studio build, test and re-render instructions.
96. The last 1–3 ships of the final wave get pulsing red markers so stragglers are easy to find.
97. A short vibration tick confirms every build and upgrade.
98. After a 3-star win, a "Try Veteran" button appears on the victory screen.
99. Visual check of the new features at phone resolution (915×412): records, counters, level tables, pause stats, confirmations, chevrons, straggler markers, tutorial skip.
100. Final regression: 121 smoke runs with 0 failures; balance bot wins sectors 1–9 without research (3★ on most early sectors), sector 10 stays the research-gated finale.
