/* Synthesized audio: SFX + adaptive generative music (WebAudio, no files). */
(function () {
  'use strict';
  const S = { ctx: null, sfxVol: 0.7, musicVol: 0.5, last: {}, intensity: 0, musicOn: false };
  let master, sfxBus, musicBus, noiseBuf, comp, verb;

  S.init = function () {
    if (S.ctx) { if (S.ctx.state === 'suspended') S.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    const c = S.ctx = new AC();
    comp = c.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4;
    master = c.createGain(); master.gain.value = 0.9; comp.connect(master); master.connect(c.destination);
    sfxBus = c.createGain(); sfxBus.gain.value = S.sfxVol; sfxBus.connect(comp);
    musicBus = c.createGain(); musicBus.gain.value = S.musicVol * 0.55; musicBus.connect(comp);
    noiseBuf = c.createBuffer(1, c.sampleRate * 1.5, c.sampleRate);
    const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    // simple feedback-delay "reverb" for music
    verb = c.createDelay(1); verb.delayTime.value = 0.33;
    const fb = c.createGain(); fb.gain.value = 0.38; const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2200;
    verb.connect(lp); lp.connect(fb); fb.connect(verb); lp.connect(musicBus);
  };
  S.duck = function (on) {
    if (!musicBus || !S.ctx) return;
    const t = S.ctx.currentTime, v = (S.musicVol == null ? 0.5 : S.musicVol) * 0.55 * (on ? 0.3 : 1);
    musicBus.gain.cancelScheduledValues(t); musicBus.gain.setTargetAtTime(v, t, 0.15);
  };
  S.setVolumes = function (sfx, music) {
    S.sfxVol = sfx; S.musicVol = music;
    if (sfxBus) sfxBus.gain.value = sfx;
    if (musicBus) musicBus.gain.value = music * 0.55;
  };
  function throttle(k, ms) { const n = performance.now(); if (S.last[k] && n - S.last[k] < ms) return true; S.last[k] = n; return false; }

  function tone(o) {
    const c = S.ctx; if (!c) return;
    const t = c.currentTime + (o.delay || 0);
    const osc = c.createOscillator(); osc.type = o.type || 'sine';
    osc.frequency.setValueAtTime(o.f, t);
    if (o.f2) osc.frequency.exponentialRampToValueAtTime(Math.max(20, o.f2), t + (o.slide || o.dur));
    const g = c.createGain(); g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(o.vol || 0.2, t + (o.att || 0.005));
    g.gain.exponentialRampToValueAtTime(0.0001, t + o.dur);
    let node = osc;
    if (o.lp) { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = o.lp; f.Q.value = o.q || 1; node.connect(f); node = f; }
    node.connect(g); g.connect(o.bus || sfxBus);
    if (o.send) { const s = c.createGain(); s.gain.value = o.send; g.connect(s); s.connect(verb); }
    osc.start(t); osc.stop(t + o.dur + 0.05);
  }
  function noise(o) {
    const c = S.ctx; if (!c) return;
    const t = c.currentTime + (o.delay || 0);
    const src = c.createBufferSource(); src.buffer = noiseBuf; src.playbackRate.value = o.rate || 1;
    const f = c.createBiquadFilter(); f.type = o.ft || 'lowpass'; f.frequency.setValueAtTime(o.f || 2000, t);
    if (o.f2) f.frequency.exponentialRampToValueAtTime(o.f2, t + o.dur);
    f.Q.value = o.q || 0.7;
    const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(o.vol || 0.3, t + (o.att || 0.005)); g.gain.exponentialRampToValueAtTime(0.0001, t + o.dur);
    src.connect(f); f.connect(g); g.connect(o.bus || sfxBus);
    src.start(t, Math.random() * 0.5); src.stop(t + o.dur + 0.05);
  }

  const SFX = {
    pulse: () => { if (throttle('pulse', 45)) return; tone({ type: 'square', f: 1300 + Math.random() * 200, f2: 500, dur: 0.07, vol: 0.05, lp: 3500 }); },
    gatling: () => { if (throttle('pulse', 40)) return; tone({ type: 'square', f: 1700, f2: 800, dur: 0.04, vol: 0.04, lp: 4000 }); },
    hero: () => { if (throttle('hero', 60)) return; tone({ type: 'sawtooth', f: 1800, f2: 900, dur: 0.06, vol: 0.04, lp: 5000 }); },
    rail: () => { if (throttle('rail', 60)) return; tone({ type: 'sawtooth', f: 2400, f2: 90, dur: 0.35, vol: 0.12, lp: 6000 }); noise({ f: 6000, f2: 400, dur: 0.25, vol: 0.12, ft: 'bandpass', q: 1.5 }); },
    mortar: () => { if (throttle('mortar', 70)) return; tone({ type: 'sine', f: 180, f2: 60, dur: 0.25, vol: 0.25 }); noise({ f: 900, dur: 0.15, vol: 0.12 }); },
    missile: () => { if (throttle('missile', 70)) return; noise({ f: 1500, f2: 4000, dur: 0.35, vol: 0.12, ft: 'bandpass', q: 2 }); },
    explode: (big) => { if (throttle('explode', big ? 40 : 70)) return; noise({ f: big ? 900 : 1600, f2: 80, dur: big ? 0.9 : 0.45, vol: big ? 0.45 : 0.22 }); tone({ type: 'sine', f: big ? 110 : 160, f2: 35, dur: big ? 0.7 : 0.3, vol: big ? 0.4 : 0.18 }); },
    kill: (size) => { if (throttle('kill', 50)) return; noise({ f: 2500, f2: 200, dur: 0.3 + size / 100, vol: 0.14 }); tone({ type: 'triangle', f: 300, f2: 60, dur: 0.25, vol: 0.1 }); },
    chain: () => { if (throttle('chain', 80)) return; noise({ f: 4000, dur: 0.18, vol: 0.12, ft: 'highpass' }); tone({ type: 'sawtooth', f: 90, f2: 60, dur: 0.18, vol: 0.08, lp: 1500 }); },
    cryo: () => { if (throttle('cryo', 160)) return; noise({ f: 7000, f2: 2500, dur: 0.3, vol: 0.05, ft: 'highpass' }); },
    freeze: () => { tone({ type: 'sine', f: 2200, f2: 3500, dur: 0.4, vol: 0.08 }); noise({ f: 8000, dur: 0.5, vol: 0.1, ft: 'highpass' }); },
    shieldBreak: () => { if (throttle('sb', 80)) return; tone({ type: 'triangle', f: 1400, f2: 300, dur: 0.25, vol: 0.12 }); },
    emp: () => { tone({ type: 'square', f: 60, f2: 30, dur: 0.5, vol: 0.12, lp: 600 }); noise({ f: 3000, f2: 200, dur: 0.4, vol: 0.12, ft: 'bandpass' }); },
    leak: () => { tone({ type: 'square', f: 220, f2: 110, dur: 0.35, vol: 0.12, lp: 1200 }); tone({ type: 'square', f: 165, f2: 80, dur: 0.4, vol: 0.12, lp: 1200, delay: 0.12 }); },
    build: () => { tone({ type: 'triangle', f: 440, dur: 0.1, vol: 0.12 }); tone({ type: 'triangle', f: 660, dur: 0.12, vol: 0.12, delay: 0.07 }); tone({ type: 'triangle', f: 880, dur: 0.2, vol: 0.12, delay: 0.14, send: 0.3 }); noise({ f: 3000, dur: 0.12, vol: 0.06, ft: 'highpass' }); },
    upgrade: () => { [523, 659, 784, 1046].forEach((f, i) => tone({ type: 'triangle', f, dur: 0.18, vol: 0.1, delay: i * 0.06, send: 0.3 })); },
    sell: () => { tone({ type: 'sine', f: 1200, dur: 0.08, vol: 0.1 }); tone({ type: 'sine', f: 1600, dur: 0.15, vol: 0.1, delay: 0.06 }); },
    click: () => { tone({ type: 'sine', f: 900, f2: 1200, dur: 0.05, vol: 0.07 }); },
    select: () => { tone({ type: 'triangle', f: 600, f2: 900, dur: 0.08, vol: 0.08 }); },
    deny: () => { tone({ type: 'square', f: 180, dur: 0.12, vol: 0.06, lp: 800 }); },
    wave: () => { tone({ type: 'sawtooth', f: 110, dur: 0.9, vol: 0.12, lp: 900, att: 0.1, send: 0.4 }); tone({ type: 'sawtooth', f: 165, dur: 0.9, vol: 0.09, lp: 900, att: 0.1, delay: 0.25, send: 0.4 }); },
    boss: () => { for (let i = 0; i < 3; i++) { tone({ type: 'sawtooth', f: 70, f2: 55, dur: 0.7, vol: 0.18, lp: 700, delay: i * 0.8, att: 0.05 }); tone({ type: 'square', f: 440, f2: 330, dur: 0.5, vol: 0.06, lp: 2000, delay: i * 0.8 }); } },
    orbitalMark: () => { tone({ type: 'sine', f: 400, f2: 1600, dur: 0.9, vol: 0.08 }); },
    orbitalHit: () => { noise({ f: 1200, f2: 60, dur: 1.4, vol: 0.55 }); tone({ type: 'sine', f: 80, f2: 25, dur: 1.2, vol: 0.5 }); },
    stasis: () => { tone({ type: 'sine', f: 800, f2: 200, dur: 0.8, vol: 0.12, send: 0.5 }); noise({ f: 9000, dur: 0.6, vol: 0.08, ft: 'highpass' }); },
    overdrive: () => { tone({ type: 'sawtooth', f: 200, f2: 1200, dur: 0.4, vol: 0.08, lp: 3000 }); },
    levelUp: () => { [784, 988, 1318].forEach((f, i) => tone({ type: 'triangle', f, dur: 0.2, vol: 0.09, delay: i * 0.08, send: 0.4 })); },
    win: () => { [523, 659, 784, 1046, 784, 1046, 1318].forEach((f, i) => tone({ type: 'triangle', f, dur: 0.35, vol: 0.12, delay: i * 0.13, send: 0.5 })); },
    lose: () => { [392, 330, 262, 196].forEach((f, i) => tone({ type: 'sawtooth', f, dur: 0.5, vol: 0.09, lp: 1200, delay: i * 0.25, send: 0.5 })); },
    star: (i) => { tone({ type: 'triangle', f: 880 * Math.pow(1.26, i), dur: 0.3, vol: 0.12, send: 0.5 }); noise({ f: 8000, dur: 0.2, vol: 0.05, ft: 'highpass' }); },
    alert: () => { tone({ type: 'square', f: 880, dur: 0.1, vol: 0.06, lp: 2500 }); tone({ type: 'square', f: 660, dur: 0.12, vol: 0.06, lp: 2500, delay: 0.12 }); },
    coin: () => { if (throttle('coin', 120)) return; tone({ type: 'sine', f: 1800, dur: 0.06, vol: 0.035 }); },
  };
  S.play = function (name, arg) { if (!S.ctx || S.sfxVol <= 0) return; const f = SFX[name]; if (f) try { f(arg); } catch (e) { /* ignore */ } };

  S.event = function (ev) {
    switch (ev.type) {
      case 'shot': if (ev.tower === 'pulse') S.play(ev.spec === 'A' ? 'gatling' : 'pulse'); else if (ev.tower === 'hero') S.play('hero'); else S.play(ev.tower); break;
      case 'rail': S.play('rail'); break;
      case 'chain': S.play('chain'); break;
      case 'cryoPulse': S.play('cryo'); break;
      case 'freeze': S.play('freeze'); break;
      case 'explode': S.play('explode', ev.kind === 'nova' || ev.kind === 'big'); break;
      case 'kill': S.play('kill', ev.size); if (ev.boss) S.play('explode', true); break;
      case 'shieldBreak': S.play('shieldBreak'); break;
      case 'emp': S.play('emp'); break;
      case 'leak': S.play('leak'); break;
      case 'build': S.play('build'); break;
      case 'upgrade': S.play('upgrade'); break;
      case 'sell': S.play('sell'); break;
      case 'wave': S.play(ev.boss ? 'boss' : 'wave'); break;
      case 'orbitalMark': S.play('orbitalMark'); break;
      case 'orbitalHit': S.play('orbitalHit'); break;
      case 'stasis': S.play('stasis'); break;
      case 'overdrive': S.play('overdrive'); break;
      case 'heroLevel': S.play('levelUp'); break;
      case 'phase': S.play('boss'); break;
    }
  };

  // ------------------------------------------------ generative music
  // A minor-ish modal progression; pads + bass + arpeggio. Intensity adds drums/arp density.
  const prog = [[57, 60, 64, 67], [53, 57, 60, 64], [55, 59, 62, 67], [52, 55, 59, 64]];
  const midi = (n) => 440 * Math.pow(2, (n - 69) / 12);
  let step = 0, nextT = 0, timer = null, mode = 'menu';
  S.startMusic = function (m) {
    mode = m || 'game';
    if (!S.ctx) return;
    if (!timer) { nextT = S.ctx.currentTime + 0.1; timer = setInterval(schedule, 50); }
  };
  S.stopMusic = function () { clearInterval(timer); timer = null; };
  function schedule() {
    const c = S.ctx; if (!c || S.musicVol <= 0) { if (c) nextT = c.currentTime + 0.1; return; }
    const bpm = mode === 'menu' ? 80 : 96 + S.intensity * 24;
    const spb = 60 / bpm / 2; // eighth notes
    while (nextT < c.currentTime + 0.25) {
      const bar = Math.floor(step / 16) % prog.length, s16 = step % 16, chord = prog[bar];
      const I = mode === 'menu' ? 0 : S.intensity;
      if (s16 === 0) chord.forEach((n, i) => tone({ type: i % 2 ? 'sawtooth' : 'triangle', f: midi(n - 12), dur: spb * 16.5, vol: 0.035, att: 1.2, lp: 900 + I * 900, bus: musicBus, send: 0.5, delay: nextT - c.currentTime }));
      if (s16 % 4 === 0) tone({ type: 'sine', f: midi(chord[0] - 24), dur: spb * 3.5, vol: 0.12, att: 0.01, bus: musicBus, delay: nextT - c.currentTime });
      if (s16 % 2 === 0 || I > 0.5) { const n = chord[(step * 3 + (s16 >> 2)) % 4] + (s16 % 8 > 4 ? 12 : 0); if (mode !== 'menu' || s16 % 4 === 2) tone({ type: 'square', f: midi(n + 12), dur: spb * 0.9, vol: 0.022 + I * 0.012, lp: 1800 + I * 2500, bus: musicBus, send: 0.45, delay: nextT - c.currentTime }); }
      if (mode !== 'menu' && I > 0.15) {
        const dl = nextT - c.currentTime;
        if (s16 % 8 === 0) { tone({ type: 'sine', f: 120, f2: 40, dur: 0.25, vol: 0.18 * Math.min(1, I * 2), bus: musicBus, delay: dl }); }
        if (s16 % 8 === 4 && I > 0.35) noise({ f: 2500, dur: 0.15, vol: 0.06, ft: 'bandpass', bus: musicBus, delay: dl });
        if (I > 0.55) noise({ f: 9000, dur: 0.03, vol: 0.02 + (s16 % 2 ? 0 : 0.015), ft: 'highpass', bus: musicBus, delay: dl });
      }
      nextT += spb; step++;
    }
  }
  window.Sound = S;
})();
