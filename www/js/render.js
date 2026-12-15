/* Galactic Defender — renderer (Canvas 2D) with particles & effects. */
(function () {
  'use strict';
  const GD = window.GD, A = window.Assets;
  const TAU = Math.PI * 2;

  function hexToRgb(h) { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
  function rgba(h, a) { const [r, g, b] = hexToRgb(h); return `rgba(${r},${g},${b},${a})`; }
  function hsl(h, s, l, a = 1) { return `hsla(${h},${s}%,${l}%,${a})`; }

  // value noise for nebula
  function makeNoise(seed) {
    const r = GD.rng(seed); const N = 256; const p = new Float32Array(N * N);
    for (let i = 0; i < p.length; i++) p[i] = r();
    const sm = (t) => t * t * (3 - 2 * t);
    return (x, y) => {
      const xi = Math.floor(x), yi = Math.floor(y), xf = sm(x - xi), yf = sm(y - yi);
      const a = p[(yi & 255) * N + (xi & 255)], b = p[(yi & 255) * N + ((xi + 1) & 255)];
      const c = p[((yi + 1) & 255) * N + (xi & 255)], d = p[((yi + 1) & 255) * N + ((xi + 1) & 255)];
      return a + (b - a) * xf + (c - a) * yf + (a - b - c + d) * xf * yf;
    };
  }

  class Renderer {
    constructor(canvas) {
      this.cv = canvas; this.ctx = canvas.getContext('2d', { alpha: false });
      this.parts = []; this.fx = []; this.texts = [];
      this.shake = 0; this.time = 0; this.low = false; this.flash = 0; this.stationBoom = 0; this.fireworks = 0; this.partScale = 1;
      this.twinkles = [];
      this.zoom = 1; this.cam = { x: GD.WORLD.w / 2, y: GD.WORLD.h / 2 };
      this.resize();
    }
    resize() {
      const dpr = Math.min(window.devicePixelRatio || 1, this.low ? 1 : 2);
      const w = window.innerWidth, h = window.innerHeight;
      this.cssW = w; this.cssH = h; this.dpr = dpr;
      this.cv.width = Math.round(w * dpr); this.cv.height = Math.round(h * dpr);
      const W = GD.WORLD.w, H = GD.WORLD.h;
      this.s = Math.min(w / W, h / H);
      this.ox = (w - W * this.s) / 2; this.oy = (h - H * this.s) / 2;
      if (this.game) this.buildBackground(this.game);
    }
    get k() { return this.s * this.zoom; }
    toWorld(cx, cy) { return { x: (cx - this.cssW / 2) / this.k + this.cam.x, y: (cy - this.cssH / 2) / this.k + this.cam.y }; }
    toScreen(x, y) { return { x: (x - this.cam.x) * this.k + this.cssW / 2, y: (y - this.cam.y) * this.k + this.cssH / 2 }; }
    setZoom(z, sx, sy) {
      // zoom keeping the world point under screen (sx, sy) fixed
      const before = this.toWorld(sx, sy);
      this.zoom = Math.max(1, Math.min(2.6, z));
      const after = this.toWorld(sx, sy);
      this.cam.x += before.x - after.x; this.cam.y += before.y - after.y;
      this.clampCam();
    }
    pan(dx, dy) { this.cam.x -= dx / this.k; this.cam.y -= dy / this.k; this.clampCam(); }
    clampCam() {
      // keep the view inside the area the background covers at zoom 1
      const minX = -this.ox / this.s, maxX = (this.cssW - this.ox) / this.s, minY = -this.oy / this.s, maxY = (this.cssH - this.oy) / this.s;
      const hw = this.cssW / 2 / this.k, hh = this.cssH / 2 / this.k;
      this.cam.x = Math.max(minX + hw, Math.min(maxX - hw, this.cam.x));
      this.cam.y = Math.max(minY + hh, Math.min(maxY - hh, this.cam.y));
    }
    resetView() { this.zoom = 1; this.cam.x = GD.WORLD.w / 2; this.cam.y = GD.WORLD.h / 2; }

    setGame(game) { this.resetView(); this.stationBoom = 0; this.fireworks = 0; this.game = game; this.parts.length = 0; this.fx.length = 0; this.texts.length = 0; this.buildBackground(game); }

    // ------------------------------------------------------------ background
    buildBackground(game) {
      const L = game.L, bg = L.bg || {};
      const c = A.cv(this.cv.width, this.cv.height), g = c.getContext('2d');
      const d = this.dpr;
      // base
      const base = g.createLinearGradient(0, 0, c.width, c.height);
      base.addColorStop(0, hsl(bg.hue2 || 230, 45, 5)); base.addColorStop(1, hsl(bg.hue || 210, 50, 3));
      g.fillStyle = base; g.fillRect(0, 0, c.width, c.height);
      // nebula (fbm, low-res then upscaled)
      const nw = 220, nh = Math.round(220 * c.height / c.width);
      const nc = A.cv(nw, nh), ng = nc.getContext('2d'); const id = ng.createImageData(nw, nh);
      const noise = makeNoise(L.id * 97 + 3), noise2 = makeNoise(L.id * 13 + 7);
      const [h1, h2] = [bg.hue || 210, bg.hue2 || 260];
      const c1 = hslToRgb(h1 / 360, 0.75, 0.45), c2 = hslToRgb(h2 / 360, 0.7, 0.4);
      for (let y = 0; y < nh; y++) for (let x = 0; x < nw; x++) {
        let v = 0, amp = 0.5, f = 0.018;
        for (let o = 0; o < 5; o++) { v += noise(x * f * 1.7 + 10, y * f * 1.7) * amp; amp *= 0.5; f *= 2; }
        const m = noise2(x * 0.02, y * 0.02);
        v = Math.max(0, v - 0.42) * 2.1; v = v * v;
        const i = (y * nw + x) * 4;
        id.data[i] = c1[0] * (1 - m) + c2[0] * m; id.data[i + 1] = c1[1] * (1 - m) + c2[1] * m; id.data[i + 2] = c1[2] * (1 - m) + c2[2] * m;
        id.data[i + 3] = Math.min(255, v * 255 * 0.85);
      }
      ng.putImageData(id, 0, 0);
      g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
      g.globalCompositeOperation = 'lighter';
      g.globalAlpha = 0.85; g.drawImage(nc, 0, 0, c.width, c.height);
      g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
      // stars
      const r = GD.rng(L.id * 1000 + 5);
      const nStars = Math.round(c.width * c.height / (2600 * d * d)) + 200;
      for (let i = 0; i < nStars; i++) {
        const x = r() * c.width, y = r() * c.height, s = r();
        const sz = (s < 0.93 ? 0.6 + r() * 0.8 : 1.4 + r() * 1.4) * d;
        g.fillStyle = s > 0.97 ? hsl(r() * 360, 80, 85, 0.9) : `rgba(220,230,255,${0.25 + r() * 0.6})`;
        g.fillRect(x, y, sz, sz);
        if (s > 0.985) { g.globalCompositeOperation = 'lighter'; g.drawImage(A.glow('#9fc8ff'), x - 8 * d, y - 8 * d, 16 * d, 16 * d); g.globalCompositeOperation = 'source-over'; }
      }
      this.twinkles = [];
      for (let i = 0; i < 70; i++) this.twinkles.push({ x: r() * this.cssW, y: r() * this.cssH, p: r() * TAU, s: 0.6 + r() * 1.6 });

      // world-space decorations
      g.save(); g.scale(d, d); g.translate(this.ox, this.oy); g.scale(this.s, this.s);
      if (bg.sun) {
        const [sx, sy] = bg.sun; const gr = g.createRadialGradient(sx, sy, 0, sx, sy, 700);
        gr.addColorStop(0, 'rgba(255,240,200,1)'); gr.addColorStop(0.12, 'rgba(255,180,80,.8)'); gr.addColorStop(0.4, 'rgba(255,90,30,.18)'); gr.addColorStop(1, 'rgba(255,60,0,0)');
        g.globalCompositeOperation = 'lighter'; g.fillStyle = gr; g.fillRect(sx - 800, sy - 800, 1600, 1600); g.globalCompositeOperation = 'source-over';
      }
      for (const [name, x, y, rad] of bg.planets || []) {
        g.globalCompositeOperation = 'lighter';
        const gl = g.createRadialGradient(x, y, rad * 0.8, x, y, rad * 1.5);
        gl.addColorStop(0, hsl(h1, 70, 50, 0.18)); gl.addColorStop(1, hsl(h1, 70, 50, 0));
        g.fillStyle = gl; g.beginPath(); g.arc(x, y, rad * 1.5, 0, TAU); g.fill();
        g.globalCompositeOperation = 'source-over';
        g.globalAlpha = 0.9; g.drawImage(A.get(name), x - rad * 1.12, y - rad * 1.12, rad * 2.24, rad * 2.24); g.globalAlpha = 1;
      }
      if (bg.asteroids) {
        for (let i = 0; i < bg.asteroids * 3 && i < 200; i++) {
          const x = r() * GD.WORLD.w, y = r() * GD.WORLD.h, sz = 14 + r() * 34;
          if (nearPath(game, x, y, 60 + sz) || nearSocket(game, x, y, 60)) continue;
          g.save(); g.translate(x, y); g.rotate(r() * TAU); g.globalAlpha = 0.55 + r() * 0.3;
          g.drawImage(A.get('asteroid_' + (1 + Math.floor(r() * 4))), -sz, -sz, sz * 2, sz * 2); g.restore();
        }
      }
      g.restore();
      // vignette
      const vg = g.createRadialGradient(c.width / 2, c.height / 2, Math.min(c.width, c.height) * 0.45, c.width / 2, c.height / 2, Math.max(c.width, c.height) * 0.75);
      vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,0.55)');
      g.fillStyle = vg; g.fillRect(0, 0, c.width, c.height);
      this.bg = c;
    }

    // ------------------------------------------------------------ events -> effects
    onEvent(ev) {
      const lowMul = this.low ? 0.4 : 1;
      switch (ev.type) {
        case 'hit': this.burst(ev.x, ev.y, ev.color, 3 * lowMul, 60, 0.25, 2); break;
        case 'kill': {
          const n = Math.round((8 + ev.size * 0.6) * lowMul * (ev.boss ? 4 : 1));
          this.burst(ev.x, ev.y, '#ffb05c', n, 90 + ev.size * 4, 0.6, 3);
          this.burst(ev.x, ev.y, ev.color, n, 60 + ev.size * 3, 0.8, 2.4);
          this.debris(ev.x, ev.y, Math.round((3 + ev.size / 8) * lowMul), ev.color);
          this.fx.push({ k: 'ring', x: ev.x, y: ev.y, r0: ev.size * 0.4, r1: ev.size * 2.4, color: '#ffcf7a', life: 0.35, max: 0.35, w: 3 });
          this.fx.push({ k: 'glow', x: ev.x, y: ev.y, r: ev.size * 3.5, color: '#ff9a3c', life: 0.25, max: 0.25 });
          this.text(ev.x, ev.y - 10, '+' + ev.bounty, '#ffd84f', ev.elite ? 17 : 13);
          if (ev.elite) { this.text(ev.x, ev.y - 34, 'ELITE DOWN', '#ffd84f', 15); this.fx.push({ k: 'ring', x: ev.x, y: ev.y, r0: 10, r1: ev.size * 4, color: '#ffd84f', life: 0.5, max: 0.5, w: 4 }); }
          if (ev.boss) { this.shake = 22; this.flash = 0.6; for (let i = 0; i < 6; i++) this.fx.push({ k: 'ring', x: ev.x + (Math.random() - 0.5) * 80, y: ev.y + (Math.random() - 0.5) * 80, r0: 10, r1: 160, color: '#fff2c0', life: 0.6 + i * 0.15, max: 0.6 + i * 0.15, w: 6 }); }
          else if (ev.size > 30) this.shake = Math.max(this.shake, 6);
          break;
        }
        case 'explode': {
          if (this.fx.length > 260 && ev.kind === 'bomblet') break;
          const col = ev.kind === 'nova' ? '#ffb347' : ev.kind === 'big' ? '#ff6b6b' : ev.kind === 'bomblet' ? '#ffa04f' : ev.kind === 'missile' ? '#ff7a5c' : '#ff8a3c';
          this.fx.push({ k: 'glow', x: ev.x, y: ev.y, r: ev.r * 1.6, color: col, life: 0.3, max: 0.3 });
          this.fx.push({ k: 'ring', x: ev.x, y: ev.y, r0: ev.r * 0.3, r1: ev.r, color: col, life: 0.3, max: 0.3, w: ev.kind === 'bomblet' ? 2 : 4 });
          this.burst(ev.x, ev.y, col, (ev.kind === 'bomblet' ? 4 : 12) * lowMul, ev.r * 3, 0.45, 2.6);
          if (ev.kind === 'nova' || ev.kind === 'big') this.shake = Math.max(this.shake, 5);
          break;
        }
        case 'rail':
          this.fx.push({ k: 'rail', x: ev.x, y: ev.y, ex: ev.ex, ey: ev.ey, life: 0.35, max: 0.35, crit: ev.crit, lance: ev.spec === 'A' });
          this.burst(ev.ex, ev.ey, '#d0b0ff', 6 * lowMul, 140, 0.3, 2);
          if (ev.crit) this.text(ev.ex, ev.ey - 18, 'CRIT!', '#e0c8ff', 15);
          break;
        case 'chain': this.fx.push({ k: 'chain', pts: ev.pts, life: 0.22, max: 0.22, seed: Math.random() * 1000, emp: ev.spec === 'B', hero: ev.spec === 'hero' });
          for (let i = 1; i < ev.pts.length; i++) this.burst(ev.pts[i].x, ev.pts[i].y, '#ffe14f', 3 * lowMul, 80, 0.25, 2); break;
        case 'cryoPulse': this.fx.push({ k: 'ring', x: ev.x, y: ev.y, r0: 20, r1: ev.r, color: ev.spec === 'B' ? '#c07cff' : '#7fd4ff', life: 0.5, max: 0.5, w: 3, fill: true }); break;
        case 'freeze': this.fx.push({ k: 'ring', x: ev.x, y: ev.y, r0: ev.r * 0.2, r1: ev.r, color: '#e0f8ff', life: 0.6, max: 0.6, w: 8, fill: true });
          this.burst(ev.x, ev.y, '#cff4ff', 20 * lowMul, ev.r * 2, 0.7, 2.5); break;
        case 'shieldBreak': this.fx.push({ k: 'ring', x: ev.x, y: ev.y, r0: ev.r, r1: ev.r * 2, color: '#6fd8ff', life: 0.35, max: 0.35, w: 3 });
          this.burst(ev.x, ev.y, '#8fe6ff', 10 * lowMul, 120, 0.4, 2); break;
        case 'heal': this.fx.push({ k: 'ring', x: ev.x, y: ev.y, r0: 10, r1: ev.r, color: '#5cffb0', life: 0.6, max: 0.6, w: 2 }); break;
        case 'emp': this.fx.push({ k: 'ring', x: ev.x, y: ev.y, r0: 10, r1: ev.r, color: '#4fb8ff', life: 0.5, max: 0.5, w: 5, fill: true }); this.shake = Math.max(this.shake, 3); break;
        case 'leak': this.shake = Math.max(this.shake, 8 + ev.cost); this.flash = Math.max(this.flash, 0.25);
          this.fx.push({ k: 'ring', x: this.game.station.x, y: this.game.station.y, r0: 60, r1: 150, color: '#ff4f6a', life: 0.5, max: 0.5, w: 6 });
          if (!this.low) this.fx.push({ k: 'hex', x: this.game.station.x, y: this.game.station.y, r: 150, color: '#5fd0ff', life: 0.7, max: 0.7 });
          this.text(this.game.station.x, this.game.station.y - 100, '-' + ev.cost, '#ff5f7a', 22); break;
        case 'build': case 'upgrade':
          this.fx.push({ k: 'ring', x: ev.x, y: ev.y, r0: 10, r1: 60, color: GD.TOWERS[ev.tower].color, life: 0.5, max: 0.5, w: 4 });
          this.burst(ev.x, ev.y, GD.TOWERS[ev.tower].color, 16 * lowMul, 160, 0.5, 2.2); break;
        case 'sell': this.text(ev.x, ev.y - 20, '+' + ev.amount, '#ffd84f', 16); this.burst(ev.x, ev.y, '#ffd84f', 12, 120, 0.5, 2); break;
        case 'orbitalMark': this.fx.push({ k: 'mark', x: ev.x, y: ev.y, r: ev.r, life: ev.t, max: ev.t }); break;
        case 'orbitalHit':
          this.fx.push({ k: 'beam', x: ev.x, y: ev.y, life: 0.5, max: 0.5 });
          this.fx.push({ k: 'glow', x: ev.x, y: ev.y, r: ev.r * 2.2, color: '#ffd27a', life: 0.6, max: 0.6 });
          this.fx.push({ k: 'ring', x: ev.x, y: ev.y, r0: 20, r1: ev.r * 1.4, color: '#fff0c0', life: 0.6, max: 0.6, w: 8 });
          this.burst(ev.x, ev.y, '#ffcf5c', 40 * lowMul, 380, 0.8, 3.2); this.shake = 16; this.flash = 0.35; break;
        case 'stasis': this.burst(ev.x, ev.y, '#aef0ff', 30 * lowMul, 200, 0.6, 2.5); break;
        case 'overdrive': this.fx.push({ k: 'ring', x: ev.x, y: ev.y, r0: 10, r1: 90, color: '#6ff3ff', life: 0.5, max: 0.5, w: 4 }); break;
        case 'heroLevel': this.text(ev.x, ev.y - 30, 'LEVEL ' + ev.level, '#6ff3ff', 18); this.fx.push({ k: 'ring', x: ev.x, y: ev.y, r0: 10, r1: 70, color: '#6ff3ff', life: 0.7, max: 0.7, w: 3 }); break;
        case 'dash': this.burst(ev.x, ev.y, '#ff8a5c', 8 * lowMul, 50, 0.4, 2); break;
        case 'phase': this.fx.push({ k: 'ring', x: ev.x, y: ev.y, r0: 40, r1: 400, color: '#a25cff', life: 1, max: 1, w: 10, fill: true }); this.shake = 14; break;
        case 'launch': this.burst(ev.x, ev.y, '#ff7ad9', 5 * lowMul, 60, 0.3, 2); break;
        case 'spawn': {
          // warp-in: find first on-screen point of this lane is handled by portal; flash at spawn
          this.fx.push({ k: 'ring', x: ev.x, y: ev.y, r0: ev.size * 2.5, r1: ev.size * 0.5, color: '#ff7ad9', life: 0.35, max: 0.35, w: 3 });
          break;
        }
        case 'lose': this.stationBoom = 1.6; this.shake = 30; break;
        case 'win': this.fireworks = 3.2; break;
        case 'earlyBonus': this.text(this.game.station.x, this.game.station.y - 130, '+' + ev.amount + ' EARLY BONUS', '#ffd84f', 18); break;
      }
    }
    burst(x, y, color, n, sp, life, size) {
      if (this.parts.length > 1400) return;
      n = Math.ceil(n * this.partScale);
      for (let i = 0; i < n; i++) {
        const a = Math.random() * TAU, v = sp * (0.2 + Math.random() * 0.8);
        this.parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: life * (0.5 + Math.random() * 0.5), max: life, size: size * (0.6 + Math.random() * 0.8), color, drag: 3 });
      }
    }
    debris(x, y, n, color) {
      for (let i = 0; i < n; i++) {
        const a = Math.random() * TAU, v = 40 + Math.random() * 120;
        this.parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0.8 + Math.random() * 0.6, max: 1.4, size: 2 + Math.random() * 3, color: '#9aa0b0', drag: 1.5, debris: true, rot: Math.random() * TAU, vr: (Math.random() - 0.5) * 12 });
      }
    }
    text(x, y, str, color, size) { this.texts.push({ x, y, str, color, size, life: 1, max: 1 }); if (this.texts.length > 40) this.texts.shift(); }

    // ------------------------------------------------------------ frame
    draw(game, dt, ui) {
      const g = this.ctx, d = this.dpr; this.time += dt;
      const T = this.time;
      g.setTransform(1, 0, 0, 1, 0, 0);
      let sx = 0, sy = 0;
      if (this.shake > 0 && !ui.noShake) { sx = (Math.random() - 0.5) * this.shake; sy = (Math.random() - 0.5) * this.shake; this.shake = Math.max(0, this.shake - dt * 40); }
      const z = this.zoom, Cx = this.cssW / 2, Cy = this.cssH / 2, k = this.k;
      if (this.bg) {
        g.fillStyle = '#02040a'; g.fillRect(0, 0, this.cv.width, this.cv.height);
        g.setTransform(z, 0, 0, z, d * (Cx * (1 - z) - (this.cam.x - GD.WORLD.w / 2) * this.s * z), d * (Cy * (1 - z) - (this.cam.y - GD.WORLD.h / 2) * this.s * z));
        g.drawImage(this.bg, 0, 0);
        g.setTransform(1, 0, 0, 1, 0, 0);
      } else { g.fillStyle = '#02040a'; g.fillRect(0, 0, this.cv.width, this.cv.height); }
      // twinkling stars (screen space)
      g.globalCompositeOperation = 'lighter';
      for (const s of this.twinkles) { const a = 0.5 + 0.5 * Math.sin(T * s.s * 2 + s.p); g.globalAlpha = a * 0.8; g.drawImage(A.glow('#bcd8ff'), (s.x - 4 * s.s) * d, (s.y - 4 * s.s) * d, 8 * s.s * d, 8 * s.s * d); }
      g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';

      g.setTransform(d * k, 0, 0, d * k, d * (Cx - this.cam.x * k + sx), d * (Cy - this.cam.y * k + sy));
      // lanes (drawn live so they stay crisp when zoomed)
      g.lineCap = 'round'; g.lineJoin = 'round';
      for (const [col, w] of [['rgba(70,170,255,0.06)', 92], ['rgba(4,8,18,0.72)', 58], ['rgba(90,190,255,0.32)', 50], ['rgba(6,12,26,0.92)', 46]]) {
        g.strokeStyle = col; g.lineWidth = w;
        for (const p of game.paths) { if (!p.p2d) { p.p2d = new Path2D(); p.p2d.moveTo(p.pts[0].x, p.pts[0].y); for (let i = 1; i < p.pts.length; i++) p.p2d.lineTo(p.pts[i].x, p.pts[i].y); } g.stroke(p.p2d); }
      }
      const bgDef = game.L.bg || {};
      if (bgDef.blackhole) this.drawBlackHole(g, bgDef.blackhole[0], bgDef.blackhole[1], T);

      // lane chevrons
      g.fillStyle = 'rgba(110,200,255,0.55)';
      for (const p of game.paths) {
        const off = (T * 45) % 60;
        for (let dd = off; dd < p.len; dd += 60) {
          const a = GD.pathAt(p, dd, {});
          if (a.x < -20 || a.x > 1620 || a.y < -20 || a.y > 920) continue;
          const fade = Math.min(1, dd / 200, (p.len - dd) / 120);
          g.globalAlpha = 0.45 * fade;
          g.save(); g.translate(a.x, a.y); g.rotate(a.ang);
          g.beginPath(); g.moveTo(5, 0); g.lineTo(-3, -7); g.lineTo(-6, -7); g.lineTo(2, 0); g.lineTo(-6, 7); g.lineTo(-3, 7); g.closePath(); g.fill();
          g.restore();
        }
      }
      g.globalAlpha = 1;

      // portals
      for (const p of game.paths) this.drawPortal(g, p, T, game);

      // zones
      for (const z of game.zones) {
        if (z.k === 'burn') {
          g.globalCompositeOperation = 'lighter'; g.globalAlpha = Math.min(1, z.t) * 0.6;
          g.drawImage(A.glow('#ff6a1c'), z.x - z.r * 1.3, z.y - z.r * 1.3, z.r * 2.6, z.r * 2.6);
          g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
          if (Math.random() < 0.3) this.parts.push({ x: z.x + (Math.random() - 0.5) * z.r, y: z.y + (Math.random() - 0.5) * z.r, vx: 0, vy: -30, life: 0.5, max: 0.5, size: 2.5, color: '#ffae4f', drag: 0 });
        } else if (z.k === 'stasis') {
          const a = Math.min(1, z.t * 2, (z.max - z.t) * 4);
          g.globalAlpha = a * 0.25; g.fillStyle = '#7fe0ff'; g.beginPath(); g.arc(z.x, z.y, z.r, 0, TAU); g.fill();
          g.globalAlpha = a * 0.9; g.strokeStyle = '#cff6ff'; g.lineWidth = 3; g.setLineDash([14, 8]); g.lineDashOffset = -T * 30;
          g.beginPath(); g.arc(z.x, z.y, z.r, 0, TAU); g.stroke(); g.setLineDash([]);
          hexGrid(g, z.x, z.y, z.r, a * 0.25, '#bff0ff');
          g.globalAlpha = 1;
        }
      }

      this.drawStation(g, game, T);

      // sockets
      const selSocket = ui.selSocket;
      for (const s of game.sockets) {
        if (s.tower) continue;
        const pulse = 0.75 + 0.25 * Math.sin(T * 2.5 + s.id);
        const sel = selSocket === s;
        g.globalAlpha = sel ? 1 : 0.8 * pulse;
        const sz = sel ? 90 : 78;
        g.drawImage(A.get('socket'), s.x - sz / 2, s.y - sz / 2, sz, sz);
        g.globalAlpha = 1;
      }

      // tower bases
      for (const t of game.towers) {
        const sc = t.buildT > 0 ? 1 - t.buildT * 0.8 : 1;
        const sz = 88 * sc;
        g.drawImage(A.get('base_' + t.type), t.x - sz / 2, t.y - sz / 2, sz, sz);
      }

      // enemy shadows + enemies
      for (const e of game.enemies) this.drawEnemy(g, e, T, game);

      // turrets
      for (const t of game.towers) this.drawTurret(g, t, T, game, ui);
      if (game.state !== 'won' && game.state !== 'lost') {
        // gold chevron above towers the player can afford to upgrade right now
        for (const t of game.towers) {
          const up = game.nextUpgrade(t); if (!up || Math.min(...up.map((u) => u.cost)) > game.credits || t === ui.selTower) continue;
          const bob = Math.sin(T * 4 + t.id) * 3, x = t.x, y = t.y - 50 + bob;
          g.globalAlpha = 0.9; g.fillStyle = '#ffd84f'; g.strokeStyle = 'rgba(40,24,0,.8)'; g.lineWidth = 2;
          g.beginPath(); g.moveTo(x - 8, y + 4); g.lineTo(x, y - 4); g.lineTo(x + 8, y + 4); g.lineTo(x + 8, y + 8); g.lineTo(x, y); g.lineTo(x - 8, y + 8); g.closePath(); g.stroke(); g.fill();
          g.globalAlpha = 1;
        }
        // last few ships of the final wave get a pulsing marker so stragglers are easy to find
        if (!game.endless && game.waveIdx === game.waves.length - 1 && !game.spawnQ.length && game.enemies.length && game.enemies.length <= 3) {
          for (const e of game.enemies) {
            const r = e.def.size * 1.6 + 10 + Math.sin(T * 6) * 4;
            g.globalAlpha = 0.7; g.strokeStyle = '#ff4f6a'; g.lineWidth = 2.5; g.setLineDash([8, 6]);
            g.beginPath(); g.arc(e.x, e.y, r, T * 2, T * 2 + TAU); g.stroke(); g.setLineDash([]); g.globalAlpha = 1;
          }
        }
      }

      this.drawHero(g, game.hero, T, game, ui);
      this.drawProjs(g, game, T);
      this.drawFx(g, dt, T);
      this.drawParticles(g, dt);
      if (this.stationBoom > 0) {
        this.stationBoom -= dt;
        const st = game.station;
        if (Math.random() < 0.5) {
          const x = st.x + (Math.random() - 0.5) * 260, y = st.y + (Math.random() - 0.5) * 260;
          this.onEvent({ type: 'explode', x, y, r: 40 + Math.random() * 60, kind: 'big' });
          this.debris(x, y, 6, '#9aa6b8');
        }
        if (this.stationBoom <= 0) { this.fx.push({ k: 'glow', x: st.x, y: st.y, r: 600, color: '#ffffff', life: 0.8, max: 0.8 }); this.burst(st.x, st.y, '#ffd27a', 120, 600, 1.2, 3.5); this.flash = 1; this.shake = 40; }
      }
      if (this.fireworks > 0) {
        this.fireworks -= dt;
        if (Math.random() < 0.12) {
          const cols = ['#4fe3ff', '#ffd84f', '#5cff8a', '#ff7ad9', '#b47cff'];
          const x = game.station.x + (Math.random() - 0.5) * 700, y = game.station.y + (Math.random() - 0.5) * 500;
          const c = cols[Math.floor(Math.random() * cols.length)];
          this.burst(x, y, c, 50, 320, 1.1, 2.4);
          this.fx.push({ k: 'ring', x, y, r0: 5, r1: 120, color: c, life: 0.6, max: 0.6, w: 2 });
        }
      }
      this.drawOverlays(g, game, ui, T);
      this.drawTexts(g, dt);

      // full-screen flash
      if (this.flash > 0) {
        g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = this.flash * (ui.noShake ? 0.15 : 0.5); g.fillStyle = game.lives < game.maxLives * 0.3 ? '#ff2040' : '#fff4e0';
        g.fillRect(0, 0, this.cv.width, this.cv.height); g.globalAlpha = 1; this.flash = Math.max(0, this.flash - dt * 2);
      }
      // low hull warning vignette
      if (game.lives <= game.maxLives * 0.3 && game.state !== 'won') {
        g.setTransform(1, 0, 0, 1, 0, 0);
        const c = this.cv, a = 0.25 + 0.15 * Math.sin(T * 5);
        const vg = g.createRadialGradient(c.width / 2, c.height / 2, Math.min(c.width, c.height) * 0.4, c.width / 2, c.height / 2, Math.max(c.width, c.height) * 0.7);
        vg.addColorStop(0, 'rgba(255,0,40,0)'); vg.addColorStop(1, `rgba(255,0,40,${a})`);
        g.fillStyle = vg; g.fillRect(0, 0, c.width, c.height);
      }
    }

    drawBlackHole(g, x, y, T) {
      g.save(); g.translate(x, y);
      g.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 3; i++) {
        g.save(); g.rotate(T * (0.15 + i * 0.07) + i); g.scale(1, 0.38);
        const gr = g.createRadialGradient(0, 0, 120, 0, 0, 330 - i * 40);
        gr.addColorStop(0, 'rgba(255,200,255,0)'); gr.addColorStop(0.3, `rgba(${180 + i * 30},90,255,0.25)`); gr.addColorStop(1, 'rgba(80,0,160,0)');
        g.fillStyle = gr; g.beginPath(); g.arc(0, 0, 330 - i * 40, 0, TAU); g.fill(); g.restore();
      }
      g.globalCompositeOperation = 'source-over';
      const gr = g.createRadialGradient(0, 0, 0, 0, 0, 150);
      gr.addColorStop(0, 'rgba(0,0,0,1)'); gr.addColorStop(0.55, 'rgba(0,0,0,0.95)'); gr.addColorStop(0.75, 'rgba(120,60,255,0.5)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gr; g.beginPath(); g.arc(0, 0, 150, 0, TAU); g.fill();
      g.restore();
    }

    drawPortal(g, p, T, game) {
      // find first point inside the world
      let i = 0; while (i < p.pts.length - 1 && (p.pts[i].x < 25 || p.pts[i].x > 1575 || p.pts[i].y < 25 || p.pts[i].y > 875)) i++;
      const pt = p.pts[i];
      const next = game.waveTimer > 0 || game.waveIdx < 0;
      g.save(); g.translate(pt.x, pt.y);
      g.globalCompositeOperation = 'lighter';
      g.globalAlpha = 0.7; g.drawImage(A.glow('#ff3d8a'), -70, -70, 140, 140);
      for (let k = 0; k < 3; k++) {
        g.rotate(T * (1.2 + k * 0.5));
        g.strokeStyle = k === 1 ? 'rgba(255,120,200,0.7)' : 'rgba(255,60,120,0.6)'; g.lineWidth = 3;
        g.beginPath(); g.arc(0, 0, 26 + k * 9, 0, Math.PI * 1.2); g.stroke();
      }
      g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
      g.restore();
      if (next && Math.random() < 0.2) this.parts.push({ x: pt.x, y: pt.y, vx: (Math.random() - 0.5) * 80, vy: (Math.random() - 0.5) * 80, life: 0.6, max: 0.6, size: 2, color: '#ff5fa2', drag: 1 });
    }

    drawStation(g, game, T) {
      const st = game.station; const R = 138;
      if (game.state === 'lost' && this.stationBoom <= 0) return;
      g.save(); g.translate(st.x, st.y);
      if (game.state === 'lost') g.globalAlpha = Math.random() < 0.3 ? 0.4 : 1;
      g.globalCompositeOperation = 'lighter'; g.globalAlpha = 0.5 + 0.1 * Math.sin(T * 2);
      g.drawImage(A.glow('#3ad0ff'), -R * 1.3, -R * 1.3, R * 2.6, R * 2.6);
      g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
      g.save(); g.rotate(T * 0.12); g.drawImage(A.get('station_ring'), -R, -R, R * 2, R * 2); g.restore();
      g.drawImage(A.get('station_core'), -R, -R, R * 2, R * 2);
      // shield dome
      const f = game.lives / game.maxLives;
      const hit = st.hitT > 0 ? st.hitT / 0.4 : 0;
      g.globalAlpha = 0.12 + hit * 0.5; g.strokeStyle = hit ? '#ff6a80' : '#5fe0ff'; g.lineWidth = 3;
      g.beginPath(); g.arc(0, 0, R * 0.72, 0, TAU * f); g.stroke();
      g.globalAlpha = 1;
      g.restore();
    }

    drawEnemy(g, e, T, game) {
      const D = e.def; const sz = D.size * 2.8;
      const vis = !e.cloak || e.revealed;
      g.save(); g.translate(e.x, e.y);
      // shadow
      g.globalAlpha = vis ? 0.35 : 0.08;
      g.save(); g.translate(5, 8); g.rotate(e.ang); g.filter = 'none';
      g.drawImage(A.get(e.type), -sz / 2, -sz / 2, sz, sz); g.restore();
      g.globalCompositeOperation = 'source-over';
      if (e.dashing > 0 && Math.random() < 0.8) this.parts.push({ x: e.x, y: e.y, vx: 0, vy: 0, life: 0.35, max: 0.35, size: D.size * 0.35, color: '#ff8a5c', drag: 0 });
      // engine glow
      g.globalCompositeOperation = 'lighter';
      g.globalAlpha = vis ? (e.dashing > 0 ? 1 : 0.65) : 0.15;
      const ex = -Math.cos(e.ang) * D.size * 0.9, ey = -Math.sin(e.ang) * D.size * 0.9, gs = D.size * (e.dashing > 0 ? 2.6 : 1.4);
      g.drawImage(A.glow(D.boss ? '#ff5f3c' : '#ff3d8a'), ex - gs, ey - gs, gs * 2, gs * 2);
      g.globalCompositeOperation = 'source-over';
      // body
      g.globalAlpha = vis ? 1 : 0.18 + 0.08 * Math.sin(T * 6 + e.id);
      g.save(); g.rotate(e.ang);
      const wob = (D.boss ? 1 + Math.sin(T * 1.5) * 0.01 : 1) * (e.age < 0.35 ? 0.3 + e.age * 2 : 1);
      g.scale(wob, wob);
      g.drawImage(A.get(e.type), -sz / 2, -sz / 2, sz, sz);
      if (e.hitT > 0 && vis) { g.globalCompositeOperation = 'lighter'; g.globalAlpha = e.hitT / 0.08 * 0.6; g.drawImage(A.get(e.type), -sz / 2, -sz / 2, sz, sz); g.globalCompositeOperation = 'source-over'; }
      g.restore();
      g.globalAlpha = 1;
      if (e.empCharge > 0 && vis) { const er = D.emp.r * (1 - e.empCharge * 0.85); g.globalAlpha = 0.25 + e.empCharge * 0.5; g.strokeStyle = '#4fb8ff'; g.lineWidth = 2; g.setLineDash([6, 6]); g.beginPath(); g.arc(0, 0, er, 0, TAU); g.stroke(); g.setLineDash([]); g.globalAlpha = 1; }
      if (e.elite && vis) { g.globalCompositeOperation = 'lighter'; g.globalAlpha = 0.55 + 0.25 * Math.sin(T * 6 + e.id); g.strokeStyle = '#ffd84f'; g.lineWidth = 2.5; g.beginPath(); g.arc(0, 0, D.size * 1.25, 0, TAU); g.stroke(); g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; }
      if (e.cloak && e.revealed) { g.strokeStyle = 'rgba(180,140,255,0.8)'; g.lineWidth = 1.5; g.setLineDash([4, 4]); g.beginPath(); g.arc(0, 0, D.size * 1.2, 0, TAU); g.stroke(); g.setLineDash([]); }
      // shield bubble
      if (e.shield > 0 && vis) {
        const sf = e.shield / e.maxShield;
        g.globalCompositeOperation = 'lighter';
        g.globalAlpha = 0.18 + 0.25 * sf + (e.shieldT > 2.8 ? 0.3 : 0);
        const rr = D.size * 1.35;
        const gr = g.createRadialGradient(0, 0, rr * 0.6, 0, 0, rr);
        gr.addColorStop(0, 'rgba(80,200,255,0)'); gr.addColorStop(1, 'rgba(110,220,255,0.9)');
        g.fillStyle = gr; g.beginPath(); g.arc(0, 0, rr, 0, TAU); g.fill();
        g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
      }
      // status effects
      if (e.frozenT > 0) { g.globalAlpha = 0.55; g.fillStyle = '#bff0ff'; g.beginPath(); g.arc(0, 0, D.size * 0.95, 0, TAU); g.fill(); g.globalAlpha = 1;
        g.strokeStyle = '#ffffff'; g.lineWidth = 1.5; for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; g.beginPath(); g.moveTo(Math.cos(a) * D.size * 0.4, Math.sin(a) * D.size * 0.4); g.lineTo(Math.cos(a) * D.size, Math.sin(a) * D.size); g.stroke(); } }
      else if (e.slow > 0 && vis) { g.globalAlpha = 0.3; g.fillStyle = '#7fd4ff'; g.beginPath(); g.arc(0, 0, D.size * 0.9, 0, TAU); g.fill(); g.globalAlpha = 1;
        if (Math.random() < 0.08) this.parts.push({ x: e.x, y: e.y, vx: (Math.random() - 0.5) * 30, vy: (Math.random() - 0.5) * 30, life: 0.6, max: 0.6, size: 1.8, color: '#cff4ff', drag: 1 }); }
      if (e.healedT > 0) { e.healedT -= 1 / 60; if (Math.random() < 0.3) this.parts.push({ x: e.x + (Math.random() - 0.5) * D.size, y: e.y, vx: 0, vy: -40, life: 0.5, max: 0.5, size: 2, color: '#5cffb0', drag: 0 }); }
      if (e.stunT > 0) { g.strokeStyle = '#ffe14f'; g.lineWidth = 1.5; g.beginPath(); for (let i = 0; i < 5; i++) { const a = T * 8 + i * 1.3; g.lineTo(Math.cos(a) * D.size * 1.1, Math.sin(a) * D.size * 1.1); } g.stroke(); }
      if (e.vulnT > 0) { g.globalAlpha = 0.6; g.strokeStyle = '#c07cff'; g.lineWidth = 2; g.beginPath(); g.arc(0, 0, D.size * 1.15, T * 3, T * 3 + 4); g.stroke(); g.globalAlpha = 1; }
      // bars
      if (vis && !D.boss && (e.hp < e.maxHp || e.maxShield > 0)) {
        const w = Math.max(24, D.size * 1.6), y0 = -D.size - 10;
        g.fillStyle = 'rgba(0,0,0,0.65)'; g.fillRect(-w / 2 - 1, y0 - 1, w + 2, 6);
        const hf = Math.max(0, e.hp / e.maxHp);
        g.fillStyle = hf > 0.5 ? '#5cff8a' : hf > 0.25 ? '#ffd84f' : '#ff4f6a'; g.fillRect(-w / 2, y0, w * hf, 4);
        if (e.maxShield > 0 && e.shield > 0) { g.fillStyle = '#6fd8ff'; g.fillRect(-w / 2, y0 - 4, w * e.shield / e.maxShield, 2.5); }
        if (e.armor > 0) { g.fillStyle = '#c9c9c9'; g.fillRect(-w / 2 - 6, y0 - 1, 4, 6); }
      }
      g.restore();
    }

    drawTurret(g, t, T, game, ui) {
      const lvl = t.spec || String(t.level);
      const sc = t.buildT > 0 ? 1 - t.buildT * 0.8 : 1;
      const sz = (t.spec ? 96 : 76 + t.level * 4) * sc;
      const rec = t.recoil * (t.type === 'rail' ? 7 : t.type === 'mortar' ? 5 : 3);
      g.save(); g.translate(t.x, t.y);
      if (t.type === 'tesla') {
        const ch = Math.max(0, 1 - t.cd);
        g.globalCompositeOperation = 'lighter'; g.globalAlpha = 0.3 + 0.4 * ch;
        g.drawImage(A.glow('#ffe14f'), -36, -36, 72, 72); g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
      }
      if (t.type === 'tesla' && Math.random() < 0.04 && !t.disabledT) { const a = Math.random() * TAU; this.fx.push({ k: 'chain', pts: [{ x: t.x, y: t.y }, { x: t.x + Math.cos(a) * 34, y: t.y + Math.sin(a) * 34 }], life: 0.12, max: 0.12, seed: Math.random() * 999 }); }
      if (t.type === 'cryo') { const s2 = game.towerStats(t); g.save(); g.rotate(-T * 0.2); g.globalAlpha = 0.12; g.strokeStyle = t.spec === 'B' ? '#c07cff' : '#9fe6ff'; g.lineWidth = 2; g.setLineDash([2, 14]); g.beginPath(); g.arc(0, 0, s2.range, 0, TAU); g.stroke(); g.setLineDash([]); g.globalAlpha = 1; g.restore(); }
      g.rotate(t.type === 'tesla' ? T * 0.6 : t.type === 'cryo' && !t.target ? t.ang + T * 0.3 : t.ang);
      if (t.type === 'cryo') t.ang += 0.01;
      g.translate(-rec, 0);
      // drop shadow
      g.globalAlpha = 0.35; g.drawImage(A.get(`turret_${t.type}_${lvl}`), -sz / 2 + 3, -sz / 2 + 5, sz, sz); g.globalAlpha = 1;
      g.drawImage(A.get(`turret_${t.type}_${lvl}`), -sz / 2, -sz / 2, sz, sz);
      if (t.type === 'pulse' && t.spec === 'A' && t.spin > 0) { g.globalCompositeOperation = 'lighter'; g.globalAlpha = t.spin * 0.6; g.drawImage(A.glow('#5cff8a'), 16, -14, 28, 28); g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; }
      g.restore();
      // muzzle flash
      if (t.recoil > 0.75 && t.type !== 'cryo' && t.type !== 'tesla') {
        const mx = t.x + Math.cos(t.ang) * sz * 0.48, my = t.y + Math.sin(t.ang) * sz * 0.48, ms = t.type === 'rail' ? 30 : 22;
        g.globalCompositeOperation = 'lighter'; g.globalAlpha = (t.recoil - 0.75) * 4;
        g.drawImage(A.glow(GD.TOWERS[t.type].color), mx - ms / 2, my - ms / 2, ms, ms);
        g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
      }
      // prism beam
      if (t.beam) {
        const b = t.beam, w = 2 + b.p * 7;
        g.globalCompositeOperation = 'lighter';
        g.strokeStyle = rgba('#5cff8a', 0.35); g.lineWidth = w * 3; line(g, t.x, t.y, b.x, b.y);
        g.strokeStyle = rgba('#d0ffe0', 0.9); g.lineWidth = w * 0.6 + Math.sin(T * 40); line(g, t.x, t.y, b.x, b.y);
        g.drawImage(A.glow('#5cff8a'), b.x - 18 - w * 2, b.y - 18 - w * 2, 36 + w * 4, 36 + w * 4);
        g.globalCompositeOperation = 'source-over';
      }
      // level pips
      if (!t.spec) { for (let i = 0; i < t.level; i++) { g.fillStyle = GD.TOWERS[t.type].color; g.beginPath(); g.arc(t.x - (t.level - 1) * 6 + i * 12, t.y + 40, 3.4, 0, TAU); g.fill(); } }
      else { g.fillStyle = '#ffd84f'; g.save(); g.translate(t.x, t.y + 41); g.beginPath(); for (let i = 0; i < 10; i++) { const r = i % 2 ? 2.5 : 6, a = i / 10 * TAU - Math.PI / 2; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); } g.fill(); g.restore(); }
      // EMP disabled
      if (t.disabledT > 0) {
        g.globalAlpha = 0.55; g.fillStyle = '#05101f'; g.beginPath(); g.arc(t.x, t.y, 34, 0, TAU); g.fill(); g.globalAlpha = 1;
        g.strokeStyle = '#4fb8ff'; g.lineWidth = 1.6; g.beginPath();
        for (let i = 0; i < 7; i++) { const a = Math.random() * TAU, r = 10 + Math.random() * 26; g.lineTo(t.x + Math.cos(a) * r, t.y + Math.sin(a) * r); } g.stroke();
      }
    }

    drawHero(g, h, T, game, ui) {
      const bob = Math.sin(h.bob * 3) * 2;
      g.save(); g.translate(h.x, h.y + bob);
      g.globalAlpha = 0.3; g.save(); g.translate(10, 18); g.rotate(h.ang); g.drawImage(A.get('hero'), -26, -26, 52, 52); g.restore(); g.globalAlpha = 1;
      if (ui.heroSel) { g.strokeStyle = 'rgba(111,243,255,0.8)'; g.lineWidth = 2; g.setLineDash([6, 6]); g.lineDashOffset = -T * 20; g.beginPath(); g.arc(0, 0, 34, 0, TAU); g.stroke(); g.setLineDash([]); }
      g.rotate(h.ang);
      g.globalCompositeOperation = 'lighter'; g.globalAlpha = h.odT > 0 ? 1 : 0.8;
      g.drawImage(A.glow(h.odT > 0 ? '#ffe14f' : '#6ff3ff'), -46, -14, 28, 28);
      g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
      g.drawImage(A.get('hero'), -38, -38, 76, 76);
      g.restore();
      if (Math.random() < 0.5) { const bx = h.x - Math.cos(h.ang) * 24, by = h.y - Math.sin(h.ang) * 24 + bob; this.parts.push({ x: bx, y: by, vx: -Math.cos(h.ang) * 60, vy: -Math.sin(h.ang) * 60, life: 0.3, max: 0.3, size: 2, color: h.odT > 0 ? '#ffe14f' : '#6ff3ff', drag: 2 }); }
      // level badge
      g.fillStyle = 'rgba(0,10,20,0.8)'; g.beginPath(); g.arc(h.x + 22, h.y - 22 + bob, 9, 0, TAU); g.fill();
      g.strokeStyle = '#6ff3ff'; g.lineWidth = 1.5; g.stroke();
      g.fillStyle = '#e8fbff'; g.font = '700 11px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(h.level, h.x + 22, h.y - 21.5 + bob);
    }

    drawProjs(g, game, T) {
      g.globalCompositeOperation = 'lighter';
      for (const p of game.projs) {
        if (p.k === 'bolt') {
          const a = p.ang || 0;
          g.strokeStyle = rgba(p.color, 0.9); g.lineWidth = 3;
          line(g, p.x - Math.cos(a) * 14, p.y - Math.sin(a) * 14, p.x, p.y);
          g.drawImage(A.glow(p.color), p.x - 9, p.y - 9, 18, 18);
        } else if (p.k === 'shell' || p.k === 'bomblet') {
          const big = p.k === 'shell' ? (p.spec === 'A' ? 1.6 : 1) : 0.5;
          const sy = p.y - p.h;
          g.globalCompositeOperation = 'source-over'; g.globalAlpha = 0.3; g.fillStyle = '#000'; g.beginPath(); g.arc(p.x, p.y, 5 * big, 0, TAU); g.fill(); g.globalAlpha = 1;
          g.globalCompositeOperation = 'lighter';
          const s = (14 + p.h * 0.12) * big;
          g.drawImage(A.glow('#ff8a3c'), p.x - s, sy - s, s * 2, s * 2);
          if (Math.random() < 0.5) this.parts.push({ x: p.x, y: sy, vx: 0, vy: 0, life: 0.3, max: 0.3, size: 2.5 * big, color: '#ff8a3c', drag: 0 });
        } else if (p.k === 'missile') {
          if (p.delay > 0) continue;
          const sz = p.big ? 1.8 : p.micro ? 0.6 : 1;
          g.save(); g.translate(p.x, p.y); g.rotate(p.ang);
          g.globalCompositeOperation = 'source-over';
          g.fillStyle = '#e8ecf2'; g.fillRect(-7 * sz, -2 * sz, 12 * sz, 4 * sz);
          g.fillStyle = '#ff4f6a'; g.beginPath(); g.moveTo(5 * sz, -2 * sz); g.lineTo(9 * sz, 0); g.lineTo(5 * sz, 2 * sz); g.fill();
          g.globalCompositeOperation = 'lighter';
          g.drawImage(A.glow('#ff9a5c'), -18 * sz, -7 * sz, 14 * sz, 14 * sz);
          g.restore();
          if (p.trail > 0.02) { p.trail = 0; this.parts.push({ x: p.x - Math.cos(p.ang) * 8, y: p.y - Math.sin(p.ang) * 8, vx: (Math.random() - 0.5) * 10, vy: (Math.random() - 0.5) * 10, life: 0.45, max: 0.45, size: 2.4 * sz, color: '#8a8f9c', drag: 1, smoke: true }); }
        }
      }
      g.globalCompositeOperation = 'source-over';
    }

    drawFx(g, dt, T) {
      const F = this.fx;
      for (let i = F.length - 1; i >= 0; i--) {
        const f = F[i]; f.life -= dt; if (f.life <= 0) { F.splice(i, 1); continue; }
        const k = Math.min(1, Math.max(0, 1 - f.life / f.max));
        if (f.k === 'ring') {
          const r = f.r0 + (f.r1 - f.r0) * easeOut(k);
          g.globalAlpha = 1 - k; g.strokeStyle = f.color; g.lineWidth = f.w * (1 - k * 0.5);
          g.beginPath(); g.arc(f.x, f.y, r, 0, TAU); g.stroke();
          if (f.fill) { g.globalAlpha = (1 - k) * 0.12; g.fillStyle = f.color; g.fill(); }
        } else if (f.k === 'hex') {
          // station energy-shield shimmer: hex lattice on a dome, brightest where the hit landed
          g.globalCompositeOperation = 'lighter'; g.strokeStyle = f.color; g.lineWidth = 1.6;
          const R0 = f.r, hs = 17;
          for (let row = -9; row <= 9; row++) for (let col = -9; col <= 9; col++) {
            const hx = f.x + col * hs * 1.5, hy = f.y + row * hs * 1.732 + (col & 1) * hs * 0.866;
            const d = Math.hypot(hx - f.x, hy - f.y); if (d > R0) continue;
            const wave = Math.max(0, 1 - Math.abs(d - R0 * k * 1.1) / 40);
            const a = (1 - k) * (0.12 + 0.75 * wave) * (0.4 + 0.6 * d / R0); if (a < 0.02) continue;
            g.globalAlpha = a; g.beginPath();
            for (let i = 0; i < 6; i++) { const an = i * Math.PI / 3; const px = hx + Math.cos(an) * hs * 0.9, py = hy + Math.sin(an) * hs * 0.9; i ? g.lineTo(px, py) : g.moveTo(px, py); }
            g.closePath(); g.stroke();
          }
          g.globalAlpha = (1 - k) * 0.5; g.lineWidth = 3; g.beginPath(); g.arc(f.x, f.y, R0, 0, TAU); g.stroke();
          g.globalCompositeOperation = 'source-over';
        } else if (f.k === 'glow') {
          g.globalCompositeOperation = 'lighter'; g.globalAlpha = 1 - k;
          const r = f.r * (0.6 + 0.4 * k); g.drawImage(A.glow(f.color), f.x - r, f.y - r, r * 2, r * 2);
          g.globalCompositeOperation = 'source-over';
        } else if (f.k === 'rail') {
          g.globalCompositeOperation = 'lighter';
          const w = f.lance ? 10 : 6;
          g.globalAlpha = (1 - k); g.strokeStyle = f.crit ? '#ffd0ff' : '#b47cff'; g.lineWidth = w * (1 - k) + 1; line(g, f.x, f.y, f.ex, f.ey);
          g.strokeStyle = '#ffffff'; g.lineWidth = 2 * (1 - k); line(g, f.x, f.y, f.ex, f.ey);
          g.globalCompositeOperation = 'source-over';
        } else if (f.k === 'chain') {
          g.globalCompositeOperation = 'lighter'; g.globalAlpha = 1 - k;
          const r = GD.rng((f.seed + Math.floor(T * 30)) | 0);
          for (const [col, w] of [[f.hero ? '#6ff3ff' : f.emp ? '#7fb8ff' : '#ffe14f', 5], ['#ffffff', 1.6]]) {
            g.strokeStyle = col; g.lineWidth = w; g.globalAlpha = (1 - k) * (w > 2 ? 0.45 : 1); g.beginPath();
            for (let i2 = 1; i2 < f.pts.length; i2++) {
              const a = f.pts[i2 - 1], b = f.pts[i2]; g.moveTo(a.x, a.y);
              for (let s = 1; s <= 5; s++) { const tt = s / 5; const j = s === 5 ? 0 : 12; g.lineTo(a.x + (b.x - a.x) * tt + (r() - 0.5) * j, a.y + (b.y - a.y) * tt + (r() - 0.5) * j); }
            }
            g.stroke();
          }
          g.globalCompositeOperation = 'source-over';
        } else if (f.k === 'mark') {
          g.globalAlpha = 0.5 + 0.5 * Math.sin(T * 30); g.strokeStyle = '#ff5f3c'; g.lineWidth = 3;
          g.beginPath(); g.arc(f.x, f.y, f.r * (1 - k * 0.3), 0, TAU); g.stroke();
          g.globalCompositeOperation = 'lighter'; g.globalAlpha = 0.4 + k * 0.6; g.strokeStyle = '#ffb07a'; g.lineWidth = 2 + k * 6;
          line(g, f.x, f.y - 1000, f.x, f.y); g.globalCompositeOperation = 'source-over';
          crosshair(g, f.x, f.y, 20, '#ffcf9a');
        } else if (f.k === 'beam') {
          g.globalCompositeOperation = 'lighter'; g.globalAlpha = 1 - k;
          const gr = g.createLinearGradient(f.x - 50, 0, f.x + 50, 0);
          gr.addColorStop(0, 'rgba(255,180,80,0)'); gr.addColorStop(0.5, 'rgba(255,250,220,1)'); gr.addColorStop(1, 'rgba(255,180,80,0)');
          g.fillStyle = gr; g.fillRect(f.x - 50 * (1 - k), f.y - 1000, 100 * (1 - k), 1000);
          g.globalCompositeOperation = 'source-over';
        }
        g.globalAlpha = 1;
      }
    }

    drawParticles(g, dt) {
      const P = this.parts;
      g.globalCompositeOperation = 'lighter';
      for (let i = P.length - 1; i >= 0; i--) {
        const p = P[i]; p.life -= dt;
        if (p.life <= 0) { P[i] = P[P.length - 1]; P.pop(); continue; }
        const dr = Math.max(0, 1 - p.drag * dt); p.vx *= dr; p.vy *= dr; p.x += p.vx * dt; p.y += p.vy * dt;
        const a = p.life / p.max;
        if (p.debris) {
          g.globalCompositeOperation = 'source-over'; g.globalAlpha = a; g.fillStyle = p.color;
          p.rot += p.vr * dt; g.save(); g.translate(p.x, p.y); g.rotate(p.rot); g.fillRect(-p.size, -p.size / 2, p.size * 2, p.size); g.restore();
          g.globalCompositeOperation = 'lighter';
        } else if (p.smoke) {
          g.globalCompositeOperation = 'source-over'; g.globalAlpha = a * 0.35; g.fillStyle = p.color;
          const s = p.size * (2 - a); g.beginPath(); g.arc(p.x, p.y, s, 0, TAU); g.fill();
          g.globalCompositeOperation = 'lighter';
        } else {
          g.globalAlpha = a; const s = p.size * 3;
          g.drawImage(A.glow(p.color), p.x - s, p.y - s, s * 2, s * 2);
        }
      }
      g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
    }

    drawOverlays(g, game, ui, T) {
      // range preview
      const rangeOf = (r, x, y, col) => {
        g.globalAlpha = 0.12; g.fillStyle = col; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
        g.globalAlpha = 0.7; g.strokeStyle = col; g.lineWidth = 2; g.setLineDash([10, 8]); g.lineDashOffset = -T * 20;
        g.beginPath(); g.arc(x, y, r, 0, TAU); g.stroke(); g.setLineDash([]); g.globalAlpha = 1;
      };
      if (ui.preview) rangeOf(ui.preview.range, ui.preview.x, ui.preview.y, ui.preview.color);
      if (ui.selTower) {
        const t = ui.selTower, s = game.towerStats(t);
        if (t.target && !t.target.dead) { g.globalAlpha = 0.5; g.strokeStyle = GD.TOWERS[t.type].color; g.lineWidth = 1.5; g.setLineDash([3, 5]); line(g, t.x, t.y, t.target.x, t.target.y); g.setLineDash([]); crosshair(g, t.target.x, t.target.y, 14, GD.TOWERS[t.type].color); g.globalAlpha = 1; }
        rangeOf(s.range, t.x, t.y, GD.TOWERS[t.type].color);
        if (s.aura) { g.globalAlpha = 0.5; g.strokeStyle = '#e0c8ff'; g.setLineDash([3, 6]); g.beginPath(); g.arc(t.x, t.y, s.aura, 0, TAU); g.stroke(); g.setLineDash([]); g.globalAlpha = 1; }
      }
      if (ui.heroSel) rangeOf(game.heroStats().range, game.hero.x, game.hero.y, '#6ff3ff');
      if (ui.heroMove) { g.strokeStyle = '#6ff3ff'; g.lineWidth = 2; g.globalAlpha = 0.8; g.setLineDash([4, 6]); line(g, game.hero.x, game.hero.y, game.hero.tx, game.hero.ty); g.setLineDash([]); g.globalAlpha = 1; }
      const h = game.hero;
      if (Math.hypot(h.tx - h.x, h.ty - h.y) > 8) { g.globalAlpha = 0.8; crosshair(g, h.tx, h.ty, 12, '#6ff3ff'); g.globalAlpha = 1; }
      if (ui.aim) {
        const a = ui.aim; const r = a.key === 'orbital' ? GD.ABILITIES.orbital.r : GD.ABILITIES.stasis.r;
        if (a.x != null) { rangeOf(r, a.x, a.y, a.key === 'orbital' ? '#ff8a3c' : '#7fe0ff'); crosshair(g, a.x, a.y, 18, '#ffffff'); }
      }
    }

    drawTexts(g, dt) {
      g.textAlign = 'center'; g.textBaseline = 'middle';
      for (let i = this.texts.length - 1; i >= 0; i--) {
        const t = this.texts[i]; t.life -= dt; if (t.life <= 0) { this.texts.splice(i, 1); continue; }
        const k = 1 - t.life / t.max;
        const sc = k < 0.15 ? 0.6 + k / 0.15 * 0.5 : 1.1 - (k - 0.15) * 0.15;
        g.globalAlpha = Math.min(1, t.life * 2.5);
        g.font = `800 ${Math.round(t.size * sc)}px system-ui, sans-serif`;
        const y = t.y - k * 34;
        g.lineWidth = 3.5; g.strokeStyle = 'rgba(0,0,0,0.85)'; g.strokeText(t.str, t.x, y);
        g.fillStyle = t.color; g.fillText(t.str, t.x, y);
      }
      g.globalAlpha = 1;
    }
  }

  function line(g, x1, y1, x2, y2) { g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke(); }
  function crosshair(g, x, y, r, col) { g.strokeStyle = col; g.lineWidth = 2; g.beginPath(); g.arc(x, y, r * 0.5, 0, TAU); g.moveTo(x - r, y); g.lineTo(x - r * 0.3, y); g.moveTo(x + r * 0.3, y); g.lineTo(x + r, y); g.moveTo(x, y - r); g.lineTo(x, y - r * 0.3); g.moveTo(x, y + r * 0.3); g.lineTo(x, y + r); g.stroke(); }
  function easeOut(t) { return 1 - Math.pow(1 - t, 3); }
  function tracePath(g, p) { g.beginPath(); g.moveTo(p.pts[0].x, p.pts[0].y); for (let i = 1; i < p.pts.length; i++) g.lineTo(p.pts[i].x, p.pts[i].y); }
  function nearPath(game, x, y, r) { for (const p of game.paths) for (let i = 0; i < p.pts.length; i += 3) { const dx = p.pts[i].x - x, dy = p.pts[i].y - y; if (dx * dx + dy * dy < r * r) return true; } const st = game.station; return Math.hypot(st.x - x, st.y - y) < r + 150; }
  function nearSocket(game, x, y, r) { return game.sockets.some((s) => Math.hypot(s.x - x, s.y - y) < r); }
  function hexGrid(g, cx, cy, R, a, col) {
    g.save(); g.beginPath(); g.arc(cx, cy, R, 0, TAU); g.clip();
    g.globalAlpha = a; g.strokeStyle = col; g.lineWidth = 1;
    const s = 18, h = s * Math.sqrt(3);
    g.beginPath();
    for (let y = cy - R - h; y < cy + R + h; y += h) for (let x = cx - R - s * 3; x < cx + R + s * 3; x += s * 3) {
      for (const [ox, oy] of [[0, 0], [s * 1.5, h / 2]]) { const px = x + ox, py = y + oy; for (let i = 0; i <= 6; i++) { const an = i / 6 * TAU; const fn = i ? 'lineTo' : 'moveTo'; g[fn](px + Math.cos(an) * s, py + Math.sin(an) * s); } }
    }
    g.stroke(); g.restore();
  }
  function hslToRgb(h, s, l) {
    let r, g, b;
    const hue2rgb = (p, q, t) => { if (t < 0) t += 1; if (t > 1) t -= 1; if (t < 1 / 6) return p + (q - p) * 6 * t; if (t < 1 / 2) return q; if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6; return p; };
    const q = l < 0.5 ? l * (1 + s) : l + s - l * s, p = 2 * l - q;
    r = hue2rgb(p, q, h + 1 / 3); g = hue2rgb(p, q, h); b = hue2rgb(p, q, h - 1 / 3);
    return [r * 255, g * 255, b * 255];
  }

  window.Renderer = Renderer;
})();
