/* Galactic Defender — app controller: screens, HUD, input, save data. */
(function () {
  'use strict';
  const GD = window.GD, A = window.Assets, Snd = window.Sound;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));

  // ------------------------------------------------------------ save
  const SAVE_KEY = 'gd_save_v1';
  const defSave = () => ({ stars: {}, vet: {}, tech: {}, endless: {}, seen: {}, settings: { sfx: 0.7, music: 0.5, low: false, shake: true }, tutorial: false });
  let save;
  try { save = Object.assign(defSave(), JSON.parse(localStorage.getItem(SAVE_KEY) || '{}')); } catch (e) { save = defSave(); }
  save.settings = Object.assign(defSave().settings, save.settings);
  save.medals = save.medals || {}; save.life = Object.assign({ kills: 0, wraiths: 0, bosses: {}, specs: {} }, save.life || {});
  const persist = () => { try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch (e) { /* storage full / disabled */ } };
  const totalStars = () => Object.values(save.stars).reduce((a, b) => a + b, 0) + Object.keys(save.vet).length + Object.keys(save.medals || {}).length;
  const spentStars = () => GD.TECH.filter((t) => save.tech[t.id]).reduce((a, t) => a + t.cost, 0);
  const freeStars = () => totalStars() - spentStars();
  const maxUnlocked = () => { let m = 1; for (const L of GD.LEVELS) if (save.stars[L.id]) m = Math.max(m, L.id + 1); return Math.min(m, GD.LEVELS.length); };

  // ------------------------------------------------------------ state
  const canvas = $('#game');
  const R = new window.Renderer(canvas);
  let game = null, speed = 1, paused = false, screen = 'loading', prevScreen = 'title', lastT = 0;
  const ui = { selSocket: null, selTower: null, heroSel: false, aim: null, preview: null, armed: null, noShake: !save.settings.shake };
  let curLevel = 1, curMode = 'normal';
  R.low = save.settings.low;

  // fill static icon slots
  function fillIcons(root = document) { $$('.ic-slot', root).forEach((el) => { el.outerHTML = window.icon(el.dataset.icon); }); }
  fillIcons();

  // ------------------------------------------------------------ screens
  function show(name) {
    if (name !== 'settings') { prevScreen = screen === 'settings' ? prevScreen : screen; }
    if (name === 'settings') return openSettings();
    $$('.screen').forEach((s) => s.classList.toggle('show', s.id === 'scr-' + name || (name === 'game' && s.id === 'hud')));
    canvas.style.visibility = name === 'game' ? 'visible' : 'hidden';
    $('#menubg').style.visibility = name === 'game' ? 'hidden' : 'visible';
    screen = name;
    if (name === 'title') renderTitle();
    if (name === 'map') renderMap();
    if (name === 'tech') renderTech();
    if (name === 'data') renderData('towers');
    if (name !== 'game') { Snd.startMusic('menu'); Snd.intensity = 0; }
  }
  document.addEventListener('click', (e) => {
    const go = e.target.closest('[data-go]'); if (go) { Snd.init(); Snd.play('click'); show(go.dataset.go); }
    const back = e.target.closest('[data-back]'); if (back) { Snd.play('click'); show(lastMenu || 'map'); }
  });
  let lastMenu = 'map';

  // ------------------------------------------------------------ menu background (animated starfield)
  const mb = $('#menubg'), mg = mb.getContext('2d'); let mstars = [];
  function sizeMenuBg() {
    const d = Math.min(2, window.devicePixelRatio || 1); mb.width = innerWidth * d; mb.height = innerHeight * d;
    mstars = Array.from({ length: 260 }, () => ({ x: Math.random(), y: Math.random(), z: Math.random(), h: Math.random() }));
  }
  function drawMenuBg(t) {
    const w = mb.width, h = mb.height;
    const g = mg.createRadialGradient(w * 0.7, h * 0.3, 0, w * 0.5, h * 0.5, Math.max(w, h));
    g.addColorStop(0, '#0f1f45'); g.addColorStop(0.5, '#060b1c'); g.addColorStop(1, '#02040a');
    mg.fillStyle = g; mg.fillRect(0, 0, w, h);
    mg.globalCompositeOperation = 'lighter';
    const neb = [[0.2, 0.7, '#5a1a8a'], [0.8, 0.25, '#0a4a8a'], [0.55, 0.9, '#8a1a4a']];
    for (const [x, y, c] of neb) { const r = Math.max(w, h) * 0.45; const gr = mg.createRadialGradient(w * x + Math.sin(t * 0.05) * 40, h * y, 0, w * x, h * y, r); gr.addColorStop(0, c + '55'); gr.addColorStop(1, c + '00'); mg.fillStyle = gr; mg.fillRect(0, 0, w, h); }
    for (const s of mstars) {
      s.x -= (0.00004 + s.z * 0.00025); if (s.x < 0) { s.x = 1; s.y = Math.random(); }
      const a = 0.3 + s.z * 0.7 * (0.7 + 0.3 * Math.sin(t * 2 + s.h * 50));
      mg.fillStyle = `rgba(200,220,255,${a})`; const sz = (0.5 + s.z * 1.8) * (mb.width / innerWidth);
      mg.fillRect(s.x * w, s.y * h, sz * (1 + s.z * 2), sz);
    }
    mg.globalCompositeOperation = 'source-over';
  }

  // ------------------------------------------------------------ TITLE
  function renderTitle() {
    let res = null; try { res = JSON.parse(localStorage.getItem('gd_resume') || 'null'); } catch (e) { res = null; }
    const rb = $('#bResume');
    if (res && res.snap && res.mode !== 'daily') {
      rb.style.display = ''; rb.innerHTML = `${window.icon('retry')} Resume · ${GD.LEVELS[res.level - 1].name} · wave ${(res.snap.wave | 0) + 1}`;
      rb.onclick = () => { Snd.init(); Snd.play('click'); startLevel(res.level, res.mode, res.snap); };
    } else rb.style.display = 'none';
    $('#titleStars').innerHTML = totalStars() ? `${window.icon('star')} ${totalStars()} stars · ${window.icon('trophy')} ${Object.keys(save.medals).length}/${GD.MEDALS.length} medals` : '';
    if (A.img.keyart) $('#keyart').style.backgroundImage = `url(${A.img.keyart.src})`;
  }

  // ------------------------------------------------------------ SECTOR MAP
  const NODE_POS = [[10, 72], [20, 45], [31, 70], [40, 38], [50, 64], [60, 32], [68, 62], [77, 36], [84, 64], [91, 30]];
  const PLANET_OF = ['planet_rock', 'planet_lava', 'planet_ice', 'planet_gas', 'planet_lava', 'planet_ocean', 'planet_ice', 'planet_lava', 'planet_gas', 'planet_rock'];
  let selLevel = null;
  function renderMap() {
    lastMenu = 'map';
    const gal = $('#galaxy'), mu = maxUnlocked();
    $$('.node', gal).forEach((n) => n.remove());
    $('#mapStars').innerHTML = `${window.icon('star')} ${totalStars()}`;
    $('#techBadge').textContent = freeStars() > 0 ? freeStars() : '';
    let links = '';
    const W = gal.clientWidth || innerWidth, H = gal.clientHeight || innerHeight;
    const panelW = $('#sectorPanel').classList.contains('show') ? $('#sectorPanel').offsetWidth + 30 : 0;
    const usable = W - panelW;
    const pos = NODE_POS.map(([x, y]) => [(x - 4) / 92 * (usable - 60) + 40, (14 + y * 0.82) * H / 100]);
    GD.LEVELS.forEach((L, i) => {
      const [x, y] = pos[i];
      if (i > 0) { const [px, py] = pos[i - 1]; const mx = (px + x) / 2, my = (py + y) / 2 - 30; links += `<path class="${L.id <= mu ? '' : 'locked'}" d="M${px},${py} Q${mx},${my} ${x},${y}"/>`; }
      const st = save.stars[L.id] || 0;
      const n = document.createElement('button');
      n.className = 'node' + (L.id > mu ? ' locked' : '') + (L.id === mu && !save.stars[L.id] ? ' cur' : '') + (selLevel === L.id ? ' sel' : '');
      n.style.left = x + 'px'; n.style.top = y + 'px';
      n.innerHTML = `<div class="orb" style="background-image:url(${A.spriteURL(PLANET_OF[i], 128)})"><span class="num">${L.id}</span>${L.bg.boss || [5, 9, 10].includes(L.id) ? `<span class="boss">${window.ICONS.skull}</span>` : ''}</div>
        <div class="nm">${L.name}</div>
        <div class="st">${[1, 2, 3].map((k) => window.icon('star', k <= st ? '' : 'off')).join('')}${save.vet[L.id] ? window.icon('star', 'vet') : ''}</div>`;
      n.onclick = () => { Snd.play('select'); selLevel = L.id; openSector(L.id); renderMap(); };
      gal.appendChild(n);
    });
    $('#galaxyLinks').innerHTML = links;
  }
  function openSector(id) {
    const L = GD.LEVELS[id - 1], p = $('#sectorPanel'), first = GD.firstAppearance();
    const types = [...new Set(L.waves.flatMap((w) => GD.parseWave(w).map((g) => g.type)))];
    const newT = (first[id] || []).map((f) => f.type);
    const cleared = !!save.stars[id];
    const newTowers = GD.TOWER_ORDER.filter((k) => GD.TOWERS[k].unlock === id);
    p.innerHTML = `<div class="label">Sector ${id}</div><h3>${L.name}</h3><div class="sub">${L.sub}</div>
      <div class="label">Threats detected</div>
      <div class="threats">${types.map((t) => `<div class="th ${newT.includes(t) ? 'new' : ''}" title="${GD.ENEMIES[t].name}"><img src="${A.spriteURL(t, 72)}"></div>`).join('')}</div>
      ${newTowers.length ? `<div class="label">New tower</div><div class="threats">${newTowers.map((k) => `<div class="th" style="border-color:${GD.TOWERS[k].color}55;background:${GD.TOWERS[k].color}14"><img src="${A.towerIcon(k, '1')}"></div><div class="sub" style="align-self:center">${GD.TOWERS[k].name}</div>`).join('')}</div>` : ''}
      ${id === 3 ? '<div class="sub">⚡ Tower specializations and Stasis Field unlocked.</div>' : ''}
      <div class="sub">${L.waves.length} waves · Best: ${'★'.repeat(save.stars[id] || 0) || '—'}${save.endless[id] ? ` · Endless record: wave ${save.endless[id]}` : ''}</div>
      <div class="modes">
        <button class="btn primary" data-mode="normal">${window.icon('play')} Defend</button>
        <div class="row2"><button class="btn" data-mode="veteran" ${cleared ? '' : 'disabled'} title="Half hull, tougher foes, +1 star">${window.icon('skull')} Veteran</button>
        <button class="btn" data-mode="endless" ${cleared ? '' : 'disabled'} title="Endless waves">${window.icon('endless')} Endless</button></div>
        ${cleared ? '' : '<div class="sub" style="font-size:11px">Clear the sector to unlock Veteran (+1★) and Endless.</div>'}
      </div>`;
    p.classList.add('show');
    $$('[data-mode]', p).forEach((b) => b.onclick = () => { Snd.play('click'); startLevel(id, b.dataset.mode); });
  }

  // ------------------------------------------------------------ DAILY OPS
  function dailyStreak() {
    const d = save.daily || {}; let n = 0; const day = new Date();
    if (!d[today()]) day.setDate(day.getDate() - 1); // streak still alive if yesterday was done
    for (;;) { const k = `${day.getFullYear()}-${day.getMonth() + 1}-${day.getDate()}`; if (!d[k]) break; n++; day.setDate(day.getDate() - 1); }
    return n;
  }
  $('#bDaily').onclick = () => {
    Snd.init(); Snd.play('click');
    if (maxUnlocked() < 2) { toast('Clear Sector 1 to unlock Daily Ops'); return; }
    const op = GD.dailyOps(today(), maxUnlocked()), L = GD.LEVELS[op.level - 1], best = (save.daily || {})[today()];
    modal(`<div class="kicker" style="color:var(--gold);letter-spacing:.4em;font-weight:900;font-size:12px">DAILY OPS · ${today()}</div><h3>${L.name}</h3>
      <p>A new mission every day with special rules. Same mission for every commander.</p>
      <div class="mods">${op.mods.map((k) => `<div class="mod">${window.icon(GD.MODS[k].icon)}<b>${GD.MODS[k].name}</b><small>${GD.MODS[k].desc}${k === 'banned' ? ': ' + op.banned.map((t) => GD.TOWERS[t].name).join(', ') : ''}</small></div>`).join('')}</div>
      ${best ? `<p style="color:var(--gold)">Today's best: ${'★'.repeat(best)}</p>` : ''}${dailyStreak() > 1 ? `<p style="color:var(--gold)">${window.icon('star')} ${dailyStreak()}-day streak — keep it going!</p>` : ''}
      <div class="btns"><button class="btn gold" id="dGo">${window.icon('play')} Deploy</button><button class="btn ghost" id="dNo">Later</button></div>`);
    $('#dGo').onclick = () => { closeModal(); startLevel(op.level, 'daily'); };
    $('#dNo').onclick = () => { Snd.play('click'); closeModal(); };
  };

  // ------------------------------------------------------------ TECH
  const TECH_ICON = { credits1: 'credits', credits2: 'credits', hull1: 'hull', refund: 'sell', pulse: 'damage', mortar: 'damage', cryo: 'stasis', rail: 'target', tesla: 'overdrive', missile: 'damage', orbital: 'orbital', cooldown: 'rate', hero1: 'hero', hero2: 'hero', bounty: 'credits', early: 'incoming' };
  function renderTech() {
    $('#techStars').innerHTML = `${window.icon('star')} ${freeStars()} available`;
    const cols = ['Logistics', 'Weapons', 'Command'];
    $('#techGrid').innerHTML = cols.map((c, ci) => `<div class="tcol"><h4>${c}</h4>${GD.TECH.filter((t) => t.col === ci).map((t) => {
      const owned = save.tech[t.id], locked = t.req && !save.tech[t.req], cant = !owned && (locked || freeStars() < t.cost);
      return `<button class="tnode ${owned ? 'owned' : ''} ${locked ? 'locked' : ''} ${cant ? 'cant' : ''}" data-tech="${t.id}">
        <span class="ti">${window.icon(owned ? 'check' : TECH_ICON[t.id] || 'tech')}</span>
        <span class="tt"><b>${t.name}</b><small>${t.desc}${locked ? ' · requires ' + GD.TECH.find((x) => x.id === t.req).name : ''}</small></span>
        <span class="cost">${owned ? '' : t.cost + window.icon('star')}</span></button>`;
    }).join('')}</div>`).join('');
    $$('[data-tech]').forEach((b) => b.onclick = () => {
      const t = GD.TECH.find((x) => x.id === b.dataset.tech);
      if (save.tech[t.id]) return;
      if ((t.req && !save.tech[t.req]) || freeStars() < t.cost) { Snd.play('deny'); toast(freeStars() < t.cost ? 'Not enough stars — earn more by defending sectors' : 'Research the prerequisite first'); return; }
      save.tech[t.id] = true; persist(); Snd.play('upgrade'); renderTech();
    });
  }
  $('#techReset').onclick = () => { save.tech = {}; persist(); Snd.play('sell'); renderTech(); };
  // track where tech/data opened from
  $$('[data-go="tech"],[data-go="data"]').forEach((b) => b.addEventListener('click', () => { lastMenu = prevScreen === 'map' ? 'map' : 'title'; }, true));

  // ------------------------------------------------------------ DATABANK
  function tagsFor(d) {
    const t = [];
    if (d.boss) t.push(['boss', 'skull', 'Boss']);
    if (d.armor) t.push(['armor', 'armor', `Armor ${Math.round(d.armor * 100)}%`]);
    if (d.shield) t.push(['shield', 'shield', `Shield ${d.shield}`]);
    if (d.cloak) t.push(['cloak', 'eye', 'Cloaked']);
    if (d.speed >= 70) t.push(['fast', 'speed', 'Fast']);
    if (d.heal) t.push(['', 'hull', 'Healer']);
    if (d.spawn) t.push(['', 'incoming', 'Spawner']);
    if (d.split) t.push(['', 'incoming', 'Splits']);
    if (d.emp) t.push(['shield', 'overdrive', 'EMP']);
    if (d.dash) t.push(['fast', 'speed', 'Dash']);
    return t.map(([c, i, l]) => `<span class="tag ${c}">${window.icon(i)}${l}</span>`).join('');
  }
  function counterFor(d) {
    const c = [];
    if (d.cloak) c.push('needs detection — Railgun, Hunter Sentinel or the Vanguard');
    if (d.shield) c.push('Energy (Pulse, Tesla) strips shields 1.5× faster');
    if (d.armor >= 0.4) c.push('Railguns pierce armor; Cryo freeze adds +50% damage');
    else if (d.armor) c.push('Energy ignores its armor');
    if (d.heal) c.push('kill it first — set a Railgun to Strong');
    if (d.spawn || d.split) c.push('Mortar or Tesla splash clears the swarm');
    if (d.emp) c.push('spread towers out; kill it before the EMP charges');
    if (d.speed >= 70 || d.dash) c.push('Cryo slows it into your kill zone');
    if (d.boss) c.push('save Orbital Strike and Overdrive for it');
    if (!c.length) c.push('anything — Pulse Turrets and Mortars handle it well');
    return c.slice(0, 3).join(' · ');
  }
  function renderData(tab) {
    $$('.tab').forEach((b) => b.classList.toggle('on', b.dataset.tab === tab));
    const body = $('#dataBody');
    if (tab === 'towers') {
      body.innerHTML = GD.TOWER_ORDER.map((k) => { const T = GD.TOWERS[k];
        return `<div class="dcard panel"><img src="${A.towerIcon(k, '3')}"><div><h5 style="color:${T.color}">${T.name}</h5><p>${T.role}</p>
        <div class="tags"><span class="tag">${GD.DMG[T.dmgType].label}</span><span class="tag">${window.icon('credits')}${T.lv[0].cost}</span><span class="tag">Unlocks sector ${T.unlock}</span></div>
        <p style="margin-top:6px"><b style="color:var(--gold)">${T.A.name}</b> — ${T.A.desc}<br><b style="color:var(--gold)">${T.B.name}</b> — ${T.B.desc}</p>
        <table class="lvt"><tr><th></th><th>Cost</th><th>Damage</th><th>Range</th></tr>${T.lv.map((l, i) => `<tr><td>Lv ${i + 1}</td><td>${l.cost}</td><td>${l.dmg != null ? l.dmg : l.dps != null ? l.dps + '/s' : '—'}</td><td>${l.range}</td></tr>`).join('')}</table></div></div>`; }).join('');
    } else if (tab === 'enemies') {
      body.innerHTML = Object.entries(GD.ENEMIES).map(([k, d]) => { const seen = save.seen[k];
        return `<div class="dcard panel enemy ${seen ? '' : 'unknown'}"><img src="${A.spriteURL(k, 96)}"><div><h5>${seen ? d.name : 'Unknown signal'}</h5><p>${seen ? d.desc : 'Encounter this ship in battle to analyze it.'}</p>
        ${seen ? `<div class="tags"><span class="tag">${window.icon('hull')}HP ${d.hp}</span><span class="tag">${window.icon('credits')}${d.bounty}</span>${tagsFor(d)}</div><p class="counter">${window.icon('target')} <b>Counter:</b> ${counterFor(d)}</p>` : ''}</div></div>`; }).join('');
    } else if (tab === 'records') {
      const L = save.life, bossN = Object.keys(L.bosses).length;
      const rows = [['skull', 'Ships destroyed', L.kills], ['eye', 'Wraiths uncloaked & destroyed', L.wraiths], ['incoming', 'Capital ships defeated', `${bossN} / 3`],
        ['star', 'Stars earned', totalStars()], ['trophy', 'Medals', `${Object.keys(save.medals).length} / ${GD.MEDALS.length}`], ['up', 'Specializations fielded', `${Object.keys(L.specs).length} / 12`],
        ['wave', 'Missions won', L.wins || 0], ['hull', 'Missions lost', L.losses || 0]];
      const best = GD.LEVELS.filter((l) => save.endless[l.id]).map((l) => `<tr><td>${l.name}</td><td>${save.endless[l.id]} waves</td></tr>`).join('');
      body.innerHTML = `<div class="guide panel records">${rows.map(([i, l, v]) => `<div class="rec">${window.icon(i)}<span>${l}</span><b>${v}</b></div>`).join('')}
        <h5>Last Stand records</h5>${best ? `<table class="lvt">${best}</table>` : '<p>No Last Stand runs yet — win a sector to unlock it.</p>'}</div>`;
    } else if (tab === 'medals') {
      const n = Object.keys(save.medals).length;
      body.innerHTML = `<div class="guide panel" style="padding:10px 16px">${n} / ${GD.MEDALS.length} medals · each medal grants +1 ★ for Research</div>` + GD.MEDALS.map((md) => { const got = save.medals[md.id];
        return `<div class="dcard panel medal ${got ? 'got' : ''}"><span class="mi">${window.icon(md.icon)}</span><div><h5>${md.name}</h5><p>${md.desc}</p>${got ? '<span class="tag spec">' + window.icon('check') + ' Earned</span>' : ''}</div></div>`; }).join('');
    } else {
      body.innerHTML = `<div class="guide panel">
        <h5>Building</h5>Tap a glowing socket, pick a tower, tap it again to confirm. Tap a tower to upgrade, specialize (from Sector 3) or sell it. Its targeting mode (First / Last / Strong / Close) is the button on the left.
        <h5>Damage types</h5><b>Energy</b> (Pulse, Tesla, Vanguard) ignores armor and deals 1.5× to shields. <b>Kinetic</b> (Railgun) is weak vs shields but railguns pierce armor. <b>Explosive</b> (Mortar, Missile) hits groups but is reduced by armor. <b>Cryo</b> slows; frozen ships take +50% damage.
        <h5>Cloak</h5>Wraiths are invisible to towers. Railguns, Hunter Sentinels and the Vanguard reveal them within their range.
        <h5>Waves</h5>Tap the red portal button to see the next wave. Calling it early pays bonus credits and charges your abilities.
        <h5>Vanguard</h5>Tap your interceptor (or its portrait), then tap anywhere to fly there. It gains levels during a mission and reveals cloaked ships.
        <h5>Stars</h5>Lose ≤10% hull for 3 stars. Beat a sector on Veteran for a 4th. Spend stars on Research — you can reset research for free at any time.</div>`;
    }
  }
  $$('.tab').forEach((b) => b.onclick = () => { Snd.play('click'); renderData(b.dataset.tab); });

  // ------------------------------------------------------------ SETTINGS
  function openSettings(inGame) {
    const s = save.settings;
    modal(`<h3>Settings</h3><div class="settings-list">
      <div class="setrow"><label>${window.icon('music')} Music</label><input type="range" min="0" max="1" step="0.05" value="${s.music}" id="sMusic"></div>
      <div class="setrow"><label>${window.icon('sfx')} Sound FX</label><input type="range" min="0" max="1" step="0.05" value="${s.sfx}" id="sSfx"></div>
      <div class="setrow"><label>${window.icon('speed')} Battery saver (low effects)</label><button class="toggle ${s.low ? 'on' : ''}" id="sLow"></button></div>
      <div class="setrow"><label>${window.icon('wave')} Screen shake &amp; flashes</label><button class="toggle ${s.shake ? 'on' : ''}" id="sShake"></button></div>
      <div class="setrow"><label>${window.icon('hull')} Vibration</label><button class="toggle ${s.haptics !== false ? 'on' : ''}" id="sHap"></button></div>
      ${inGame ? '' : '<div class="setrow"><label>' + window.icon('retry') + ' Reset all progress</label><button class="btn danger" id="sReset">Reset</button></div>'}
    </div><div class="btns"><button class="btn primary" id="sDone">Done</button></div>`);
    $('#sMusic').oninput = (e) => { s.music = +e.target.value; Snd.setVolumes(s.sfx, s.music); persist(); };
    $('#sSfx').oninput = (e) => { s.sfx = +e.target.value; Snd.setVolumes(s.sfx, s.music); persist(); };
    $('#sSfx').onchange = () => Snd.play('select');
    $('#sLow').onclick = (e) => { s.low = !s.low; e.target.classList.toggle('on', s.low); R.low = s.low; R.resize(); persist(); };
    $('#sShake').onclick = (e) => { s.shake = !s.shake; e.target.classList.toggle('on', s.shake); ui.noShake = !s.shake; persist(); };
    $('#sHap').onclick = (e) => { s.haptics = s.haptics === false; e.target.classList.toggle('on', s.haptics); persist(); if (s.haptics) buzz(30); };
    const rs = $('#sReset'); if (rs) rs.onclick = () => { if (rs.dataset.sure) { save = defSave(); persist(); closeModal(); show('title'); toast('Progress reset'); } else { rs.dataset.sure = 1; rs.textContent = 'Tap again to confirm'; } };
    $('#sDone').onclick = () => { Snd.play('click'); if (inGame) openPause(); else closeModal(); };
  }

  // ------------------------------------------------------------ modal / toast / banner
  let modalOnClose = null;
  function modal(html, onClose) { $('#modalCard').innerHTML = html; $('#modal').classList.add('show'); modalOnClose = onClose || null; }
  function closeModal() { $('#modal').classList.remove('show'); const f = modalOnClose; modalOnClose = null; if (f) f(); }
  let toastT = 0;
  function toast(msg, ms = 2400) { const t = $('#toast'); t.innerHTML = msg; t.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), ms); }
  function banner(big, small, color = '#4fe3ff') {
    const b = $('#banner'); b.style.setProperty('--bc', color);
    b.innerHTML = `<b>${big}</b>${small ? `<small>${small}</small>` : ''}`;
    b.classList.remove('show'); void b.offsetWidth; b.classList.add('show');
  }

  // ------------------------------------------------------------ medals
  let mission = {};
  function award(id) {
    if (save.medals[id]) return;
    const md = GD.MEDALS.find((x) => x.id === id); if (!md) return;
    save.medals[id] = Date.now(); persist();
    Snd.play('upgrade');
    const el = document.createElement('div'); el.className = 'medal-pop';
    el.innerHTML = `<span class="mi">${window.icon(md.icon)}</span><span><small>Medal earned · +1 ★</small><b>${md.name}</b><em>${md.desc}</em></span>`;
    $('#ui').appendChild(el); setTimeout(() => el.remove(), 4200);
  }
  function checkMedals() {
    if (totalStars() - Object.keys(save.medals).length >= 30) award('stars30');
    if (save.life.kills >= 5000) award('kills5k');
    if (save.life.wraiths >= 50) award('wraith50');
    if (['ravager', 'hivemother', 'leviathan'].every((b) => save.life.bosses[b])) award('allBosses');
    if (Object.keys(save.life.specs).length >= 12) award('specialist');
  }

  // ------------------------------------------------------------ GAME START
  const today = () => { const d = new Date(); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; };
  function startLevel(id, mode = 'normal', snap) {
    Snd.init();
    curLevel = id; curMode = mode; mission = { early: 0, orbitalKills: 0 };
    const daily = mode === 'daily' ? GD.dailyOps(today(), maxUnlocked()) : null;
    game = new GD.Game(id, { tech: save.tech, veteran: mode === 'veteran', endless: mode === 'endless', maxUnlock: Math.max(id, maxUnlocked()), seed: daily ? daily.seed : (Date.now() & 0xffff) + 1, mods: daily ? daily.mods : [], banned: daily ? daily.banned : [] });
    if (snap) game.restore(snap);
    R.setGame(game);
    paused = false; setSpeedBtn();
    closeMenus(); ui.aim = null; ui.heroSel = false;
    $('#sectorPanel').classList.remove('show');
    closeModal(); show('game');
    $('#abHero img').src = A.spriteURL('hero', 96);
    $$('.ability').forEach((b) => { const k = b.dataset.ab; if (game.abilities[k]) b.classList.toggle('off', !game.abilities[k].on); });
    $('#bossBar').classList.remove('show');
    lastHud = {}; shownCred = null;
    Snd.startMusic('game');
    banner(game.L.name, mode === 'endless' ? 'Last Stand — survive as long as you can' : mode === 'veteran' ? 'Veteran assault' : mode === 'daily' ? 'Daily Ops · ' + daily.mods.map((k) => GD.MODS[k].name).join(' · ') : 'Sector ' + id, mode === 'veteran' ? '#ff7ad9' : mode === 'daily' ? '#ffd84f' : '#4fe3ff');
    tutorialStep = id === 1 && !save.tutorial && mode === 'normal' && !snap ? 0 : -1;
    setTimeout(() => { if (game && game.L.id === id) toast(game.L.tip, 6000); }, tutorialStep >= 0 ? 99999 : 2200);
    updateTutorial();
  }

  // ------------------------------------------------------------ tutorial (sector 1)
  let tutorialStep = -1;
  const TUT = [
    { msg: 'Tap a glowing <b>socket</b> near the lane to build a defense.', done: () => ui.selSocket || game.towers.length },
    { msg: 'Pick the <b>Pulse Turret</b>, then tap it again to confirm.', done: () => game.towers.length >= 1 },
    { msg: 'Nice! Build a <b>Plasma Mortar</b> too — its splash hits whole groups.', done: () => game.towers.length >= 2 || game.credits < 70 },
    { msg: 'Tap the red <b>portal button</b> to see the incoming wave — tap again to launch it.', done: () => game.waveIdx >= 0, el: '.wcall' },
    { msg: 'Tap your <b>Vanguard</b> (bottom-left portrait), then tap the map to fly it into the fight.', done: () => movedHero, el: '#abHero' },
    { msg: 'When ships bunch up, use <b>Orbital Strike</b> — tap it, then tap the target.', done: () => game.abilities.orbital.cd > 0, el: '.ability[data-ab="orbital"]' },
    { msg: 'Earn credits from kills to <b>upgrade</b> towers. Tap a tower to see options. Good luck, Commander!', done: () => game.waveIdx >= 3, last: true },
  ];
  let movedHero = false;
  window.GD_skipTut = () => { tutorialStep = -1; save.tutorial = true; persist(); endTutorial(); Snd.play('click'); };
  function updateTutorial() {
    if (tutorialStep < 0 || !game) return;
    const s = TUT[tutorialStep];
    if (s.done()) {
      tutorialStep++;
      if (tutorialStep >= TUT.length) { tutorialStep = -1; save.tutorial = true; persist(); $('#toast').classList.remove('show'); $$('.tut-glow').forEach((x) => x.classList.remove('tut-glow')); return; }
      Snd.play('select');
    }
    const msg = TUT[tutorialStep].msg + ' <button class="tut-skip" onclick="window.GD_skipTut()">Skip</button>';
    $$('.tut-glow').forEach((x) => x.classList.remove('tut-glow'));
    const tgt = TUT[tutorialStep].el && $(TUT[tutorialStep].el); if (tgt) tgt.classList.add('tut-glow');
    const t = $('#toast'); if (t.dataset.msg !== msg || !t.classList.contains('show')) { t.dataset.msg = msg; t.innerHTML = msg; t.classList.add('show'); clearTimeout(toastT); }
  }

  // ------------------------------------------------------------ HUD
  let lastHud = {}, shownCred = null;
  function setText(id, v) { if (lastHud[id] !== v) { const el = $(id + ' b'); if (el) el.textContent = v; if (lastHud[id] !== undefined) { const p = $(id); p.classList.remove('bump'); void p.offsetWidth; p.classList.add('bump'); } lastHud[id] = v; } }
  function updateHud() {
    if (!game) return;
    setText('#hHull', game.lives);
    $('#hHull').classList.toggle('low', game.lives <= game.maxLives * 0.3);
    if (shownCred == null) shownCred = game.credits;
    const dc = game.credits - shownCred;
    shownCred = Math.abs(dc) < 1 ? game.credits : shownCred + dc * 0.35 + Math.sign(dc);
    if (lastHud.cred !== Math.round(shownCred)) { lastHud.cred = Math.round(shownCred); $('#hCred b').textContent = lastHud.cred; }
    R.partScale = speed === 3 ? 0.5 : speed === 2 ? 0.75 : 1;
    setText('#hWave', game.endless ? `${Math.max(0, game.waveIdx + 1)} · best ${save.endless[curLevel] || 0}` : `${Math.max(0, game.waveIdx + 1)}/${game.waves.length}`);
    // abilities
    for (const b of $$('.ability[data-ab]')) {
      const k = b.dataset.ab; if (k === 'hero') continue;
      const a = game.abilities[k]; if (!a) continue;
      const p = a.cd > 0 ? (a.cd / a.max) * 100 : 0;
      const key = 'ab' + k + Math.ceil(a.cd);
      if (lastHud['ab' + k] !== key) {
        lastHud['ab' + k] = key;
        $('.t', b).textContent = a.cd > 0 ? Math.ceil(a.cd) : '';
        b.classList.toggle('ready', a.cd <= 0);
      }
      $('.cd', b).style.setProperty('--p', p.toFixed(1) + '%');
      b.classList.toggle('aiming', ui.aim && ui.aim.key === k);
    }
    const h = game.hero, hb = $('#abHero');
    if (lastHud.hl !== h.level) { $('.lvl', hb).textContent = 'LV ' + h.level; lastHud.hl = h.level; }
    const xpF = h.level >= GD.HERO.maxLevel ? 1 : h.xp / GD.HERO_XP(h.level);
    $('.xp circle', hb).style.strokeDashoffset = (170 * (1 - xpF)).toFixed(1);
    hb.classList.toggle('sel', ui.heroSel);
    // boss
    const boss = game.enemies.find((e) => e.def.boss);
    const bb = $('#bossBar');
    if (boss) {
      bb.classList.add('show'); $('.name', bb).textContent = boss.def.name + (boss.elite ? ' (Elite)' : ''); bb.classList.toggle('phased', !!boss.def.phases);
      $('.hp', bb).style.width = (100 * boss.hp / boss.maxHp).toFixed(1) + '%';
      $('.sh', bb).style.width = boss.maxShield ? (100 * boss.shield / boss.maxShield).toFixed(1) + '%' : '0%';
    } else bb.classList.remove('show');
    updateWaveCalls();
    if (ui.selTower || ui.selSocket) refreshRadialAffordability();
    // music intensity
    const target = Math.min(1, game.enemies.length / 40 + (boss ? 0.5 : 0) + (game.lives < game.maxLives * 0.4 ? 0.2 : 0));
    Snd.intensity += (target - Snd.intensity) * 0.02;
  }

  // wave call buttons at portals
  const wcalls = [];
  function portalPoint(p) {
    let i = 0; while (i < p.pts.length - 1 && (p.pts[i].x < 40 || p.pts[i].x > 1560 || p.pts[i].y < 40 || p.pts[i].y > 860)) i++;
    return p.pts[Math.min(p.pts.length - 1, i + 6)];
  }
  function updateWaveCalls() {
    const box = $('#waveCalls');
    const can = game.canCallWave() && !game.endless || (game.endless && game.canCallWave());
    if (!can) { if (wcalls.length) { box.innerHTML = ''; wcalls.length = 0; } return; }
    const next = game.waveIdx + 1;
    // which paths does the next wave use
    const groups = game.waveDef(next);
    const used = new Set(); groups.forEach((g) => { if (g.path >= 0) used.add(g.path % game.paths.length); else game.paths.forEach((_, i) => used.add(i)); });
    const key = next + ':' + [...used].join(',');
    if (box.dataset.key !== key) {
      box.dataset.key = key; box.innerHTML = ''; wcalls.length = 0;
      const seenPts = [];
      for (const pi of used) {
        const pt = portalPoint(game.paths[pi]);
        if (seenPts.some((q) => Math.hypot(q.x - pt.x, q.y - pt.y) < 60)) continue; seenPts.push(pt);
        const s = R.toScreen(pt.x, pt.y);
        const b = document.createElement('button');
        b.className = 'wcall' + (game.waveIdx < 0 ? ' first' : '') + (s.y < 170 ? ' below' : '');
        b.style.left = Math.max(40, Math.min(innerWidth - 40, s.x)) + 'px'; b.style.top = Math.max(90, Math.min(innerHeight - 40, s.y)) + 'px';
        const counts = {}; groups.forEach((g) => counts[g.type] = (counts[g.type] || 0) + g.n);
        b.innerHTML = `<svg class="ring"><circle r="32" cx="35" cy="35"/></svg>${window.icon('skull')}<i class="sec"></i>
          <div class="tip"><span>WAVE ${next + 1}${game.endless ? '' : ' / ' + game.waves.length}</span><div class="row">${Object.entries(counts).map(([t, n]) => `<div class="en"><img src="${A.spriteURL(t, 48)}">×${n}</div>`).join('')}</div>
          <span class="gold">${game.waveIdx < 0 ? 'TAP TO LAUNCH' : 'CALL EARLY: +' + Math.ceil(game.waveTimer * (game.tech.early ? 3 : 1.5)) + ' ⬢'}</span></div>`;
        b.onclick = (e) => {
          e.stopPropagation(); Snd.init();
          if (!b.classList.contains('armed')) { $$('.wcall').forEach((x) => x.classList.add('armed')); Snd.play('select'); return; }
          checkNewThreats(next, () => { game.callWave(); });
          box.dataset.key = ''; Snd.play('click');
        };
        box.appendChild(b); wcalls.push(b);
      }
    }
    // countdown ring + early bonus label
    const f = game.waveTimer > 0 ? game.waveTimer / game.waveGap : 1;
    for (const b of wcalls) {
      $('circle', b).style.strokeDashoffset = (201 * (1 - f)).toFixed(1);
      const sec = $('.sec', b); if (sec) sec.textContent = game.waveTimer > 0 ? Math.ceil(game.waveTimer) : '';
      const g = $('.tip .gold', b); if (g && game.waveIdx >= 0) g.textContent = 'CALL EARLY: +' + Math.ceil(game.waveTimer * (game.tech.early ? 3 : 1.5)) + ' ⬢';
    }
  }

  function checkNewThreats(waveIndex, then) {
    if (!game || game.state === 'won' || game.state === 'lost') { then && then(); return; }
    const groups = game.waveDef(waveIndex);
    const fresh = [...new Set(groups.map((g) => g.type))].filter((t) => !save.seen[t]);
    if (!fresh.length) { then && then(); return; }
    const t = fresh[0]; save.seen[t] = true; persist();
    const d = GD.ENEMIES[t];
    const wasPaused = paused; paused = true;
    Snd.play('alert');
    modal(`<div class="threat-card" style="display:flex;flex-direction:column;align-items:center;gap:10px">
      <div class="kicker">${d.boss ? '⚠ BOSS INBOUND ⚠' : 'NEW THREAT DETECTED'}</div>
      <div class="portrait"><img src="${A.spriteURL(t, 192)}"></div>
      <h3>${d.name}</h3><p>${d.desc}</p><div class="tags" style="justify-content:center">${tagsFor(d)}</div>
      <div class="btns"><button class="btn primary" id="thOk">Understood</button></div></div>`);
    $('#thOk').onclick = () => { Snd.play('click'); closeModal(); paused = wasPaused; checkNewThreats(waveIndex, then); };
  }

  // ------------------------------------------------------------ radial menus
  function closeMenus() {
    ui.selSocket = null; ui.selTower = null; ui.preview = null; ui.armed = null;
    $('#radial').innerHTML = ''; $('#tinfo').classList.remove('show');
  }
  function radialPos(x, y) {
    const s = R.toScreen(x, y), m = 92;
    return { x: Math.max(m + 10, Math.min(innerWidth - m - 10, s.x)), y: Math.max(m + 50, Math.min(innerHeight - m - 10, s.y)) };
  }
  function placeButtons(center, items, radius = 86) {
    const box = $('#radial'); box.innerHTML = '';
    const c = document.createElement('div'); c.className = 'rcenter'; c.style.left = center.x + 'px'; c.style.top = center.y + 'px';
    c.innerHTML = `<div class="rring" style="width:${radius * 2}px;height:${radius * 2}px;margin:${-radius}px 0 0 ${-radius}px"></div>`;
    items.forEach((it, i) => {
      const b = document.createElement('button');
      b.className = 'rbtn ' + (it.cls || '');
      const a = it.ang != null ? it.ang : -Math.PI / 2 + (i / items.length) * Math.PI * 2;
      const x = Math.cos(a) * radius, y = Math.sin(a) * radius;
      b.style.left = x + 'px'; b.style.top = y + 'px'; b.style.animationDelay = (i * 25) + 'ms';
      b.style.setProperty('--fx', -x + 'px'); b.style.setProperty('--fy', -y + 'px');
      b.innerHTML = it.html + `<span class="ok">${window.icon('check')}</span>`;
      b.dataset.key = it.key;
      b.onclick = (e) => { e.stopPropagation(); it.onTap(b); };
      c.appendChild(b);
    });
    box.appendChild(c);
  }
  function openBuildMenu(sock) {
    closeMenus(); ui.selSocket = sock; Snd.play('select');
    const center = radialPos(sock.x, sock.y);
    const nextLocked = GD.TOWER_ORDER.filter((k) => !game.unlockedTowers.includes(k)).sort((a, b) => GD.TOWERS[a].unlock - GD.TOWERS[b].unlock)[0];
    const items = GD.TOWER_ORDER.filter((k) => game.unlockedTowers.includes(k) || k === nextLocked).map((k) => {
      const T = GD.TOWERS[k], unlocked = game.unlockedTowers.includes(k);
      return {
        key: k, cls: (unlocked ? '' : 'locked ') + (game.credits < T.lv[0].cost ? 'poor' : ''),
        html: unlocked ? `<img src="${A.towerIcon(k, '1')}"><span class="cost">${T.lv[0].cost}</span>` : window.icon('lock'),
        onTap: (b) => {
          if (!unlocked) { Snd.play('deny'); toast(`${T.name} unlocks in Sector ${T.unlock}`); return; }
          if (ui.armed !== k) { armBtn(b, k); ui.preview = { x: sock.x, y: sock.y, range: game.towerStats({ type: k, level: 1, spec: null }).range, color: T.color }; showTowerInfo(k, null); return; }
          if (game.credits < T.lv[0].cost) { Snd.play('deny'); flashCredits(); return; }
          game.build(sock.id, k); closeMenus();
        },
      };
    });
    placeButtons(center, items);
  }
  function armBtn(b, key) { $$('.rbtn').forEach((x) => x.classList.remove('armed')); b.classList.add('armed'); ui.armed = key; Snd.play('select'); }
  function flashCredits() { const c = $('#hCred'); c.classList.add('flash'); setTimeout(() => c.classList.remove('flash'), 500); toast('Not enough credits'); }
  const PRIOS = ['first', 'last', 'strong', 'close'];
  function openTowerMenu(t) {
    closeMenus(); ui.selTower = t; Snd.play('select');
    const center = radialPos(t.x, t.y), T = GD.TOWERS[t.type];
    const ups = game.nextUpgrade(t), items = [];
    if (ups && ups.length === 1) {
      items.push({ key: 'up', ang: -Math.PI / 2, cls: 'up', html: `${window.icon('up')}<span class="cost">${ups[0].cost}</span>`, onTap: (b) => upgradeTap(b, t, ups[0]) });
    } else if (ups && ups.length === 2) {
      ups.forEach((u, i) => items.push({ key: u.key, ang: -Math.PI / 2 + (i ? 0.55 : -0.55), cls: 'spec', html: `<img src="${A.towerIcon(t.type, u.key)}"><span class="cost">${u.cost}</span>`, onTap: (b) => upgradeTap(b, t, u) }));
    } else if (!t.spec && t.level === 3 && !game.specsUnlocked) {
      items.push({ key: 'lock', ang: -Math.PI / 2, cls: 'locked', html: window.icon('lock'), onTap: () => toast('Specializations unlock in Sector 3') });
    }
    items.push({ key: 'sell', ang: Math.PI / 2, cls: 'sell', html: `${window.icon('credits')}<span class="cost">+${game.sellValue(t)}</span>`, onTap: (b) => {
      if (ui.armed !== 'sell') { armBtn(b, 'sell'); return; }
      game.sell(t); closeMenus();
    } });
    if (t.type !== 'cryo') items.push({ key: 'prio', ang: Math.PI, cls: 'prio', html: `${window.icon('target')}<span class="lbl">${t.priority.toUpperCase()}</span>`, onTap: (b) => {
      t.priority = PRIOS[(PRIOS.indexOf(t.priority) + 1) % PRIOS.length]; t.target = null; $('.lbl', b).textContent = t.priority.toUpperCase(); Snd.play('click');
    } });
    placeButtons(center, items);
    showTowerInfo(t.type, t);
  }
  function upgradeTap(b, t, u) {
    if (ui.armed !== u.key) {
      armBtn(b, u.key); showTowerInfo(t.type, t, u.key);
      const fake = Object.assign({}, t); if (u.key === 'A' || u.key === 'B') fake.spec = u.key; else fake.level = t.level + 1;
      ui.preview = { x: t.x, y: t.y, range: game.towerStats(fake).range, color: '#ffd84f' };
      return;
    }
    if (game.credits < u.cost) { Snd.play('deny'); flashCredits(); return; }
    game.upgrade(t, u.key); openTowerMenu(t);
  }
  function refreshRadialAffordability() {
    for (const b of $$('.rbtn')) {
      const k = b.dataset.key; let cost = null;
      if (ui.selSocket && GD.TOWERS[k]) cost = GD.TOWERS[k].lv[0].cost;
      if (ui.selTower) { const ups = game.nextUpgrade(ui.selTower); const u = ups && ups.find((x) => x.key === k || (k === 'up' && ups.length === 1)); if (u) cost = u.cost; }
      if (cost != null) b.classList.toggle('poor', game.credits < cost);
    }
    if (ui.selTower && !game.towers.includes(ui.selTower)) closeMenus();
  }
  function fmt(n) { return n >= 100 ? Math.round(n) : Math.round(n * 10) / 10; }
  function showTowerInfo(type, t, previewKey) {
    const T = GD.TOWERS[type], el = $('#tinfo');
    const cur = t ? game.towerStats(t) : null;
    let nxt = null, title = T.name, sub = '', desc = T.role;
    if (t) {
      title = t.spec ? T[t.spec].name : T.name; sub = t.spec ? 'Specialist' : 'Level ' + t.level;
      if (t.spec) desc = T[t.spec].desc;
      if (previewKey) {
        const fake = Object.assign({}, t); if (previewKey === 'A' || previewKey === 'B') fake.spec = previewKey; else fake.level = t.level + 1;
        nxt = game.towerStats(fake);
        if (previewKey === 'A' || previewKey === 'B') { title = T[previewKey].name; sub = 'Specialization'; desc = T[previewKey].desc; }
        else sub = 'Upgrade to level ' + (t.level + 1);
      }
    } else nxt = null;
    const s = nxt || cur || game.towerStats({ type, level: 1, spec: null });
    const diff = (k, v) => { if (!nxt || !cur || cur[k] == null || v == null) return ''; const d = v - cur[k]; if (Math.abs(d) < 0.001) return ''; const good = k === 'cd' ? d < 0 : d > 0; return ` <span class="${good ? 'up' : 'down'}">${d > 0 ? '▲' : '▼'}</span>`; };
    const stats = [];
    if (s.dps) stats.push(`<span>${window.icon('damage')}${fmt(s.dps)}→${fmt(s.dpsMax)}/s</span>`);
    else if (s.dmg) stats.push(`<span>${window.icon('damage')}${fmt(s.dmg)}${s.salvo > 1 ? '×' + s.salvo : ''}${diff('dmg', s.dmg)}</span>`);
    if (s.cd && !s.dps) stats.push(`<span>${window.icon('rate')}${fmt(1 / s.cd)}/s${diff('cd', s.cd)}</span>`);
    if (s.dmg && s.cd && !s.dps) stats.push(`<span title="damage per second">≈${fmt(s.dmg * (s.salvo || 1) / s.cd)} dps</span>`);
    stats.push(`<span>${window.icon('range')}${Math.round(s.range)}${diff('range', s.range)}</span>`);
    if (s.slow) stats.push(`<span>${window.icon('stasis')}${Math.round(s.slow * 100)}% slow${diff('slow', s.slow)}</span>`);
    if (s.chains) stats.push(`<span>${window.icon('overdrive')}${s.chains} arcs${diff('chains', s.chains)}</span>`);
    if (s.splash) stats.push(`<span>${window.icon('orbital')}${Math.round(s.splash)} splash</span>`);
    if (t) stats.push(`<span style="color:var(--muted)">${window.icon('skull')}${t.kills || 0} · ${Math.round((t.dmg || 0) / 1000 * 10) / 10}k dmg</span>`);
    el.innerHTML = `<img src="${A.towerIcon(type, previewKey && previewKey.length === 1 && previewKey !== 'L' ? previewKey : t ? (t.spec || String(t.level)) : '1')}">
      <div class="tx"><h4 style="color:${T.color}">${title}<small>${sub}</small></h4><p>${desc}</p><div class="sts">${stats.join('')}</div></div>`;
    el.classList.add('show');
  }

  function showHeroInfo() {
    const h = game.hero, s = game.heroStats(), el = $('#tinfo');
    const next = h.level >= GD.HERO.maxLevel ? 'MAX LEVEL' : `XP ${Math.floor(h.xp)} / ${GD.HERO_XP(h.level)}`;
    el.innerHTML = `<img src="${A.spriteURL('hero', 96)}"><div class="tx"><h4 style="color:#6ff3ff">Vanguard<small>Level ${h.level} · ${next}</small></h4>
      <p>Reveals cloaked ships. Perks: ${h.level >= 4 ? '✔' : 'Lv4'} twin shot · ${h.level >= 7 ? '✔' : 'Lv7'} missiles · ${h.level >= 10 ? '✔' : 'Lv10'} arc bolts</p>
      <div class="sts"><span>${window.icon('damage')}${fmt(s.dmg)}</span><span>${window.icon('rate')}${fmt(1 / s.cd)}/s</span><span>${window.icon('range')}${Math.round(s.range)}</span><span>${window.icon('eye')}Detects cloak</span></div></div>`;
    el.classList.add('show');
  }
  // ------------------------------------------------------------ abilities & hero buttons
  $$('.ability').forEach((b) => b.addEventListener('click', (e) => {
    e.stopPropagation(); Snd.init();
    if (!game || game.state === 'won' || game.state === 'lost') return;
    const k = b.dataset.ab;
    closeMenus();
    if (k === 'hero') { ui.heroSel = !ui.heroSel; ui.aim = null; Snd.play('select'); setAimHint(ui.heroSel ? 'Tap where the Vanguard should fly' : ''); if (ui.heroSel) showHeroInfo(); return; }
    const a = game.abilities[k];
    if (a.cd > 0) { Snd.play('deny'); toast(`${GD.ABILITIES[k].name} recharging — ${Math.ceil(a.cd)}s`); return; }
    if (k === 'overdrive') { game.useAbility('overdrive'); return; }
    ui.heroSel = false;
    if (ui.aim && ui.aim.key === k) { ui.aim = null; setAimHint(''); return; }
    ui.aim = { key: k }; Snd.play('select'); setAimHint(`Tap a target for ${GD.ABILITIES[k].name}`);
  }));
  function setAimHint(msg) { const h = $('#aimHint'); h.textContent = msg; h.classList.toggle('show', !!msg); }

  $('#bPause').onclick = (e) => { e.stopPropagation(); Snd.play('click'); openPause(); };
  $('#bSpeed').onclick = (e) => { e.stopPropagation(); speed = speed === 1 ? 2 : speed === 2 ? 3 : 1; setSpeedBtn(); Snd.play('click'); };
  function setSpeedBtn() { const b = $('#bSpeed'); b.className = 'btn round' + (speed > 1 ? ' x' + speed : ''); b.innerHTML = window.icon('ff' + speed) + `<i>${speed}x</i>`; }

  function openPause() {
    if (!game || game.state === 'won' || game.state === 'lost') return;
    paused = true;
    const st = game.stats;
    modal(`<h3>Paused</h3><p>${game.L.name} · Wave ${Math.max(0, game.waveIdx + 1)}${game.endless ? '' : ' / ' + game.waves.length}</p>
      <div class="pstats"><span>${window.icon('skull')}<b>${st.kills}</b> kills</span><span>${window.icon('hull')}<b>${st.leaked}</b> leaked</span><span>${window.icon('credits')}<b>${st.earned}</b> earned</span><span>${window.icon('up')}<b>${game.towers.length}</b> towers</span></div>
      <div class="btns" style="flex-direction:column;width:min(70vw,300px)">
        <button class="btn primary" id="pRes">${window.icon('play')} Resume</button>
        <button class="btn" id="pSet">${window.icon('settings')} Settings</button>
        <button class="btn" id="pRetry">${window.icon('retry')} Restart sector</button>
        <button class="btn ghost" id="pQuit">${window.icon('home')} Abandon mission</button></div>`, () => { paused = false; Snd.duck(false); });
    Snd.duck(true);
    $('#pRes').onclick = () => { Snd.play('click'); closeModal(); };
    $('#pSet').onclick = () => { Snd.play('click'); modalOnClose = null; openSettings(true); };
    const sure = (b, label, go) => { b.onclick = () => { if (b.dataset.sure || game.waveIdx < 0) { Snd.play('click'); go(); } else { Snd.play('deny'); b.dataset.sure = 1; b.classList.add('danger'); b.innerHTML = window.icon('retry') + ' ' + label; } }; };
    sure($('#pRetry'), 'Tap again — progress is lost', () => { modalOnClose = null; Snd.duck(false); startLevel(curLevel, curMode); });
    sure($('#pQuit'), 'Tap again to abandon', () => { modalOnClose = null; Snd.duck(false); closeModal(); quitToMap(); });
  }
  function quitToMap() { clearResume(); game = null; closeMenus(); show('map'); selLevel = curLevel; openSector(curLevel); renderMap(); }

  // ------------------------------------------------------------ input on canvas (tap, pan, pinch-zoom)
  const ptrs = new Map(); let gesture = null;
  canvas.addEventListener('pointerdown', (e) => {
    Snd.init();
    canvas.setPointerCapture && canvas.setPointerCapture(e.pointerId);
    ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, t: performance.now() });
    if (ptrs.size === 2) {
      const [a, b] = [...ptrs.values()];
      gesture = { pinch: true, d0: Math.hypot(a.x - b.x, a.y - b.y), z0: R.zoom };
      closeMenus();
    } else if (ptrs.size === 1) gesture = { pinch: false, moved: false };
  });
  canvas.addEventListener('pointermove', (e) => {
    const p = ptrs.get(e.pointerId);
    if (ui.aim && game) { const w = R.toWorld(e.clientX, e.clientY); ui.aim.x = w.x; ui.aim.y = w.y; }
    if (!p) return;
    const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY;
    if (!gesture) return;
    if (gesture.pinch && ptrs.size >= 2) {
      const [a, b] = [...ptrs.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      R.setZoom(gesture.z0 * d / gesture.d0, (a.x + b.x) / 2, (a.y + b.y) / 2);
      R.pan(dx / 2, dy / 2);
      repositionOverlays();
    } else if (!gesture.pinch) {
      if (!gesture.moved && Math.hypot(e.clientX - p.sx, e.clientY - p.sy) > 12 && R.zoom > 1.01) { gesture.moved = true; closeMenus(); }
      if (gesture.moved) { R.pan(dx, dy); repositionOverlays(); }
    }
  });
  const endPtr = (e) => {
    const p = ptrs.get(e.pointerId); if (!p) return;
    ptrs.delete(e.pointerId);
    if (gesture && !gesture.pinch && !gesture.moved && ptrs.size === 0 && e.type === 'pointerup') handleTap(p.sx, p.sy);
    if (ptrs.size === 0) gesture = null;
    else if (gesture && gesture.pinch) gesture = { pinch: false, moved: true }; // finishing a pinch never counts as a tap
  };
  canvas.addEventListener('pointerup', endPtr);
  canvas.addEventListener('pointercancel', endPtr);
  canvas.addEventListener('wheel', (e) => { e.preventDefault(); if (!game) return; R.setZoom(R.zoom * (e.deltaY < 0 ? 1.15 : 1 / 1.15), e.clientX, e.clientY); closeMenus(); repositionOverlays(); }, { passive: false });
  canvas.addEventListener('dblclick', () => { R.resetView(); repositionOverlays(); });
  function repositionOverlays() { $('#waveCalls').dataset.key = ''; }

  function handleTap(cx, cy) {
    if (!game || paused) return;
    const w = R.toWorld(cx, cy);
    $$('.wcall').forEach((x) => x.classList.remove('armed'));
    if (ui.aim) {
      if (game.useAbility(ui.aim.key, w.x, w.y)) { ui.aim = null; setAimHint(''); }
      return;
    }
    const h = game.hero;
    if (ui.heroSel) {
      const dh = Math.hypot(h.x - w.x, h.y - w.y);
      if (dh > 30) { game.moveHero(w.x, w.y); movedHero = true; Snd.play('select'); R.fx.push({ k: 'ring', x: w.x, y: w.y, r0: 30, r1: 6, color: '#6ff3ff', life: 0.4, max: 0.4, w: 2 }); }
      ui.heroSel = false; setAimHint(''); $('#tinfo').classList.remove('show'); return;
    }
    const tol = 56 / Math.sqrt(R.zoom);
    if (Math.hypot(h.x - w.x, h.y - w.y) < tol * 0.8) { closeMenus(); ui.heroSel = true; Snd.play('select'); setAimHint('Tap where the Vanguard should fly'); showHeroInfo(); return; }
    let best = null, bd = tol;
    for (const t of game.towers) { const d = Math.hypot(t.x - w.x, t.y - w.y); if (d < bd) { bd = d; best = { t }; } }
    for (const s of game.sockets) { if (s.tower) continue; const d = Math.hypot(s.x - w.x, s.y - w.y); if (d < bd) { bd = d; best = { s }; } }
    if (best && best.t) { if (ui.selTower === best.t) closeMenus(); else openTowerMenu(best.t); return; }
    if (best && best.s) { if (ui.selSocket === best.s) closeMenus(); else openBuildMenu(best.s); return; }
    closeMenus();
  }
  window.addEventListener('keydown', (e) => {
    if (screen !== 'game' || !game) return;
    if (e.key === ' ') { e.preventDefault(); if ($('#modal').classList.contains('show')) closeModal(); else openPause(); }
    if (e.key === 'f' || e.key === 'F') $('#bSpeed').click();
    if (e.key === 'Escape') { closeMenus(); ui.aim = null; ui.heroSel = false; setAimHint(''); }
    if (e.key === 'q') $('.ability[data-ab="orbital"]').click();
    if (e.key === 'w') $('.ability[data-ab="stasis"]').click();
    if (e.key === 'e') $('.ability[data-ab="overdrive"]').click();
    if (e.key === 'h') $('#abHero').click();
    if (e.key === 'r') R.resetView();
    if (e.key === '1' || e.key === '2' || e.key === '3') { speed = +e.key; setSpeedBtn(); }
  });
  // Android back button / browser back
  window.addEventListener('popstate', () => { history.pushState(null, ''); handleBack(); });
  history.pushState(null, '');
  window.GD_back = handleBack; // called from the Android wrapper
  function handleBack() {
    if ($('#modal').classList.contains('show')) { closeModal(); return true; }
    if (screen === 'game') { if (ui.selSocket || ui.selTower || ui.aim) { closeMenus(); ui.aim = null; setAimHint(''); } else openPause(); return true; }
    if (screen === 'map' || screen === 'tech' || screen === 'data') { show(screen === 'map' ? 'title' : lastMenu); return true; }
    return false;
  }

  // ------------------------------------------------------------ events from sim
  const buzz = (ms) => { if (save.settings.haptics !== false && navigator.vibrate) try { navigator.vibrate(ms); } catch (e) { /* unsupported */ } };
  function handleEvents() {
    for (const ev of game.events) {
      R.onEvent(ev); Snd.event(ev);
      if (ev.type === 'kill') {
        save.life.kills++;
        const mk = mission.mk || (mission.mk = { n: 0, t: -9, x: 0, y: 0 });
        if (game.t - mk.t > 0.7) mk.n = 0;
        mk.n++; mk.t = game.t; mk.x = ev.x; mk.y = ev.y;
        if (mk.n === 5 || mk.n === 10 || mk.n === 20) { R.text(ev.x, ev.y - 46, mk.n >= 20 ? 'ANNIHILATION ×' + mk.n : mk.n >= 10 ? 'MASSACRE ×' + mk.n : 'MULTI-KILL ×5', mk.n >= 10 ? '#ff7ad9' : '#6ff3ff', mk.n >= 10 ? 24 : 19); Snd.play('levelUp'); }
        if (ev.enemy === 'wraith') save.life.wraiths++;
        if (ev.by === 'orbital') { mission.orbitalKills++; if (mission.orbitalKills >= 10) award('orbital10'); }
        if (ev.boss) { award('boss'); save.life.bosses[ev.enemy] = true; }
      }
      if (ev.type === 'orbitalMark') mission.orbitalKills = 0;
      if (ev.type === 'build' || ev.type === 'upgrade') buzz(15);
      if (ev.type === 'earlyBonus' && ++mission.early >= 6) award('early');
      if (ev.type === 'chain' && ev.pts.length >= 10) award('chain9');
      if (ev.type === 'heroLevel' && ev.level >= 10) award('hero10');
      if ((ev.type === 'build' || ev.type === 'upgrade') && game.towers.length >= 14) award('architect');
      if (ev.type === 'upgrade' && ev.spec) save.life.specs[ev.tower + ev.spec] = true;
      if (ev.type === 'leak' && !mission.critical && game.lives > 0 && game.lives <= game.maxLives * 0.3) { mission.critical = true; banner('Hull Critical', `${game.lives} hull left — reinforce the final stretch`, '#ff4f6a'); Snd.play('alert'); }
      if (ev.type === 'leak') { buzz(ev.cost > 2 ? 120 : 40); const hh = $('#hHull'); hh.classList.remove('hit'); void hh.offsetWidth; hh.classList.add('hit'); }
      else if (ev.type === 'orbitalHit') buzz(80);
      else if (ev.type === 'kill' && ev.boss) buzz([60, 40, 120]);
      else if (ev.type === 'lose') buzz([100, 60, 300]);
      switch (ev.type) {
        case 'wave': {
          const n = ev.index + 1;
          try { localStorage.setItem('gd_resume', JSON.stringify({ level: curLevel, mode: curMode, t: Date.now(), snap: game.snapshot() })); } catch (e) { /* ignore */ }
          const finalW = !game.endless && ev.index === game.waves.length - 1;
          banner(ev.boss ? 'Boss Wave' : finalW ? 'Final Wave' : 'Wave ' + n, game.endless ? 'Last Stand' : finalW ? 'Hold the line, Commander' : `of ${game.waves.length}`, ev.boss ? '#ff4f6a' : finalW ? '#ffd84f' : '#4fe3ff');
          if (game.endless && n - 1 >= 30) award('survivor');
          if (game.endless && n > 1 && (n - 1) % 10 === 0) { const bonus = 50 * (n - 1); game.credits += bonus; setTimeout(() => toast(`${window.icon('trophy')} ${n - 1} waves survived — reinforcements: +${bonus} credits`, 3500), 1600); Snd.play('upgrade'); }
          checkNewThreats(ev.index);
          break;
        }
        case 'boss': banner(GD.ENEMIES[ev.enemy].name, 'Capital ship inbound', '#ff4f6a'); slowMo = 1.6; buzz([80, 50, 80, 50, 160]); R.shake = Math.max(R.shake, 10); break;
        case 'heroLevel': toast(`Vanguard reached level ${ev.level}` + ({ 4: ' — Twin Shot unlocked!', 7: ' — Missile salvo unlocked!', 10: ' — Arc Bolts unlocked!' }[ev.level] || '')); break;
        case 'phase': banner('Phase ' + (ev.phase + 1), 'The Leviathan cloaks!', '#a25cff'); break;
        case 'win': onWin(); break;
        case 'lose': onLose(); break;
        case 'kill': if (ev.bounty) Snd.play('coin'); break;
      }
    }
    game.events.length = 0;
  }

  function clearResume() { try { localStorage.removeItem('gd_resume'); } catch (e) { /* ignore */ } }
  function endTutorial() { tutorialStep = -1; $$('.tut-glow').forEach((x) => x.classList.remove('tut-glow')); $('#toast').classList.remove('show'); }
  function onWin() {
    endTutorial(); clearResume(); save.life.wins = (save.life.wins || 0) + 1;
    const stars = game.stars();
    const prev = save.stars[curLevel] || 0;
    let newVet = false;
    if (curMode === 'normal' || curMode === 'veteran') save.stars[curLevel] = Math.max(prev, stars);
    if (curMode === 'daily') { save.daily = save.daily || {}; const was = save.daily[today()]; save.daily[today()] = Math.max(was || 0, stars); if (!was) { save.dailyCount = (save.dailyCount || 0) + 1; } if (save.dailyCount >= 1) award('daily'); }
    if (curMode === 'veteran' && !save.vet[curLevel]) { save.vet[curLevel] = true; newVet = true; }
    persist();
    award('firstWin');
    if (game.lives === game.maxLives) award('flawless');
    if (newVet || save.vet[curLevel]) award('veteran');
    if (curLevel === GD.LEVELS.length && curMode !== 'endless') award('campaign');
    checkMedals();
    const gained = (curMode === 'normal' || curMode === 'veteran' ? Math.max(0, stars - prev) : 0) + (newVet ? 1 : 0);
    Snd.play('win');
    setTimeout(() => {
      const hasNext = curLevel < GD.LEVELS.length;
      modal(`<h3 class="win">${curLevel === GD.LEVELS.length ? 'The Void Recedes' : 'Sector Secured'}</h3>
        <div class="bigstars">${[0, 1, 2].map(() => window.icon('star')).join('')}${curMode === 'veteran' ? window.icon('star') : ''}</div>
        <div class="statgrid"><div><b>${game.lives}/${game.maxLives}</b><small>Hull</small></div><div><b>${game.stats.kills}</b><small>Kills</small></div><div><b>${game.stats.earned}</b><small>Credits</small></div><div><b>${game.hero.level}</b><small>Vanguard</small></div></div>
        ${gained ? `<p style="color:var(--gold)">+${gained} star${gained > 1 ? 's' : ''} for Research</p>` : stars < 3 ? `<p style="color:var(--muted)">Keep ${Math.ceil(game.maxLives * 0.9)}+ hull for 3 stars</p>` : ''}
        ${battleReport()}
        ${unlockReveal()}
        ${curLevel === GD.LEVELS.length && curMode === 'normal' ? '<p>Aegis Station stands. The campaign is complete — try Veteran and Last Stand modes for the ultimate challenge.</p>' : ''}
        <div class="btns">${hasNext && curMode === 'normal' ? `<button class="btn primary" id="wNext">${window.icon('play')} Next sector</button>` : ''}
        ${curMode === 'normal' && stars >= 3 && !save.vet[curLevel] ? `<button class="btn" id="wVet" style="color:#ff7ad9">${window.icon('skull')} Try Veteran</button>` : ''}
        <button class="btn" id="wRetry">${window.icon('retry')} Replay</button><button class="btn ghost" id="wMap">${window.icon('home')} Sector map</button></div>`);
      const st = $$('.bigstars .ic');
      for (let i = 0; i < st.length; i++) {
        const on = i < 3 ? i < stars : true;
        if (on) setTimeout(() => { st[i].classList.add('on'); if (i === 3) st[i].classList.add('vet'); Snd.play('star', i); }, 350 + i * 380);
      }
      const n = $('#wNext'); if (n) n.onclick = () => { Snd.play('click'); startLevel(curLevel + 1, 'normal'); };
      $('#wRetry').onclick = () => { Snd.play('click'); startLevel(curLevel, curMode); };
      const wv = $('#wVet'); if (wv) wv.onclick = () => { Snd.play('click'); startLevel(curLevel, 'veteran'); };
      $('#wMap').onclick = () => { Snd.play('click'); closeModal(); quitToMap(); };
    }, 1400);
  }
  function battleReport() {
    const dm = game.stats.dmg, tot = Object.values(dm).reduce((a, b) => a + b, 0) || 1;
    const names = Object.assign({ hero: 'Vanguard', orbital: 'Orbital' }, Object.fromEntries(GD.TOWER_ORDER.map((k) => [k, GD.TOWERS[k].name])));
    const cols = Object.assign({ hero: '#6ff3ff', orbital: '#ffb07a' }, Object.fromEntries(GD.TOWER_ORDER.map((k) => [k, GD.TOWERS[k].color])));
    const rows = Object.entries(dm).sort((a, b) => b[1] - a[1]).slice(0, 5);
    return `<div class="report">${rows.map(([k, v]) => `<div class="rrow"><span>${names[k] || k}</span><i style="width:${(v / rows[0][1] * 100).toFixed(0)}%;background:${cols[k] || '#888'}"></i><b>${Math.round(v / tot * 100)}%</b></div>`).join('')}</div>`;
  }
  function unlockReveal() {
    if (curMode !== 'normal') return '';
    const next = curLevel + 1; const out = [];
    GD.TOWER_ORDER.filter((k) => GD.TOWERS[k].unlock === next).forEach((k) => out.push(`<div class="unlock"><img src="${A.towerIcon(k, '1')}"><span><small>New tower unlocked</small><b style="color:${GD.TOWERS[k].color}">${GD.TOWERS[k].name}</b></span></div>`));
    if (next === 3) out.push(`<div class="unlock"><span class="mi">${window.icon('up')}</span><span><small>Unlocked</small><b>Specializations & Stasis Field</b></span></div>`);
    if (next === 2) out.push(`<div class="unlock"><span class="mi">${window.icon('target')}</span><span><small>Unlocked</small><b>Daily Ops</b></span></div>`);
    return out.join('');
  }
  function onLose() {
    save.life.losses = (save.life.losses || 0) + 1;
    endTutorial(); clearResume();
    Snd.play('lose');
    let rec = '';
    checkMedals();
    if (curMode === 'endless' && game.waveIdx >= 25) award('endless25');
    if (curMode === 'endless') { const w = game.waveIdx; if (w > (save.endless[curLevel] || 0)) { save.endless[curLevel] = w; persist(); rec = `<p style="color:var(--gold)">New record: wave ${w}!</p>`; } else rec = `<p>Reached wave ${w} · Record ${save.endless[curLevel] || 0}</p>`; }
    const tips = ['Cryo Projectors near lane bends keep ships under fire longer.', 'Energy weapons (Pulse, Tesla) ignore armor and shred shields.', 'Railguns pierce armor and reveal cloaked Wraiths.', 'Calling waves early gives bonus credits — but only if your defense can take it.', 'Specializations at tier 4 change how a tower fights — match them to the threats.', 'Move the Vanguard to where the pressure is highest.', 'Spend stars in Research — and reset it anytime to try new builds.'];
    setTimeout(() => {
      modal(`<h3 class="lose">${curMode === 'endless' ? 'Last Stand Over' : 'Station Lost'}</h3>
        <p>Aegis Station's hull has been breached on wave ${game.waveIdx + 1}.</p>${rec}
        <p style="color:var(--accent)">TIP · ${tips[Math.floor(Math.random() * tips.length)]}</p>
        <div class="btns"><button class="btn primary" id="lRetry">${window.icon('retry')} Try again</button><button class="btn ghost" id="lMap">${window.icon('home')} Sector map</button></div>`);
      $('#lRetry').onclick = () => { Snd.play('click'); startLevel(curLevel, curMode); };
      $('#lMap').onclick = () => { Snd.play('click'); closeModal(); quitToMap(); };
    }, 2200);
  }

  // ------------------------------------------------------------ main loop
  const LOAD_TIPS = ['Tip: calling a wave early pays bonus credits and charges your abilities.', 'Tip: frozen ships take +50% damage from every tower.',
    'Tip: Energy weapons ignore armor and shred shields.', 'Tip: sell before the first wave for a full refund — plan freely.',
    'Tip: Wraiths are invisible until a Railgun or the Vanguard spots them.', 'Tip: pinch to zoom, drag to pan, double-tap to reset the view.',
    'Tip: kill Menders first — they repair everything around them.', 'Tip: lose 10% hull or less for 3 stars.'];
  const STEP = 1 / 60; let acc = 0, hudT = 0, slowMo = 0; const perf = { t: 0, n: 0, slow: 0 };
  function frame(now) { step(now); requestAnimationFrame(frame); }
  function step(now) {
    const dt = Math.max(0, Math.min(0.1, (now - lastT) / 1000 || 0)); lastT = Math.max(lastT, now);
    if (screen === 'game' && game) {
      if (!paused && !$('#modal').classList.contains('show')) {
        if (slowMo > 0) slowMo -= dt;
        acc += dt * speed * (slowMo > 0 ? 0.3 + 0.7 * Math.max(0, 1 - slowMo / 1.2) : 1);
        let n = 0;
        while (acc >= STEP && n < 12) { game.update(STEP); acc -= STEP; n++; }
        if (n >= 12) acc = 0;
        handleEvents();
      }
      const ended = game.state === 'won' || game.state === 'lost';
      R.draw(game, (paused || $('#modal').classList.contains('show')) && !ended ? 0 : dt * (ended ? 1 : Math.min(speed, 2)), ui);
      hudT += dt; if (hudT > 0.05) { hudT = 0; updateHud(); updateTutorial(); }
      if (!document.hidden && !R.low && !save.settings.autoLowDone) { perf.t += dt; perf.n++; if (dt > 0.034) perf.slow++;
        if (perf.t > 6) { if (perf.slow / perf.n > 0.5) { R.low = true; save.settings.low = true; save.settings.autoLowDone = true; persist(); R.resize(); toast('Battery saver enabled for smoother play (Settings to change)'); } perf.t = perf.n = perf.slow = 0; } }
    } else if (screen !== 'loading') drawMenuBg(now / 1000);
  }

  window.addEventListener('resize', () => { R.resize(); sizeMenuBg(); if (screen === 'map') renderMap(); if (game) { $('#waveCalls').dataset.key = ''; closeMenus(); } });
  document.addEventListener('visibilitychange', () => { if (document.hidden) { if (screen === 'game' && game && !paused) openPause(); if (Snd.ctx) Snd.ctx.suspend(); } else if (Snd.ctx) Snd.ctx.resume(); });

  // ------------------------------------------------------------ boot
  Snd.setVolumes(save.settings.sfx, save.settings.music);
  sizeMenuBg();
  A.load((p) => { $('#loadfill').style.width = Math.round(p * 100) + '%'; }).then(() => {
    $('#loadtxt').innerHTML = 'Tap to begin<small>' + LOAD_TIPS[(Math.random() * LOAD_TIPS.length) | 0] + '</small>';
    setTimeout(() => show('title'), 250);
  });
  document.addEventListener('pointerdown', () => { Snd.init(); if (screen === 'title') Snd.startMusic('menu'); }, { once: false });
  requestAnimationFrame(frame);
  // debug hooks for automated testing
  window.GDdebug = { get game() { return game; }, startLevel, show, save: () => save, setSpeed: (s) => { speed = s; setSpeedBtn(); }, R,
    tick: (sec) => { for (let i = 0; i < sec * 60; i++) step(lastT + 1000 / 60); } };
})();
