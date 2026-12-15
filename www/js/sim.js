/* Galactic Defender — simulation (pure game logic, no DOM).
   Runs identically in the browser and in the Node balance bot. */
(function (root) {
  'use strict';
  const GD = root.GD || (typeof require !== 'undefined' ? require('./data.js') : null);

  // ------------------------------------------------------------------ utils
  function rng(seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const dist2 = (ax, ay, bx, by) => (ax - bx) * (ax - bx) + (ay - by) * (ay - by);
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

  // Catmull-Rom smoothing into a dense polyline with cumulative length table.
  function buildPath(ctrl) {
    const pts = [];
    const P = ctrl.map((p) => ({ x: p[0], y: p[1] }));
    const n = P.length;
    for (let i = 0; i < n - 1; i++) {
      const p0 = P[Math.max(0, i - 1)], p1 = P[i], p2 = P[i + 1], p3 = P[Math.min(n - 1, i + 2)];
      const segLen = Math.hypot(p2.x - p1.x, p2.y - p1.y);
      const steps = Math.max(4, Math.ceil(segLen / 6));
      for (let s = 0; s < steps; s++) {
        const t = s / steps, t2 = t * t, t3 = t2 * t;
        pts.push({
          x: 0.5 * (2 * p1.x + (-p0.x + p2.x) * t + (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 + (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3),
          y: 0.5 * (2 * p1.y + (-p0.y + p2.y) * t + (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 + (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3),
        });
      }
    }
    pts.push({ x: P[n - 1].x, y: P[n - 1].y });
    const cum = [0];
    for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y));
    return { pts, cum, len: cum[cum.length - 1] };
  }
  function pathAt(path, d, out) {
    const { pts, cum } = path;
    d = clamp(d, 0, path.len);
    let lo = 0, hi = cum.length - 1;
    while (lo < hi - 1) { const m = (lo + hi) >> 1; if (cum[m] <= d) lo = m; else hi = m; }
    const a = pts[lo], b = pts[hi];
    const seg = cum[hi] - cum[lo] || 1;
    const t = (d - cum[lo]) / seg;
    out.x = a.x + (b.x - a.x) * t; out.y = a.y + (b.y - a.y) * t;
    out.ang = Math.atan2(b.y - a.y, b.x - a.x);
    return out;
  }
  function distToPaths(paths, x, y) {
    let best = 1e9;
    for (const p of paths) for (let i = 0; i < p.pts.length; i += 2) {
      const d = dist2(x, y, p.pts[i].x, p.pts[i].y);
      if (d < best) best = d;
    }
    return Math.sqrt(best);
  }

  // Auto-place build sockets alongside the lanes.
  function generateSockets(L, paths) {
    if (L.sockets) return L.sockets.map((s) => ({ x: s[0], y: s[1] }));
    const W = GD.WORLD.w, H = GD.WORLD.h, out = [];
    const [sx, sy] = L.station;
    const spacing = L.socketSpacing || 150, off = L.socketOffset || 84;
    paths.forEach((p, pi) => {
      let side = pi % 2 ? -1 : 1;
      for (let d = 70; d < p.len - 60; d += spacing) {
        const a = pathAt(p, d, {});
        for (const sd of [side, -side]) {
          const x = a.x + Math.cos(a.ang + Math.PI / 2) * off * sd;
          const y = a.y + Math.sin(a.ang + Math.PI / 2) * off * sd;
          if (x < 50 || x > W - 50 || y < 60 || y > H - 50) continue;
          if (dist2(x, y, sx, sy) < 135 * 135) continue;
          if (distToPaths(paths, x, y) < off - 14) continue;
          if (out.some((o) => dist2(o.x, o.y, x, y) < 118 * 118)) continue;
          out.push({ x: Math.round(x), y: Math.round(y) });
          break;
        }
        side = -side;
      }
    });
    return out;
  }

  // ------------------------------------------------------------------ game
  class Game {
    constructor(levelId, opts = {}) {
      this.opts = opts;
      this.tech = opts.tech || {};
      this.veteran = !!opts.veteran;
      this.endless = !!opts.endless;
      this.L = GD.LEVELS.find((l) => l.id === levelId);
      this.rand = rng(opts.seed || 1234567);
      this.paths = this.L.paths.map(buildPath);
      this.sockets = generateSockets(this.L, this.paths).map((s, i) => ({ id: i, x: s.x, y: s.y, tower: null }));
      this.station = { x: this.L.station[0], y: this.L.station[1], hitT: 0 };
      this.maxLives = (this.L.lives || 20) + (this.tech.hull1 ? 5 : 0);
      if (this.veteran) this.maxLives = Math.ceil(this.maxLives / 2);
      this.lives = this.maxLives;
      this.credits = this.L.credits + (this.tech.credits1 ? 50 : 0) + (this.tech.credits2 ? 75 : 0);
      if (this.veteran) this.credits = Math.round(this.credits * 0.9);
      this.mods = opts.mods || [];
      const M = (k) => this.mods.includes(k);
      this.hpMult = this.L.hp * (this.veteran ? 1.3 : 1) * (M('rich') ? 1.25 : 1);
      if (M('lean')) this.credits = Math.round(this.credits * 0.65);
      if (M('rich')) this.credits = Math.round(this.credits * 1.6);
      if (M('glass')) this.maxLives = this.lives = 10;
      this.bountyMult = (M('lean') ? 1.4 : 1) * (this.tech.bounty ? 1.1 : 1);
      this.eliteRate = M('elite') ? 1 / 6 : this.endless ? 0.06 : this.veteran ? 0.04 : 0;
      this.waves = this.L.waves.map(GD.parseWave);
      this.waveIdx = -1; // index of last wave started
      this.waveTimer = -1; // countdown until next wave auto-starts (-1 = waiting for player)
      this.waveGap = opts.waveGap || 20;
      this.spawnQ = [];
      this.enemies = []; this.towers = []; this.projs = []; this.zones = []; this.events = [];
      this.t = 0; this.nextId = 1; this.state = 'build';
      this.stats = { kills: 0, leaked: 0, spent: 0, earned: 0, dmg: {} };
      this.unlockedTowers = GD.TOWER_ORDER.filter((k) => GD.TOWERS[k].unlock <= (opts.maxUnlock || levelId) && !(opts.banned || []).includes(k));
      this.specsUnlocked = (opts.maxUnlock || levelId) >= 3;
      const cdMul = this.tech.cooldown ? 0.8 : 1;
      this.abilities = {
        orbital: { cd: 0, max: GD.ABILITIES.orbital.cd * cdMul, on: !(opts.mods || []).includes('noAbil') },
        stasis: { cd: 0, max: GD.ABILITIES.stasis.cd * cdMul, on: (opts.maxUnlock || levelId) >= 3 && !(opts.mods || []).includes('noAbil') },
        overdrive: { cd: 0, max: GD.HERO.overdrive.cd * cdMul, on: true },
      };
      const p0 = this.paths[0];
      const hp = pathAt(p0, p0.len * 0.6, {});
      const hx = hp.x + (800 - hp.x) * 0.15, hy = hp.y + (450 - hp.y) * 0.25;
      this.hero = { isHero: true, x: hx, y: hy, tx: hx, ty: hy, ang: 0, level: this.tech.hero1 ? 3 : 1, xp: 0, cd: 0, odT: 0, target: null, bob: 0 };
      this.revealers = [];
      this._tmp = {};
    }

    emit(type, data) { this.events.push(Object.assign({ type }, data)); }

    // ---------------------------------------------------------------- waves
    get totalWaves() { return this.endless ? Infinity : this.waves.length; }
    waveDef(i) {
      if (i < this.waves.length) return this.waves[i];
      return this.endlessWave(i);
    }
    endlessWave(i) {
      const r = rng(i * 7919 + 17);
      const pool = ['raider', 'skitter', 'mite', 'bulwark', 'warden', 'wraith', 'brood', 'mender', 'carrier', 'lancer', 'disruptor', 'titan'];
      const groups = []; const k = i - this.waves.length + 1;
      const nG = 2 + Math.min(3, Math.floor(k / 4));
      for (let g = 0; g < nG; g++) {
        const type = pool[Math.floor(r() * Math.min(pool.length, 6 + k / 2))];
        const base = { mite: 40, skitter: 25, raider: 20, titan: 3, carrier: 4 }[type] || 12;
        groups.push({ type, n: Math.round(base * (1 + k * 0.08)), every: 0.5 + r() * 0.5, delay: g * 3, path: -1 });
      }
      if (k % 10 === 0) groups.push({ type: ['ravager', 'hivemother', 'leviathan'][(k / 10 - 1) % 3], n: 1, every: 1, delay: 4, path: -1 });
      return groups;
    }
    canCallWave() { return this.state !== 'won' && this.state !== 'lost' && this.waveIdx + 1 < this.totalWaves && (this.waveTimer >= 0 || this.waveIdx < 0); }
    callWave() {
      if (!this.canCallWave()) return false;
      if (this.waveTimer > 0 && this.waveIdx >= 0) {
        const bonus = Math.ceil(this.waveTimer * (this.tech.early ? 3 : 1.5));
        this.credits += bonus; this.stats.earned += bonus;
        for (const k in this.abilities) this.abilities[k].cd = Math.max(0, this.abilities[k].cd - this.waveTimer * 0.5);
        this.emit('earlyBonus', { amount: bonus });
      }
      this.startWave(this.waveIdx + 1);
      return true;
    }
    startWave(i = this.waveIdx + 1) {
      this.waveIdx = i; this.waveTimer = -1; this.state = 'running';
      const groups = this.waveDef(i);
      const scale = this.endless && i >= this.waves.length ? Math.pow(1.075, i - this.waves.length + 1) : 1;
      let rr = 0;
      for (const g of groups) {
        for (let n = 0; n < g.n; n++) {
          const path = g.path >= 0 ? g.path % this.paths.length : (rr++) % this.paths.length;
          this.spawnQ.push({ t: this.t + g.delay + n * g.every, type: g.type, path, scale });
        }
      }
      this.spawnQ.sort((a, b) => a.t - b.t);
      this.emit('wave', { index: i, boss: groups.some((g) => GD.ENEMIES[g.type].boss) });
    }

    // ---------------------------------------------------------------- enemies
    spawnEnemy(type, pathIdx, d = 0, scale = 1, lane) {
      const def = GD.ENEMIES[type];
      const elite = !def.boss && lane == null && this.eliteRate > 0 && this.rand() < this.eliteRate;
      const em = elite ? 2.2 : 1;
      const hp = def.hp * this.hpMult * scale * em;
      const sh = ((def.shield || 0) + (this.mods.includes('shielded') ? def.hp * 0.3 : 0)) * this.hpMult * scale * em;
      const e = {
        id: this.nextId++, type, def, path: pathIdx, d, x: 0, y: 0, ang: 0,
        hp, maxHp: hp, shield: sh, maxShield: sh, shieldT: 0,
        elite, armor: Math.min(0.75, (def.armor || 0) + (this.mods.includes('armored') ? 0.2 : 0)), speed: def.speed * (this.veteran ? 1.08 : 1) * (this.mods.includes('swift') ? 1.25 : 1) * (elite ? 1.1 : 1),
        lane: lane != null ? lane : (this.rand() - 0.5) * (def.boss ? 0 : 26),
        slow: 0, slowT: 0, stunT: 0, frozenT: 0, vuln: 0, vulnT: 0, shred: 0,
        cloak: !!def.cloak, revealed: false, hitT: 0, dead: false,
        spawnT: (def.spawn ? def.spawn.cd * 0.6 : 0), healT: 0.8, dashT: def.dash ? def.dash.cd * this.rand() : 0, dashing: 0,
        empT: def.emp ? def.emp.cd * 0.5 : 0, phase: 0, cloakT: 0, age: 0, burnT: 0, burnDps: 0,
      };
      this.placeEnemy(e);
      this.enemies.push(e);
      return e;
    }
    placeEnemy(e) {
      const p = pathAt(this.paths[e.path], e.d, this._tmp);
      const fade = Math.min(1, (this.paths[e.path].len - e.d) / 60);
      e.x = p.x + Math.cos(p.ang + Math.PI / 2) * e.lane * fade;
      e.y = p.y + Math.sin(p.ang + Math.PI / 2) * e.lane * fade;
      let da = p.ang - e.ang; while (da > Math.PI) da -= Math.PI * 2; while (da < -Math.PI) da += Math.PI * 2;
      e.ang += da * 0.25;
    }
    remaining(e) { return this.paths[e.path].len - e.d; }
    visible(e) { return !e.dead && (!e.cloak || e.revealed) && e.d > 2; }

    damage(e, amount, type, src, opts = {}) {
      if (e.dead || amount <= 0) return 0;
      const T = GD.DMG[type];
      let mult = 1;
      if (e.vulnT > 0) mult += e.vuln;
      if (e.frozenT > 0) mult += 0.5;
      amount *= mult;
      let dealt = 0;
      if (e.shield > 0) {
        const sm = T.shield * (opts.shieldMult || 1);
        const sDmg = Math.min(e.shield, amount * sm);
        e.shield -= sDmg; e.shieldT = 3; dealt += sDmg;
        amount -= sDmg / sm;
        if (e.shield <= 0.01) { e.shield = 0; this.emit('shieldBreak', { x: e.x, y: e.y, r: e.def.size }); }
      }
      if (amount > 0) {
        const armor = Math.max(0, e.armor - e.shred) * T.armor * (1 - (opts.pierce || 0));
        const hDmg = amount * (1 - armor);
        e.hp -= hDmg; dealt += hDmg;
      }
      e.hitT = 0.08;
      if (src) {
        src.dmg = (src.dmg || 0) + dealt;
        const k = src.isHero ? 'hero' : src.type || 'ability';
        this.stats.dmg[k] = (this.stats.dmg[k] || 0) + dealt;
      }
      if (e.hp <= 0) this.kill(e, src);
      return dealt;
    }
    kill(e, src) {
      if (e.dead) return;
      e.dead = true;
      const bounty = Math.round(e.def.bounty * this.bountyMult * (e.elite ? 3 : 1));
      this.credits += bounty; this.stats.earned += bounty; this.stats.kills++;
      if (src) src.kills = (src.kills || 0) + 1;
      this.heroXp(e.def.bounty * 0.6 + (src && src.isHero ? e.def.bounty : 0));
      this.emit('kill', { x: e.x, y: e.y, enemy: e.type, size: e.def.size, bounty, boss: !!e.def.boss, elite: !!e.elite, color: e.def.color, by: src ? (src.isHero ? 'hero' : src.type || 'orbital') : null });
      if (e.def.split) {
        for (let i = 0; i < e.def.split.n; i++) {
          const m = this.spawnEnemy(e.def.split.type, e.path, Math.max(0, e.d - 8 - i * 9), this._scaleOf(e), (this.rand() - 0.5) * 30);
          m.stunT = 0.25;
        }
      }
    }
    _scaleOf(e) { return e.maxHp / (e.def.hp * this.hpMult * (e.elite ? 2.2 : 1)); }
    heroXp(x) {
      const h = this.hero;
      if (h.level >= GD.HERO.maxLevel) return;
      h.xp += x;
      while (h.level < GD.HERO.maxLevel && h.xp >= GD.HERO_XP(h.level)) {
        h.xp -= GD.HERO_XP(h.level); h.level++;
        this.emit('heroLevel', { level: h.level, x: h.x, y: h.y });
      }
    }

    // ---------------------------------------------------------------- towers
    towerStats(t) {
      const def = GD.TOWERS[t.type];
      const s = Object.assign({}, def.lv[t.level - 1]);
      if (t.spec) Object.assign(s, def[t.spec]);
      const tech = this.tech;
      if (tech[t.type]) {
        if (t.type === 'pulse') { s.dmg = s.dmg && s.dmg * 1.15; s.dps = s.dps && s.dps * 1.15; s.dpsMax = s.dpsMax && s.dpsMax * 1.15; }
        if (t.type === 'mortar') { s.dmg *= 1.15; s.splash *= 1.15; }
        if (t.type === 'cryo') s.slowT *= 1.4;
        if (t.type === 'rail') { s.dmg *= 1.15; s.range *= 1.15; }
        if (t.type === 'tesla') s.chains += 1;
        if (t.type === 'missile') { s.dmg *= 1.15; s.cd *= 0.9; }
      }
      return s;
    }
    nextUpgrade(t) {
      const def = GD.TOWERS[t.type];
      if (t.spec) return null;
      if (t.level < 3) return [{ key: 'L' + (t.level + 1), cost: def.lv[t.level].cost }];
      if (!this.specsUnlocked) return null;
      return [{ key: 'A', cost: def.A.cost }, { key: 'B', cost: def.B.cost }];
    }
    build(socketId, type) {
      const s = this.sockets[socketId];
      const def = GD.TOWERS[type];
      if (!s || s.tower || !def || !this.unlockedTowers.includes(type)) return null;
      const cost = def.lv[0].cost;
      if (this.credits < cost) return null;
      this.credits -= cost; this.stats.spent += cost;
      const t = { id: this.nextId++, type, level: 1, spec: null, socket: s.id, x: s.x, y: s.y, ang: -Math.PI / 2,
        cd: 0.3, target: null, disabledT: 0, kills: 0, dmg: 0, invested: cost, priority: 'first', spin: 0, beam: null, beamT: 0, freezeT: 2, recoil: 0, buildT: 0.5 };
      s.tower = t; this.towers.push(t);
      this.emit('build', { x: s.x, y: s.y, tower: type });
      return t;
    }
    upgrade(t, key) {
      const ups = this.nextUpgrade(t);
      if (!ups) return false;
      const u = ups.find((u) => u.key === key) || (key == null ? ups[0] : null);
      if (!u || this.credits < u.cost) return false;
      this.credits -= u.cost; this.stats.spent += u.cost; t.invested += u.cost;
      if (u.key === 'A' || u.key === 'B') t.spec = u.key; else t.level++;
      t.buildT = 0.5;
      this.emit('upgrade', { x: t.x, y: t.y, tower: t.type, spec: t.spec, level: t.level });
      return true;
    }
    sellValue(t) { return this.waveIdx < 0 ? t.invested : Math.floor(t.invested * (this.tech.refund ? 0.85 : 0.7)); }
    sell(t) {
      const v = this.sellValue(t);
      this.credits += v;
      this.sockets[t.socket].tower = null;
      this.towers.splice(this.towers.indexOf(t), 1);
      this.emit('sell', { x: t.x, y: t.y, amount: v });
    }

    pickTarget(t, range, exclude) {
      let best = null, bestScore = -Infinity;
      const r2 = range * range;
      for (const e of this.enemies) {
        if (!this.visible(e) || (exclude && exclude.has(e))) continue;
        if (dist2(e.x, e.y, t.x, t.y) > r2) continue;
        let sc;
        switch (t.priority) {
          case 'last': sc = this.remaining(e); break;
          case 'strong': sc = e.hp + e.shield; break;
          case 'close': sc = -dist2(e.x, e.y, t.x, t.y); break;
          default: sc = -this.remaining(e);
        }
        if (sc > bestScore) { bestScore = sc; best = e; }
      }
      return best;
    }
    // Predict where an enemy will be after time dt (used for mortar shells).
    predict(e, dt) {
      const sp = this.effSpeed(e);
      const p = pathAt(this.paths[e.path], e.d + sp * dt, {});
      return p;
    }
    effSpeed(e) {
      if (e.stunT > 0 || e.frozenT > 0) return 0;
      let s = e.speed * (1 - e.slow);
      if (e.dashing > 0) s *= e.def.dash.mult;
      return s;
    }

    updateTower(t, dt) {
      if (t.buildT > 0) t.buildT -= dt;
      t.recoil = Math.max(0, t.recoil - dt * 4);
      if (t.disabledT > 0) { t.disabledT -= dt; t.beam = null; return; }
      const s = this.towerStats(t);
      const def = GD.TOWERS[t.type];
      t.cd -= dt;

      if (t.type === 'cryo') {
        if (t.spec === 'A') {
          t.freezeT -= dt;
          if (t.freezeT <= 0) {
            let any = false;
            for (const e of this.enemies) if (!e.dead && e.d > 2 && dist2(e.x, e.y, t.x, t.y) < s.range * s.range) { e.frozenT = Math.max(e.frozenT, e.def.boss ? 0.35 : s.freezeT); any = true; }
            if (any) { t.freezeT = s.freezeCd; this.emit('freeze', { x: t.x, y: t.y, r: s.range }); } else t.freezeT = 0.2;
          }
        }
        if (t.cd <= 0) {
          let hit = false;
          for (const e of this.enemies) {
            if (e.dead || e.d <= 2 || dist2(e.x, e.y, t.x, t.y) > s.range * s.range) continue;
            hit = true;
            const sl = s.slow * (e.def.boss ? 0.5 : 1);
            if (sl >= e.slow || e.slowT < 0.2) { e.slow = Math.max(e.slow * (e.slowT > 0 ? 1 : 0), sl); }
            e.slowT = Math.max(e.slowT, s.slowT);
            if (s.vuln) { e.vuln = Math.max(e.vuln, s.vuln); e.vulnT = Math.max(e.vulnT, 1.0); e.shred = Math.max(e.shred, s.shred); }
            this.damage(e, s.dmg, 'cryo', t);
          }
          if (hit) { t.cd = s.cd; this.emit('cryoPulse', { x: t.x, y: t.y, r: s.range, spec: t.spec }); } else t.cd = 0.1;
        }
        return;
      }

      // Prism beam (continuous)
      if (t.type === 'pulse' && t.spec === 'B') {
        let tg = t.target;
        if (!tg || !this.visible(tg) || dist2(tg.x, tg.y, t.x, t.y) > s.range * s.range) {
          const nt = this.pickTarget(t, s.range);
          if (nt !== tg) t.beamT = Math.min(t.beamT, 0.3);
          tg = t.target = nt;
        }
        if (tg) {
          t.beamT += dt;
          const dps = s.dps + (s.dpsMax - s.dps) * clamp(t.beamT / s.ramp, 0, 1);
          this.damage(tg, dps * dt, 'nrg', t);
          t.ang = Math.atan2(tg.y - t.y, tg.x - t.x);
          t.beam = { x: tg.x, y: tg.y, p: clamp(t.beamT / s.ramp, 0, 1) };
        } else { t.beam = null; t.beamT = 0; }
        return;
      }

      // Aim
      let tg = t.target;
      if (!tg || !this.visible(tg) || dist2(tg.x, tg.y, t.x, t.y) > s.range * s.range || t.priority !== 'first' || t.cd <= 0) {
        tg = t.target = this.pickTarget(t, s.range);
      }
      if (t.type === 'pulse' && t.spec === 'A') t.spin = tg ? Math.min(1, t.spin + dt / s.spin) : Math.max(0, t.spin - dt);
      if (!tg) { if (t.type !== 'tesla') t.ang += dt * 0.35 * (t.id % 2 ? 1 : -1); return; }
      const want = Math.atan2(tg.y - t.y, tg.x - t.x);
      let da = want - t.ang; while (da > Math.PI) da -= Math.PI * 2; while (da < -Math.PI) da += Math.PI * 2;
      t.ang += da * Math.min(1, dt * 14);
      if (t.cd > 0) return;

      let cd = s.cd;
      switch (def.kind) {
        case 'bolt': {
          if (t.spec === 'A') cd = s.cd / (0.25 + 0.75 * t.spin);
          this.projs.push({ k: 'bolt', x: t.x + Math.cos(t.ang) * 22, y: t.y + Math.sin(t.ang) * 22, tg, dmg: s.dmg, speed: 900, src: t, color: def.color, life: 1 });
          this.emit('shot', { tower: t.type, spec: t.spec, x: t.x, y: t.y, ang: t.ang });
          break;
        }
        case 'rail': {
          const crit = s.crit && this.rand() < s.crit;
          const dmg = s.dmg * (crit ? s.critMult : 1);
          let ex = tg.x, ey = tg.y;
          if (s.lance) {
            const ang = Math.atan2(tg.y - t.y, tg.x - t.x);
            ex = t.x + Math.cos(ang) * s.range * 1.15; ey = t.y + Math.sin(ang) * s.range * 1.15;
            for (const e of this.enemies) {
              if (e.dead || e.d <= 2) continue;
              if (segDist(t.x, t.y, ex, ey, e.x, e.y) < e.def.size + 8) this.damage(e, dmg, 'kin', t, { pierce: 1 });
            }
          } else this.damage(tg, dmg, 'kin', t, { pierce: 1 });
          this.emit('rail', { x: t.x, y: t.y, ex, ey, crit, spec: t.spec });
          break;
        }
        case 'shell': {
          const dd = Math.sqrt(dist2(t.x, t.y, tg.x, tg.y));
          const ft = 0.55 + dd / 700;
          const p = this.predict(tg, ft);
          this.projs.push({ k: 'shell', sx: t.x, sy: t.y, x: t.x, y: t.y, ex: p.x + tg.lane * 0, ey: p.y, t: 0, ft, dmg: s.dmg, splash: s.splash, src: t, spec: t.spec, s });
          this.emit('shot', { tower: 'mortar', spec: t.spec, x: t.x, y: t.y, ang: t.ang });
          break;
        }
        case 'chain': {
          const hit = new Set(); let cur = tg; let dmg = s.dmg; const pts = [{ x: t.x, y: t.y }];
          for (let i = 0; i < s.chains && cur; i++) {
            hit.add(cur); pts.push({ x: cur.x, y: cur.y });
            this.damage(cur, dmg, 'nrg', t, { shieldMult: s.shieldMult || 1 });
            if (s.stun) cur.stunT = Math.max(cur.stunT, cur.def.boss ? s.stun * 0.25 : s.stun);
            dmg *= 0.85;
            // next: nearest unhit within 110
            let nb = null, nd = 120 * 120;
            for (const e of this.enemies) {
              if (!this.visible(e) || hit.has(e)) continue;
              const d2 = dist2(e.x, e.y, cur.x, cur.y);
              if (d2 < nd) { nd = d2; nb = e; }
            }
            cur = nb;
          }
          this.emit('chain', { pts, spec: t.spec });
          break;
        }
        case 'missile': {
          const used = new Set();
          for (let i = 0; i < s.salvo; i++) {
            let mt = tg;
            if (s.salvo > 2) { mt = this.pickTarget(t, s.range, used) || tg; used.add(mt); }
            const side = (i % 2 ? 1 : -1) * (6 + (i >> 1) * 3);
            const a = t.ang + (s.salvo > 2 ? (this.rand() - 0.5) * 2.2 : side * 0.04);
            this.projs.push({ k: 'missile', x: t.x + Math.cos(t.ang + Math.PI / 2) * side, y: t.y + Math.sin(t.ang + Math.PI / 2) * side,
              ang: a, v: s.salvo > 2 ? 300 : 220, tg: mt, dmg: s.dmg, splash: s.splash, src: t, big: t.spec === 'B', micro: s.salvo > 2, life: 4, delay: i * (s.salvo > 2 ? 0.05 : 0.15), bossMult: s.bossMult || 1, trail: 0 });
          }
          this.emit('shot', { tower: 'missile', spec: t.spec, x: t.x, y: t.y, ang: t.ang });
          break;
        }
      }
      t.cd = cd; t.recoil = 1;
    }

    explode(x, y, r, dmg, src, kind, bossMult) {
      for (const e of this.enemies) {
        if (e.dead || e.d <= 2) continue;
        const d2 = dist2(e.x, e.y, x, y), rr = r + e.def.size * 0.5;
        if (d2 > rr * rr) continue;
        const f = 1 - 0.4 * Math.sqrt(d2) / rr;
        this.damage(e, dmg * f * (e.def.boss ? (bossMult || 1) : 1), 'exp', src);
      }
      this.emit('explode', { x, y, r, kind });
    }

    updateProjs(dt) {
      const P = this.projs;
      for (let i = P.length - 1; i >= 0; i--) {
        const p = P[i]; let done = false;
        if (p.k === 'bolt') {
          if (p.tg && !p.tg.dead) { p.tx = p.tg.x; p.ty = p.tg.y; }
          if (p.tx == null) { done = true; }
          else {
            const dx = p.tx - p.x, dy = p.ty - p.y, d = Math.hypot(dx, dy), step = p.speed * dt;
            p.ang = Math.atan2(dy, dx);
            if (d <= step + 6) {
              if (p.tg && !p.tg.dead) {
                this.damage(p.tg, p.dmg, 'nrg', p.src);
                if (p.arc) { const n = this.pickTarget({ x: p.tx, y: p.ty, priority: 'close' }, 110, new Set([p.tg])); if (n) { this.damage(n, p.dmg * 0.6, 'nrg', p.src); this.emit('chain', { pts: [{ x: p.tx, y: p.ty }, { x: n.x, y: n.y }], spec: 'hero' }); } }
              }
              this.emit('hit', { x: p.tx, y: p.ty, color: p.color }); done = true;
            }
            else { p.x += dx / d * step; p.y += dy / d * step; }
          }
        } else if (p.k === 'shell') {
          p.t += dt;
          const f = Math.min(1, p.t / p.ft);
          p.x = p.sx + (p.ex - p.sx) * f; p.y = p.sy + (p.ey - p.sy) * f; p.h = Math.sin(f * Math.PI) * 90; p.f = f;
          if (f >= 1) {
            this.explode(p.ex, p.ey, p.splash, p.dmg, p.src, p.spec === 'A' ? 'nova' : 'plasma');
            if (p.spec === 'A') this.zones.push({ k: 'burn', x: p.ex, y: p.ey, r: p.splash * 0.75, t: p.s.burnT, dps: p.s.burn, src: p.src });
            if (p.spec === 'B') for (let b = 0; b < p.s.bomblets; b++) {
              const a = (b / p.s.bomblets) * Math.PI * 2 + this.rand(), rr = 35 + this.rand() * 45;
              P.push({ k: 'bomblet', sx: p.ex, sy: p.ey, x: p.ex, y: p.ey, ex: p.ex + Math.cos(a) * rr, ey: p.ey + Math.sin(a) * rr, t: 0, ft: 0.35 + this.rand() * 0.2, dmg: p.s.bombletDmg, src: p.src });
            }
            done = true;
          }
        } else if (p.k === 'bomblet') {
          p.t += dt; const f = Math.min(1, p.t / p.ft);
          p.x = p.sx + (p.ex - p.sx) * f; p.y = p.sy + (p.ey - p.sy) * f; p.h = Math.sin(f * Math.PI) * 25; p.f = f;
          if (f >= 1) { this.explode(p.ex, p.ey, 40, p.dmg, p.src, 'bomblet'); done = true; }
        } else if (p.k === 'missile') {
          if (p.delay > 0) { p.delay -= dt; continue; }
          p.life -= dt; p.trail += dt;
          if (!p.tg || p.tg.dead || !this.visible(p.tg)) {
            p.tg = this.pickTarget({ x: p.x, y: p.y, priority: 'close' }, 260);
          }
          if (p.tg) {
            const want = Math.atan2(p.tg.y - p.y, p.tg.x - p.x);
            let da = want - p.ang; while (da > Math.PI) da -= Math.PI * 2; while (da < -Math.PI) da += Math.PI * 2;
            p.ang += clamp(da, -1, 1) * dt * (p.micro ? 9 : 6);
          }
          p.v = Math.min(p.micro ? 620 : p.big ? 380 : 520, p.v + dt * 600);
          p.x += Math.cos(p.ang) * p.v * dt; p.y += Math.sin(p.ang) * p.v * dt;
          if (p.tg && dist2(p.x, p.y, p.tg.x, p.tg.y) < Math.pow(p.tg.def.size * 0.7 + 6, 2)) {
            this.explode(p.x, p.y, p.splash, p.dmg, p.src, p.big ? 'big' : 'missile', p.bossMult); done = true;
          } else if (p.life <= 0) { this.explode(p.x, p.y, p.splash, p.dmg * 0.5, p.src, 'missile'); done = true; }
        } else if (p.k === 'orbital') {
          p.t -= dt;
          if (p.t <= 0) {
            const A = GD.ABILITIES.orbital;
            const dmg = A.dmg * (this.tech.orbital ? 1.5 : 1);
            for (const e of this.enemies) {
              if (e.dead || e.d <= 2) continue;
              if (dist2(e.x, e.y, p.x, p.y) < Math.pow(A.r + e.def.size * 0.5, 2)) this.damage(e, dmg, 'true', p.src);
            }
            this.emit('orbitalHit', { x: p.x, y: p.y, r: A.r });
            done = true;
          }
        }
        if (done) { P[i] = P[P.length - 1]; P.pop(); }
      }
    }

    // ---------------------------------------------------------------- hero & abilities
    moveHero(x, y) { this.hero.tx = clamp(x, 30, GD.WORLD.w - 30); this.hero.ty = clamp(y, 30, GD.WORLD.h - 30); }
    heroStats() {
      const H = GD.HERO, h = this.hero;
      return { dmg: H.dmg * (1 + H.perLevel.dmg * (h.level - 1)) * (this.tech.hero2 ? 1.25 : 1), range: H.range + H.perLevel.range * (h.level - 1), cd: H.cd / (h.odT > 0 ? H.overdrive.mult : 1) };
    }
    updateHero(dt) {
      const h = this.hero; h.bob += dt;
      const dx = h.tx - h.x, dy = h.ty - h.y, d = Math.hypot(dx, dy);
      const moving = d > 3;
      if (moving) {
        const step = Math.min(d, GD.HERO.speed * dt * (d < 40 ? d / 40 + 0.2 : 1));
        h.x += dx / d * step; h.y += dy / d * step;
      }
      if (h.odT > 0) h.odT -= dt;
      const s = this.heroStats();
      h.cd -= dt;
      let tg = h.target;
      if (!tg || !this.visible(tg) || dist2(tg.x, tg.y, h.x, h.y) > s.range * s.range) tg = h.target = this.pickTarget({ x: h.x, y: h.y, priority: 'first' }, s.range);
      const want = tg ? Math.atan2(tg.y - h.y, tg.x - h.x) : moving ? Math.atan2(dy, dx) : h.ang;
      let da = want - h.ang; while (da > Math.PI) da -= Math.PI * 2; while (da < -Math.PI) da += Math.PI * 2;
      h.ang += da * Math.min(1, dt * 10);
      if (tg && h.cd <= 0) {
        h.cd = s.cd; h.shots = (h.shots || 0) + 1;
        const fire = (t) => this.projs.push({ k: 'bolt', x: h.x + Math.cos(h.ang) * 16, y: h.y + Math.sin(h.ang) * 16, tg: t, dmg: s.dmg, speed: 1100, src: h, color: '#6ff3ff', life: 1, arc: h.level >= 10 });
        fire(tg);
        if (h.level >= 4) { const t2 = this.pickTarget({ x: h.x, y: h.y, priority: 'close' }, s.range, new Set([tg])); if (t2) fire(t2); }
        if (h.level >= 7 && h.shots % 6 === 0) this.projs.push({ k: 'missile', x: h.x, y: h.y, ang: h.ang + 0.6, v: 260, tg, dmg: s.dmg * 5, splash: 45, src: h, life: 3, delay: 0, bossMult: 1, trail: 0 });
        this.emit('shot', { tower: 'hero', x: h.x, y: h.y, ang: h.ang });
      }
    }
    useAbility(key, x, y) {
      const a = this.abilities[key];
      if (!a || !a.on || a.cd > 0 || this.state === 'won' || this.state === 'lost') return false;
      a.cd = a.max;
      if (key === 'orbital') { this.projs.push({ k: 'orbital', x, y, t: GD.ABILITIES.orbital.delay, src: { type: 'orbital' } }); this.emit('orbitalMark', { x, y, r: GD.ABILITIES.orbital.r, t: GD.ABILITIES.orbital.delay }); }
      if (key === 'stasis') { const A = GD.ABILITIES.stasis; this.zones.push({ k: 'stasis', x, y, r: A.r, t: A.t, max: A.t }); this.emit('stasis', { x, y, r: A.r }); }
      if (key === 'overdrive') { this.hero.odT = GD.HERO.overdrive.t; this.emit('overdrive', { x: this.hero.x, y: this.hero.y }); }
      return true;
    }

    // ---------------------------------------------------------------- main update
    update(dt) {
      if (this.state === 'won' || this.state === 'lost') return;
      this.t += dt;
      for (const k in this.abilities) { const a = this.abilities[k]; if (a.cd > 0) a.cd = Math.max(0, a.cd - dt); }
      if (this.station.hitT > 0) this.station.hitT -= dt;

      // wave timer
      if (this.waveTimer > 0) { this.waveTimer -= dt; if (this.waveTimer <= 0) this.startWave(this.waveIdx + 1); }
      // spawns
      while (this.spawnQ.length && this.spawnQ[0].t <= this.t) {
        const s = this.spawnQ.shift();
        const e = this.spawnEnemy(s.type, s.path, 0, s.scale);
        this.emit('spawn', { x: e.x, y: e.y, size: e.def.size, boss: !!e.def.boss });
        if (e.def.boss) this.emit('boss', { enemy: s.type });
      }
      if (this.waveIdx >= 0 && !this.spawnQ.length && this.waveTimer < 0 && this.waveIdx + 1 < this.totalWaves) {
        this.waveTimer = this.waveGap; this.emit('waveReady', { index: this.waveIdx + 1 });
      }

      // reveal cloaked
      this.revealers.length = 0;
      for (const t of this.towers) {
        if (t.disabledT > 0) continue;
        if (t.type === 'rail') { const s = this.towerStats(t); this.revealers.push({ x: t.x, y: t.y, r: t.spec === 'B' ? Math.max(s.aura, s.range) : s.range }); }
      }
      this.revealers.push({ x: this.hero.x, y: this.hero.y, r: this.heroStats().range });

      // zones
      for (let i = this.zones.length - 1; i >= 0; i--) {
        const z = this.zones[i]; z.t -= dt;
        for (const e of this.enemies) {
          if (e.dead || e.d <= 2 || dist2(e.x, e.y, z.x, z.y) > z.r * z.r) continue;
          if (z.k === 'burn') this.damage(e, z.dps * dt, 'exp', z.src);
          if (z.k === 'stasis') { if (e.def.boss) { e.slow = Math.max(e.slow, 0.8); e.slowT = Math.max(e.slowT, 0.2); } else e.frozenT = Math.max(e.frozenT, 0.15); }
        }
        if (z.t <= 0) this.zones.splice(i, 1);
      }

      // enemies
      for (const e of this.enemies) {
        if (e.dead) continue;
        e.age += dt;
        if (e.hitT > 0) e.hitT -= dt;
        if (e.slowT > 0) { e.slowT -= dt; if (e.slowT <= 0) e.slow = 0; }
        if (e.vulnT > 0) { e.vulnT -= dt; if (e.vulnT <= 0) { e.vuln = 0; e.shred = 0; } }
        if (e.frozenT > 0) e.frozenT -= dt;
        if (e.stunT > 0) e.stunT -= dt;
        if (e.maxShield > 0) { e.shieldT -= dt; if (e.shieldT <= 0 && e.shield < e.maxShield) e.shield = Math.min(e.maxShield, e.shield + e.maxShield * 0.12 * dt); }
        if (e.def.regen) e.hp = Math.min(e.maxHp, e.hp + e.maxHp * e.def.regen * dt);
        const D = e.def;
        if (D.dash) { if (e.dashing > 0) e.dashing -= dt; else { e.dashT -= dt; if (e.dashT <= 0 && e.stunT <= 0 && e.frozenT <= 0) { e.dashing = D.dash.t; e.dashT = D.dash.cd; this.emit('dash', { x: e.x, y: e.y, ang: e.ang }); } } }
        if (D.heal) { e.healT -= dt; if (e.healT <= 0) { e.healT = D.heal.cd; let any = false;
          for (const o of this.enemies) if (o !== e && !o.dead && o.hp < o.maxHp && dist2(o.x, o.y, e.x, e.y) < D.heal.r * D.heal.r) { o.hp = Math.min(o.maxHp, o.hp + o.maxHp * D.heal.pct * (o.def.boss ? 0.1 : 1)); o.healedT = 0.6; any = true; }
          if (any) this.emit('heal', { x: e.x, y: e.y, r: D.heal.r }); } }
        if (D.spawn && e.d > 20) { e.spawnT -= dt; if (e.spawnT <= 0) { e.spawnT = D.spawn.cd;
          for (let i = 0; i < D.spawn.n; i++) this.spawnEnemy(D.spawn.type, e.path, Math.max(0, e.d - 10 - i * 14), this._scaleOf(e) * (D.boss ? 1 : 1), (this.rand() - 0.5) * 40);
          this.emit('launch', { x: e.x, y: e.y }); } }
        if (D.emp) e.empCharge = e.d > 30 && e.empT < 1.2 ? 1 - e.empT / 1.2 : 0;
        if (D.emp && e.d > 30) { e.empT -= dt; if (e.empT <= 0 && e.stunT <= 0) { e.empT = D.emp.cd; let n = 0;
          for (const t of this.towers) if (dist2(t.x, t.y, e.x, e.y) < D.emp.r * D.emp.r) { t.disabledT = Math.max(t.disabledT, D.emp.t); n++; }
          this.emit('emp', { x: e.x, y: e.y, r: D.emp.r, n }); } }
        if (D.phases) {
          const f = e.hp / e.maxHp;
          if ((e.phase === 0 && f < 0.66) || (e.phase === 1 && f < 0.33)) {
            e.phase++; e.cloakT = 5; e.cloak = true; e.shield = e.maxShield * 0.5;
            for (let i = 0; i < 6; i++) this.spawnEnemy('wraith', (e.path + i) % this.paths.length, Math.max(0, e.d - 30 - i * 20), this._scaleOf(e) * 0.8);
            this.emit('phase', { x: e.x, y: e.y, phase: e.phase });
          }
          if (e.cloakT > 0) { e.cloakT -= dt; if (e.cloakT <= 0) e.cloak = false; }
        }
        // cloak flicker (wraiths briefly drop cloak)
        if (D.flicker) { const per = D.flicker[0] + D.flicker[1]; e.cloak = ((e.age + e.id * 0.37) % per) < D.flicker[0]; }
        // reveal
        if (e.cloak) { e.revealed = false; for (const r of this.revealers) if (dist2(r.x, r.y, e.x, e.y) < r.r * r.r) { e.revealed = true; break; } }
        e.d += this.effSpeed(e) * dt;
        this.placeEnemy(e);
        if (e.d >= this.paths[e.path].len) {
          e.dead = true; e.leaked = true;
          const cost = D.lives || 1;
          this.lives = Math.max(0, this.lives - cost); this.stats.leaked += cost; this.station.hitT = 0.4;
          this.emit('leak', { x: e.x, y: e.y, cost, typeName: e.type });
          if (this.lives <= 0) { this.state = 'lost'; this.emit('lose', {}); }
        }
      }
      if (this.enemies.some((e) => e.dead)) this.enemies = this.enemies.filter((e) => !e.dead);

      for (const t of this.towers) this.updateTower(t, dt);
      this.updateHero(dt);
      this.updateProjs(dt);

      if (this.state === 'running' && !this.endless && this.waveIdx === this.waves.length - 1 && !this.spawnQ.length && !this.enemies.length) {
        this.state = 'won'; this.emit('win', { stars: this.stars() });
      }
    }
    snapshot() {
      return { wave: this.waveIdx, credits: this.credits, lives: this.lives, stats: this.stats,
        towers: this.towers.map((t) => ({ s: t.socket, type: t.type, level: t.level, spec: t.spec, p: t.priority, inv: t.invested, k: t.kills, d: t.dmg })),
        hero: { level: this.hero.level, xp: this.hero.xp, x: this.hero.tx, y: this.hero.ty } };
    }
    restore(snap) {
      for (const T of snap.towers) {
        const s = this.sockets[T.s]; if (!s || s.tower) continue;
        const t = { id: this.nextId++, type: T.type, level: T.level, spec: T.spec, socket: s.id, x: s.x, y: s.y, ang: -Math.PI / 2, cd: 0.3, target: null, disabledT: 0, kills: T.k || 0, dmg: T.d || 0, invested: T.inv, priority: T.p || 'first', spin: 0, beam: null, beamT: 0, freezeT: 2, recoil: 0, buildT: 0.5 };
        s.tower = t; this.towers.push(t);
      }
      this.credits = snap.credits; this.lives = snap.lives; this.stats = snap.stats;
      Object.assign(this.hero, { level: snap.hero.level, xp: snap.hero.xp, x: snap.hero.x, y: snap.hero.y, tx: snap.hero.x, ty: snap.hero.y });
      this.waveIdx = snap.wave - 1; this.waveTimer = 8; this.state = 'running';
    }
    stars() {
      if (this.state !== 'won') return 0;
      const f = this.lives / this.maxLives;
      return f >= 0.9 ? 3 : f >= 0.5 ? 2 : 1;
    }
  }

  function segDist(ax, ay, bx, by, px, py) {
    const dx = bx - ax, dy = by - ay; const l2 = dx * dx + dy * dy || 1;
    const t = clamp(((px - ax) * dx + (py - ay) * dy) / l2, 0, 1);
    return Math.hypot(ax + dx * t - px, ay + dy * t - py);
  }

  GD.Game = Game; GD.buildPath = buildPath; GD.pathAt = pathAt; GD.rng = rng;
  if (typeof module !== 'undefined') module.exports = GD;
})(typeof window !== 'undefined' ? window : globalThis);
