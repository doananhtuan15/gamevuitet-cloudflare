'use strict';
/* Âm thanh (tổng hợp + giọng gọi số), pháo giấy, biểu cảm, cánh hoa. */
const FX = (() => {
  let ac, voiceBuf, voiceMap, voiceRaw, voiceSrc, mGain, mSrc, mIndex = 0, mBusy = false;
  const tracks = {};
  const on = () => { try { return localStorage.getItem('tet_sound') !== 'off'; } catch { return true; } };
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  // "Giảm hiệu ứng" hoặc máy đã tắt chuyển động
  const still = () => reduced || document.body.classList.contains('lite');
  function ctx() {
    if (!ac) {
      const C = window.AudioContext || window.webkitAudioContext;
      if (!C) return null;
      try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch {}
      ac = new C();
    }
    return ac;
  }
  // điện thoại chỉ cho phát tiếng sau khi người dùng chạm màn hình
  async function unlock() {
    const c = ctx();
    if (!c) return;
    if (c.state !== 'running') await c.resume().catch(() => {});
    decode();
    music();
  }
  // nhạc xuân: phát lần lượt các bản, nhỏ lại khi đọc số
  async function music() {
    const want = (() => { try { return localStorage.getItem('tet_music') !== 'off'; } catch { return true; } })();
    if (!want) { const s = mSrc; mSrc = null; try { s?.stop(); } catch {} return; }
    if (mSrc || mBusy || !ac || ac.state !== 'running') return;
    mBusy = true;
    try {
      const name = ['nhac1', 'nhac2'][mIndex % 2];
      tracks[name] ||= await fetch(name + '.mp3').then(r => r.arrayBuffer()).then(b => ac.decodeAudioData(b));
      if (!mGain) { mGain = ac.createGain(); mGain.gain.value = .2; mGain.connect(ac.destination); }
      const src = ac.createBufferSource(); src.buffer = tracks[name]; src.connect(mGain);
      src.onended = () => { if (mSrc === src) { mSrc = null; mIndex++; music(); } };
      src.start(); mSrc = src;
    } catch {} finally { mBusy = false; }
  }
  function duck(sec) {
    if (!mGain) return;
    const g = mGain.gain, t = ac.currentTime;
    g.cancelScheduledValues(t); g.setTargetAtTime(.05, t, .05); g.setTargetAtTime(.2, t + sec, .3);
  }
  document.addEventListener('visibilitychange', () => { if (ac) document.hidden ? ac.suspend() : ac.resume().then(music).catch(() => {}); });
  for (const ev of ['pointerdown', 'touchend', 'keydown']) document.addEventListener(ev, unlock, { passive: true });
  function loadVoice() {
    if (voiceMap) return;
    voiceMap = {};
    Promise.all([fetch('voice.json').then(r => r.json()), fetch('voice.mp3').then(r => r.arrayBuffer())])
      .then(([m, b]) => { voiceMap = m; voiceRaw = b; decode(); }).catch(() => { voiceMap = null; });
  }
  function decode() {
    if (!ac || !voiceRaw) return;
    const raw = voiceRaw; voiceRaw = null;
    ac.decodeAudioData(raw, b => { voiceBuf = b; }, () => {});
  }
  function say(key) {
    if (!on() || !voiceBuf || !voiceMap[key] || ac.state !== 'running') return false;
    try { voiceSrc?.stop(); } catch {}
    voiceSrc = ac.createBufferSource(); voiceSrc.buffer = voiceBuf; voiceSrc.connect(ac.destination);
    voiceSrc.start(0, ...voiceMap[key]);
    duck(voiceMap[key][1]);
    return true;
  }
  function tone(freq, at, dur, type = 'sine', vol = .15, to) {
    const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime + at;
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + dur);
    o.connect(g).connect(ac.destination); o.start(t); o.stop(t + dur);
  }
  const SFX = {
    chip: () => { tone(2100, 0, .05, 'square', .06); tone(3150, .03, .08, 'sine', .08); },
    shake: () => { tone(45, 0, 1.9, 'sawtooth', .12, 180); let at = 0; for (let i = 0; i < 20; i++) { tone(300 + Math.random() * 900, at, .035, 'square', .06); at += .15 - i * .0055; } },
    arp1: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, i * .08, .22, 'square', .07)),
    arp2: () => [659, 831, 988, 1319, 1661].forEach((f, i) => tone(f, i * .075, .24, 'square', .07)),
    arp3: () => [784, 988, 1175, 1568, 1976, 2349].forEach((f, i) => tone(f, i * .07, .3, 'square', .08)),
    hop: () => tone(520, 0, .09, 'triangle', .2, 760),
    dice: () => { for (let i = 0; i < 9; i++) tone(150 + Math.random() * 500, i * .085, .04, 'square', .07); },
    exit: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, i * .08, .18, 'triangle')),
    kick: () => { tone(500, 0, .45, 'sawtooth', .2, 60); tone(90, 0, .3, 'square', .2); },
    card: () => tone(1800, 0, .05, 'square', .06, 300),
    coin: () => { tone(988, 0, .1, 'square', .08); tone(1319, .09, .3, 'square', .08); },
    win: () => [523, 659, 784, 659, 784, 1047].forEach((f, i) => tone(f, i * .13, .25, 'triangle', .2)),
    lose: () => [392, 330, 262].forEach((f, i) => tone(f, i * .2, .3, 'sine')),
    tick: () => tone(1200, 0, .06, 'sine', .15),
    turn: () => { tone(880, 0, .12); tone(1175, .12, .2); navigator.vibrate?.(120); },
    boom: () => { tone(140, 0, .35, 'sine', .25, 40); for (let i = 0; i < 8; i++) tone(1500 + Math.random() * 2500, .08 + i * .04, .05, 'square', .03); },
    stone: () => tone(300 + Math.random() * 100, 0, .06, 'triangle', .2),
  };
  function sfx(name) { if (on() && ac && ac.state === 'running') SFX[name]?.(); }

  function confetti(chars) {
    if (still()) return;
    const colors = ['#f7cf73', '#e53935', '#ff8a65', '#43a047', '#1e88e5', '#fff'];
    for (let i = 0; i < 90; i++) {
      const p = document.createElement('i');
      p.className = 'confetti';
      if (chars) { p.textContent = chars[i % chars.length]; p.style.fontSize = '22px'; } else p.style.background = colors[i % colors.length];
      p.style.left = Math.random() * 100 + 'vw';
      p.style.animationDelay = Math.random() * .6 + 's';
      p.style.animationDuration = 2 + Math.random() * 2 + 's';
      document.body.append(p);
      setTimeout(() => p.remove(), 5000);
    }
  }
  function fireworks() {
    if (still()) return;
    for (let k = 0; k < 5; k++) setTimeout(() => {
      const x = 10 + Math.random() * 80, y = 10 + Math.random() * 45, hue = Math.random() * 360;
      const box = document.createElement('div');
      box.className = 'firework'; box.style.cssText = `left:${x}vw;top:${y}vh`;
      for (let i = 0; i < 28; i++) {
        const a = i / 28 * Math.PI * 2, r = 60 + Math.random() * 60, p = document.createElement('i');
        p.style.cssText = `--x:${Math.cos(a) * r}px;--y:${Math.sin(a) * r}px;background:hsl(${hue + (i % 3) * 25} 100% 65%)`;
        box.append(p);
      }
      document.body.append(box);
      sfx('boom');
      setTimeout(() => box.remove(), 1300);
    }, k * 350);
  }
  function float(emoji, name) {
    const d = document.createElement('div');
    d.className = 'floater';
    d.style.left = 10 + Math.random() * 70 + 'vw';
    d.textContent = emoji;
    const s = document.createElement('small'); s.textContent = name; d.append(s);
    document.body.append(d);
    setTimeout(() => d.remove(), 2600);
  }
  function banner(text) {
    const b = document.getElementById('banner');
    b.textContent = text; b.classList.remove('show'); void b.offsetWidth; b.classList.add('show');
    sfx('boom');
  }
  if (!reduced) {
    const box = document.getElementById('petals');
    for (let i = 0; i < 16; i++) {
      const p = document.createElement('i');
      p.style.cssText = `left:${Math.random() * 100}vw;animation-delay:-${Math.random() * 14}s;animation-duration:${9 + Math.random() * 9}s;background:${i % 2 ? '#ffd54f' : '#f8a5b8'}`;
      box.append(p);
    }
  }
  return { banner, music, fireworks, loadVoice, say, sfx, confetti, float, get still() { return still(); }, ready: () => ac?.state === 'running' && !!voiceBuf };
})();
