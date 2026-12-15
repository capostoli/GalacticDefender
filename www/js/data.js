/* Galactic Defender — game content (towers, enemies, sectors, tech).
   Pure data, no DOM. Shared by the game and the headless balance bot. */
(function (root) {
  'use strict';
  const GD = root.GD || (root.GD = {});

  GD.WORLD = { w: 1600, h: 900 };

  // Damage types: kin (kinetic), nrg (energy), exp (explosive), cryo, true
  // Armor reduces kin/exp. Shields absorb first; nrg deals bonus to shields, kin is weak vs shields.
  GD.DMG = {
    kin: { armor: 1, shield: 0.6, label: 'Kinetic' },
    exp: { armor: 1, shield: 1.0, label: 'Explosive' },
    nrg: { armor: 0, shield: 1.5, label: 'Energy' },
    cryo: { armor: 0, shield: 1.0, label: 'Cryo' },
    true: { armor: 0, shield: 1.0, label: 'Orbital' },
  };

  // ---------------------------------------------------------------- TOWERS
  // lv[0..2] = levels 1-3, A/B = specializations. cost = price of that step.
  GD.TOWERS = {
    pulse: {
      name: 'Pulse Turret', color: '#5cff8a', role: 'Rapid energy fire. Cheap, reliable, great vs shields.',
      dmgType: 'nrg', kind: 'bolt', unlock: 1,
      lv: [
        { cost: 70, dmg: 10, cd: 0.34, range: 150 },
        { cost: 65, dmg: 16, cd: 0.30, range: 160 },
        { cost: 110, dmg: 24, cd: 0.26, range: 172 },
      ],
      A: { name: 'Gatling Laser', cost: 240, dmg: 17, cd: 0.075, range: 180, spin: 1.6,
        desc: 'Spins up to a blistering stream of bolts.' },
      B: { name: 'Prism Beam', cost: 260, beam: true, dps: 70, dpsMax: 330, ramp: 2.2, range: 195,
        desc: 'Continuous beam that ramps up to massive damage on one target.' },
    },
    rail: {
      name: 'Railgun', color: '#b47cff', role: 'Long-range sniper. Ignores armor. Detects cloaked ships.',
      dmgType: 'kin', kind: 'rail', pierce: 1, detect: true, unlock: 3,
      lv: [
        { cost: 120, dmg: 80, cd: 2.0, range: 285 },
        { cost: 95, dmg: 130, cd: 1.9, range: 305 },
        { cost: 150, dmg: 195, cd: 1.75, range: 325 },
      ],
      A: { name: 'Tachyon Lance', cost: 310, dmg: 300, cd: 2.1, range: 390, lance: true,
        desc: 'Fires a lance that pierces every ship along its line.' },
      B: { name: 'Hunter Sentinel', cost: 290, dmg: 360, cd: 1.5, range: 370, crit: 0.25, critMult: 3, aura: 240,
        desc: 'Critical shots, and reveals cloaked ships for ALL towers nearby.' },
    },
    mortar: {
      name: 'Plasma Mortar', color: '#ff8a3c', role: 'Lobbed plasma shells with splash damage.',
      dmgType: 'exp', kind: 'shell', unlock: 1,
      lv: [
        { cost: 110, dmg: 34, cd: 2.0, range: 225, splash: 58 },
        { cost: 90, dmg: 56, cd: 1.9, range: 235, splash: 64 },
        { cost: 135, dmg: 84, cd: 1.8, range: 245, splash: 72 },
      ],
      A: { name: 'Nova Artillery', cost: 310, dmg: 190, cd: 2.0, range: 265, splash: 100, burn: 32, burnT: 3,
        desc: 'Enormous blasts that leave burning plasma on the lane.' },
      B: { name: 'Cluster Bombard', cost: 290, dmg: 80, cd: 1.7, range: 255, splash: 60, bomblets: 6, bombletDmg: 34,
        desc: 'Shells burst into a carpet of bomblets.' },
    },
    cryo: {
      name: 'Cryo Projector', color: '#7fd4ff', role: 'Freezing pulses slow every ship in range.',
      dmgType: 'cryo', kind: 'pulse', unlock: 2,
      lv: [
        { cost: 90, dmg: 5, cd: 0.6, range: 120, slow: 0.35, slowT: 1.2 },
        { cost: 75, dmg: 8, cd: 0.6, range: 132, slow: 0.45, slowT: 1.3 },
        { cost: 115, dmg: 13, cd: 0.6, range: 142, slow: 0.55, slowT: 1.4 },
      ],
      A: { name: 'Absolute Zero', cost: 270, dmg: 18, cd: 0.6, range: 150, slow: 0.6, slowT: 1.5, freezeCd: 5, freezeT: 1.3,
        desc: 'Periodically flash-freezes everything. Frozen ships take +50% damage.' },
      B: { name: 'Entropy Field', cost: 250, dmg: 14, cd: 0.6, range: 155, slow: 0.5, slowT: 1.5, vuln: 0.3, shred: 0.25,
        desc: 'Ships in the field take +30% damage and lose armor.' },
    },
    tesla: {
      name: 'Tesla Coil', color: '#ffe14f', role: 'Chain lightning arcs between ships. Shreds shields.',
      dmgType: 'nrg', kind: 'chain', unlock: 4,
      lv: [
        { cost: 150, dmg: 28, cd: 1.1, range: 140, chains: 3 },
        { cost: 115, dmg: 42, cd: 1.0, range: 150, chains: 4 },
        { cost: 165, dmg: 58, cd: 0.95, range: 158, chains: 5 },
      ],
      A: { name: 'Storm Spire', cost: 330, dmg: 70, cd: 0.8, range: 178, chains: 9,
        desc: 'Massive arcs that leap across whole squadrons.' },
      B: { name: 'EMP Nexus', cost: 310, dmg: 60, cd: 0.9, range: 165, chains: 5, stun: 0.6, shieldMult: 3,
        desc: 'Stuns every ship it hits and annihilates shields.' },
    },
    missile: {
      name: 'Missile Pod', color: '#ff4f6a', role: 'Homing missiles with long reach. Strong single-target splash.',
      dmgType: 'exp', kind: 'missile', unlock: 5,
      lv: [
        { cost: 160, dmg: 52, cd: 1.6, range: 265, splash: 38, salvo: 1 },
        { cost: 125, dmg: 54, cd: 1.5, range: 280, splash: 40, salvo: 2 },
        { cost: 175, dmg: 78, cd: 1.4, range: 295, splash: 44, salvo: 2 },
      ],
      A: { name: 'Swarm Rack', cost: 330, dmg: 34, cd: 1.7, range: 310, splash: 30, salvo: 8,
        desc: 'Unleashes a swarm of micro-missiles at many targets.' },
      B: { name: 'Annihilator', cost: 360, dmg: 950, cd: 3.4, range: 340, splash: 55, salvo: 1, bossMult: 1.5,
        desc: 'A colossal torpedo built to gut capital ships.' },
    },
  };
  GD.TOWER_ORDER = ['pulse', 'mortar', 'cryo', 'rail', 'tesla', 'missile'];

  // ---------------------------------------------------------------- ENEMIES
  GD.ENEMIES = {
    skitter:  { name: 'Skitter', hp: 48, speed: 96, bounty: 6, size: 15, color: '#ff5fa2',
      desc: 'Fast scout darts. Weak, but they slip past slow towers.' },
    raider:   { name: 'Raider', hp: 115, speed: 60, bounty: 9, size: 19, color: '#ff4f6a',
      desc: 'The backbone of the invasion fleets.' },
    mite:     { name: 'Mite', hp: 30, speed: 76, bounty: 2, size: 11, color: '#ff7ad9',
      desc: 'Bio-drones that come in huge swarms. Splash damage shines.' },
    bulwark:  { name: 'Bulwark', hp: 520, speed: 36, bounty: 22, size: 27, armor: 0.5, lives: 2, color: '#c9455a',
      desc: 'Heavy armor halves kinetic and explosive damage. Use energy or railguns.' },
    warden:   { name: 'Warden', hp: 230, shield: 280, speed: 50, bounty: 20, size: 25, color: '#9a6cff',
      desc: 'Projects a regenerating energy shield. Energy weapons break it fast.' },
    wraith:   { name: 'Wraith', hp: 220, speed: 70, bounty: 18, size: 21, cloak: true, flicker: [3.5, 1.4], color: '#7a5cff',
      desc: 'Cloaked. Flickers into view briefly — otherwise only Railguns, Hunter Sentinels and the Vanguard can see it.' },
    brood:    { name: 'Brood Pod', hp: 340, speed: 45, bounty: 12, size: 25, split: { type: 'mite', n: 4 }, color: '#e05cff',
      desc: 'Bursts into a swarm of Mites when destroyed.' },
    mender:   { name: 'Mender', hp: 270, speed: 52, bounty: 18, size: 22, heal: { r: 115, pct: 0.06, cd: 1.5 }, color: '#5cffb0',
      desc: 'Repairs nearby ships. Kill it first.' },
    carrier:  { name: 'Carrier', hp: 950, speed: 32, bounty: 40, size: 34, armor: 0.25, lives: 3, spawn: { type: 'mite', cd: 3.4, n: 1 }, color: '#d14a8c',
      desc: 'Launches Mites from its hangar while it advances.' },
    lancer:   { name: 'Lancer', hp: 290, speed: 56, bounty: 20, size: 21, armor: 0.35, dash: { cd: 4, t: 0.45, mult: 4.2 }, color: '#ff8a5c',
      desc: 'Periodically blinks forward at extreme speed.' },
    disruptor:{ name: 'Disruptor', hp: 390, shield: 130, speed: 46, bounty: 26, size: 24, emp: { r: 150, cd: 6.5, t: 2.5 }, color: '#4fb8ff',
      desc: 'Emits EMP bursts that knock nearby towers offline.' },
    titan:    { name: 'Titan', hp: 2300, shield: 650, speed: 30, bounty: 90, size: 38, armor: 0.45, lives: 5, color: '#ff3d5a',
      desc: 'Elite battleship with armor AND shields. Bring everything.' },
    ravager:  { name: 'Ravager', hp: 10500, speed: 24, bounty: 400, size: 68, armor: 0.4, lives: 20, boss: true,
      spawn: { type: 'raider', cd: 6, n: 3 }, color: '#ff3d3d',
      desc: 'BOSS — Dreadnought. Deploys Raider squadrons.' },
    hivemother: { name: 'Hive Mother', hp: 16000, speed: 22, bounty: 500, size: 74, lives: 20, boss: true, regen: 0.006,
      spawn: { type: 'brood', cd: 5, n: 2 }, color: '#e05cff',
      desc: 'BOSS — Living hive. Regenerates and births Brood Pods.' },
    leviathan: { name: 'Void Leviathan', hp: 26000, shield: 5000, speed: 20, bounty: 1000, size: 82, armor: 0.3, lives: 20, boss: true,
      emp: { r: 220, cd: 12, t: 3 }, phases: true, color: '#a25cff',
      desc: 'BOSS — Ancient void entity. Cloaks, EMPs and summons Wraiths.' },
  };

  // ---------------------------------------------------------------- HERO & ABILITIES
  GD.HERO = { name: 'Vanguard', dmg: 18, cd: 0.34, range: 170, speed: 230, dmgType: 'nrg',
    perLevel: { dmg: 0.12, range: 4 }, maxLevel: 10,
    overdrive: { cd: 45, t: 6, mult: 3 } };
  GD.HERO_XP = (lvl) => Math.round(90 * Math.pow(lvl, 1.55));

  GD.ABILITIES = {
    orbital: { name: 'Orbital Strike', cd: 40, dmg: 420, r: 115, delay: 1.0, unlock: 1,
      desc: 'Calls a lance of fire from Aegis Station onto a target area.' },
    stasis: { name: 'Stasis Field', cd: 55, r: 130, t: 4, unlock: 3,
      desc: 'Freezes every ship in an area for 4 seconds.' },
    overdrive: { name: 'Overdrive', unlock: 1, desc: 'Vanguard fires three times as fast for 6 seconds.' },
  };

  // ---------------------------------------------------------------- TECH TREE (bought with stars)
  GD.TECH = [
    { id: 'credits1', name: 'Supply Lines', desc: '+50 starting credits', cost: 1, col: 0 },
    { id: 'credits2', name: 'Forward Depot', desc: '+75 more starting credits', cost: 2, col: 0, req: 'credits1' },
    { id: 'hull1', name: 'Reinforced Hull', desc: '+5 station hull', cost: 1, col: 0 },
    { id: 'refund', name: 'Salvage Crews', desc: 'Selling refunds 85% instead of 70%', cost: 2, col: 0, req: 'credits1' },
    { id: 'pulse', name: 'Overcharged Cells', desc: 'Pulse Turrets +15% damage', cost: 1, col: 1 },
    { id: 'mortar', name: 'Dense Plasma', desc: 'Plasma Mortars +15% splash radius & damage', cost: 2, col: 1 },
    { id: 'cryo', name: 'Deep Freeze', desc: 'Cryo slows last 40% longer', cost: 1, col: 1 },
    { id: 'rail', name: 'Magnetic Coils', desc: 'Railguns +15% damage & range', cost: 2, col: 1 },
    { id: 'tesla', name: 'Superconductors', desc: 'Tesla Coils chain +1 target', cost: 2, col: 1 },
    { id: 'missile', name: 'Smart Warheads', desc: 'Missile Pods +15% damage, reload 10% faster', cost: 2, col: 1 },
    { id: 'orbital', name: 'Focused Lens', desc: 'Orbital Strike +50% damage', cost: 2, col: 2 },
    { id: 'cooldown', name: 'Quick Capacitors', desc: 'All abilities recharge 20% faster', cost: 3, col: 2 },
    { id: 'hero1', name: 'Veteran Pilot', desc: 'Vanguard starts at level 3', cost: 2, col: 2 },
    { id: 'hero2', name: 'Ace Pilot', desc: 'Vanguard +25% damage', cost: 3, col: 2, req: 'hero1' },
    { id: 'bounty', name: 'Bounty Contracts', desc: '+10% credits from kills', cost: 3, col: 2 },
    { id: 'early', name: 'Aggressive Doctrine', desc: 'Calling waves early pays double', cost: 2, col: 2 },
  ];

  // ---------------------------------------------------------------- MEDALS (each grants +1 research star)
  GD.MEDALS = [
    { id: 'firstWin', name: 'First Light', desc: 'Secure your first sector', icon: 'star' },
    { id: 'flawless', name: 'Untouchable', desc: 'Finish a sector without losing any hull', icon: 'hull' },
    { id: 'boss', name: 'Giant Slayer', desc: 'Destroy a capital ship', icon: 'skull' },
    { id: 'allBosses', name: 'Capital Punishment', desc: 'Destroy all three capital ship classes', icon: 'skull' },
    { id: 'early', name: 'Impatient', desc: 'Call 6 waves early in one sector', icon: 'incoming' },
    { id: 'orbital10', name: 'Hammer from Heaven', desc: 'Destroy 10 ships with a single Orbital Strike', icon: 'orbital' },
    { id: 'architect', name: 'Architect', desc: 'Have 14 towers built at once', icon: 'tech' },
    { id: 'specialist', name: 'Specialist', desc: 'Build all 12 tower specializations', icon: 'up' },
    { id: 'chain9', name: 'Storm Caller', desc: 'Hit 9 ships with one lightning chain', icon: 'overdrive' },
    { id: 'hero10', name: 'Ace of Aces', desc: 'Raise the Vanguard to level 10', icon: 'hero' },
    { id: 'wraith50', name: 'Ghost Hunter', desc: 'Destroy 50 Wraiths', icon: 'eye' },
    { id: 'kills5k', name: 'Fleet Breaker', desc: 'Destroy 5,000 ships in total', icon: 'damage' },
    { id: 'veteran', name: 'Hardened', desc: 'Earn a Veteran star', icon: 'skull' },
    { id: 'endless25', name: 'Last Light', desc: 'Survive 25 waves in Endless', icon: 'endless' },
    { id: 'campaign', name: 'Defender of Aegis', desc: 'Complete the campaign', icon: 'trophy' },
    { id: 'stars30', name: 'Constellation', desc: 'Earn 30 stars', icon: 'star' },
    { id: 'survivor', name: 'Unbreakable', desc: 'Survive 30 waves in a Last Stand', icon: 'endless' },
    { id: 'daily', name: 'Daily Operative', desc: 'Complete a Daily Ops mission', icon: 'target' },
  ];

  // ---------------------------------------------------------------- DAILY OPS modifiers
  GD.MODS = {
    swift: { name: 'Afterburners', desc: 'Enemies fly 25% faster', icon: 'speed' },
    armored: { name: 'Hardened Hulls', desc: 'All enemies gain +20% armor', icon: 'armor' },
    shielded: { name: 'Shield Doctrine', desc: 'All enemies carry shields worth 30% of their hull', icon: 'shield' },
    lean: { name: 'Lean Budget', desc: '-35% starting credits, +40% kill bounties', icon: 'credits' },
    glass: { name: 'Glass Station', desc: 'Station hull is 10', icon: 'hull' },
    elite: { name: 'Elite Squadrons', desc: '1 in 6 enemies is an Elite', icon: 'star' },
    noAbil: { name: 'Comms Blackout', desc: 'Orbital Strike and Stasis Field offline', icon: 'orbital' },
    banned: { name: 'Supply Shortage', desc: 'Two tower types are unavailable', icon: 'lock' },
    rich: { name: 'War Chest', desc: '+60% starting credits, enemies +25% hull', icon: 'credits' },
  };
  GD.dailyOps = function (dateStr, maxLevel) {
    let h = 2166136261; for (const ch of dateStr) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); }
    const r = GD.rng(h >>> 0);
    const level = 1 + Math.floor(r() * Math.max(1, maxLevel));
    const keys = Object.keys(GD.MODS); const mods = [];
    while (mods.length < 3) { const k = keys[Math.floor(r() * keys.length)]; if (!mods.includes(k) && !(k === 'lean' && mods.includes('rich')) && !(k === 'rich' && mods.includes('lean'))) mods.push(k); }
    const pool = GD.TOWER_ORDER.filter((t) => GD.TOWERS[t].unlock <= Math.max(level, maxLevel));
    const banned = [];
    if (mods.includes('banned')) while (banned.length < Math.min(2, pool.length - 2)) { const t = pool[Math.floor(r() * pool.length)]; if (!banned.includes(t)) banned.push(t); }
    return { level, mods, banned, seed: h >>> 0 };
  };

  // ---------------------------------------------------------------- SECTORS
  // Waves: groups "type*count/interval+delay#path" separated by ','
  GD.LEVELS = [
    {
      id: 1, name: 'Kepler Outpost', sub: 'Training grounds at the edge of known space',
      bg: { hue: 210, hue2: 260, planets: [['planet_rock', 180, 760, 150], ['planet_gas', 1350, 120, 90]] },
      station: [1450, 470], credits: 260, lives: 20, hp: 1.0,
      paths: [[[-60, 210], [260, 210], [440, 300], [430, 520], [300, 650], [420, 790], [720, 760], [860, 560], [1000, 380], [1220, 330], [1330, 430], [1450, 470]]],
      tip: 'Tap a glowing socket to build. Mortars splash groups, Pulse turrets shred single ships.',
      waves: [
        'raider*5/1.6',
        'raider*8/1.2',
        'skitter*8/0.8',
        'raider*8/1.0,skitter*6/0.6+5',
        'raider*12/0.9',
        'skitter*14/0.5,raider*4/1.5+2',
        'raider*14/0.8,skitter*8/0.5+6',
        'raider*10/0.7,skitter*12/0.4+4',
        'raider*18/0.6,skitter*10/0.4+8',
        'raider*22/0.5,skitter*16/0.35+5',
      ],
    },
    {
      id: 2, name: 'Asteroid Belt', sub: 'Two approach vectors through the debris field',
      bg: { hue: 25, hue2: 200, asteroids: 26, planets: [['planet_lava', 1420, 790, 130]] },
      station: [1420, 360], credits: 280, lives: 20, hp: 1.05,
      paths: [
        [[-60, 160], [300, 160], [520, 260], [700, 220], [900, 300], [1100, 260], [1300, 330], [1420, 360]],
        [[-60, 740], [280, 740], [460, 600], [700, 660], [900, 560], [1060, 440], [1250, 400], [1420, 360]],
      ],
      tip: 'Cryo Projectors slow everything nearby. Mortars ruin Mite swarms.',
      waves: [
        'raider*8/1.0',
        'mite*20/0.3',
        'raider*8/0.9,skitter*8/0.6+3',
        'bulwark*2/3',
        'mite*30/0.22,raider*6/1+3',
        'bulwark*4/2.5,raider*8/0.8+2',
        'skitter*20/0.35',
        'bulwark*5/2,mite*30/0.2+4',
        'raider*20/0.5,skitter*12/0.4+5',
        'bulwark*8/1.5,raider*10/0.7+3',
        'mite*60/0.12,skitter*14/0.4+3',
        'bulwark*10/1.2,raider*20/0.5+2,skitter*15/0.3+10',
      ],
    },
    {
      id: 3, name: 'Frost Rings', sub: 'A long serpentine lane around a frozen world',
      bg: { hue: 190, hue2: 230, planets: [['planet_ice', 800, 450, 210]] },
      station: [1480, 780], credits: 300, lives: 20, hp: 1.1,
      paths: [[[-60, 120], [1300, 120], [1460, 220], [1400, 380], [1100, 360], [250, 330], [150, 480], [260, 620], [700, 620], [1100, 600], [1300, 700], [1480, 780]]],
      tip: 'Railguns ignore armor and can see cloaked ships. Brood Pods split — finish the Mites!',
      waves: [
        'raider*10/0.9',
        'brood*3/3',
        'skitter*16/0.5',
        'bulwark*4/2,raider*8/0.8+2',
        'brood*6/2,mite*16/0.3+4',
        'raider*20/0.5',
        'bulwark*6/1.6,skitter*12/0.4+3',
        'brood*8/1.5',
        'mite*50/0.15,bulwark*4/2+5',
        'raider*24/0.4,brood*4/2+4',
        'skitter*30/0.25',
        'bulwark*10/1.2,brood*6/1.5+5',
        'raider*30/0.35,skitter*20/0.3+5',
        'brood*12/1.0,bulwark*10/1.0+4,skitter*20/0.3+12',
      ],
    },
    {
      id: 4, name: 'Nebula Crossing', sub: 'Shielded frigates emerge from the crimson nebula',
      bg: { hue: 330, hue2: 280, planets: [['planet_gas', 260, 720, 160]] },
      station: [1430, 760], credits: 350, lives: 20, hp: 1.15,
      paths: [
        [[700, -60], [700, 160], [420, 240], [260, 400], [420, 540], [760, 480], [1000, 300], [1250, 330], [1330, 560], [1430, 760]],
        [[-60, 860], [200, 840], [500, 760], [800, 700], [1000, 560], [1200, 640], [1430, 760]],
      ],
      tip: 'Wardens carry shields: Tesla and Pulse energy weapons break them fast. Menders heal — target them.',
      waves: [
        'raider*12/0.8',
        'warden*3/2.5',
        'skitter*14/0.5,raider*6/1+2',
        'warden*5/2,mender*1+5',
        'bulwark*5/1.8,mender*2/3+2',
        'brood*6/1.6,mite*20/0.3+2',
        'warden*8/1.4',
        'raider*20/0.5,mender*3/2+3',
        'bulwark*8/1.4,warden*4/2+4',
        'skitter*30/0.25,warden*6/1.5+4',
        'brood*10/1.2,mender*3/2+3',
        'warden*12/1.0,mender*4/2+2',
        'bulwark*12/1.0,raider*20/0.4+4',
        'mite*80/0.1,warden*8/1.2+3',
        'warden*14/0.9,bulwark*10/1.1+3,mender*5/2+5',
      ],
    },
    {
      id: 5, name: "Dreadnought's Wake", sub: 'The Ravager approaches. Hold the line.',
      bg: { hue: 0, hue2: 30, planets: [['planet_lava', 1250, 160, 170]], boss: true },
      station: [150, 450], credits: 400, lives: 20, hp: 1.2,
      paths: [[[1660, 780], [1300, 780], [1150, 620], [1300, 460], [1450, 300], [1300, 120], [900, 140], [760, 330], [900, 520], [800, 720], [500, 760], [360, 600], [480, 420], [380, 260], [150, 450]]],
      tip: 'Missile Pods track targets from long range. Annihilator torpedoes are built for bosses.',
      waves: [
        'raider*14/0.7',
        'lancer*4/2',
        'warden*6/1.5,skitter*10/0.5+3',
        'bulwark*8/1.4',
        'lancer*8/1.2,mender*2/2+3',
        'brood*10/1.2',
        'raider*30/0.35',
        'warden*10/1.0,lancer*6/1.4+4',
        'bulwark*10/1.0,mender*4/2+3',
        'mite*60/0.12,lancer*10/1.0+3',
        'warden*14/0.8',
        'bulwark*14/0.9,brood*8/1.3+4',
        'lancer*16/0.7,skitter*30/0.25+4',
        'warden*14/0.8,bulwark*12/0.9+4,mender*6/1.5+4',
        'ravager*1,raider*20/0.8+4,lancer*10/1.2+10',
      ],
    },
    {
      id: 6, name: 'Twin Lanes', sub: 'Carriers split the assault across two corridors',
      bg: { hue: 160, hue2: 210, asteroids: 14, planets: [['planet_ocean', 160, 450, 120]] },
      station: [1450, 450], credits: 450, lives: 20, hp: 1.2,
      paths: [
        [[-60, 140], [400, 140], [560, 280], [800, 200], [1000, 140], [1200, 220], [1300, 380], [1450, 450]],
        [[-60, 760], [400, 760], [560, 620], [800, 700], [1000, 760], [1200, 680], [1300, 520], [1450, 450]],
      ],
      tip: 'Carriers launch Mites as they fly. Splash and chain lightning cover both lanes in the middle.',
      waves: [
        'raider*10/0.8#0,raider*10/0.8#1',
        'carrier*1#0',
        'skitter*20/0.4',
        'bulwark*6/1.5#0,warden*6/1.5#1',
        'carrier*2/6',
        'lancer*12/1.0',
        'brood*10/1.0,mender*3/2+3',
        'carrier*3/5,raider*20/0.5+2',
        'warden*16/0.7',
        'bulwark*16/0.8,mender*4/2+4',
        'mite*100/0.08',
        'carrier*5/3,lancer*10/1+5',
        'warden*14/0.7#0,bulwark*14/0.7#1',
        'brood*16/0.7,skitter*30/0.25+3',
        'carrier*6/2.5,warden*12/0.8+3',
        'bulwark*20/0.6,lancer*20/0.6+4,carrier*4/3+8',
      ],
    },
    {
      id: 7, name: 'Wraith Fields', sub: 'Cloaked raiders strike from both flanks',
      bg: { hue: 260, hue2: 180, planets: [['planet_ice', 1440, 140, 100], ['planet_rock', 140, 790, 110]] },
      station: [800, 450], credits: 520, lives: 20, hp: 1.25,
      paths: [
        [[-60, 300], [250, 300], [380, 150], [600, 130], [640, 300], [800, 450]],
        [[1660, 620], [1350, 620], [1220, 760], [1000, 780], [960, 600], [800, 450]],
      ],
      tip: 'Wraiths are invisible until revealed. Build Railguns or fly the Vanguard close to expose them.',
      waves: [
        'raider*16/0.6',
        'wraith*4/2',
        'warden*8/1.2,skitter*12/0.4+3',
        'wraith*8/1.2',
        'bulwark*10/1.1,mender*3/2+2',
        'wraith*10/1.0,raider*12/0.6+2',
        'carrier*3/4,lancer*8/1+3',
        'wraith*14/0.8',
        'warden*16/0.6,mender*4/2+3',
        'brood*14/0.8,wraith*8/1+4',
        'bulwark*16/0.7,lancer*12/0.8+4',
        'wraith*20/0.6,skitter*30/0.25+3',
        'carrier*6/2.5,warden*12/0.7+4',
        'wraith*16/0.6,bulwark*14/0.7+3,mender*5/1.5+4',
        'mite*120/0.07,lancer*16/0.6+4',
        'wraith*24/0.5,warden*16/0.6+3,bulwark*16/0.6+6',
      ],
    },
    {
      id: 8, name: 'Solar Forge', sub: 'Disruptors jam defenses near a dying star',
      bg: { hue: 40, hue2: 10, sun: [1600, 0], planets: [['planet_lava', 220, 160, 110]] },
      station: [1380, 620], credits: 650, lives: 20, hp: 1.25,
      paths: [
        [[-60, 120], [400, 120], [560, 300], [900, 300], [1100, 420], [1380, 620]],
        [[-60, 480], [300, 480], [520, 560], [800, 520], [1100, 420]],
        [[400, 960], [440, 780], [700, 760], [1000, 800], [1200, 760], [1380, 620]],
      ],
      tip: 'Disruptors knock towers offline with EMP bursts. Kill them at long range.',
      waves: [
        'raider*18/0.5',
        'disruptor*3/3',
        'warden*10/1,wraith*6/1.2+3',
        'bulwark*6/1.4,raider*10/0.6+3',
        'disruptor*6/2,raider*16/0.5+2',
        'carrier*4/3,mender*3/2+3',
        'lancer*16/0.7',
        'disruptor*8/1.5,warden*10/0.8+3',
        'wraith*16/0.7,brood*10/0.9+3',
        'bulwark*18/0.6,mender*5/1.5+4',
        'skitter*50/0.18,disruptor*6/1.5+4',
        'carrier*6/2,warden*16/0.6+3',
        'lancer*20/0.5,wraith*12/0.8+4',
        'disruptor*12/1.0,bulwark*16/0.6+3',
        'brood*20/0.6,mender*6/1.4+3',
        'warden*24/0.45,disruptor*8/1.2+4',
        'carrier*8/1.6,lancer*20/0.5+4,wraith*16/0.6+8',
        'bulwark*24/0.45,disruptor*12/0.9+3,warden*20/0.5+6,mender*6/1.5+6',
      ],
    },
    {
      id: 9, name: 'Hive Frontier', sub: 'The swarm\'s breeding grounds. Titans patrol the lanes.',
      bg: { hue: 300, hue2: 120, asteroids: 10, planets: [['planet_gas', 1400, 760, 150]] },
      station: [130, 160], credits: 700, lives: 20, hp: 1.3,
      paths: [
        [[1660, 120], [1250, 120], [1100, 300], [1200, 500], [900, 600], [600, 420], [400, 300], [130, 160]],
        [[1660, 820], [1300, 820], [1000, 760], [700, 800], [450, 650], [250, 450], [130, 160]],
      ],
      tip: 'Titans have armor AND shields. Combine Tesla, Railguns and Entropy Fields.',
      waves: [
        'raider*20/0.5',
        'warden*8/1.2,mender*2/2+3',
        'brood*12/0.9,mite*40/0.15+3',
        'wraith*14/0.8,warden*10/0.9+3',
        'titan*1,mender*3/2+2,raider*12/0.6+4',
        'disruptor*10/1.2,lancer*14/0.7+3',
        'carrier*6/2.2',
        'bulwark*20/0.6,mender*5/1.6+3',
        'titan*2/5,warden*12/0.8+3',
        'brood*24/0.5,skitter*40/0.2+3',
        'wraith*20/0.6,disruptor*8/1.4+4',
        'titan*4/3,lancer*16/0.6+4',
        'carrier*8/1.8,mender*6/1.5+3',
        'warden*30/0.4,bulwark*16/0.6+4',
        'titan*6/2.5,disruptor*10/1+4',
        'wraith*26/0.45,lancer*24/0.45+4',
        'titan*8/2,mender*8/1.4+3,carrier*6/2+6',
        'hivemother*1,brood*16/1+6,titan*4/4+10',
      ],
    },
    {
      id: 10, name: 'Event Horizon', sub: 'The Void Leviathan wakes. Aegis Station is the last light.',
      bg: { hue: 270, hue2: 320, blackhole: [800, 450], planets: [] },
      station: [800, 450], credits: 800, lives: 20, hp: 1.35, socketSpacing: 125,
      paths: [
        [[-60, 110], [320, 110], [440, 270], [320, 430], [440, 590], [640, 600], [800, 450]],
        [[1660, 110], [1280, 110], [1160, 270], [1280, 430], [1160, 330], [960, 300], [800, 450]],
        [[800, 960], [800, 820], [1020, 780], [1080, 640], [900, 600], [800, 450]],
      ],
      tip: 'Everything the void has. Use every tower, every ability. Good luck, Commander.',
      waves: [
        'raider*30/0.4',
        'warden*10/1,raider*14/0.5+3',
        'wraith*12/0.8,skitter*16/0.4+3',
        'disruptor*6/1.5,warden*10/0.8+3',
        'carrier*8/1.6',
        'lancer*30/0.4',
        'titan*2/4,bulwark*12/0.7+3',
        'brood*30/0.4,mender*6/1.4+4',
        'wraith*24/0.5,disruptor*10/1+4',
        'ravager*1,warden*20/0.6+4',
        'mite*160/0.05,skitter*60/0.15+3',
        'titan*8/2,mender*6/1.5+3',
        'carrier*10/1.4,lancer*20/0.5+4',
        'bulwark*30/0.4,disruptor*14/0.8+4',
        'hivemother*1,wraith*24/0.5+5',
        'titan*10/1.6,warden*24/0.45+4',
        'lancer*40/0.3,wraith*30/0.4+4',
        'ravager*2/10,titan*8/2+5',
        'titan*14/1.2,disruptor*16/0.8+3,mender*10/1+5,carrier*8/1.5+8',
        'leviathan*1,titan*6/4+8,wraith*30/0.6+12,warden*20/0.8+15',
      ],
    },
  ];

  GD.parseWave = function (str) {
    return str.split(',').map((g) => {
      const m = g.trim().match(/^(\w+)(?:\*(\d+))?(?:\/([\d.]+))?(?:\+([\d.]+))?(?:#(\d+))?$/);
      if (!m) throw new Error('Bad wave group: ' + g);
      return { type: m[1], n: +(m[2] || 1), every: +(m[3] || 1), delay: +(m[4] || 0), path: m[5] != null ? +m[5] : -1 };
    });
  };

  // Which enemy types appear for the first time in each level (for "NEW THREAT" cards).
  GD.firstAppearance = function () {
    const seen = {}; const out = {};
    GD.LEVELS.forEach((L) => {
      L.waves.forEach((w, wi) => GD.parseWave(w).forEach((g) => {
        if (!seen[g.type]) { seen[g.type] = true; (out[L.id] = out[L.id] || []).push({ type: g.type, wave: wi }); }
      }));
    });
    return out;
  };

  if (typeof module !== 'undefined') module.exports = GD;
})(typeof window !== 'undefined' ? window : globalThis);
