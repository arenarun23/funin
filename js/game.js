// 과일 썰기 (단독 앱, three.js 3D): 날아오르는 과일을 손가락(마우스)으로 쓱 그어서 자른다
//  과일은 three.js 로 직접 만든 3D 모델(회전체 + 조명), 잘린 면(단면)·즙·칼자국도 모두 코드로 그린다.
//  외부 이미지·소리 파일·서버·외부 주소 없음. 원본 상용 앱의 자원·이름·코드는 쓰지 않는다.
(function () {
  'use strict';
  const T = window.THREE;
  const $ = (s) => document.querySelector(s);
  const store = {
    get(k, d) { try { const v = localStorage.getItem('funin:' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem('funin:' + k, JSON.stringify(v)); } catch (e) {} },
  };
  const pick = (a) => a[(Math.random() * a.length) | 0];
  const rnd = (a, b) => a + Math.random() * (b - a);
  // 단계가 오를수록 한 번에 나오는 과일 수(범위 안에서 무작위)와 폭탄 수가 늘고 더 빨라진다.
  let soundOn = store.get('sound', true), musicOn = store.get('music', true), starCount = store.get('stars', 0);
  let level = store.get('lv4', store.get('level', store.get('hard', false) ? 2 : 0) + 1);   // 0 아주 쉬움 / 1 쉬움 / 2 보통 / 3 어려움 / 4 매우 어려움 (예전 저장값 0~2 는 한 칸씩 올려 읽는다)
  let trackSel = store.get('track', -1), lastTrack = -1;   // -1 = 판마다 다른 곡을 번갈아 들려준다
  const A_ = window.NinjaAudio, musLv = (l) => Math.min(2, Math.max(0, l - 1)), tempoOf = (l) => (l === 0 ? .82 : l === 4 ? 1.1 : 1);   // 아주 쉬움은 쉬움 음악을 더 느리게
  const pickTrack = () => { if (trackSel >= 0) return trackSel; let t; do { t = (Math.random() * A_.tracks.length) | 0; } while (t === lastTrack && A_.tracks.length > 1); return t; }; A_.setEnabled(() => soundOn);
  const sfx = { tap: () => A_.tap(), pop: (k) => A_.slice(k), bad: () => A_.boom(), ok: () => A_.ok(), win: () => A_.win(), swish: () => A_.swish(), gold: () => A_.gold(), ice: () => A_.ice(), tick: (l) => A_.tick(l) };
  const calmQ = window.matchMedia ? matchMedia('(prefers-reduced-motion: reduce)') : { matches: false }, calm = () => calmQ.matches;   // 기기의 '동작 줄이기'
  const TIME = 40, GOLD = 5, SLOW = 4;   // 한 판(초), 황금 과일 점수, 얼음 과일이 느리게 하는 시간(초)
  // g 속도 / gap 등장 간격(ms) / wave 한 번에 나오는 개수 / bomb·maxBomb 폭탄 확률·한 번에 최대 / thr 별 3개·2개 점수 / bonus 보너스 별 / tol 판정 여유 / edge 모서리에서 나올 확률
  //  폭탄 비율(전체 중): 5% → 5% → 13% → 17% → 22%,  별 3개: 나온 과일 수의 약 54 → 51 → 45 → 40%(쉬움부터, 콤보·황금 점수 포함해서 채운다). 아주 쉬움은 과일 약 18개 + 황금 보너스 8점 = 최대 26점쯤에서 16점
  const MODE = [
    { name: '🐣 아주 쉬움', g: 0.55, gap: 2000, wave: [1, 1], bomb: 0.03, maxBomb: 1, thr: [16, 8], bonus: 0, tol: 1.6, spin: .5 },
    { name: '🙂 쉬움', g: 0.95, gap: 1300, wave: [1, 2], bomb: 0.05, maxBomb: 1, thr: [22, 11], bonus: 0, tol: 1.15, spin: 1 },
    { name: '⚡ 보통', g: 1.2, gap: 1000, wave: [2, 3], bomb: 0.14, maxBomb: 1, thr: [42, 22], bonus: 1, tol: 1.15, spin: 1 },
    { name: '🔥 어려움', g: 1.5, gap: 780, wave: [2, 5], bomb: 0.15, maxBomb: 2, thr: [62, 32], bonus: 2, tol: 1.15, spin: 1 },
    { name: '💀 매우 어려움', g: 2.1, gap: 680, wave: [3, 6], bomb: 0.19, maxBomb: 2, thr: [78, 40], bonus: 3, tol: 1.15, spin: 1.35, edge: 0.55 },
  ];

  // ───── 과일 모양: 반지름(r)-높이(y) 윤곽선. 아래(0,-)에서 위(0,+)까지 돌려서(Lathe) 만든다 ─────
  const ellipse = (ry, n = 20) => { const a = []; for (let i = 0; i <= n; i++) { const t = -Math.PI / 2 + (Math.PI * i) / n; a.push([Math.max(0, Math.cos(t)), ry * Math.sin(t)]); } return a; };
  const KINDS = [
    { id: 'apple', rind: '#d8232a', flesh: '#fff6cf', juice: '#ff5a5a', prof: [[0, -.86], [.45, -.92], [.88, -.55], [1, 0], [.9, .55], [.5, .9], [.16, .78], [0, .8]], stem: true, leaf: true, gloss: .6, core: true },
    { id: 'orange', rind: '#ff9a1f', flesh: '#ffc247', juice: '#ffa63d', prof: ellipse(.96), stem: 'nub', gloss: .15, segs: true },
    { id: 'watermelon', rind: '#2f9e4f', flesh: '#ff4d6d', juice: '#ff6f91', prof: ellipse(.9), stripes: true, gloss: .3, seeds: true, rindRing: '#e9f7c9' },
    { id: 'lemon', rind: '#ffe135', flesh: '#fff59a', juice: '#fff06a', prof: [[0, -1], [.22, -.93], [.7, -.62], [.88, -.1], [.74, .5], [.28, .92], [0, 1]], gloss: .3, segs: true, scaleX: .85 },
    { id: 'pear', rind: '#b5d334', flesh: '#f6f2b6', juice: '#c5e063', prof: [[0, -.8], [.5, -.88], [.92, -.5], [.88, -.05], [.52, .32], [.34, .66], [.24, .95], [0, 1]], stem: true, gloss: .35, core: true },
    { id: 'strawberry', rind: '#ee2f4f', flesh: '#ff8fa3', juice: '#ff4f6d', prof: [[0, -1], [.35, -.82], [.82, -.22], [.95, .2], [.8, .7], [.4, .93], [0, .9]], leaf: 'berry', gloss: .4, dots: true, scaleX: .9 },
    { id: 'plum', rind: '#7a3fc4', flesh: '#ffbf5e', juice: '#a06bd6', prof: ellipse(.94), stem: 'nub', gloss: .55, pit: true },
    { id: 'kiwi', rind: '#8a6a3c', flesh: '#9ad94b', juice: '#9ad94b', prof: ellipse(.8), gloss: .05, kiwi: true, scaleX: 1 },
  ];
  const BANANA = { id: 'banana', rind: '#ffd93a', flesh: '#fff2b0', juice: '#ffe066', banana: true };
  const ALL = KINDS.concat([BANANA]);

  const css = (c) => c;
  // 단면 무늬(캔버스). 윤곽선 안쪽을 살색으로, 가장자리는 껍질색으로 칠하고 종류별 무늬를 얹는다.
  function capTexture(k) {
    const S = 256, cv = document.createElement('canvas'); cv.width = cv.height = S; const c = cv.getContext('2d');
    const X = (x) => ((x + 1) / 2) * S, Y = (y) => (1 - (y + 1) / 2) * S;
    const outline = (sc) => { const p = k.prof; c.beginPath(); c.moveTo(X(0), Y(p[0][1] * sc)); p.forEach(([r, y]) => c.lineTo(X(r * (k.scaleX || 1) * sc), Y(y * sc))); for (let i = p.length - 1; i >= 0; i--) c.lineTo(X(-p[i][0] * (k.scaleX || 1) * sc), Y(p[i][1] * sc)); c.closePath(); };
    c.fillStyle = k.rind; c.fillRect(0, 0, S, S);
    outline(1); c.fillStyle = k.rind; c.fill();
    if (k.rindRing) { outline(.93); c.fillStyle = k.rindRing; c.fill(); }
    outline(k.rindRing ? .86 : .92); const g = c.createRadialGradient(X(0), Y(0), 4, X(0), Y(0), S * .5); g.addColorStop(0, k.flesh); g.addColorStop(1, k.flesh); c.fillStyle = g; c.fill();
    c.save(); outline(k.rindRing ? .86 : .92); c.clip();
    for (let i = 0; i < 700; i++) { c.globalAlpha = rnd(.05, .18); c.fillStyle = Math.random() < .5 ? '#ffffff' : '#000000'; c.beginPath(); c.ellipse(rnd(0, S), rnd(0, S), rnd(1, 4), rnd(1, 2.5), rnd(0, 3), 0, 6.3); c.fill(); } c.globalAlpha = 1;
    if (k.segs) { c.strokeStyle = 'rgba(255,255,255,.55)'; c.lineWidth = 3; for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2; c.beginPath(); c.moveTo(X(0), Y(0)); c.lineTo(X(Math.cos(a) * 1.2), Y(Math.sin(a) * 1.2)); c.stroke(); } c.fillStyle = 'rgba(255,255,255,.6)'; c.beginPath(); c.arc(X(0), Y(0), 8, 0, 6.3); c.fill(); }
    if (k.core) { c.fillStyle = '#f1e6a6'; c.beginPath(); c.ellipse(X(0), Y(0), S * .09, S * .17, 0, 0, 6.3); c.fill(); c.fillStyle = '#5b3a22'; [[-.05, .05], [.05, .05], [-.04, -.08], [.04, -.08]].forEach(([x, y]) => { c.beginPath(); c.ellipse(X(x), Y(y), 4, 7, 0, 0, 6.3); c.fill(); }); }
    if (k.seeds) { c.fillStyle = '#2b1b14'; for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.28, r = i % 2 ? .3 : .5; c.beginPath(); c.ellipse(X(Math.cos(a) * r), Y(Math.sin(a) * r * .85), 4, 8, a + 1.57, 0, 6.3); c.fill(); } }
    if (k.dots) { c.fillStyle = '#ffd3dc'; for (let i = 0; i < 6; i++) { const a = (i / 6) * 6.28; c.beginPath(); c.arc(X(Math.cos(a) * .25), Y(Math.sin(a) * .3), 5, 0, 6.3); c.fill(); } c.fillStyle = '#ffe6ea'; c.beginPath(); c.ellipse(X(0), Y(0), S * .08, S * .12, 0, 0, 6.3); c.fill(); }
    if (k.pit) { c.fillStyle = '#b8743a'; c.beginPath(); c.ellipse(X(0), Y(0), S * .11, S * .15, 0, 0, 6.3); c.fill(); }
    if (k.kiwi) { c.fillStyle = '#f4ffd0'; c.beginPath(); c.ellipse(X(0), Y(0), S * .1, S * .08, 0, 0, 6.3); c.fill(); c.fillStyle = '#1f1a12'; for (let i = 0; i < 16; i++) { const a = (i / 16) * 6.28; c.beginPath(); c.ellipse(X(Math.cos(a) * .34), Y(Math.sin(a) * .3), 3, 5, a, 0, 6.3); c.fill(); } c.strokeStyle = 'rgba(240,255,200,.5)'; c.lineWidth = 2; for (let i = 0; i < 18; i++) { const a = (i / 18) * 6.28; c.beginPath(); c.moveTo(X(Math.cos(a) * .15), Y(Math.sin(a) * .13)); c.lineTo(X(Math.cos(a) * .6), Y(Math.sin(a) * .55)); c.stroke(); } }
    c.restore();
    const tex = new T.CanvasTexture(cv); tex.anisotropy = 4; tex.colorSpace = 'srgb'; return tex;
  }
  // ───── 껍질 질감: 색 무늬(map) + 요철(bumpMap)을 과일마다 직접 그린다. 가로=둘레, 세로=아래→위 ─────
  function skinMaps(k) {
    const W = 512, H = 256, mk = () => { const c = document.createElement('canvas'); c.width = W; c.height = H; return c; };
    const cm = mk(), bm = mk(), c = cm.getContext('2d'), b = bm.getContext('2d');
    b.fillStyle = '#808080'; b.fillRect(0, 0, W, H);
    const Y = (v) => (1 - v) * H;                       // v: 0(아래)~1(위)
    const dots = (ctx, n, col, r0, r1, al, vmin, vmax) => { for (let i = 0; i < n; i++) { ctx.globalAlpha = al * rnd(.5, 1); ctx.fillStyle = typeof col === 'function' ? col() : col; const x = rnd(0, W), y = Y(rnd(vmin == null ? 0 : vmin, vmax == null ? 1 : vmax)); ctx.beginPath(); ctx.ellipse(x, y, rnd(r0, r1), rnd(r0, r1) * 1.2, 0, 0, 6.3); ctx.fill(); ctx.beginPath(); ctx.ellipse(x - W, y, 1, 1, 0, 0, 6.3); } ctx.globalAlpha = 1; };
    const grad = (stops) => { const g = c.createLinearGradient(0, H, 0, 0); stops.forEach(([o, col]) => g.addColorStop(o, col)); c.fillStyle = g; c.fillRect(0, 0, W, H); };
    const id = k.id;
    if (id === 'apple') {
      grad([[0, '#a8161d'], [.45, '#d8232a'], [.8, '#cf3a2a'], [1, '#9c2a14']]);
      for (let i = 0; i < 90; i++) { const x = rnd(0, W), w = rnd(2, 9); c.globalAlpha = rnd(.08, .22); c.fillStyle = Math.random() < .5 ? '#f2c24a' : '#7a0c12'; c.fillRect(x, rnd(0, H * .4), w, rnd(H * .5, H)); }
      c.globalAlpha = 1; dots(c, 70, '#f7e6a0', .8, 1.8, .5, .15, .85); dots(b, 70, '#b0b0b0', .8, 1.6, .6, .15, .85); dots(b, 400, '#707070', 1, 3, .25, 0, 1);
    } else if (id === 'orange') {
      grad([[0, '#ee7d00'], [.5, '#ff9a1f'], [1, '#f08400']]); dots(c, 900, '#c8620a', .8, 1.8, .3); dots(c, 600, '#ffc060', .8, 2, .25);
      dots(b, 2200, '#555', 1.2, 2.4, .55); dots(b, 1200, '#a0a0a0', 1, 2.5, .25);
    } else if (id === 'watermelon') {
      grad([[0, '#58b04a'], [1, '#6cc25a']]);
      for (let i = 0; i < 12; i++) { const x0 = (i / 12) * W; c.fillStyle = '#1d6e38'; c.beginPath(); c.moveTo(x0, 0); for (let y = 0; y <= H; y += 8) c.lineTo(x0 + 16 + Math.sin(y * .09 + i * 2) * 9 + (y / H) * 6, y); for (let y = H; y >= 0; y -= 8) c.lineTo(x0 - 16 + Math.sin(y * .11 + i) * 9, y); c.closePath(); c.globalAlpha = .85; c.fill(); }
      c.globalAlpha = 1; dots(c, 900, '#2f8f4a', 1, 3, .18); dots(c, 600, '#9be08a', 1, 2.5, .2); dots(b, 900, '#6a6a6a', 1, 3, .3);
    } else if (id === 'lemon') {
      grad([[0, '#d6d233'], [.12, '#ffe135'], [.88, '#ffe135'], [1, '#c8c93a']]); dots(c, 700, '#d9b81c', .8, 1.6, .35); dots(c, 500, '#fff3a0', .8, 2, .3); dots(b, 1800, '#585858', 1, 2, .5);
    } else if (id === 'pear') {
      grad([[0, '#a4c42e'], [.6, '#b9d63a'], [1, '#9db52a']]); c.globalAlpha = .35; const bl = c.createRadialGradient(W * .3, H * .5, 10, W * .3, H * .5, 160); bl.addColorStop(0, '#e08a3c'); bl.addColorStop(1, 'rgba(224,138,60,0)'); c.fillStyle = bl; c.fillRect(0, 0, W, H); c.globalAlpha = 1;
      dots(c, 900, '#7d6428', .6, 1.8, .45); dots(c, 400, '#e8f08a', 1, 3, .2); dots(b, 900, '#666', .8, 1.8, .45);
    } else if (id === 'strawberry') {
      grad([[0, '#d41d3d'], [.5, '#ee2f4f'], [.9, '#e8556a'], [1, '#c8402a']]);
      for (let r = 0; r < 12; r++) for (let q = 0; q < 16; q++) { const x = (q + (r % 2) * .5) * (W / 16), y = Y((r + .6) / 12); c.fillStyle = '#f7d56a'; c.beginPath(); c.ellipse(x, y, 3, 4.5, 0, 0, 6.3); c.fill(); b.fillStyle = '#404040'; b.beginPath(); b.ellipse(x, y, 5, 7, 0, 0, 6.3); b.fill(); c.fillStyle = 'rgba(120,10,30,.35)'; c.beginPath(); c.ellipse(x, y + 1, 5.5, 7.5, 0, 0, 6.3); c.fill(); }
    } else if (id === 'plum') {
      grad([[0, '#4a1d84'], [.5, '#6a2fb0'], [1, '#52208f']]); c.globalAlpha = .3; for (let i = 0; i < 40; i++) { const g2 = c.createRadialGradient(0, 0, 1, 0, 0, 1); c.save(); c.translate(rnd(0, W), rnd(0, H)); const rr = rnd(25, 70), gg = c.createRadialGradient(0, 0, 0, 0, 0, rr); gg.addColorStop(0, '#d8d0f0'); gg.addColorStop(1, 'rgba(216,208,240,0)'); c.fillStyle = gg; c.fillRect(-rr, -rr, rr * 2, rr * 2); c.restore(); } c.globalAlpha = 1;
      c.fillStyle = 'rgba(30,5,60,.5)'; c.fillRect(0, 0, 4, H); c.fillRect(W - 4, 0, 4, H); b.fillStyle = '#505050'; b.fillRect(0, 0, 4, H); b.fillRect(W - 4, 0, 4, H);
    } else if (id === 'kiwi') {
      grad([[0, '#7a5a30'], [.5, '#8f6e3e'], [1, '#6e5028']]);
      for (let i = 0; i < 3500; i++) { const x = rnd(0, W), y = rnd(0, H), l = rnd(5, 12), a = rnd(-.6, .6) + 1.57; const col = Math.random() < .6 ? '#bd9a64' : '#4e381c'; c.globalAlpha = rnd(.25, .6); c.strokeStyle = col; c.lineWidth = 1; c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); c.stroke(); b.globalAlpha = .5; b.strokeStyle = Math.random() < .5 ? '#c0c0c0' : '#505050'; b.beginPath(); b.moveTo(x, y); b.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); b.stroke(); }
      c.globalAlpha = 1; b.globalAlpha = 1;
    } else if (id === 'banana') {  // 가로=바나나 길이, 세로=둘레
      c.fillStyle = '#ffd93a'; c.fillRect(0, 0, W, H); const g3 = c.createLinearGradient(0, 0, W, 0); g3.addColorStop(0, 'rgba(120,160,40,.55)'); g3.addColorStop(.12, 'rgba(120,160,40,0)'); g3.addColorStop(.88, 'rgba(120,160,40,0)'); g3.addColorStop(1, 'rgba(90,60,20,.6)'); c.fillStyle = g3; c.fillRect(0, 0, W, H);
      for (let i = 0; i < 5; i++) { const y = (i / 5) * H; c.fillStyle = 'rgba(160,120,10,.45)'; c.fillRect(0, y, W, 3); b.fillStyle = '#404040'; b.fillRect(0, y - 1, W, 6); }
      for (let i = 0; i < 160; i++) { c.globalAlpha = rnd(.2, .6); c.fillStyle = '#7a4a14'; c.beginPath(); c.ellipse(rnd(0, W), rnd(0, H), rnd(1, 3.5), rnd(1, 2.5), 0, 0, 6.3); c.fill(); } c.globalAlpha = 1;
    }
    // 공통: 아주 작은 얼룩으로 색이 한결같지 않게
    dots(c, 260, () => (Math.random() < .5 ? '#ffffff' : '#000000'), 4, 14, .035);
    const mt = (cvs, srgb) => { const t = new T.CanvasTexture(cvs); t.wrapS = T.RepeatWrapping; t.anisotropy = 4; if (srgb) t.colorSpace = 'srgb'; return t; };
    return { map: mt(cm, true), bump: mt(bm, false) };
  }
  // 반사: 부드러운 조명 상자가 비치는 환경 그림(과일의 반짝임이 실제처럼 보이게)
  function envTexture(renderer) {
    const cv = document.createElement('canvas'); cv.width = 512; cv.height = 256; const c = cv.getContext('2d');
    const g = c.createLinearGradient(0, 0, 0, 256); g.addColorStop(0, '#9fb6e8'); g.addColorStop(.5, '#dfe6f5'); g.addColorStop(1, '#5a4a6a'); c.fillStyle = g; c.fillRect(0, 0, 512, 256);
    c.fillStyle = '#ffffff'; [[60, 40, 120, 60], [300, 30, 140, 50], [440, 90, 50, 80]].forEach(([x, y, w, h]) => c.fillRect(x, y, w, h));
    c.fillStyle = 'rgba(255,230,200,.9)'; c.fillRect(190, 120, 70, 40);
    const tex = new T.CanvasTexture(cv); tex.colorSpace = 'srgb'; tex.mapping = T.EquirectangularReflectionMapping;
    const pm = new T.PMREMGenerator(renderer), rt = pm.fromEquirectangular(tex); tex.dispose(); pm.dispose(); return rt.texture;
  }

  // 3D 자원(모양·재질)은 한 번만 만들어 모든 과일이 나눠 쓴다
  function buildAssets(renderer) {
    const A = { kinds: {}, shared: {} };
    const mat = (color, o) => new T.MeshPhysicalMaterial(Object.assign({ color, roughness: .5, metalness: 0 }, o || {}));
    ALL.forEach((k) => {
      const K = { k };
      if (k.banana) {
        const pts = [[-1.15, .1], [-.6, -.5], [.15, -.62], [.85, -.2], [1.1, .35]].map(([x, y]) => new T.Vector3(x, y, 0));
        K.curve = new T.CatmullRomCurve3(pts);
        const sm = skinMaps(k); K.skin = mat('#ffffff', { map: sm.map, bumpMap: sm.bump, bumpScale: 1.5, roughness: .42, clearcoat: .35, clearcoatRoughness: .25, envMapIntensity: .55 });
        K.capTex = null; K.flesh = mat(k.flesh, { roughness: .8 });
        K.tip = mat('#5a3a1c', { roughness: .8 });
        A.kinds[k.id] = K; return;
      }
      const pts = k.prof.map(([r, y]) => new T.Vector2(r * (k.scaleX || 1), y));
      const smooth = k.prof.length < 12 ? new T.SplineCurve(pts).getPoints(36) : pts;
      smooth.forEach((p) => { if (p.x < 0) p.x = 0; });
      smooth[0].x = 0; smooth[smooth.length - 1].x = 0;
      K.whole = new T.LatheGeometry(smooth, 36);
      K.half = [new T.LatheGeometry(smooth, 20, 0, Math.PI), new T.LatheGeometry(smooth, 20, Math.PI, Math.PI)];
      // 단면(평면 모양 = 윤곽선 양쪽)
      const poly = []; smooth.forEach((p) => poly.push(new T.Vector2(p.x, p.y))); for (let i = smooth.length - 1; i >= 0; i--) poly.push(new T.Vector2(-smooth[i].x, smooth[i].y));
      const sg = new T.ShapeGeometry(new T.Shape(poly)); const pos = sg.attributes.position, uv = [];
      for (let i = 0; i < pos.count; i++) uv.push((pos.getX(i) / (k.scaleX || 1) + 1) / 2, (pos.getY(i) + 1) / 2);
      sg.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
      K.capGeo = sg; K.capTex = capTexture(k);
      const sm = skinMaps(k);
      K.skin = mat('#ffffff', { map: sm.map, bumpMap: sm.bump, bumpScale: k.id === 'kiwi' ? 3 : k.id === 'orange' || k.id === 'lemon' ? 2.2 : 1.4, roughness: 1 - (k.gloss || .3) * .85, clearcoat: k.gloss || 0, clearcoatRoughness: .22, envMapIntensity: .55 });
      K.capMat = new T.MeshPhysicalMaterial({ map: K.capTex, roughness: .4, metalness: 0, clearcoat: 1, clearcoatRoughness: .08, emissive: k.flesh, emissiveIntensity: .1, envMapIntensity: 1, side: T.DoubleSide });   // 촉촉한 과육
      A.kinds[k.id] = K;
    });
    // 특별 과일: 사과·자두 모양을 빌려 재질만 바꾼다. 은은한 빛무리를 둘러 멀리서도 눈에 띄게 한다
    const special = (id, from, look, skin, cap) => {
      const B = A.kinds[from], k = Object.assign({}, B.k, { id, special: id }, look);
      A.kinds[id] = { k, whole: B.whole, half: B.half, capGeo: B.capGeo, skin: mat('#ffffff', skin), capMat: new T.MeshPhysicalMaterial(Object.assign({ map: B.capTex, roughness: .3, metalness: 0, clearcoat: 1, side: T.DoubleSide }, cap)) };
    };
    special('gold', 'apple', { juice: '#ffd84a', halo: '#ffc21a' }, { color: '#ffc62b', metalness: .75, roughness: .2, clearcoat: 1, emissive: '#b06a00', emissiveIntensity: .45, envMapIntensity: 1.6 }, { color: '#ffe27a', emissive: '#ffb300', emissiveIntensity: .45 });
    special('ice', 'plum', { juice: '#bdf0ff', halo: '#62d4ff' }, { color: '#9fe4ff', roughness: .08, clearcoat: 1, emissive: '#1c86c8', emissiveIntensity: .45, envMapIntensity: 1.8, transparent: true, opacity: .88 }, { color: '#bfeaff', emissive: '#3aa9e0', emissiveIntensity: .45 });
    // 폭탄
    A.bombBody = new T.SphereGeometry(1, 28, 20); A.bombNeck = new T.CylinderGeometry(.28, .36, .3, 16);
    A.bombMat = new T.MeshStandardMaterial({ color: '#23262e', roughness: .28, metalness: .55 });
    A.bombCapMat = new T.MeshStandardMaterial({ color: '#8d939e', roughness: .35, metalness: .8 });
    A.fuse = new T.TubeGeometry(new T.CatmullRomCurve3([new T.Vector3(0, 1.1, 0), new T.Vector3(.18, 1.35, 0), new T.Vector3(.06, 1.58, 0), new T.Vector3(.3, 1.75, 0)]), 12, .05, 6);
    A.fuseMat = new T.MeshStandardMaterial({ color: '#b98a4e', roughness: .9 });
    A.skull = (() => { const cv = document.createElement('canvas'); cv.width = cv.height = 128; const c = cv.getContext('2d'); c.fillStyle = '#f2f2f2'; c.beginPath(); c.arc(64, 56, 30, 0, 6.3); c.fill(); c.fillRect(46, 70, 36, 26); c.fillStyle = '#23262e'; c.beginPath(); c.arc(52, 58, 8, 0, 6.3); c.arc(76, 58, 8, 0, 6.3); c.fill(); c.fillRect(60, 70, 8, 8); const t = new T.CanvasTexture(cv); t.colorSpace = 'srgb'; return new T.MeshBasicMaterial({ map: t, transparent: true }); })();
    A.skullGeo = new T.PlaneGeometry(1.05, 1.05);
    // 반짝임·즙 얼룩·불꽃 같은 둥근 그림(스프라이트용)
    const glow = (col, hard) => { const cv = document.createElement('canvas'); cv.width = cv.height = 128; const c = cv.getContext('2d'); const g = c.createRadialGradient(64, 64, 2, 64, 64, 62); g.addColorStop(0, col); g.addColorStop(hard ? .75 : .35, col); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(0, 0, 128, 128); const t = new T.CanvasTexture(cv); t.colorSpace = 'srgb'; return t; };
    A.glowTex = glow('rgba(255,236,140,1)', false); A.flashTex = glow('rgba(255,255,255,1)', false); A.dropTex = glow('rgba(255,255,255,1)', true);
    A.splatTex = (() => { const cv = document.createElement('canvas'); cv.width = cv.height = 128; const c = cv.getContext('2d'); c.fillStyle = '#fff'; c.beginPath(); c.arc(64, 64, 26, 0, 6.3); c.fill(); for (let i = 0; i < 14; i++) { const a = rnd(0, 6.28), d = rnd(24, 48); c.beginPath(); c.arc(64 + Math.cos(a) * d, 64 + Math.sin(a) * d, rnd(3, 11), 0, 6.3); c.fill(); } const t = new T.CanvasTexture(cv); t.colorSpace = 'srgb'; return t; })();
    // 배경
    A.bgTex = (() => { const cv = document.createElement('canvas'); cv.width = 512; cv.height = 512; const c = cv.getContext('2d'); const g = c.createLinearGradient(0, 0, 0, 512); g.addColorStop(0, '#2b3a78'); g.addColorStop(.6, '#4e68b4'); g.addColorStop(1, '#8aa2e0'); c.fillStyle = g; c.fillRect(0, 0, 512, 512);
      for (let i = 0; i < 60; i++) { c.fillStyle = `rgba(255,255,255,${rnd(.15, .6)})`; c.beginPath(); c.arc(rnd(0, 512), rnd(0, 300), rnd(.8, 2.2), 0, 6.3); c.fill(); }
      c.fillStyle = 'rgba(255,255,255,.12)'; [[90, 380, 70], [160, 395, 90], [380, 370, 80], [450, 400, 60]].forEach(([x, y, r]) => { c.beginPath(); c.arc(x, y, r, 0, 6.3); c.fill(); });
      const v = c.createRadialGradient(256, 256, 120, 256, 256, 380); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(10,15,40,.45)'); c.fillStyle = v; c.fillRect(0, 0, 512, 512); const t = new T.CanvasTexture(cv); t.colorSpace = 'srgb'; return t; })();
    return A;
  }

  // 화면(WebGL)과 3D 자원은 한 번만 만들고, 판마다 reset(단계)으로 비워서 다시 쓴다
  function createGame() {
    let lv = level, M = MODE[lv];
    const box = $('#box'), cv = $('#cv'), sc = $('#sc'), tm = $('#tm');
    let renderer;
    try { renderer = new T.WebGLRenderer({ canvas: cv, antialias: true, alpha: false, powerPreference: 'high-performance' }); } catch (e) { renderer = null; }
    if (!renderer) { $('#ovT').textContent = '😢 3D를 쓸 수 없어요'; $('#ovP').textContent = '다른 브라우저나 기기에서 열어 주세요'; $('#go').hidden = true; return null; }
    const scene = new T.Scene(), camera = new T.PerspectiveCamera(30, 1, 4, 6000);
    const makeEnv = () => { try { return envTexture(renderer); } catch (e) { return null; } };
    scene.environment = makeEnv();
    scene.add(new T.HemisphereLight('#dfe9ff', '#5a4a6a', .55));
    const sun = new T.DirectionalLight('#fff4e0', 1.9); sun.position.set(-300, 600, 800); scene.add(sun);
    const rim = new T.DirectionalLight('#9fd0ff', 1.1); rim.position.set(500, -200, -300); scene.add(rim);
    const A = buildAssets(renderer);
    const bg = new T.Mesh(new T.PlaneGeometry(1, 1), new T.MeshBasicMaterial({ map: A.bgTex })); bg.position.z = -400; scene.add(bg);

    // state: idle(시작 전) → count(3·2·1) → play → done(결과). pause 는 멈춤(paused 에서 이어하면 다시 3·2·1)
    let W = 300, H = 300, state = 'idle', score = 0, left = TIME, last = 0, nextWave = 0, clock = 0, shake = 0, count = 0, needMusic = false;
    let cut = 0, bestCombo = 0, bombHit = 0, slow = 0, gifts = [];   // slow = 얼음 효과가 남은 초, gifts = 이번 판에 나올 특별 과일
    let fruits = [], halves = [], bits = [], sprites = [], queue = [];
    let camZ = 1000, lastSwish = 0, lost = false;
    const wx = (x) => x - W / 2, wy = (y) => H / 2 - y;
    // 과일마다 카메라까지의 거리를 다르게 두어, 겹치면 파고들지 않고 앞뒤로 지나가게 한다. 가까운 만큼 작게 그리므로 화면에 보이는 크기·자리는 그대로다.
    //  칸 0~13 = 과일(번갈아), 14~17 = 폭탄(늘 과일보다 앞에 보인다)
    let nFruit = 0, nBomb = 0;
    const layer = (bomb) => Math.pow(.835, bomb ? 14 + (nBomb++ % 4) : nFruit++ % 14);
    const place = (o, x, y, f) => o.position.set(wx(x) * f, wy(y) * f, camZ * (1 - f));

    // 화질 자동 조절: 놀이 중 평균이 초당 40장보다 느리면 선명도를 한 단계 낮춘다(최저 1배). 절전 모드처럼 초당 30장으로 묶인 기기는 낮춰도 소용없으므로 되돌리고 그만둔다
    const perf = { q: 0, n: 0, sum: 0, prev: 0, stop: false };
    const ratios = () => { const d = Math.min(window.devicePixelRatio || 1, 2); return [d, 1.5, 1.2, 1].filter((v, i) => i === 0 || v < d); };
    function watchSpeed(dt) {
      if (perf.stop || dt <= 0 || dt > .6) return;
      perf.sum += dt; if (++perf.n < 60 && perf.sum < 3) return;   // 60장 또는 3초
      const avg = perf.sum / perf.n; perf.n = perf.sum = 0;
      const cap30 = (v) => v > .0315 && v < .0352;
      if (cap30(perf.prev) && cap30(avg)) { perf.q--; perf.stop = true; resize(); }
      else if (avg > .025 && perf.q < ratios().length - 1) { perf.prev = avg; perf.q++; resize(); }
      else perf.prev = 0;
    }
    function resize() {
      const r = box.getBoundingClientRect(), W0 = W, H0 = H; W = Math.max(120, Math.floor(r.width)); H = Math.max(120, Math.floor(r.height));
      [fruits, halves, bits].forEach((l) => l.forEach((o) => { o.x *= W / W0; o.y *= H / H0; }));   // 도중에 화면을 돌려도 제자리에
      renderer.setPixelRatio(ratios()[perf.q]); renderer.setSize(W, H, false);
      camera.aspect = W / H; camZ = H / 2 / Math.tan((camera.fov * Math.PI) / 360); camera.position.set(0, 0, camZ); camera.updateProjectionMatrix();
      const s = (camZ + 400) / camZ; bg.scale.set(W * s * 1.06, H * s * 1.06, 1); wake();
    }
    const R = () => Math.max(26, Math.min(96, Math.min(W, H) * 0.105));   // 과일 반지름: 화면이 클수록 커진다(태블릿)

    // ───── 과일 만들기 ─────
    // 종류마다 견본을 하나만 만들고 복제한다(복제본은 도형·재질을 함께 쓰므로 그래픽 메모리가 쌓이지 않는다)
    const molds = {};
    const mold = (key, make) => (molds[key] = molds[key] || make()).clone();
    const makeWhole = (K, bomb) => mold(bomb ? 'bomb' : K.k.id, () => buildWhole(K, bomb));
    const halfParts = (K, side) => mold(K.k.id + side, () => buildHalf(K, side));
    function buildWhole(K, bomb) {
      const g = new T.Group();
      if (bomb) {
        const b = new T.Mesh(A.bombBody, A.bombMat); g.add(b);
        const n = new T.Mesh(A.bombNeck, A.bombCapMat); n.position.y = 1.0; g.add(n);
        const f = new T.Mesh(A.fuse, A.fuseMat); g.add(f);
        const face = new T.Mesh(A.skullGeo, A.skull); face.position.z = 1.001; face.scale.setScalar(.8); g.add(face);
        const sp = new T.Sprite(new T.SpriteMaterial({ map: A.glowTex, color: '#ffcf4a', blending: T.AdditiveBlending, depthTest: false, transparent: true })); sp.position.set(.3, 1.78, .1); sp.scale.setScalar(1.1); sp.name = 'spark'; g.add(sp);
        return g;
      }
      const k = K.k;
      if (k.banana) {
        const m = new T.Mesh(new T.TubeGeometry(K.curve, 40, .26, 14), K.skin); g.add(m);
        [K.curve.getPoint(0), K.curve.getPoint(1)].forEach((p) => { const t = new T.Mesh(new T.SphereGeometry(.18, 10, 8), K.tip); t.position.copy(p); g.add(t); });
        g.userData.big = 1.25; return g;
      }
      g.add(new T.Mesh(K.whole, K.skin));
      if (k.halo) { const h = new T.Sprite(new T.SpriteMaterial({ map: A.glowTex, color: k.halo, blending: T.AdditiveBlending, depthWrite: false, transparent: true, opacity: .9 })); h.name = 'halo'; h.scale.setScalar(4); g.add(h); }
      if (k.stem === true) { const s = new T.Mesh(new T.CylinderGeometry(.04, .06, .4, 8), new T.MeshStandardMaterial({ color: '#6b4423', roughness: .8 })); s.position.set(.02, k.id === 'pear' ? 1.12 : .98, 0); s.rotation.z = -.2; g.add(s); }
      if (k.stem === 'nub') { const s = new T.Mesh(new T.SphereGeometry(.09, 8, 6), new T.MeshStandardMaterial({ color: '#4d7a2a', roughness: .8 })); s.position.set(0, k.id === 'plum' ? .9 : .96, 0); g.add(s); }
      if (k.leaf) {
        const lm = new T.MeshStandardMaterial({ color: '#3fa34d', roughness: .6, side: T.DoubleSide });
        if (k.leaf === 'berry') { for (let i = 0; i < 6; i++) { const l = new T.Mesh(new T.ConeGeometry(.16, .45, 6), lm); const a = (i / 6) * 6.28; l.position.set(Math.cos(a) * .28, .9, Math.sin(a) * .28); l.rotation.set(Math.sin(a) * 1.1, 0, -Math.cos(a) * 1.1); g.add(l); } }
        else { const l = new T.Mesh(new T.SphereGeometry(.2, 10, 6), lm); l.scale.set(1.5, .12, .8); l.position.set(.34, 1.0, 0); l.rotation.z = .4; g.add(l); }
      }
      return g;
    }
    function buildHalf(K, side) {
      const k = K.k, g = new T.Group();
      if (k.banana) {
        const pts = []; for (let i = 0; i <= 20; i++) pts.push(K.curve.getPoint(side < 0 ? (i / 20) * 0.5 : 0.5 + (i / 20) * 0.5));
        const c = new T.CatmullRomCurve3(pts), m = new T.Mesh(new T.TubeGeometry(c, 20, .26, 14), K.skin); g.add(m);
        const endIdx = side < 0 ? 20 : 0, p = pts[endIdx], tg = c.getTangent(side < 0 ? 1 : 0);
        const cap = new T.Mesh(new T.CircleGeometry(.26, 18), K.flesh); cap.position.copy(p); cap.lookAt(p.clone().add(tg)); g.add(cap);
        return g;
      }
      const m = new T.Mesh(K.half[side < 0 ? 0 : 1], K.skin); g.add(m);
      const cap = new T.Mesh(K.capGeo, K.capMat); cap.rotation.y = side < 0 ? -Math.PI / 2 : Math.PI / 2; cap.position.x = 0; g.add(cap);
      return g;
    }
    function launch(bomb, special) {
      const r = R() * rnd(.92, 1.15), g = M.g * H * rnd(.9, 1.1), K = bomb ? null : A.kinds[special || pick(ALL).id];
      // 출발 자리: 보통은 아래에서 솟구친다. 매우 어려움은 왼쪽·오른쪽·위 모서리에서도 날아오거나 떨어진다.
      const from = M.edge && Math.random() < M.edge ? pick(['left', 'right', 'top']) : 'bottom';
      let x, y, vx, vy;
      if (from === 'bottom') {
        const apex = H * rnd(.55, .85), Tt = (2 * Math.sqrt(2 * g * apex)) / g, tx = W * rnd(.25, .75);
        x = W * rnd(.15, .85); y = H + r; vy = -Math.sqrt(2 * g * apex); vx = (tx - x) / Tt;
      } else if (from === 'top') {
        x = W * rnd(.08, .92); y = -r * 1.3; vy = H * rnd(0, .35);
        const ty = H * rnd(.55, .95), Tt = (-vy + Math.sqrt(vy * vy + 2 * g * (ty - y))) / g; vx = (W * rnd(.2, .8) - x) / Tt;   // 위에서 아래로 떨어져 내려온다
      } else {
        const dir = from === 'left' ? 1 : -1;
        x = from === 'left' ? -r * 1.3 : W + r * 1.3; y = H * rnd(.04, .45); vx = dir * W * rnd(.3, .55); vy = -H * rnd(0, .55);   // 모서리에서 안쪽으로 비스듬히 날아온다
      }
      const mesh = makeWhole(K, bomb); const sc0 = r * (mesh.userData.big ? .8 : 1); const near = layer(bomb); mesh.scale.setScalar((bomb ? r * .82 : sc0) * near);
      mesh.rotation.set(rnd(0, 6), rnd(0, 6), rnd(0, 6)); place(mesh, x, y, near); scene.add(mesh);
      fruits.push({ near, x, y, vx, vy, g, r: bomb ? r * .85 : r * (mesh.userData.big ? 1.05 : 1), mesh, spark: bomb ? mesh.getObjectByName('spark') : null, halo: special ? mesh.getObjectByName('halo') : null, K, bomb, w: [rnd(-3, 3) * M.spin, rnd(-3, 3) * M.spin, rnd(-2, 2) * M.spin] });
    }
    function spawnWave() {
      const n = M.wave[0] + ((Math.random() * (M.wave[1] - M.wave[0] + 1)) | 0); let bombs = 0, sp = gifts.length && left <= gifts[0].at ? gifts[0].id : null;   // 때가 되면 이번 과일 하나를 특별 과일로 바꾼다
      for (let i = 0; i < n; i++) { const b = bombs < M.maxBomb && Math.random() < M.bomb * (n >= 4 ? 1.3 : 1); if (b) bombs++; queue.push({ at: clock + i * .13, b, sp: b ? null : sp }); if (!b && sp) { gifts.shift(); sp = null; } }
    }

    // ───── 효과 ─────
    function addSprite(tex, color, x, y, size, life, o) {
      if (o && o.add && calm()) { if (tex === A.flashTex) return; o = Object.assign({}, o, { op: .3, grow: 0 }); size *= .6; }   // 동작 줄이기: 하얀 번쩍임 없이 약한 빛만
      const s = new T.Sprite(new T.SpriteMaterial({ map: tex, color, transparent: true, depthTest: false, blending: (o && o.add) ? T.AdditiveBlending : 1, opacity: (o && o.op) || 1 }));
      s.position.set(wx(x), wy(y), (o && o.z) || 0); s.scale.setScalar(size); s.renderOrder = (o && o.ro) || 1; scene.add(s);
      sprites.push({ s, life, max: life, size, grow: (o && o.grow) || 0, op: (o && o.op) || 1, rot: (o && o.rot) || 0 });
    }
    function drops(f, col, n, speed) {
      for (let i = 0; i < n; i++) {
        const m = new T.Sprite(new T.SpriteMaterial({ map: A.dropTex, color: col, transparent: true, depthTest: false })); const sz = rnd(.1, .26) * f.r; m.scale.setScalar(sz); m.renderOrder = 3; scene.add(m);
        bits.push({ m, x: f.x, y: f.y, vx: rnd(-1, 1) * speed, vy: rnd(-1.1, .4) * speed, life: rnd(.5, 1), max: 1, sz });
      }
    }
    function pop(text, x, y, cls) {
      const e = document.createElement('div'); e.className = 'pop ' + (cls || ''); e.textContent = text; e.style.left = x + 'px'; e.style.top = y + 'px'; box.append(e); setTimeout(() => e.remove(), 1000);
    }
    function slice(f, a) {   // a = 칼이 지나간 방향
      f.dead = true; scene.remove(f.mesh);
      if (f.bomb) {
        score = Math.max(0, score - 3); bombHit++; sfx.bad(); shake = calm() ? 0 : .45;
        addSprite(A.flashTex, '#ffffff', f.x, f.y, f.r * 7, .35, { add: true, grow: 2, ro: 5 }); addSprite(A.glowTex, '#ff9a2e', f.x, f.y, f.r * 4, .6, { add: true, grow: 3, ro: 4 });
        drops(f, '#ffb02e', 18, 520); drops(f, '#555a66', 10, 420);
        pop('💥 -3', f.x, f.y, 'bad');
      } else {
        const sp = f.K.k.special; score += sp === 'gold' ? GOLD : 1; cut++; sfx.pop(f.K.k.id);
        const nx = -Math.sin(a), ny = Math.cos(a); // 칼날과 수직 방향(위: 화면 아래쪽 y)
        [-1, 1].forEach((s) => {
          const g = halfParts(f.K, s), outer = new T.Group(); outer.add(g); outer.scale.copy(f.mesh.scale); outer.position.copy(f.mesh.position);
          outer.rotation.z = -a - Math.PI / 2; // 안쪽 Y축이 칼날 방향과 나란하도록
          g.rotation.y = -s * (Math.PI / 2 - 0.22); scene.add(outer);
          halves.push({ near: f.near, outer, g, x: f.x, y: f.y, vx: f.vx - s * nx * 150, vy: f.vy * .35 - s * ny * 150, g_: f.g, r: f.r, base: -s * (Math.PI / 2 - 0.22), ph: rnd(0, 6), sw: rnd(.18, .3), wz: s * rnd(.8, 2.2), life: 1.8 });
        });
        drops(f, f.K.k.juice, 16, 460);
        addSprite(A.splatTex, f.K.k.juice, f.x + rnd(-8, 8), f.y + rnd(-8, 8), f.r * 3.2, 2.4, { z: -250, op: .55, ro: 0, rot: 1 });
        addSprite(A.flashTex, '#ffffff', f.x, f.y, f.r * 2.6, .18, { add: true, ro: 5 });
        if (sp === 'gold') { sfx.gold(); drops(f, '#fff2a8', 14, 620); addSprite(A.glowTex, '#ffc21a', f.x, f.y, f.r * 5, .6, { add: true, grow: 1.5, ro: 4 }); pop('🌟 +' + GOLD, f.x, f.y - f.r * .6, 'combo'); }
        else if (sp === 'ice') { sfx.ice(); slow = SLOW; box.classList.add('slow'); addSprite(A.glowTex, '#4fb8f0', f.x, f.y, f.r * 4, .5, { add: true, grow: 1.5, ro: 4 }); pop('❄️ 천천히!', W / 2, H * .3, 'ice'); }
        else pop('+1', f.x, f.y - f.r * .6);
      }
      sc.textContent = '⭐ ' + score;
    }
    function hit(f, a, b) {
      const vx = b.x - a.x, vy = b.y - a.y, l2 = vx * vx + vy * vy, t = l2 ? Math.max(0, Math.min(1, ((f.x - a.x) * vx + (f.y - a.y) * vy) / l2)) : 0;
      const px = a.x + vx * t - f.x, py = a.y + vy * t - f.y; return px * px + py * py <= f.r * f.r * (f.bomb ? .75 : M.tol);   // 과일은 넉넉하게, 폭탄은 보이는 크기보다 조금 작게(스치기만 해서는 안 터진다)
    }
    // ───── 칼질: 손가락(포인터)마다 따로 센다 ─────
    //  한 번 긋기 = 한 방향으로 지나가는 동안. 되돌아오거나 멈추면 끊고 새로 센다(마구 문질러서는 콤보가 쌓이지 않는다)
    const strokes = [];   // { id(놓으면 null), pts, hits, dir, moved, a, ribbons }
    function endSwipe(k) {
      const n = k.hits; k.hits = 0; if (n < 3) return;
      score += n; bestCombo = Math.max(bestCombo, n); sc.textContent = '⭐ ' + score; pop(`콤보 ${n}! +${n}`, W / 2, H * .3, 'combo'); sfx.ok();
    }
    function addPoint(k, e) {
      const r = cv.getBoundingClientRect(), p = { x: e.clientX - r.left, y: e.clientY - r.top, t: clock }, a = k.pts[k.pts.length - 1] || k.at || p;
      const dx = p.x - a.x, dy = p.y - a.y, d = Math.hypot(dx, dy);
      if (k.at && d < 5) return;   // 가만히 대고만 있는 손가락은 자르지 않는다
      if (d) {
        const ux = dx / d, uy = dy / d;
        if (k.dir && k.dir.x * ux + k.dir.y * uy < -.2) { endSwipe(k); k.dir = null; }
        const v = k.dir ? { x: k.dir.x * .6 + ux * .4, y: k.dir.y * .6 + uy * .4 } : { x: ux, y: uy }, l = Math.hypot(v.x, v.y) || 1;
        k.dir = { x: v.x / l, y: v.y / l }; k.a = Math.atan2(dy, dx);
      }
      k.at = p; k.moved = clock; k.pts.push(p); if (k.pts.length > 24) k.pts.shift();
      if (state !== 'play') return;
      if (d > 14 && clock - lastSwish > .16) { lastSwish = clock; sfx.swish(); }
      for (const f of fruits) if (!f.dead && inView(f) && hit(f, a, p)) { slice(f, k.a); if (!f.bomb) k.hits++; }
    }
    const inView = (f) => f.x > -f.r * .6 && f.x < W + f.r * .6 && f.y > -f.r * .6 && f.y < H + f.r * .6;   // 판 밖에 있어 안 보이는 과일은 자르지 않는다
    const byId = (e) => strokes.find((k) => k.id === e.pointerId);
    //  아이들은 화면 끝에서부터 크게 긋는다 → 판 바깥(여백·위쪽 줄)에서 시작해도 받아서 판으로 넘긴다. 단추·링크는 그대로 눌린다
    const onDown = (e) => {
      if (e.target !== cv && (!live() || (e.target.closest && e.target.closest('button,a,.over')))) return;
      e.preventDefault(); const k = strokes.find((q) => q.id === null); if (!k || byId(e)) return;
      Object.assign(k, { id: e.pointerId, pts: [], hits: 0, dir: null, at: null, a: 0, moved: clock }); try { cv.setPointerCapture(e.pointerId); } catch (x) {} addPoint(k, e);
    };
    // 아이패드 사파리: 화면 옆 끝에서 시작한 손가락을 '뒤로 가기'로 가져가지 않게 한다
    document.addEventListener('touchstart', (e) => {
      const x = e.changedTouches[0].clientX; if (live() && e.cancelable && (x < 32 || x > innerWidth - 32) && !(e.target.closest && e.target.closest('button,a'))) e.preventDefault();
    }, { passive: false });
    const onMove = (e) => { const k = byId(e); if (!k) return; e.preventDefault(); const list = e.getCoalescedEvents ? e.getCoalescedEvents() : []; (list.length ? list : [e]).forEach((q) => addPoint(k, q)); };
    const onUp = (e) => { const k = byId(e); if (k) { k.id = null; endSwipe(k); } };
    document.addEventListener('pointerdown', onDown); document.addEventListener('pointermove', onMove); ['pointerup', 'pointercancel', 'lostpointercapture'].forEach((t) => document.addEventListener(t, onUp));

    // 칼자국: 두 겹 띠(밝은 파랑 + 흰 심지)를 매 프레임 다시 만든다
    function ribbon(color, op, add) {
      const geo = new T.BufferGeometry(); geo.setAttribute('position', new T.Float32BufferAttribute(new Float32Array(40 * 2 * 3), 3)); geo.attributes.position.setUsage(T.DynamicDrawUsage);
      geo.setAttribute('color', new T.Float32BufferAttribute(new Float32Array(240).fill(1), 3)); const idx = []; for (let i = 0; i < 39; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } geo.setIndex(idx);
      const m = new T.Mesh(geo, new T.MeshBasicMaterial({ color, transparent: true, opacity: op, depthTest: false, vertexColors: true, blending: add ? T.AdditiveBlending : 1, side: T.DoubleSide })); m.frustumCulled = false; m.renderOrder = 10; scene.add(m); return m;
    }
    for (let i = 0; i < 4; i++) strokes.push({ id: null, pts: [], hits: 0, dir: null, at: null, a: 0, moved: 0, ribbons: [[ribbon('#6fc3ff', .92), 12], [ribbon('#ffffff', 1, true), 4.5]] });
    const tint = strokes[0].ribbons[0][0].material.color.clone();
    function paintBlade() {
      const b = BLADES[blade];
      strokes.forEach((k) => {
        const m = k.ribbons[0][0], col = m.geometry.attributes.color; m.material.color.set(b.out || '#ffffff'); k.ribbons[1][0].material.color.set(b.core);
        for (let i = 0; i < 80; i++) { if (b.out) col.setXYZ(i, 1, 1, 1); else { tint.setHSL(((i >> 1) / 12) % 1, 1, .5); col.setXYZ(i, tint.r, tint.g, tint.b); } }   // 무지개: 칼자국을 따라 색이 이어진다
        col.needsUpdate = true;
      });
    }
    function fillRibbon(m, w, pts) {
      m.visible = pts.length > 1; if (!m.visible) return;
      const pos = m.geometry.attributes.position, n = pts.length;
      for (let i = 0; i < 40; i++) {
        const p = pts[Math.min(i, n - 1)] || { x: 0, y: 0, t: -9 }, q = pts[Math.min(i + 1, n - 1)] || p, pr = pts[Math.max(i - 1, 0)] || p;
        let dx = q.x - pr.x, dy = q.y - pr.y; const l = Math.hypot(dx, dy) || 1; dx /= l; dy /= l;
        const age = n ? Math.max(0, 1 - (clock - p.t) / .22) : 0, taper = i < n ? age * Math.min(1, (i + 1) / 3 + .3) : 0, hw = w * taper;
        pos.setXYZ(i * 2, wx(p.x) - dy * hw, wy(p.y) + dx * hw, 40); pos.setXYZ(i * 2 + 1, wx(p.x) + dy * hw, wy(p.y) - dx * hw, 40);
      }
      pos.needsUpdate = true;
    }

    // 화면이 느린 기기에서도 게임 속도와 40초가 어긋나지 않게, 지나간 시간을 0.05초 이하로 잘라 여러 번 계산한다
    //  판이 안내 화면에 가려져 있으면 한 번만 그리고 쉰다(배터리)
    let raf = 0;
    const live = () => state === 'count' || state === 'play';
    function wake() { if (!raf) { last = 0; raf = requestAnimationFrame(frame); } }
    function frame(ts) {
      raf = 0; const gone = last ? (ts - last) / 1000 : 0; let dt = Math.min(.25, gone); last = ts;
      if (state === 'count') tickCount(dt);
      else if (state === 'play') { watchSpeed(gone); for (; dt > 0; dt -= .05) step(Math.min(.05, dt)); }
      const amp = shake > 0 ? 16 * shake / camZ : 0; camera.rotation.set((Math.random() - .5) * amp, (Math.random() - .5) * amp, 0);   // 흔들림은 돌려서(거리마다 다르게 밀리지 않게)
      if (!lost) renderer.render(scene, camera);
      if (live()) raf = requestAnimationFrame(frame);
    }
    function tickCount(dt) {
      const before = Math.ceil(count / .7); count -= dt; const now = Math.ceil(count / .7);
      if (count <= 0) { state = 'play'; pop('시작!', W / 2, H * .45, 'count'); playMusic(); } else if (now !== before) { pop(String(now), W / 2, H * .45, 'count'); sfx.tap(); }
    }
    function step(dt) {
      const real = dt; clock += dt;
      if (state === 'play') {
        const l0 = Math.ceil(left); left -= dt; if (Math.ceil(left) !== l0) { const l = Math.max(0, Math.ceil(left)); tm.textContent = '⏰ ' + l; tm.classList.toggle('last', l <= 5); if (l > 0 && l <= 5) sfx.tick(l); }
        if (left <= 0) { end(); return; }
        nextWave -= dt * 1000; if (nextWave <= 0) { spawnWave(); nextWave = M.gap * rnd(.8, 1.3); }
        queue = queue.filter((q) => { if (q.at > clock) return true; launch(q.b, q.sp); return false; });
      }
      // 얼음 효과: 40초 시계와 등장 간격은 그대로 두고 과일·폭탄만 느려진다(번쩍임은 제 속도로 사라진다)
      if (slow > 0) { slow -= dt; if (slow <= 0) box.classList.remove('slow'); else dt *= .4; }
      fruits.forEach((f) => {
        f.vy += f.g * dt; f.x += f.vx * dt; f.y += f.vy * dt;
        place(f.mesh, f.x, f.y, f.near); f.mesh.rotation.x += f.w[0] * dt; f.mesh.rotation.y += f.w[1] * dt; f.mesh.rotation.z += f.w[2] * dt;
        if (f.halo) f.halo.scale.setScalar(3.9 + .5 * Math.sin(clock * 6));
        if (f.spark) f.spark.scale.setScalar(.9 + .35 * Math.sin(clock * 30) + Math.random() * .15);
      });
      halves.forEach((h) => {
        h.vy += h.g_ * dt; h.x += h.vx * dt; h.y += h.vy * dt; h.life -= dt;
        place(h.outer, h.x, h.y, h.near); h.g.rotation.y = h.base + Math.sin(clock * 3 + h.ph) * h.sw; h.outer.rotation.z += h.wz * dt;
      });
      bits.forEach((b) => { b.vy += 900 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.life -= dt; b.m.position.set(wx(b.x), wy(b.y), 20); b.m.material.opacity = Math.max(0, Math.min(1, b.life * 2)); b.m.scale.setScalar(b.sz * (.6 + b.life * .5)); });
      sprites.forEach((p) => { p.life -= real; const k = Math.max(0, p.life / p.max); p.s.material.opacity = p.op * (p.rot ? Math.min(1, k * 1.6) : k); if (p.grow) p.s.scale.setScalar(p.size * (1 + p.grow * (1 - k))); });
      shake = Math.max(0, shake - real);
      fruits = fruits.filter((f) => { const out = f.dead || (f.vy > 0 && f.y > H + f.r * 1.6) || (f.x < -f.r * 4 && f.vx < 0) || (f.x > W + f.r * 4 && f.vx > 0); if (out && !f.dead) scene.remove(f.mesh); return !out; });
      halves = halves.filter((h) => { const out = h.life <= 0 || h.y > H + h.r * 2; if (out) scene.remove(h.outer); return !out; });
      bits = bits.filter((b) => { if (b.life <= 0) { scene.remove(b.m); b.m.material.dispose(); return false; } return true; });
      sprites = sprites.filter((p) => { if (p.life <= 0) { scene.remove(p.s); p.s.material.dispose(); return false; } return true; });
      strokes.forEach((k) => {
        k.pts = k.pts.filter((p) => clock - p.t < .25); if (k.hits && clock - k.moved > .15) { endSwipe(k); k.dir = null; }
        k.ribbons.forEach(([m, w]) => fillRibbon(m, w, k.pts));
      });
    }

    // ───── 진행 ─────
    const show = (st) => { state = st; document.body.classList.toggle('playing', st === 'count' || st === 'play' || st === 'pause'); document.body.classList.toggle('paused', st === 'pause'); $('#over').hidden = st === 'count' || st === 'play'; $('#quit').hidden = st !== 'pause'; $('#btnBlade').hidden = st === 'pause'; wake(); };
    function playMusic() {
      if (!musicOn) { A_.stop(); return; }
      if (needMusic) { needMusic = false; lastTrack = pickTrack(); A_.start(musLv(lv), lastTrack, tempoOf(lv)); } else A_.resume();
    }
    function countdown() { count = 2.1; show('count'); pop('3', W / 2, H * .45, 'count'); sfx.tap(); }
    function reset(l) {
      lv = l; M = MODE[lv]; A_.stop(); needMusic = true;
      fruits.forEach((f) => scene.remove(f.mesh)); halves.forEach((h) => scene.remove(h.outer));
      bits.forEach((b) => { scene.remove(b.m); b.m.material.dispose(); }); sprites.forEach((p) => { scene.remove(p.s); p.s.material.dispose(); });
      fruits = []; halves = []; bits = []; sprites = []; queue = []; strokes.forEach((k) => { k.pts = []; k.hits = 0; k.ribbons.forEach(([m]) => { m.visible = false; }); });
      paintBlade(); score = cut = bestCombo = bombHit = shake = slow = 0; box.classList.remove('slow');
      gifts = [{ id: 'gold', at: rnd(28, 35) }, { id: 'ice', at: rnd(18, 26) }, { id: 'gold', at: rnd(7, 15) }];
      left = TIME; nextWave = 100; sc.textContent = '⭐ 0'; tm.textContent = '⏰ ' + TIME; tm.classList.remove('last');
      box.querySelectorAll('.pop').forEach((e) => e.remove());
      $('#ovT').textContent = '🍉 과일 썰기'; $('#ovS').textContent = ''; $('#ovP').textContent = '40초 동안 과일을 쓱쓱 그어서 잘라요\n💣은 피해요! 🌟황금 +5 ❄️얼음 천천히' + (best[lv] ? `\n🏆 최고 기록 ${best[lv]}점` : ''); $('#go').textContent = '시작!'; show('idle'); trackUi();
    }
    function begin() {
      if (lost) { location.reload(); return; }   // 그래픽이 끝내 돌아오지 않은 기기: 새로 연다
      if (state === 'pause') { countdown(); return; }
      if (state === 'done') reset(lv);
      if (state !== 'idle') return;
      A_.ctx(); window.aieduLog && aieduLog('start', 'fruit'); countdown();
    }
    const pauseText = () => `⭐ ${score}점   ⏰ ${Math.max(0, Math.ceil(left))}초 남았어요`;
    function pause() {
      if (state !== 'play' && state !== 'count') return;
      strokes.forEach((k) => { k.id = null; endSwipe(k); }); A_.pause();
      $('#ovT').textContent = '⏸ 잠깐 멈춤'; $('#ovS').textContent = ''; $('#ovP').textContent = pauseText(); $('#go').textContent = '계속하기'; show('pause'); trackUi();
    }
    function end() {
      strokes.forEach((k) => { k.id = null; endSwipe(k); }); A_.stop(); queue = []; slow = 0; box.classList.remove('slow');
      const st = score >= M.thr[0] ? 3 : score >= M.thr[1] ? 2 : score > 0 ? 1 : 0, bonus = st >= 2 ? M.bonus : 0,   // 0점은 별 없음, 보너스는 별 2개부터
        old = best[lv] || 0, isNew = old > 0 && score > old;
      if (score > old) { best[lv] = score; store.set('best', best); }
      const had = opened(); starCount += st + bonus; const fresh = opened() > had; if (fresh) { blade = opened() - 1; store.set('blade', blade); }   // 새 칼이 열리면 바로 쥐여 준다
      store.set('stars', starCount); showStars(); sfx.win(); window.aieduLog && aieduLog('finish', 'fruit');
      $('#ovT').textContent = fresh ? `🗡️ ${BLADES[blade].name}이 열렸어요!` : isNew ? '🏆 신기록이에요! 🎉' : st ? '참 잘했어요! 🎉' : '다시 해 볼까요? 💪'; $('#ovS').textContent = '⭐'.repeat(st) + '☆'.repeat(3 - st);
      $('#ovP').textContent = `${score}점!` + (best[lv] ? `  🏆 최고 ${best[lv]}점` : '') + `\n🍉 자른 과일 ${cut}` + (bestCombo ? `  ✨ 최고 콤보 ${bestCombo}` : '') + (bombHit ? `  💣 ${bombHit}` : '') + (M.bonus ? `\n${M.name} ` + (bonus ? `보너스 ⭐ +${bonus}` : `${M.thr[1]}점부터 보너스 ⭐ +${M.bonus}`) : '');
      $('#go').textContent = '다음 판'; show('done'); trackUi();
      document.body.classList.add('locked'); setTimeout(() => document.body.classList.remove('locked'), 1200);   // 두드리던 손이 '다음 판'을 바로 누르지 않게 잠깐 잠근다
    }
    resize(); if (typeof ResizeObserver !== 'undefined') new ResizeObserver(resize).observe(box); else addEventListener('resize', resize);
    // 기기 메모리가 모자라 그래픽이 끊기면 멈추고, 돌아오면 반사 조명을 다시 만든다(안 그러면 과일이 어두워진다)
    cv.addEventListener('webglcontextlost', (e) => { e.preventDefault(); lost = true; pause(); if (state === 'pause') $('#ovP').textContent = '화면을 다시 준비하고 있어요'; });
    cv.addEventListener('webglcontextrestored', () => { lost = false; scene.environment = makeEnv(); if (state === 'pause') $('#ovP').textContent = pauseText(); wake(); });
    return { begin, pause, reset, retrack() { needMusic = true; }, busy: () => state === 'play' || state === 'count' || state === 'pause' };
  }

  // 칼: 모은 별(at)만큼 되면 열린다. out = 바깥 빛, core = 가운데 심지, out 이 null 이면 무지개
  const BLADES = [
    { name: '파랑 칼', at: 0, out: '#6fc3ff', core: '#ffffff' }, { name: '불꽃 칼', at: 20, out: '#ff5a14', core: '#ffe08a' }, { name: '숲바람 칼', at: 50, out: '#2fe070', core: '#eaffd0' },
    { name: '벚꽃 칼', at: 100, out: '#ff4fa8', core: '#ffe3f1' }, { name: '무지개 칼', at: 180, out: null, core: '#ffffff' },
  ];
  const opened = () => BLADES.filter((b) => starCount >= b.at).length;
  let blade = Math.min(store.get('blade', 0), opened() - 1);
  const best = store.get('best', []);   // 단계별 최고 점수
  function showStars() { $('#stars').textContent = '⭐ ' + starCount; }
  const MB = ['#mVeasy', '#mEasy', '#mNormal', '#mHard', '#mXhard'];
  function setMode(l) { level = l; store.set('lv4', l); MB.forEach((id, i) => $(id).setAttribute('aria-pressed', String(i === l))); }
  function setAudioUi() { $('#btnSound').textContent = soundOn ? '🔊' : '🔇'; $('#btnMusic').textContent = musicOn ? '🎵' : '🎶'; $('#btnMusic').setAttribute('aria-pressed', String(musicOn)); $('#btnMusic').classList.toggle('off', !musicOn); }
  function trackUi() { bladeUi(); const n = trackSel < 0 ? '자동(번갈아)' : A_.tracks[trackSel]; $('#btnTrack').setAttribute('aria-label', '음악 고르기: ' + n); $('#trk').textContent = '🎼 ' + n; }
  setAudioUi(); setMode(level); showStars(); trackUi();
  const game = createGame(); if (!game) return;
  game.reset(level);
  $('#go').addEventListener('click', game.begin);
  $('#quit').addEventListener('click', () => { sfx.tap(); game.reset(level); });
  $('#btnPause').addEventListener('click', () => { sfx.tap(); game.pause(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden) game.pause(); });   // 다른 앱·탭으로 가면 멈춘다
  MB.forEach((id, i) => $(id).addEventListener('click', () => { if (game.busy()) return; sfx.tap(); setMode(i); game.reset(i); }));
  // 소리·음악 단추는 시작 전과 멈춤 화면에만 있다. 음악은 이어서 할 때 다시 나온다
  function bladeUi() { $('#btnBlade').textContent = '🗡️ ' + BLADES[blade].name; }
  $('#btnBlade').addEventListener('click', () => {
    sfx.swish(); blade = (blade + 1) % opened(); store.set('blade', blade); bladeUi(); const next = BLADES[opened()];
    $('#ovP').textContent = `🗡️ ${BLADES[blade].name}\n` + (next ? `별 ${next.at}개를 모으면 ${next.name}이 열려요 (지금 ${starCount}개)` : '모든 칼을 다 모았어요!');
  });
  // 기록 지우기(선생님용): 별 단추를 2초 동안 꾹 누르면 묻는다. 여러 아이가 한 기기를 쓸 때
  const starBtn = $('#stars'); let hold = 0;
  const letGo = () => { clearTimeout(hold); starBtn.classList.remove('holding'); };
  starBtn.addEventListener('pointerdown', () => { letGo(); starBtn.classList.add('holding'); hold = setTimeout(() => { letGo(); $('#ask').hidden = false; }, 2000); });
  ['pointerup', 'pointerleave', 'pointercancel'].forEach((t) => starBtn.addEventListener(t, letGo));
  starBtn.addEventListener('contextmenu', (e) => e.preventDefault());
  $('#askNo').addEventListener('click', () => { sfx.tap(); $('#ask').hidden = true; });
  $('#askYes').addEventListener('click', () => { sfx.tap(); $('#ask').hidden = true; starCount = 0; blade = 0; best.length = 0; store.set('stars', 0); store.set('blade', 0); store.set('best', best); showStars(); game.reset(level); });
  $('#btnSound').addEventListener('click', () => { soundOn = !soundOn; store.set('sound', soundOn); setAudioUi(); sfx.tap(); });
  $('#btnMusic').addEventListener('click', () => { musicOn = !musicOn; store.set('music', musicOn); setAudioUi(); sfx.tap(); if (musicOn) game.retrack(); });
  $('#btnTrack').addEventListener('click', () => { sfx.tap(); trackSel = trackSel + 1 >= A_.tracks.length ? -1 : trackSel + 1; store.set('track', trackSel); game.retrack(); trackUi(); });
  if (/\/funin\/?(index\.html)?$/.test(location.pathname)) $('#btnBack').hidden = false;   // 허브 안(/funin/)에서 열렸을 때만 '놀이터로' 단추를 보인다
})();
