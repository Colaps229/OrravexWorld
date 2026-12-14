'use strict';
// ============================================================
//  audio.js — процедурний звук і музика (WebAudio, без файлів)
// ============================================================
(function () {
  const A = RW.A = {};
  let ac = null, master, musicG, sfxG, ambG, noiseBuf, delay, started = false, musicTimer = null, step = 0, last = {};
  A.intensity = 0; A.mode = 'calm';
  const vol = () => RW.S.audio;

  A.init = function () {
    if (ac) { if (ac.state === 'suspended') ac.resume(); return; }
    try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return; }
    master = ac.createGain(); musicG = ac.createGain(); sfxG = ac.createGain(); ambG = ac.createGain();
    musicG.connect(master); sfxG.connect(master); ambG.connect(master); master.connect(ac.destination);
    // шум
    noiseBuf = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    // ехо для музики
    delay = ac.createDelay(1.5); delay.delayTime.value = 0.46; const fb = ac.createGain(); fb.gain.value = 0.38; const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1800;
    delay.connect(lp); lp.connect(fb); fb.connect(delay); lp.connect(musicG);
    A.apply();
    // амбієнт: вітер/дощ
    A.wind = ac.createBufferSource(); A.wind.buffer = noiseBuf; A.wind.loop = true; A.windF = ac.createBiquadFilter(); A.windF.type = 'lowpass'; A.windF.frequency.value = 500; A.windG = ac.createGain(); A.windG.gain.value = 0;
    A.wind.connect(A.windF); A.windF.connect(A.windG); A.windG.connect(ambG); A.wind.start();
    A.rain = ac.createBufferSource(); A.rain.buffer = noiseBuf; A.rain.loop = true; A.rainF = ac.createBiquadFilter(); A.rainF.type = 'highpass'; A.rainF.frequency.value = 2500; A.rainG = ac.createGain(); A.rainG.gain.value = 0;
    A.rain.connect(A.rainF); A.rainF.connect(A.rainG); A.rainG.connect(ambG); A.rain.start();
    started = true;
    A.startMusic();
  };
  A.apply = function () {
    if (!ac) return; const v = vol();
    master.gain.value = v.master; musicG.gain.value = v.music * 0.55; sfxG.gain.value = v.sfx; ambG.gain.value = v.sfx * 0.8;
  };
  A.setAmbient = function (wt, windy) {
    if (!ac) return; const t = ac.currentTime;
    A.rainG.gain.setTargetAtTime(wt === 'rain' ? 0.12 : wt === 'storm' ? 0.2 : 0, t, 1.5);
    A.windG.gain.setTargetAtTime((wt === 'storm' ? 0.12 : wt === 'snow' ? 0.07 : 0.025) + (windy || 0), t, 2);
  };

  function tone(freq, dur, type, g0, dest, when, glide) {
    const t = ac.currentTime + (when || 0); const o = ac.createOscillator(), g = ac.createGain();
    o.type = type || 'sine'; o.frequency.setValueAtTime(freq, t); if (glide) o.frequency.exponentialRampToValueAtTime(Math.max(20, glide), t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(g0, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(dest || sfxG); o.start(t); o.stop(t + dur + 0.05);
  }
  function noise(dur, g0, f, type, dest, when, q) {
    const t = ac.currentTime + (when || 0); const s = ac.createBufferSource(); s.buffer = noiseBuf; s.loop = dur > 0.8; s.playbackRate.value = 0.9 + Math.random() * 0.2;
    const fl = ac.createBiquadFilter(); fl.type = type || 'bandpass'; fl.frequency.value = f; fl.Q.value = q || 1; const g = ac.createGain();
    g.gain.setValueAtTime(g0, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(fl); fl.connect(g); g.connect(dest || sfxG); s.start(t, Math.random()); s.stop(t + dur + 0.05);
  }
  // Акустичні шари: короткі шуми матеріалів і м'які резонанси замість чиптюну.
  function bell(f, strength, when, duration) {
    tone(f, duration || .55, 'sine', strength, null, when || 0);
    tone(f * 2.01, (duration || .55) * .42, 'sine', strength * .22, null, when || 0);
  }
  function impact(body, snap, weight) {
    noise(.10, weight * .65, snap, 'bandpass', null, 0, .8);
    tone(body, .16, 'sine', weight * .50, null, 0, body * .55);
  }
  const SFX = {
    click: () => { noise(.035,.075,1700,'bandpass'); tone(340,.055,'sine',.035,null,0,220); },
    ui: () => { noise(.04,.065,2100,'bandpass'); bell(590,.045,0,.22); },
    hammer: () => { impact(175,1450,.25); bell(710,.035,.012,.17); },
    pick: () => { impact(260,2600,.20); bell(1250,.035,.01,.20); },
    chop: () => { impact(115,720,.30); noise(.13,.10,1300,'lowpass',null,.025); },
    craft: () => { noise(.07,.10,1800,'bandpass'); bell(800,.025,.025,.13); },
    build: () => { impact(190,1300,.20); bell(560,.04,.04,.25); },
    shot: () => { noise(.18,.36,1700,'lowpass'); tone(125,.22,'sine',.21,null,0,42); noise(.28,.09,700,'lowpass',null,.06); },
    arrow: () => { noise(.14,.12,3200,'bandpass'); tone(260,.10,'sine',.035,null,0,460); },
    hit: () => impact(105,650,.28),
    thud: () => impact(75,330,.32),
    crash: () => { noise(1.5,.38,600,'lowpass'); tone(72,1.2,'sine',.20,null,0,28); noise(.55,.20,1900,'bandpass',null,.035); },
    alert: () => { bell(390,.09,0,.38); bell(320,.09,.25,.48); },
    coin: () => { bell(1250,.055,0,.28); bell(1620,.045,.075,.30); },
    research: () => { [440,554,659,880].forEach((f,k)=>bell(f,.045,k*.12,.60)); },
    fire: () => { noise(.6,.065,650,'lowpass'); noise(.08,.045,2200,'bandpass',null,.14); noise(.06,.035,1600,'bandpass',null,.36); },
    thunder: () => { noise(1.9,.35,260,'lowpass',null,.04); tone(55,1.6,'sine',.16,null,.08,30); },
    whoosh: () => { const t=ac.currentTime, src=ac.createBufferSource(), f=ac.createBiquadFilter(), g=ac.createGain(); src.buffer=noiseBuf; src.loop=true; f.type='bandpass'; f.Q.value=.6; f.frequency.setValueAtTime(2400,t); f.frequency.exponentialRampToValueAtTime(250,t+3.4); g.gain.setValueAtTime(.0001,t); g.gain.exponentialRampToValueAtTime(.25,t+2); g.gain.exponentialRampToValueAtTime(.0001,t+3.8); src.connect(f); f.connect(g); g.connect(sfxG); src.start(t); src.stop(t+3.9); tone(80,3.4,'sine',.09,null,0,35); },
    rumble: () => { noise(2.2,.27,150,'lowpass'); tone(48,2,'sine',.15,null,0,32); },
    letter: () => { bell(520,.05,0,.40); bell(660,.04,.10,.45); },
    cough: () => { noise(.13,.12,800,'bandpass'); noise(.10,.08,1050,'bandpass',null,.13); tone(150,.12,'sine',.025,null,0,110); },
    levelup: () => { [587,740,880,1175].forEach((f,k)=>bell(f,.045,k*.085,.50)); },
    good: () => { bell(523,.05,0,.38); bell(784,.045,.1,.48); },
    bad: () => { bell(330,.07,0,.48); bell(247,.06,.18,.60); }
  };
  const MIN = { shot: 90, arrow: 90, hit: 60, thud: 60, hammer: 150, pick: 150, chop: 150, craft: 200, build: 200, fire: 800, click: 30, rumble: 1800, whoosh: 1400, crash: 250, thunder: 1600 };
  A.sfx = function (name) {
    if (!ac || !started || vol().sfx <= 0) return;
    const now = performance.now(); if (last[name] && now - last[name] < (MIN[name] || 50)) return; last[name] = now;
    try { if (SFX[name]) SFX[name](); } catch (e) { }
  };

  // ---- Музика ----
  const SCALE = [0, 3, 5, 7, 10]; // мінорна пентатоніка
  const PROG = [[57, 60, 64], [53, 57, 60], [55, 59, 62], [52, 55, 59]]; // Am F G Em
  const mf = n => 440 * Math.pow(2, (n - 69) / 12);
  function pad(notes, dur) {
    for (const n of notes) {
      const t = ac.currentTime; const o = ac.createOscillator(), o2 = ac.createOscillator(), g = ac.createGain(), f = ac.createBiquadFilter();
      o.type = 'triangle'; o2.type = 'sine'; o.frequency.value = mf(n - 12); o2.frequency.value = mf(n - 12) * 1.004; f.type = 'lowpass'; f.frequency.value = 700; f.Q.value = 0.6;
      g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.055, t + dur * 0.4); g.gain.linearRampToValueAtTime(0.0001, t + dur);
      o.connect(f); o2.connect(f); f.connect(g); g.connect(musicG); o.start(t); o2.start(t); o.stop(t + dur + 0.1); o2.stop(t + dur + 0.1);
    }
  }
  function pluck(n, when) {
    const t = ac.currentTime + (when || 0); const o = ac.createOscillator(), g = ac.createGain();
    o.type = 'sine'; o.frequency.value = mf(n); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.065, t + 0.035); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.2);
    o.connect(g); g.connect(musicG); g.connect(delay); o.start(t); o.stop(t + 1.3);
  }
  function drum(when) { const t = ac.currentTime + when; const o = ac.createOscillator(), g = ac.createGain(); o.type = 'sine'; o.frequency.setValueAtTime(110, t); o.frequency.exponentialRampToValueAtTime(40, t + 0.2); g.gain.setValueAtTime(0.35, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.3); o.connect(g); g.connect(musicG); o.start(t); o.stop(t + 0.35); }
  A.startMusic = function () {
    if (musicTimer) return;
    const bar = () => {
      if (!ac || vol().music <= 0) return;
      const tense = A.intensity > 0.5;
      const chord = PROG[Math.floor(step / (tense ? 1 : 2)) % 4]; const dur = tense ? 3.2 : 5.2;
      pad(chord, dur + 1.2);
      const root = chord[0];
      const nn = tense ? 8 : 5;
      for (let k = 0; k < nn; k++) { if (Math.random() < (tense ? 0.85 : 0.55)) pluck(root + 12 + SCALE[Math.floor(Math.random() * 5)] + (Math.random() < 0.3 ? 12 : 0), k * dur / nn); }
      if (tense) for (let k = 0; k < 4; k++) drum(k * dur / 4);
      step++;
    };
    bar(); musicTimer = setInterval(bar, 5200);
    A.musicInterval = true;
  };
  A.setIntensity = function (v) { A.intensity = v; };
  A.tension = function (on) { A.intensity = on ? 1 : 0; };
})();
