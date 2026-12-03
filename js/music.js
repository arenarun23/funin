// 닌자 음악·칼질 소리 (WebAudio 로 직접 만든다, 소리 파일 없음)
//  북(타이코)이 울리고 고토(거문고)가 일본 전통 음계(인센: 레 미♭ 솔 라 시♭)로 뜯고, 박자마다 칼 뽑는 "샤앙!" 소리가 스친다.
//  단계(0 쉬움 / 1 보통 / 2 어려움)가 오를수록 빨라지고 북·장단이 촘촘해진다.
(function () {
  'use strict';
  let ac = null, master = null, noiseBuf = null, timer = 0, nextT = 0, step = 0, bar = 0, level = 0, playing = false;
  let enabled = () => true;
  const BPM = [100, 118, 138];
  const NOTE = [293.66, 311.13, 392.0, 440.0, 466.16, 587.33, 622.25];   // 레 미♭ 솔 라 시♭ 레' 미♭'
  const PHRASES = [
    [0, -1, -1, -1, 2, -1, -1, -1, 3, -1, 2, -1, 0, -1, -1, -1],
    [3, -1, 4, 3, 2, -1, 0, -1, 1, -1, 0, -1, 2, -1, -1, -1],
    [5, -1, 4, -1, 3, -1, 2, -1, 3, 4, 3, 2, 0, -1, 1, 0],
    [0, 2, 3, 5, 3, 2, 0, 1, 0, 2, 3, 4, 5, 4, 3, 2],
  ];
  const PICK = [[0, 1], [1, 2], [2, 3]];
  const DRUM = [   // 16분음표 16칸마다 북 세기(0 = 쉼)
    [1, 0, 0, 0, 0, 0, 0, 0, .6, 0, 0, 0, 0, 0, .4, 0],
    [1, 0, 0, 0, 0, 0, .6, 0, .8, 0, .4, 0, 0, 0, .5, 0],
    [1, 0, 0, .5, 0, 0, .7, 0, .9, 0, .5, .5, 0, 0, .7, .6],
  ];

  function ctx() {
    if (!ac) {
      const C = window.AudioContext || window.webkitAudioContext; if (!C) return null;
      ac = new C(); const comp = ac.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 6;
      master = ac.createGain(); master.gain.value = .9; master.connect(comp); comp.connect(ac.destination);
      noiseBuf = ac.createBuffer(1, ac.sampleRate * 1, ac.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    if (ac.state === 'suspended') ac.resume();
    return ac;
  }
  const out = (t) => { const g = ac.createGain(); g.connect(master); return g; };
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
  // 북: 낮게 쿵 + 가죽 두드리는 소리
  function taiko(t, v) { osc('sine', 170, 48, t, .32, .55 * v); osc('triangle', 95, 45, t, .4, .3 * v); noise(t, .06, 'lowpass', 1800, 300, .25 * v); }
  function shime(t, v) { noise(t, .04, 'highpass', 5000, 3000, .1 * v); osc('square', 1400, 900, t, .03, .03 * v); }
  // 칼 뽑는 소리: 쇠가 스치는 높은 잡음 + 맑은 울림
  function shing(t, v) { noise(t, .35, 'highpass', 2500, 9000, .22 * v, 2); osc('sine', 2637, 2637, t + .02, .4, .06 * v); osc('sine', 3951, 3951, t + .02, .3, .035 * v); }
  // 고토 뜯기
  function pluck(f, t, v) {
    const o = ac.createOscillator(), o2 = ac.createOscillator(), lp = ac.createBiquadFilter(), g = out();
    o.type = 'sawtooth'; o2.type = 'triangle'; o.frequency.value = f; o2.frequency.value = f * 2.003;
    lp.type = 'lowpass'; lp.frequency.setValueAtTime(f * 7, t); lp.frequency.exponentialRampToValueAtTime(f * 1.3, t + .35); lp.Q.value = 2;
    env(g, t, .003, .45, v); o.connect(lp); o2.connect(lp); lp.connect(g); o.start(t); o2.start(t); o.stop(t + .55); o2.stop(t + .55);
  }

  let rev = null;
  function reverbHit(t) {   // 폭발 뒤 메아리: 소리를 잠깐 되울리는 짧은 잔향
    if (!rev) { const len = ac.sampleRate * 1.6, b = ac.createBuffer(2, len, ac.sampleRate); for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3); } rev = ac.createConvolver(); rev.buffer = b; const g = ac.createGain(); g.gain.value = .5; rev.connect(g); g.connect(master); }
    const s = ac.createBufferSource(); s.buffer = noiseBuf; const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 1200; const g = ac.createGain(); env(g, t, .004, .25, .5); s.connect(f); f.connect(g); g.connect(rev); s.start(t); s.stop(t + .3);
  }
  function playStep(t) {
    const s = step % 16, L = level, sec16 = 60 / BPM[L] / 4;
    const dv = DRUM[L][s]; if (dv) taiko(t, dv);
    if (L === 0 ? (s === 4 || s === 12) : L === 1 ? s % 4 === 2 || s === 4 || s === 12 : s % 2 === 0) shime(t, L === 2 ? .8 : 1);
    if (s === 0 && bar % (L === 0 ? 4 : 2) === 0) shing(t, L === 0 ? .7 : 1);            // 마디 머리마다 칼 뽑는 소리
    if (L === 2 && s === 8) shing(t + sec16 * 2, .6);
    const ph = PHRASES[PICK[L][((bar >> 2) + bar) & 1]];
    const n = ph[s]; if (n >= 0) pluck(NOTE[n], t, .1 + (s % 4 === 0 ? .04 : 0));
    if (s === 0 || (L > 0 && s === 8)) osc('triangle', NOTE[0] / 4, NOTE[0] / 4, t, .5, .13);   // 낮은 레(베이스)
    if (s === 15) bar++;
    step++;
  }
  function pump() {
    if (!ac || !playing) return;
    const sec16 = 60 / BPM[level] / 4;
    while (nextT < ac.currentTime + .15) { if (enabled()) playStep(nextT); else { step++; if (step % 16 === 0) bar++; } nextT += sec16; }
  }

  window.NinjaAudio = {
    ctx,
    setEnabled(fn) { enabled = fn; },
    start(lv) { if (!ctx()) return; this.stop(); level = lv; step = 0; bar = 0; playing = true; master.gain.cancelScheduledValues(ac.currentTime); master.gain.value = .9; nextT = ac.currentTime + .1; timer = setInterval(pump, 25); },
    stop() { playing = false; clearInterval(timer); timer = 0; if (ac && master) { master.gain.cancelScheduledValues(ac.currentTime); master.gain.setValueAtTime(master.gain.value, ac.currentTime); master.gain.linearRampToValueAtTime(.9, ac.currentTime + .4); } },
    // 효과음(모두 enabled() 일 때만). 소리 파일 없이 잡음·필터로 실제 소리에 가깝게 합성한다.
    swish() { if (!enabled() || !ctx()) return; const t = ac.currentTime; noise(t, .14, 'bandpass', 1800, 5200, .09, 2.5); },
    // 과일 베기: 칼날 스치는 소리 + 과육이 갈라지는 촉촉한 소리 + 즙·씨 튀는 소리. 종류마다 질감이 다르다.
    slice(kind) {
      if (!enabled() || !ctx()) return; const t = ac.currentTime, r = () => 1 + (Math.random() - .5) * .25;
      const P = { crisp: { body: 2600, wet: .6, crack: 7, low: 260 }, juicy: { body: 1700, wet: 1, crack: 4, low: 200 }, melon: { body: 1100, wet: 1.2, crack: 3, low: 130 }, soft: { body: 900, wet: .8, crack: 1, low: 170 } }[
        { apple: 'crisp', pear: 'crisp', kiwi: 'crisp', orange: 'juicy', lemon: 'juicy', strawberry: 'juicy', plum: 'juicy', watermelon: 'melon', banana: 'soft' }[kind] || 'juicy'];
      noise(t, .05, 'bandpass', 3500 * r(), 9000, .16, 3);                                    // 칼날이 스치는 소리
      noise(t + .012, .12 * P.wet + .06, 'lowpass', P.body * r(), 260, .34 * P.wet + .12, .8);   // 과육이 갈라지는 소리
      osc('sine', P.low * r(), P.low * .45, t + .008, .06, .22);                              // 묵직한 "툭"
      for (let i = 0; i < P.crack; i++) noise(t + .015 + Math.random() * .1, .018, 'bandpass', 1500 + Math.random() * 3500, 900, .09 + Math.random() * .07, 4);  // 즙·씨 튀는 소리
    },
    // 폭탄 터짐: 날카로운 폭발음 + 깊은 울림 + 흩어지는 파편 + 메아리
    boom() {
      if (!enabled() || !ctx()) return; const t = ac.currentTime;
      noise(t, .05, 'highpass', 1500, 6000, .5, .7);                                         // 쾅! 하는 첫 파열
      osc('sine', 110, 26, t, 1.1, .85, .002); osc('sine', 60, 22, t + .02, 1.2, .55, .004);  // 가슴을 때리는 저음
      noise(t, 1.2, 'lowpass', 2600, 70, .5, .6);                                            // 우르릉
      noise(t + .02, .35, 'bandpass', 900, 200, .3, .8);
      for (let i = 0; i < 14; i++) noise(t + .12 + Math.random() * .7, .02 + Math.random() * .03, 'bandpass', 600 + Math.random() * 3000, 300, .06 + Math.random() * .1, 3);   // 파편
      reverbHit(t);
    },
    tap() { if (!enabled() || !ctx()) return; const t = ac.currentTime; noise(t, .025, 'bandpass', 1600, 800, .14, 3); osc('sine', 320, 200, t, .05, .1); },   // 나무 딱
    ok() { if (!enabled() || !ctx()) return; const t = ac.currentTime; shing(t, .6); pluck(NOTE[5], t + .05, .16); pluck(NOTE[6 - 3], t + .16, .14); },
    win() { if (!enabled() || !ctx()) return; const t = ac.currentTime; taiko(t, 1); taiko(t + .22, .7); shing(t + .3, .9); [0, 2, 3, 5].forEach((n, i) => pluck(NOTE[n], t + .4 + i * .14, .18)); },
  };
})();
