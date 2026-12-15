// Crash/consistency smoke test: every sector × mode × modifier, random building + abilities.
const path = require('path');
const GD = require(path.join(__dirname, '../www/js/data.js'));
require(path.join(__dirname, '../www/js/sim.js'));
let runs = 0, fails = 0;
function run(id, opts, label) {
  runs++;
  try {
    const g = new GD.Game(id, Object.assign({ seed: 7 + id, maxUnlock: 10 }, opts));
    const r = GD.rng(id * 13 + runs);
    g.credits += 2000; g.callWave();
    for (let i = 0; i < 60 * 240 && g.state !== 'won' && g.state !== 'lost'; i++) {
      g.update(1 / 60);
      if (i % 30 === 0) {
        const free = g.sockets.filter((s) => !s.tower);
        if (free.length && g.unlockedTowers.length) g.build(free[Math.floor(r() * free.length)].id, g.unlockedTowers[Math.floor(r() * g.unlockedTowers.length)]);
        const t = g.towers[Math.floor(r() * g.towers.length)]; if (t) { const u = g.nextUpgrade(t); if (u) g.upgrade(t, u[Math.floor(r() * u.length)].key); if (r() < 0.02) g.sell(t); }
        if (g.enemies[0]) { g.useAbility('orbital', g.enemies[0].x, g.enemies[0].y); g.useAbility('stasis', g.enemies[0].x, g.enemies[0].y); g.useAbility('overdrive'); g.moveHero(g.enemies[0].x, g.enemies[0].y); }
        if (g.canCallWave() && g.waveTimer > 0) g.callWave();
      }
      for (const e of g.enemies) if (!isFinite(e.x) || !isFinite(e.hp)) throw new Error('NaN enemy ' + e.type);
      if (!isFinite(g.credits)) throw new Error('NaN credits');
      g.events.length = 0;
    }
  } catch (e) { fails++; console.log('FAIL', label, e.stack.split('\n').slice(0, 3).join(' | ')); }
}
for (const L of GD.LEVELS) {
  run(L.id, {}, `L${L.id} normal`);
  run(L.id, { veteran: true }, `L${L.id} veteran`);
  run(L.id, { endless: true }, `L${L.id} endless`);
  for (const m of Object.keys(GD.MODS)) run(L.id, { mods: [m], banned: m === 'banned' ? ['pulse', 'rail'] : [] }, `L${L.id} mod ${m}`);
}
// endless deep run for boss rotation
run(1, { endless: true, tech: Object.fromEntries(GD.TECH.map((t) => [t.id, true])) }, 'endless deep');
console.log(`${runs} runs, ${fails} failures`);
process.exit(fails ? 1 : 0);
