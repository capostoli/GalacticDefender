// Headless balance bot: plays every sector with a heuristic strategy and reports results.
// Usage: node tools/bot.js [--level N] [--veteran] [--strategy smart|pulse|random] [--seeds 3] [--tech all]
const path = require('path');
const GD = require(path.join(__dirname, '../www/js/data.js'));
require(path.join(__dirname, '../www/js/sim.js'));

const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf('--' + k); return i < 0 ? d : (args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : true); };
const onlyLevel = opt('level') ? +opt('level') : null;
const veteran = !!opt('veteran');
const strategy = opt('strategy', 'smart');
const seeds = +opt('seeds', 3);
const techAll = opt('tech') === 'all';
const verbose = !!opt('v');

const TECH_ALL = Object.fromEntries(GD.TECH.map((t) => [t.id, true]));

function coverage(g, x, y, r) {
  let n = 0;
  for (const p of g.paths) for (let i = 0; i < p.pts.length; i += 3) {
    const dx = p.pts[i].x - x, dy = p.pts[i].y - y;
    if (dx * dx + dy * dy < r * r) n += 1 + (p.cum[i] / p.len); // later path = more valuable
  }
  return n;
}

function upcomingTypes(g, ahead = 3) {
  const s = {};
  for (let i = Math.max(0, g.waveIdx); i <= Math.min(g.waves.length - 1, g.waveIdx + ahead); i++) for (const gr of g.waves[i]) s[gr.type] = (s[gr.type] || 0) + gr.n;
  return s;
}

function chooseType(g) {
  const U = g.unlockedTowers; const up = upcomingTypes(g);
  const counts = {}; for (const t of g.towers) counts[t.type] = (counts[t.type] || 0) + 1;
  const want = [];
  const has = (k) => U.includes(k);
  if ((up.wraith || up.leviathan) && has('rail') && (counts.rail || 0) < 2) return 'rail';
  if (has('cryo') && (counts.cryo || 0) < 1 + Math.floor(g.towers.length / 6)) want.push('cryo');
  if ((up.bulwark || up.titan || up.lancer) && has('rail')) want.push('rail');
  if ((up.warden || up.titan || up.disruptor) && has('tesla')) want.push('tesla');
  if ((up.mite || up.brood || up.skitter) && has('mortar')) want.push('mortar');
  if (has('missile')) want.push('missile');
  want.push('pulse');
  if (has('mortar')) want.push('mortar');
  // pick the least-built of wanted
  want.sort((a, b) => (counts[a] || 0) - (counts[b] || 0));
  return want[0];
}

function botAct(g, rand) {
  if (strategy === 'random') {
    const free = g.sockets.filter((s) => !s.tower);
    if (free.length && rand() < 0.5) { const s = free[Math.floor(rand() * free.length)]; g.build(s.id, g.unlockedTowers[Math.floor(rand() * g.unlockedTowers.length)]); }
    else if (g.towers.length) { const t = g.towers[Math.floor(rand() * g.towers.length)]; const u = g.nextUpgrade(t); if (u) g.upgrade(t, u[Math.floor(rand() * u.length)].key); }
    return;
  }
  for (let guard = 0; guard < 6; guard++) {
    const free = g.sockets.filter((s) => !s.tower);
    const type = strategy === 'pulse' ? 'pulse' : chooseType(g);
    const def = GD.TOWERS[type];
    // best free socket for this type
    let best = null, bs = 0;
    for (const s of free) { const c = coverage(g, s.x, s.y, def.lv[0].range); if (c > bs) { bs = c; best = s; } }
    // cheapest valuable upgrade
    let upT = null, upCost = Infinity, upKey = null;
    for (const t of g.towers) {
      const ups = g.nextUpgrade(t); if (!ups) continue;
      let u = ups[0];
      if (ups.length === 2) u = ups[(t.id % 2)]; // alternate specializations
      const value = coverage(g, t.x, t.y, 200);
      const sc = u.cost / (value + 1);
      if (sc < upCost) { upCost = sc; upT = t; upKey = u.key; }
    }
    const buildFirst = best && bs > 8 && g.towers.length < Math.max(5, g.waveIdx + 5);
    if (buildFirst) { if (!g.build(best.id, type)) return; continue; }
    if (upT) {
      const u = g.nextUpgrade(upT).find((x) => x.key === upKey);
      if (g.credits >= u.cost) { g.upgrade(upT, upKey); continue; }
      return;
    }
    if (best) { if (!g.build(best.id, type)) return; continue; }
    return;
  }
}

function densest(g, r) {
  let best = null, bn = 0;
  for (const e of g.enemies) {
    let n = 0; for (const o of g.enemies) { const dx = o.x - e.x, dy = o.y - e.y; if (dx * dx + dy * dy < r * r) n += o.def.boss ? 8 : 1; }
    n *= 1 + e.d / g.paths[e.path].len;
    if (n > bn) { bn = n; best = e; }
  }
  return bn >= 4 ? best : null;
}

function play(levelId, seed) {
  const g = new GD.Game(levelId, { seed, veteran, tech: techAll ? TECH_ALL : {}, maxUnlock: levelId });
  const rand = GD.rng(seed * 31);
  const dt = 1 / 30; let acc = 0;
  // place hero near the station-side half of path 0
  const hp = GD.pathAt(g.paths[0], g.paths[0].len * 0.7, {});
  g.moveHero(hp.x, hp.y + 40);
  botAct(g, rand);
  g.callWave();
  let minLives = g.lives; const leaks = {}, leakW = {};
  while (g.state !== 'won' && g.state !== 'lost' && g.t < 3600) {
    g.update(dt); for (const ev of g.events) if (ev.type === 'leak') { const k = 'w' + (g.waveIdx + 1) + ':' + ev.type2; leaks[ev.typeName] = (leaks[ev.typeName] || 0) + ev.cost; leakW[g.waveIdx + 1] = (leakW[g.waveIdx + 1] || 0) + ev.cost; } g.events.length = 0; acc += dt;
    if (acc > 0.5) {
      acc = 0; botAct(g, rand);
      if (strategy === 'smart') {
        const e = densest(g, 100); if (e) g.useAbility('orbital', e.x, e.y);
        const e2 = densest(g, 120); if (e2 && g.enemies.length > 12) g.useAbility('stasis', e2.x, e2.y);
        if (g.enemies.length > 6) g.useAbility('overdrive');
      }
    }
    minLives = Math.min(minLives, g.lives);
  }
  return { state: g.state, lives: g.lives, max: g.maxLives, stars: g.stars(), wave: g.waveIdx + 1, waves: g.waves.length, credits: g.credits, towers: g.towers.length, sockets: g.sockets.length, hero: g.hero.level, dmg: g.stats.dmg, t: Math.round(g.t), leaks, leakW };
}

const levels = onlyLevel ? [onlyLevel] : GD.LEVELS.map((l) => l.id);
console.log(`strategy=${strategy} veteran=${veteran} tech=${techAll ? 'all' : 'none'}`);
for (const id of levels) {
  const res = [];
  for (let s = 1; s <= seeds; s++) res.push(play(id, s * 101));
  const wins = res.filter((r) => r.state === 'won').length;
  const line = res.map((r) => (r.state === 'won' ? `W${r.stars}(${r.lives}/${r.max})` : `L@${r.wave}/${r.waves}`)).join(' ');
  const r0 = res[0];
  console.log(`L${String(id).padStart(2)} ${GD.LEVELS[id - 1].name.padEnd(20)} wins ${wins}/${seeds}  ${line}  sockets=${r0.sockets} towers=${r0.towers} credits=${r0.credits} hero=${r0.hero} t=${r0.t}s`);
  if (verbose) console.log('   leaks:', JSON.stringify(r0.leaks), 'byWave:', JSON.stringify(r0.leakW));
  if (verbose) console.log('   dmg:', Object.entries(r0.dmg).map(([k, v]) => `${k}:${Math.round(v / 1000)}k`).join(' '));
}
