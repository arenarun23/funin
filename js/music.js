// 닌자 음악·칼질 소리 (WebAudio 로 직접 만든다, 소리 파일 없음)
//  곡 5개: 박자·음계·악기·장단이 서로 다르다. 단계(0 쉬움 / 1 보통 / 2 어려움)가 오를수록 빨라지고 북·장단이 촘촘해진다.
//   1 그림자 닌자 — 북 + 고토, 일본 인센 음계, 은밀한 4박
//   2 질풍 — 150 안팎 빠른 말달리기 장단 + 샤미센, 히라조시 음계
//   3 달밤의 절 — 느린 3·4박 느낌, 퉁소(샤쿠하치) + 종, 고요
//   4 전투의 북 — 묵직한 북 합주 + 낮은 으르렁 저음 + 금관 같은 스탭
//   5 신나는 달리기 — 스윙 리듬 + 마림바, 밝은 장음계
(function () {
  'use strict';
  let tempoK = 1, ac = null, master = null, bus = null, dest = null, noiseBuf = null, timer = 0, nextT = 0, step = 0, bar = 0, level = 0, playing = false, cur = null;
  let enabled = () => true;

  function ctx() {
    if (!ac) {
      const C = window.AudioContext || window.webkitAudioContext; if (!C) return null;
      ac = new C(); const comp = ac.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 6;
      master = ac.createGain(); master.gain.value = .62; master.connect(comp);
      // 마지막 안전판: 0.7 까지는 그대로, 그 위는 부드럽게 눌러 0.95 를 넘지 않게 한다(폭발음과 음악이 겹쳐도 찢어지지 않게)
      const lim = ac.createWaveShaper(), cu = new Float32Array(2049); for (let i = 0; i < 2049; i++) { const x = i / 1024 - 1, m = Math.abs(x); cu[i] = Math.sign(x) * (m < .7 ? m : .7 + .25 * Math.tanh((m - .7) / .25)); } lim.curve = cu;
      comp.connect(lim); lim.connect(ac.destination);
      noiseBuf = ac.createBuffer(1, ac.sampleRate * 1, ac.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    if (ac.state !== 'running') { const r = ac.resume(); if (r && r.catch) r.catch(() => {}); }   // 아이폰은 전화·다른 앱 뒤에 'interrupted' 가 된다
    return ac;
  }
  // 음악은 판마다 새로 만드는 bus 로, 효과음은 master 로 나간다(음악을 멈출 때 길게 끄는 음까지 함께 사라지게)
  const out = () => { const g = ac.createGain(); g.connect(dest || master); return g; };
  function closeBus() {
    if (!bus) return; const b = bus, t = ac.currentTime; bus = null;
    b.gain.cancelScheduledValues(t); b.gain.setValueAtTime(b.gain.value, t); b.gain.linearRampToValueAtTime(0, t + .3); setTimeout(() => b.disconnect(), 600);
  }
  function openBus() { closeBus(); bus = ac.createGain(); bus.connect(master); }
  function env(g, t, a, d, v) { g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); }
  function noise(t, d, type, f0, f1, v, q) {
    const s = ac.createBufferSource(); s.buffer = noiseBuf; s.loop = true; const f = ac.createBiquadFilter(); f.type = type; f.Q.value = q || 1;
    f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + d);
    const g = out(); env(g, t, .004, d, v); s.connect(f); f.connect(g); s.start(t, Math.random() * .5); s.stop(t + d + .05);
  }
  function osc(type, f0, f1, t, d, v, a) {
    const o = ac.createOscillator(); o.type = type; o.frequency.setValueAtTime(f0, t); if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + d);
    const g = out(); env(g, t, a || .005, d, v); o.connect(g); o.start(t); o.stop(t + d + .05);
  }

  // ───── 소리 재료(악기) ─────
  function taiko(t, v) { osc('sine', 170, 48, t, .32, .55 * v); osc('triangle', 95, 45, t, .4, .3 * v); noise(t, .06, 'lowpass', 1800, 300, .25 * v); }
  function odaiko(t, v) { osc('sine', 120, 34, t, .6, .7 * v); osc('triangle', 70, 30, t, .7, .4 * v); noise(t, .09, 'lowpass', 1400, 200, .3 * v); }   // 큰 북(더 낮고 길게)
  function shime(t, v) { noise(t, .04, 'highpass', 5000, 3000, .1 * v); osc('square', 1400, 900, t, .03, .03 * v); }
  function block(t, v) { osc('sine', 1100, 800, t, .05, .12 * v); noise(t, .02, 'bandpass', 2500, 1800, .08 * v, 4); }   // 딱 하는 목탁
  function shing(t, v) { noise(t, .35, 'highpass', 2500, 9000, .22 * v, 2); osc('sine', 2637, 2637, t + .02, .4, .06 * v); osc('sine', 3951, 3951, t + .02, .3, .035 * v); }
  function koto(f, t, v) {
    const o = ac.createOscillator(), o2 = ac.createOscillator(), lp = ac.createBiquadFilter(), g = out();
    o.type = 'sawtooth'; o2.type = 'triangle'; o.frequency.value = f; o2.frequency.value = f * 2.003;
    lp.type = 'lowpass'; lp.frequency.setValueAtTime(f * 7, t); lp.frequency.exponentialRampToValueAtTime(f * 1.3, t + .35); lp.Q.value = 2;
    env(g, t, .003, .45, v); o.connect(lp); o2.connect(lp); lp.connect(g); o.start(t); o2.start(t); o.stop(t + .55); o2.stop(t + .55);
  }
  function shami(f, t, v) {   // 샤미센: 거칠고 날카롭게 튕기는 소리
    const o = ac.createOscillator(), lp = ac.createBiquadFilter(), g = out();
    o.type = 'sawtooth'; o.frequency.setValueAtTime(f * 1.04, t); o.frequency.exponentialRampToValueAtTime(f, t + .04);
    lp.type = 'bandpass'; lp.frequency.setValueAtTime(f * 5, t); lp.frequency.exponentialRampToValueAtTime(f * 2, t + .16); lp.Q.value = 1.6;
    env(g, t, .002, .2, v * 1.3); o.connect(lp); lp.connect(g); o.start(t); o.stop(t + .3); noise(t, .02, 'highpass', 3000, 2500, v * .5, 1);
  }
  function flute(f, t, v, dur) {   // 퉁소: 숨소리 섞인 긴 소리 + 떨림
    const o = ac.createOscillator(), o2 = ac.createOscillator(), lfo = ac.createOscillator(), lg = ac.createGain(), g = out(), g2 = ac.createGain();
    o.type = 'sine'; o.frequency.value = f; o2.type = 'sine'; o2.frequency.value = f * 2; g2.gain.value = .22; lfo.frequency.value = 5.2; lg.gain.value = f * .007;
    lfo.connect(lg); lg.connect(o.frequency); const a = .09; g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + a); g.gain.setValueAtTime(v * .85, t + Math.max(a, dur - .15)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur + .12);
    o.connect(g); o2.connect(g2); g2.connect(g); o.start(t); o2.start(t); lfo.start(t); o.stop(t + dur + .2); o2.stop(t + dur + .2); lfo.stop(t + dur + .2);
    noise(t, Math.min(dur, .5), 'bandpass', f * 2, f * 2, v * .12, 5);
  }
  function wood(f, t, v) { osc('sine', f, f, t, .22, .22 * v); osc('sine', f * 3.98, f * 3.98, t, .07, .09 * v); noise(t, .015, 'bandpass', 3000, 3000, .06 * v, 3); }   // 마림바
  function bell(f, t, v) { [[1, 1], [2.76, .5], [5.4, .22], [8.9, .1]].forEach(([m, a]) => osc('sine', f * m, f * m, t, 2.4 / m ** .35, .09 * v * a, .002)); }   // 절의 종
  function stab(f, t, v, d) {   // 금관 같은 낮은 스탭
    [0, 7, -9].forEach((dc) => { const o = ac.createOscillator(), lp = ac.createBiquadFilter(), g = out(); o.type = 'sawtooth'; o.frequency.value = f; o.detune.value = dc; lp.type = 'lowpass'; lp.frequency.setValueAtTime(2200, t); lp.frequency.exponentialRampToValueAtTime(350, t + d); env(g, t, .01, d, v * .4); o.connect(lp); lp.connect(g); o.start(t); o.stop(t + d + .05); });
  }
  function pad(f, t, d, v) {   // 낮게 깔리는 울림(드론)
    [-6, 6].forEach((dc) => { const o = ac.createOscillator(), lp = ac.createBiquadFilter(), g = out(); o.type = 'sawtooth'; o.frequency.value = f; o.detune.value = dc; lp.type = 'lowpass'; lp.frequency.value = 520; g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + d * .35); g.gain.linearRampToValueAtTime(0.0001, t + d); o.connect(lp); lp.connect(g); o.start(t); o.stop(t + d + .05); });
  }
  const bass = (f, t, v, d) => osc('triangle', f, f, t, d || .5, v);

  // ───── 곡 정의 ─────
  const VOICE = { koto: (f, t, v) => koto(f, t, v), shami: (f, t, v) => shami(f, t, v), wood: (f, t, v) => wood(f, t, v), flute: null };
  const TRACKS = [
    { name: '그림자 닌자', bpm: [100, 118, 138], swing: 0, lead: 'koto',
      notes: [293.66, 311.13, 392.0, 440.0, 466.16, 587.33, 622.25],     // 레 미♭ 솔 라 시♭ (인센 음계)
      phrases: [[0, -1, -1, -1, 2, -1, -1, -1, 3, -1, 2, -1, 0, -1, -1, -1], [3, -1, 4, 3, 2, -1, 0, -1, 1, -1, 0, -1, 2, -1, -1, -1], [5, -1, 4, -1, 3, -1, 2, -1, 3, 4, 3, 2, 0, -1, 1, 0], [0, 2, 3, 5, 3, 2, 0, 1, 0, 2, 3, 4, 5, 4, 3, 2]],
      pick: [[0, 1], [1, 2], [2, 3]],
      drums: [[1, 0, 0, 0, 0, 0, 0, 0, .6, 0, 0, 0, 0, 0, .4, 0], [1, 0, 0, 0, 0, 0, .6, 0, .8, 0, .4, 0, 0, 0, .5, 0], [1, 0, 0, .5, 0, 0, .7, 0, .9, 0, .5, .5, 0, 0, .7, .6]],
      shime: (s, L) => (L === 0 ? s === 4 || s === 12 : L === 1 ? s % 4 === 2 || s === 4 || s === 12 : s % 2 === 0), shingBars: [4, 2, 2],
      bassAt: (s, L) => s === 0 || (L > 0 && s === 8), bassF: 73.42 },
    { name: '질풍', bpm: [138, 150, 164], swing: 0, lead: 'shami',
      notes: [440.0, 493.88, 523.25, 659.25, 698.46, 880.0],            // 라 시 도 미 파 라' (히라조시 음계)
      phrases: [[0, -1, 2, 0, 3, -1, 2, -1, 4, 3, 2, -1, 0, -1, 1, -1], [3, 3, -1, 4, 3, -1, 2, -1, 0, 0, -1, 2, 3, -1, 5, 4], [5, 4, 3, 2, 3, 4, 5, 3, 2, 3, 4, 5, 4, 3, 2, 0]],
      pick: [[0, 1], [1, 2], [1, 2]],
      drums: [[1, 0, 0, .5, .7, 0, 0, .5, .9, 0, 0, .5, .7, 0, .5, 0], [1, 0, .5, .5, .8, 0, .5, .5, .9, 0, .5, .5, .8, 0, .6, .6], [1, .4, .5, .4, .8, .4, .5, .4, .9, .4, .5, .4, .8, .4, .7, .7]],
      shime: (s, L) => (L === 0 ? s % 2 === 1 : true), shingBars: [4, 2, 1],
      bassAt: (s, L) => L > 0 && s % 2 === 0, bassF: 110 },
    { name: '달밤의 절', bpm: [72, 80, 90], swing: 0, lead: 'flute',
      notes: [293.66, 329.63, 392.0, 440.0, 493.88, 587.33, 659.25],     // 레 미 솔 라 시 레' 미' (요 음계)
      phrases: [[0, -1, -1, -1, -1, -1, -1, -1, 3, -1, -1, -1, 2, -1, -1, -1], [2, -1, -1, -1, 3, -1, -1, -1, 4, -1, -1, -1, 3, -1, 2, -1], [5, -1, -1, -1, 4, -1, 3, -1, 2, -1, -1, -1, 0, -1, -1, -1], [3, -1, 4, -1, 5, -1, -1, -1, 6, -1, 5, -1, 4, -1, 3, -1]],
      pick: [[0, 1], [1, 2], [2, 3]],
      drums: [[.8, 0, 0, 0, 0, 0, 0, 0, 0, 0, .4, 0, 0, 0, 0, 0], [.9, 0, 0, 0, 0, 0, 0, 0, .5, 0, .4, 0, 0, 0, 0, 0], [1, 0, 0, 0, .4, 0, 0, 0, .6, 0, .4, 0, .4, 0, 0, 0]],
      shime: () => false, shingBars: [0, 8, 4],
      bassAt: () => false, extra(t, s, L, b, sec16) { if (s === 0 && b % 2 === 0) { pad(146.83, t, sec16 * 32, .05); bell(587.33, t, .9); } if (s === 8 && L > 0) bell([440, 392, 493.88][b % 3] * 2, t, .6); } },
    { name: '전투의 북', bpm: [112, 124, 136], swing: 0, lead: 'stab',
      notes: [146.83, 174.61, 196.0, 220.0, 261.63],                   // 낮은 레 파 솔 라 도 (단조 5음)
      phrases: [[0, -1, -1, -1, -1, -1, 0, -1, -1, -1, 2, -1, -1, -1, 3, -1], [0, -1, 0, -1, -1, -1, 2, -1, 0, -1, -1, -1, 3, -1, 4, -1], [0, 0, -1, 0, 2, -1, 0, 0, 3, -1, 0, 0, 4, 3, 2, -1]],
      pick: [[0, 1], [1, 2], [1, 2]],
      drums: [[1, 0, .4, 0, .7, 0, .4, 0, 1, 0, .4, .6, .7, 0, .9, .8], [1, 0, .5, .4, .8, 0, .5, .4, 1, 0, .5, .6, .8, .4, .9, .8], [1, .4, .5, .4, .9, .4, .5, .4, 1, .4, .5, .6, .9, .4, 1, .9]],
      shime: (s, L) => s % 4 === 0 && s > 0, shingBars: [1, 1, 1], odaiko: true,
      bassAt: (s, L) => s === 0, bassF: 36.71,
      extra(t, s, L, b, sec16) { if (s === 0) pad(73.42, t, sec16 * 16, .06); } },
    { name: '신나는 달리기', bpm: [108, 120, 132], swing: .33, lead: 'wood',
      notes: [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5],           // 도 레 미 솔 라 도' (밝은 장음계)
      phrases: [[3, -1, 2, -1, 0, -1, 2, 3, 4, -1, 3, -1, 2, -1, 0, -1], [0, 2, 3, -1, 2, 0, -1, 1, 2, 3, 4, -1, 3, 2, -1, -1], [5, -1, 4, 3, 4, -1, 3, 2, 3, 4, 5, -1, 4, 3, 2, 0]],
      pick: [[0, 1], [1, 2], [1, 2]],
      drums: [[.7, 0, 0, 0, 0, 0, 0, 0, .6, 0, 0, 0, 0, 0, 0, 0], [.8, 0, 0, 0, 0, 0, 0, .4, .7, 0, 0, 0, 0, 0, .4, 0], [.9, 0, 0, 0, .3, 0, 0, .4, .8, 0, 0, .3, 0, 0, .5, .4]],
      shime: () => false, shingBars: [0, 0, 8], block: (s, L) => s === 4 || s === 12 || (L > 0 && s % 4 === 2),
      bassAt: (s, L) => [0, 3, 6, 8, 11, 14].includes(s), bassNotes: [130.81, 98.0, 110.0, 98.0] },
  ];

  function playStep(t) {
    const TK = cur, s = step % 16, L = level, sec16 = 60 / (TK.bpm[L] * tempoK) / 4;
    const tt = TK.swing && s % 2 === 1 ? t + sec16 * TK.swing : t;
    const dv = TK.drums[L][s]; if (dv) (TK.odaiko && (s === 0 || s === 8) ? odaiko : taiko)(t, dv);
    if (TK.shime && TK.shime(s, L)) shime(t, L === 2 ? .8 : 1);
    if (TK.block && TK.block(s, L)) block(tt, .9);
    const sb = TK.shingBars[L]; if (s === 0 && sb && bar % sb === 0) shing(t, L === 0 ? .7 : 1);
    if (L === 2 && TK.name === '그림자 닌자' && s === 8) shing(t + sec16 * 2, .6);
    const ph = TK.phrases[TK.pick[L][((bar >> 2) + bar) & 1]], n = ph[s];
    if (n >= 0) {
      const f = TK.notes[n];
      if (TK.lead === 'flute') { let k = s + 1; while (k < 16 && ph[k] < 0) k++; flute(f, tt, .13, (k - s) * sec16 * .95); }
      else if (TK.lead === 'stab') { if (L > 0 || s % 4 === 0) stab(f, tt, .13, sec16 * 1.6); }
      else VOICE[TK.lead](f, tt, .1 + (s % 4 === 0 ? .04 : 0));
    }
    if (TK.bassAt && TK.bassAt(s, L)) bass(TK.bassNotes ? TK.bassNotes[bar % TK.bassNotes.length] : TK.bassF * (s === 0 ? 1 : 1), tt, TK.name === '전투의 북' ? .22 : .13, sec16 * (TK.name === '신나는 달리기' ? 1.4 : 3));
    if (TK.extra) TK.extra(t, s, L, bar, sec16);
    if (s === 15) bar++;
    step++;
  }
  function pump() {
    if (!ac || !playing) return;
    const sec16 = 60 / (cur.bpm[level] * tempoK) / 4;
    while (nextT < ac.currentTime + .15) { if (enabled()) { dest = bus; try { playStep(nextT); } finally { dest = null; } } else { step++; if (step % 16 === 0) bar++; } nextT += sec16; }
  }

  let rev = null;
  function reverbHit(t) {   // 폭발 뒤 메아리: 소리를 잠깐 되울리는 짧은 잔향
    if (!rev) { const len = ac.sampleRate * 1.6, b = ac.createBuffer(2, len, ac.sampleRate); for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3); } rev = ac.createConvolver(); rev.buffer = b; const g = ac.createGain(); g.gain.value = .5; rev.connect(g); g.connect(master); }
    const s = ac.createBufferSource(); s.buffer = noiseBuf; const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 1200; const g = ac.createGain(); env(g, t, .004, .25, .5); s.connect(f); f.connect(g); g.connect(rev); s.start(t); s.stop(t + .3);
  }

  window.NinjaAudio = {
    ctx,
    tracks: TRACKS.map((t) => t.name),
    setEnabled(fn) { enabled = fn; },
    // 곡 번호(0~4)로 시작한다. 곡 이름을 돌려준다.
    start(lv, track, tempo) {
      if (!ctx()) return ''; this.stop(); level = lv; tempoK = tempo || 1; cur = TRACKS[((track % TRACKS.length) + TRACKS.length) % TRACKS.length]; step = 0; bar = 0;
      this.resume(); return cur.name;
    },
    // 잠깐 멈춤 / 멈춘 자리에서 이어서
    pause() { playing = false; clearInterval(timer); timer = 0; if (ac) closeBus(); },
    resume() { if (playing || !cur || !ctx()) return; openBus(); playing = true; nextT = ac.currentTime + .1; timer = setInterval(pump, 25); },
    stop() { this.pause(); cur = null; },
    // 효과음(모두 enabled() 일 때만). 소리 파일 없이 잡음·필터로 실제 소리에 가깝게 합성한다.
    swish() { if (!enabled() || !ctx()) return; const t = ac.currentTime; noise(t, .14, 'bandpass', 1800, 5200, .09, 2.5); },
    // 과일 베기: 칼날 스치는 소리 + 과육이 갈라지는 촉촉한 소리 + 즙·씨 튀는 소리. 종류마다 질감이 다르다.
    slice(kind) {
      if (!enabled() || !ctx()) return; const t = ac.currentTime, r = () => 1 + (Math.random() - .5) * .25;
      const P = { crisp: { body: 2600, wet: .6, crack: 7, low: 260 }, juicy: { body: 1700, wet: 1, crack: 4, low: 200 }, melon: { body: 1100, wet: 1.2, crack: 3, low: 130 }, soft: { body: 900, wet: .8, crack: 1, low: 170 } }[
        { gold: 'crisp', ice: 'crisp', apple: 'crisp', pear: 'crisp', kiwi: 'crisp', orange: 'juicy', lemon: 'juicy', strawberry: 'juicy', plum: 'juicy', watermelon: 'melon', banana: 'soft' }[kind] || 'juicy'];
      noise(t, .05, 'bandpass', 3500 * r(), 9000, .16, 3);
      noise(t + .012, .12 * P.wet + .06, 'lowpass', P.body * r(), 260, .34 * P.wet + .12, .8);
      osc('sine', P.low * r(), P.low * .45, t + .008, .06, .22);
      for (let i = 0; i < P.crack; i++) noise(t + .015 + Math.random() * .1, .018, 'bandpass', 1500 + Math.random() * 3500, 900, .09 + Math.random() * .07, 4);
    },
    // 폭탄 터짐: 날카로운 폭발음 + 깊은 울림 + 흩어지는 파편 + 메아리
    boom() {
      if (!enabled() || !ctx()) return; const t = ac.currentTime;
      noise(t, .05, 'highpass', 1500, 6000, .5, .7);
      osc('sine', 110, 26, t, 1.1, .85, .002); osc('sine', 60, 22, t + .02, 1.2, .55, .004);
      noise(t, 1.2, 'lowpass', 2600, 70, .5, .6);
      noise(t + .02, .35, 'bandpass', 900, 200, .3, .8);
      for (let i = 0; i < 14; i++) noise(t + .12 + Math.random() * .7, .02 + Math.random() * .03, 'bandpass', 600 + Math.random() * 3000, 300, .06 + Math.random() * .1, 3);
      reverbHit(t);
    },
    tap() { if (!enabled() || !ctx()) return; const t = ac.currentTime; noise(t, .025, 'bandpass', 1600, 800, .14, 3); osc('sine', 320, 200, t, .05, .1); },
    ok() { if (!enabled() || !ctx()) return; const t = ac.currentTime; shing(t, .6); koto(880, t + .05, .16); koto(587.33, t + .16, .14); },
    gold() { if (!enabled() || !ctx()) return; const t = ac.currentTime; [1174.66, 1567.98, 2349.32].forEach((f, i) => { osc('sine', f, f, t + .04 + i * .07, .5, .12); osc('sine', f * 2.76, f * 2.76, t + .04 + i * .07, .2, .03); }); },
    ice() { if (!enabled() || !ctx()) return; const t = ac.currentTime; for (let i = 0; i < 9; i++) { const f = 2200 + Math.random() * 3200; osc('sine', f, f * .97, t + i * .035, .22, .05); } noise(t, .7, 'bandpass', 6000, 900, .12, 1.5); osc('sine', 660, 220, t + .05, .7, .1); },
    tick(left) { if (!enabled() || !ctx()) return; const t = ac.currentTime, f = left % 2 ? 1250 : 940; osc('triangle', f, f * .8, t, .06, .22, .001); noise(t, .02, 'highpass', 3500, 3000, .14, 1); },   // 마지막 5초 똑딱
    win() { if (!enabled() || !ctx()) return; const t = ac.currentTime; taiko(t, 1); taiko(t + .22, .7); shing(t + .3, .9); [293.66, 392, 440, 587.33].forEach((f, i) => koto(f, t + .4 + i * .14, .18)); },
  };
})();
