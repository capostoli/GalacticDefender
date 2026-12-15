/* Asset loading: Blender-rendered sprites with procedural fallbacks, plus cached glow textures. */
(function () {
  'use strict';
  const A = { img: {}, loaded: 0, total: 0, glowCache: {} };
  const SPR = 'assets/sprites/';
  const towers = ['pulse', 'rail', 'mortar', 'cryo', 'tesla', 'missile'];
  const names = ['socket', 'hero', 'station_core', 'station_ring',
    'skitter', 'raider', 'mite', 'bulwark', 'warden', 'wraith', 'brood', 'mender', 'carrier', 'lancer', 'disruptor', 'titan',
    'ravager', 'hivemother', 'leviathan',
    'planet_lava', 'planet_ice', 'planet_gas', 'planet_rock', 'planet_ocean', 'asteroid_1', 'asteroid_2', 'asteroid_3', 'asteroid_4'];
  towers.forEach((t) => { names.push('base_' + t); ['1', '2', '3', 'A', 'B'].forEach((l) => names.push(`turret_${t}_${l}`)); });

  function cv(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }

  // ---------- procedural fallbacks (used if a sprite is missing) ----------
  function fallback(name) {
    const big = /station|planet/.test(name) ? (name.startsWith('planet') ? 512 : 384) : /ravager|hivemother|leviathan/.test(name) ? 256 : 128;
    const c = cv(big, big), g = c.getContext('2d'), m = big / 2;
    g.translate(m, m);
    const GD = window.GD;
    if (name.startsWith('base_')) {
      const col = GD.TOWERS[name.slice(5)].color;
      poly(g, 8, m * 0.82, Math.PI / 8); g.fillStyle = '#2a3242'; g.fill(); g.lineWidth = 4; g.strokeStyle = '#4a5568'; g.stroke();
      poly(g, 8, m * 0.6, Math.PI / 8); g.fillStyle = '#1c2230'; g.fill();
      g.strokeStyle = col; g.lineWidth = 3; g.globalAlpha = 0.8; poly(g, 8, m * 0.72, Math.PI / 8); g.stroke();
    } else if (name.startsWith('turret_')) {
      const [, t, l] = name.split('_'); const col = GD.TOWERS[t].color;
      const s = l === 'A' || l === 'B' ? 1.15 : 0.7 + (+l) * 0.1;
      g.scale(s, s);
      g.fillStyle = '#c8d0dc'; g.strokeStyle = '#1a1f2a'; g.lineWidth = 3;
      const bars = { pulse: [[10, -8, 40, 6], [10, 2, 40, 6]], rail: [[0, -5, 58, 4], [0, 1, 58, 4]], mortar: [[0, -12, 30, 24]], missile: [[-14, -22, 36, 44]], cryo: [[0, -6, 30, 12]], tesla: [] }[t];
      for (const b of bars) { g.fillRect(b[0], b[1], b[2], b[3]); g.strokeRect(b[0], b[1], b[2], b[3]); }
      g.beginPath(); g.arc(0, 0, t === 'tesla' ? 26 : 20, 0, 7); g.fill(); g.stroke();
      g.fillStyle = col; g.beginPath(); g.arc(0, 0, 9, 0, 7); g.fill();
      if (l === 'A' || l === 'B') { g.strokeStyle = col; g.lineWidth = 3; g.beginPath(); g.arc(0, 0, 30, 0, 7); g.stroke(); }
    } else if (name === 'socket') {
      poly(g, 6, m * 0.75, 0); g.fillStyle = 'rgba(30,40,60,.9)'; g.fill(); g.strokeStyle = '#3cc8ff'; g.lineWidth = 3; g.stroke();
    } else if (name === 'hero') {
      g.fillStyle = '#dfe8f5'; g.beginPath(); g.moveTo(50, 0); g.lineTo(-30, -36); g.lineTo(-18, 0); g.lineTo(-30, 36); g.closePath(); g.fill();
      g.fillStyle = '#4fd8ff'; g.fillRect(-36, -8, 12, 16);
    } else if (name === 'station_core') {
      g.fillStyle = '#9aa6b8'; g.beginPath(); g.arc(0, 0, 80, 0, 7); g.fill();
      g.fillStyle = '#26314a'; g.beginPath(); g.arc(0, 0, 55, 0, 7); g.fill();
      g.fillStyle = '#4fe3ff'; g.beginPath(); g.arc(0, 0, 30, 0, 7); g.fill();
      for (let i = 0; i < 4; i++) { g.rotate(Math.PI / 2); g.fillStyle = '#2b4c8a'; g.fillRect(85, -18, 60, 36); }
    } else if (name === 'station_ring') {
      g.strokeStyle = '#7d889a'; g.lineWidth = 22; g.beginPath(); g.arc(0, 0, 160, 0, 7); g.stroke();
      g.strokeStyle = '#4fe3ff'; g.lineWidth = 3; g.setLineDash([10, 14]); g.beginPath(); g.arc(0, 0, 160, 0, 7); g.stroke();
    } else if (name.startsWith('planet_')) {
      const cols = { lava: ['#ff7a3c', '#3a0a05'], ice: ['#cfefff', '#1d3a5a'], gas: ['#e0b070', '#3a2410'], rock: ['#a89a88', '#231d18'], ocean: ['#4fa0ff', '#071a3a'] }[name.slice(7)];
      const gr = g.createRadialGradient(-m * 0.35, -m * 0.35, m * 0.1, 0, 0, m * 0.9);
      gr.addColorStop(0, cols[0]); gr.addColorStop(1, cols[1]);
      g.fillStyle = gr; g.beginPath(); g.arc(0, 0, m * 0.9, 0, 7); g.fill();
    } else if (name.startsWith('asteroid')) {
      g.fillStyle = '#5a5048'; g.beginPath();
      for (let i = 0; i < 10; i++) { const a = i / 10 * 7, r = m * (0.55 + Math.random() * 0.25); g.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
      g.fill();
    } else { // enemies
      const d = GD.ENEMIES[name]; const col = d ? d.color : '#f0f';
      const r = big * 0.4;
      g.fillStyle = '#2a1028'; g.strokeStyle = col; g.lineWidth = big / 40;
      g.beginPath(); g.moveTo(r, 0); g.lineTo(-r * 0.7, -r * 0.75); g.lineTo(-r * 0.4, 0); g.lineTo(-r * 0.7, r * 0.75); g.closePath(); g.fill(); g.stroke();
      g.fillStyle = col; g.beginPath(); g.arc(-r * 0.1, 0, r * 0.2, 0, 7); g.fill();
    }
    return c;
  }
  function poly(g, n, r, rot) { g.beginPath(); for (let i = 0; i < n; i++) { const a = rot + i / n * Math.PI * 2; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); } g.closePath(); }

  A.load = function (onProgress) {
    A.total = names.length + 1;
    const all = names.map((n) => new Promise((res) => {
      const im = new Image();
      im.onload = () => { A.img[n] = im; A.loaded++; onProgress && onProgress(A.loaded / A.total); res(); };
      im.onerror = () => { A.img[n] = fallback(n); A.loaded++; onProgress && onProgress(A.loaded / A.total); res(); };
      im.src = SPR + n + '.png';
    }));
    all.push(new Promise((res) => {
      const im = new Image();
      im.onload = () => { A.img.keyart = im; A.loaded++; res(); };
      im.onerror = () => { A.loaded++; res(); };
      im.src = SPR + 'keyart.png';
    }));
    return Promise.all(all);
  };
  A.get = (n) => A.img[n] || (A.img[n] = fallback(n));

  // Soft radial glow texture, cached per color.
  A.glow = function (color) {
    if (A.glowCache[color]) return A.glowCache[color];
    const c = cv(64, 64), g = c.getContext('2d');
    const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, color); gr.addColorStop(0.25, color + 'aa'); gr.addColorStop(1, color + '00');
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    // hot white core
    const gr2 = g.createRadialGradient(32, 32, 0, 32, 32, 10);
    gr2.addColorStop(0, 'rgba(255,255,255,0.9)'); gr2.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr2; g.fillRect(0, 0, 64, 64);
    return (A.glowCache[color] = c);
  };

  // Tower icon (base + turret) as data URL for UI.
  A.towerIcon = function (type, lvl = '3') {
    const key = 'icon_' + type + lvl;
    if (A.img[key]) return A.img[key];
    const c = cv(96, 96), g = c.getContext('2d');
    g.drawImage(A.get('base_' + type), 0, 0, 96, 96);
    g.translate(48, 48); g.rotate(-Math.PI / 4);
    g.drawImage(A.get(`turret_${type}_${lvl}`), -48, -48, 96, 96);
    return (A.img[key] = c.toDataURL());
  };
  A.spriteURL = function (name, size = 96) {
    const key = 'url_' + name;
    if (A.img[key]) return A.img[key];
    const c = cv(size, size), g = c.getContext('2d');
    g.translate(size / 2, size / 2); g.rotate(-Math.PI / 2);
    g.drawImage(A.get(name), -size / 2, -size / 2, size, size);
    return (A.img[key] = c.toDataURL());
  };
  A.cv = cv;
  window.Assets = A;
})();
