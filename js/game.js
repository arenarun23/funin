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
  let soundOn = store.get('sound', true), ac = null, starCount = store.get('stars', 0), hardMode = !!store.get('hard', false);
  function tone(f, t0, d, type, v) {
    if (!soundOn) return;
    try {
      if (!ac) { const C = window.AudioContext || window.webkitAudioContext; if (C) ac = new C(); }
      if (!ac) return; if (ac.state === 'suspended') ac.resume();
      const o = ac.createOscillator(), g = ac.createGain(), s = ac.currentTime + t0;
      o.type = type || 'sine'; o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, s); g.gain.linearRampToValueAtTime(v || 0.15, s + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, s + d);
      o.connect(g); g.connect(ac.destination); o.start(s); o.stop(s + d + 0.03);
    } catch (e) {}
  }
  const sfx = {
    tap: () => tone(660, 0, 0.08, 'triangle'),
    pop: () => { tone(520, 0, 0.1, 'square', 0.07); tone(780, 0.03, 0.08, 'triangle', 0.05); },
    bad: () => { tone(160, 0, 0.3, 'sawtooth', 0.09); tone(90, 0.04, 0.35, 'square', 0.06); },
    ok: () => { tone(660, 0, 0.12, 'triangle'); tone(880, 0.1, 0.18, 'triangle'); },
    win: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.12, 0.28, 'triangle')),
  };

  const TIME = 40;
  const MODE = {
    easy: { g: 0.95, gap: 1250, wave: [1, 2], bomb: 0.06, thr: [20, 10] },
    hard: { g: 1.5, gap: 820, wave: [1, 3], bomb: 0.2, thr: [34, 18] },
  };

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
    if (k.segs) { c.strokeStyle = 'rgba(255,255,255,.55)'; c.lineWidth = 3; for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2; c.beginPath(); c.moveTo(X(0), Y(0)); c.lineTo(X(Math.cos(a) * 1.2), Y(Math.sin(a) * 1.2)); c.stroke(); } c.fillStyle = 'rgba(255,255,255,.6)'; c.beginPath(); c.arc(X(0), Y(0), 8, 0, 6.3); c.fill(); }
    if (k.core) { c.fillStyle = '#f1e6a6'; c.beginPath(); c.ellipse(X(0), Y(0), S * .09, S * .17, 0, 0, 6.3); c.fill(); c.fillStyle = '#5b3a22'; [[-.05, .05], [.05, .05], [-.04, -.08], [.04, -.08]].forEach(([x, y]) => { c.beginPath(); c.ellipse(X(x), Y(y), 4, 7, 0, 0, 6.3); c.fill(); }); }
    if (k.seeds) { c.fillStyle = '#2b1b14'; for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.28, r = i % 2 ? .3 : .5; c.beginPath(); c.ellipse(X(Math.cos(a) * r), Y(Math.sin(a) * r * .85), 4, 8, a + 1.57, 0, 6.3); c.fill(); } }
    if (k.dots) { c.fillStyle = '#ffd3dc'; for (let i = 0; i < 6; i++) { const a = (i / 6) * 6.28; c.beginPath(); c.arc(X(Math.cos(a) * .25), Y(Math.sin(a) * .3), 5, 0, 6.3); c.fill(); } c.fillStyle = '#ffe6ea'; c.beginPath(); c.ellipse(X(0), Y(0), S * .08, S * .12, 0, 0, 6.3); c.fill(); }
    if (k.pit) { c.fillStyle = '#b8743a'; c.beginPath(); c.ellipse(X(0), Y(0), S * .11, S * .15, 0, 0, 6.3); c.fill(); }
    if (k.kiwi) { c.fillStyle = '#f4ffd0'; c.beginPath(); c.ellipse(X(0), Y(0), S * .1, S * .08, 0, 0, 6.3); c.fill(); c.fillStyle = '#1f1a12'; for (let i = 0; i < 16; i++) { const a = (i / 16) * 6.28; c.beginPath(); c.ellipse(X(Math.cos(a) * .34), Y(Math.sin(a) * .3), 3, 5, a, 0, 6.3); c.fill(); } c.strokeStyle = 'rgba(240,255,200,.5)'; c.lineWidth = 2; for (let i = 0; i < 18; i++) { const a = (i / 18) * 6.28; c.beginPath(); c.moveTo(X(Math.cos(a) * .15), Y(Math.sin(a) * .13)); c.lineTo(X(Math.cos(a) * .6), Y(Math.sin(a) * .55)); c.stroke(); } }
    c.restore();
    const tex = new T.CanvasTexture(cv); tex.anisotropy = 4; return tex;
  }
  function stripeTexture() {
    const cv = document.createElement('canvas'); cv.width = 128; cv.height = 8; const c = cv.getContext('2d');
    c.fillStyle = '#3aa95a'; c.fillRect(0, 0, 128, 8); c.fillStyle = '#1f7a3c';
    for (let i = 0; i < 128; i += 16) { c.beginPath(); c.moveTo(i, 0); c.lineTo(i + 8, 0); c.lineTo(i + 6, 8); c.lineTo(i + 2, 8); c.closePath(); c.fill(); }
    const t = new T.CanvasTexture(cv); t.wrapS = 1000; t.wrapT = 1000; return t; // RepeatWrapping
  }
  function bumpTexture() { // 귤·키위 껍질의 오톨도톨한 느낌(밝기 얼룩)
    const cv = document.createElement('canvas'); cv.width = cv.height = 128; const c = cv.getContext('2d'); c.fillStyle = '#fff'; c.fillRect(0, 0, 128, 128);
    for (let i = 0; i < 500; i++) { c.fillStyle = `rgba(0,0,0,${rnd(.04, .14)})`; c.beginPath(); c.arc(rnd(0, 128), rnd(0, 128), rnd(1, 3), 0, 6.3); c.fill(); }
    const t = new T.CanvasTexture(cv); t.wrapS = t.wrapT = 1000; return t;
  }

  // 3D 자원(모양·재질)은 한 번만 만들어 모든 과일이 나눠 쓴다
  function buildAssets() {
    const A = { kinds: {}, shared: {} };
    const bump = bumpTexture(), stripes = stripeTexture();
    const mat = (color, o) => new T.MeshPhysicalMaterial(Object.assign({ color, roughness: .5, metalness: 0 }, o || {}));
    ALL.forEach((k) => {
      const K = { k };
      if (k.banana) {
        const pts = [[-1.15, .1], [-.6, -.5], [.15, -.62], [.85, -.2], [1.1, .35]].map(([x, y]) => new T.Vector3(x, y, 0));
        K.curve = new T.CatmullRomCurve3(pts);
        K.skin = mat(k.rind, { roughness: .45, clearcoat: .3 });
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
      const o = { roughness: 1 - (k.gloss || .3) * .8, clearcoat: k.gloss || 0, clearcoatRoughness: .2 };
      if (k.stripes) { o.map = stripes; o.color = '#ffffff'; K.skin = mat('#ffffff', o); K.skin.map.repeat.set(10, 1); }
      else { K.skin = mat(k.rind, o); if (k.id === 'orange' || k.id === 'kiwi' || k.id === 'lemon') { K.skin.bumpMap = bump; K.skin.bumpScale = 1.2; K.skin.bumpMap.repeat.set(2, 2); } }
      K.capMat = new T.MeshStandardMaterial({ map: K.capTex, roughness: .35, metalness: 0, side: T.DoubleSide });
      A.kinds[k.id] = K;
    });
    // 폭탄
    A.bombBody = new T.SphereGeometry(1, 28, 20); A.bombNeck = new T.CylinderGeometry(.28, .36, .3, 16);
    A.bombMat = new T.MeshStandardMaterial({ color: '#23262e', roughness: .28, metalness: .55 });
    A.bombCapMat = new T.MeshStandardMaterial({ color: '#8d939e', roughness: .35, metalness: .8 });
    A.fuse = new T.TubeGeometry(new T.CatmullRomCurve3([new T.Vector3(0, 1.1, 0), new T.Vector3(.18, 1.35, 0), new T.Vector3(.06, 1.58, 0), new T.Vector3(.3, 1.75, 0)]), 12, .05, 6);
    A.fuseMat = new T.MeshStandardMaterial({ color: '#b98a4e', roughness: .9 });
    A.skull = (() => { const cv = document.createElement('canvas'); cv.width = cv.height = 128; const c = cv.getContext('2d'); c.fillStyle = '#f2f2f2'; c.beginPath(); c.arc(64, 56, 30, 0, 6.3); c.fill(); c.fillRect(46, 70, 36, 26); c.fillStyle = '#23262e'; c.beginPath(); c.arc(52, 58, 8, 0, 6.3); c.arc(76, 58, 8, 0, 6.3); c.fill(); c.fillRect(60, 70, 8, 8); const t = new T.CanvasTexture(cv); return new T.MeshBasicMaterial({ map: t, transparent: true }); })();
    A.skullGeo = new T.PlaneGeometry(1.05, 1.05);
    // 반짝임·즙 얼룩·불꽃 같은 둥근 그림(스프라이트용)
    const glow = (col, hard) => { const cv = document.createElement('canvas'); cv.width = cv.height = 128; const c = cv.getContext('2d'); const g = c.createRadialGradient(64, 64, 2, 64, 64, 62); g.addColorStop(0, col); g.addColorStop(hard ? .75 : .35, col); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(0, 0, 128, 128); return new T.CanvasTexture(cv); };
    A.glowTex = glow('rgba(255,236,140,1)', false); A.flashTex = glow('rgba(255,255,255,1)', false); A.dropTex = glow('rgba(255,255,255,1)', true);
    A.splatTex = (() => { const cv = document.createElement('canvas'); cv.width = cv.height = 128; const c = cv.getContext('2d'); c.fillStyle = '#fff'; c.beginPath(); c.arc(64, 64, 26, 0, 6.3); c.fill(); for (let i = 0; i < 14; i++) { const a = rnd(0, 6.28), d = rnd(24, 48); c.beginPath(); c.arc(64 + Math.cos(a) * d, 64 + Math.sin(a) * d, rnd(3, 11), 0, 6.3); c.fill(); } return new T.CanvasTexture(cv); })();
    // 배경
    A.bgTex = (() => { const cv = document.createElement('canvas'); cv.width = 512; cv.height = 512; const c = cv.getContext('2d'); const g = c.createLinearGradient(0, 0, 0, 512); g.addColorStop(0, '#2b3a78'); g.addColorStop(.6, '#4e68b4'); g.addColorStop(1, '#8aa2e0'); c.fillStyle = g; c.fillRect(0, 0, 512, 512);
      for (let i = 0; i < 60; i++) { c.fillStyle = `rgba(255,255,255,${rnd(.15, .6)})`; c.beginPath(); c.arc(rnd(0, 512), rnd(0, 300), rnd(.8, 2.2), 0, 6.3); c.fill(); }
      c.fillStyle = 'rgba(255,255,255,.12)'; [[90, 380, 70], [160, 395, 90], [380, 370, 80], [450, 400, 60]].forEach(([x, y, r]) => { c.beginPath(); c.arc(x, y, r, 0, 6.3); c.fill(); });
      const v = c.createRadialGradient(256, 256, 120, 256, 256, 380); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(10,15,40,.45)'); c.fillStyle = v; c.fillRect(0, 0, 512, 512); return new T.CanvasTexture(cv); })();
    return A;
  }

  function startGame({ hard }) {
    const M = MODE[hard ? 'hard' : 'easy'];
    const box = $('#box'), cv = $('#cv'), sc = $('#sc'), tm = $('#tm');
    let renderer;
    try { renderer = new T.WebGLRenderer({ canvas: cv, antialias: true, alpha: false, powerPreference: 'high-performance' }); } catch (e) { renderer = null; }
    if (!renderer) { $('#ovT').textContent = '😢 3D를 쓸 수 없어요'; $('#ovP').textContent = '다른 브라우저나 기기에서 열어 주세요'; $('#go').hidden = true; return { begin() {}, stop() {} }; }
    $('#go').hidden = false;
    const scene = new T.Scene(), camera = new T.PerspectiveCamera(30, 1, 50, 6000);
    scene.add(new T.HemisphereLight('#dfe9ff', '#5a4a6a', 1.0));
    const sun = new T.DirectionalLight('#fff4e0', 2.3); sun.position.set(-300, 600, 800); scene.add(sun);
    const rim = new T.DirectionalLight('#9fd0ff', 1.1); rim.position.set(500, -200, -300); scene.add(rim);
    const A = buildAssets();
    const bg = new T.Mesh(new T.PlaneGeometry(1, 1), new T.MeshBasicMaterial({ map: A.bgTex })); bg.position.z = -400; scene.add(bg);

    let W = 300, H = 300, running = false, score = 0, left = TIME, raf = 0, last = 0, nextWave = 0, clock = 0, shake = 0, tick = 0;
    let fruits = [], halves = [], bits = [], sprites = [], trail = [];
    let drawing = false, swipeHits = 0, swipeTimer = 0, camZ = 1000;
    const timers = new Set();
    const later = (fn, ms) => { const x = setTimeout(() => { timers.delete(x); fn(); }, ms); timers.add(x); };
    const wx = (x) => x - W / 2, wy = (y) => H / 2 - y;

    function resize() {
      const r = box.getBoundingClientRect(); W = Math.max(120, Math.floor(r.width)); H = Math.max(120, Math.floor(r.height));
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2)); renderer.setSize(W, H, false);
      camera.aspect = W / H; camZ = H / 2 / Math.tan((camera.fov * Math.PI) / 360); camera.position.set(0, 0, camZ); camera.updateProjectionMatrix();
      const s = (camZ + 400) / camZ; bg.scale.set(W * s * 1.06, H * s * 1.06, 1);
    }
    const R = () => Math.max(26, Math.min(60, Math.min(W, H) * 0.105));

    // ───── 과일 만들기 ─────
    function makeWhole(K, bomb) {
      const g = new T.Group();
      if (bomb) {
        const b = new T.Mesh(A.bombBody, A.bombMat); g.add(b);
        const n = new T.Mesh(A.bombNeck, A.bombCapMat); n.position.y = 1.0; g.add(n);
        const f = new T.Mesh(A.fuse, A.fuseMat); g.add(f);
        const face = new T.Mesh(A.skullGeo, A.skull); face.position.z = 1.001; face.scale.setScalar(.8); g.add(face);
        const sp = new T.Sprite(new T.SpriteMaterial({ map: A.glowTex, color: '#ffcf4a', blending: T.AdditiveBlending, depthTest: false, transparent: true })); sp.position.set(.3, 1.78, .1); sp.scale.setScalar(1.1); g.add(sp); g.userData.spark = sp;
        return g;
      }
      const k = K.k;
      if (k.banana) {
        const m = new T.Mesh(new T.TubeGeometry(K.curve, 40, .26, 14), K.skin); g.add(m);
        [K.curve.getPoint(0), K.curve.getPoint(1)].forEach((p) => { const t = new T.Mesh(new T.SphereGeometry(.18, 10, 8), K.tip); t.position.copy(p); g.add(t); });
        g.userData.big = 1.25; return g;
      }
      g.add(new T.Mesh(K.whole, K.skin));
      if (k.stem === true) { const s = new T.Mesh(new T.CylinderGeometry(.04, .06, .4, 8), new T.MeshStandardMaterial({ color: '#6b4423', roughness: .8 })); s.position.set(.02, k.id === 'pear' ? 1.12 : .98, 0); s.rotation.z = -.2; g.add(s); }
      if (k.stem === 'nub') { const s = new T.Mesh(new T.SphereGeometry(.09, 8, 6), new T.MeshStandardMaterial({ color: '#4d7a2a', roughness: .8 })); s.position.set(0, k.id === 'plum' ? .9 : .96, 0); g.add(s); }
      if (k.leaf) {
        const lm = new T.MeshStandardMaterial({ color: '#3fa34d', roughness: .6, side: T.DoubleSide });
        if (k.leaf === 'berry') { for (let i = 0; i < 6; i++) { const l = new T.Mesh(new T.ConeGeometry(.16, .45, 6), lm); const a = (i / 6) * 6.28; l.position.set(Math.cos(a) * .28, .9, Math.sin(a) * .28); l.rotation.set(Math.sin(a) * 1.1, 0, -Math.cos(a) * 1.1); g.add(l); } }
        else { const l = new T.Mesh(new T.SphereGeometry(.2, 10, 6), lm); l.scale.set(1.5, .12, .8); l.position.set(.34, 1.0, 0); l.rotation.z = .4; g.add(l); }
      }
      return g;
    }
    function halfParts(K, side) {
      const k = K.k, g = new T.Group();
      if (k.banana) {
        const pts = []; for (let i = 0; i <= 20; i++) pts.push(K.curve.getPoint(side < 0 ? (i / 20) * 0.5 : 0.5 + (i / 20) * 0.5));
        const c = new T.CatmullRomCurve3(pts), m = new T.Mesh(new T.TubeGeometry(c, 20, .26, 14), K.skin); g.add(m);
        const endIdx = side < 0 ? 20 : 0, p = pts[endIdx], tg = c.getTangent(side < 0 ? 1 : 0);
        const cap = new T.Mesh(new T.CircleGeometry(.26, 18), K.flesh); cap.position.copy(p); cap.lookAt(p.clone().add(tg)); g.add(cap);
        g.userData.pivot = p; return g;
      }
      const m = new T.Mesh(K.half[side < 0 ? 0 : 1], K.skin); g.add(m);
      const cap = new T.Mesh(K.capGeo, K.capMat); cap.rotation.y = side < 0 ? -Math.PI / 2 : Math.PI / 2; cap.position.x = 0; g.add(cap);
      return g;
    }
    function launch(bomb) {
      const r = R() * rnd(.92, 1.15), g = M.g * H * rnd(.9, 1.1), apex = H * rnd(.55, .85), vy = -Math.sqrt(2 * g * apex);
      const x = W * rnd(.15, .85), Tt = (2 * -vy) / g, tx = W * rnd(.25, .75), K = bomb ? null : A.kinds[pick(ALL).id];
      const mesh = makeWhole(K, bomb); const sc0 = r * (mesh.userData.big ? .8 : 1); mesh.scale.setScalar(bomb ? r * .82 : sc0);
      mesh.rotation.set(rnd(0, 6), rnd(0, 6), rnd(0, 6)); scene.add(mesh);
      fruits.push({ x, y: H + r, vx: (tx - x) / Tt, vy, g, r: bomb ? r * .85 : r * (mesh.userData.big ? 1.05 : 1), mesh, K, bomb, w: [rnd(-3, 3), rnd(-3, 3), rnd(-2, 2)] });
    }
    function spawnWave() {
      const n = M.wave[0] + ((Math.random() * (M.wave[1] - M.wave[0] + 1)) | 0); let bombUsed = false;
      for (let i = 0; i < n; i++) { const b = !bombUsed && Math.random() < M.bomb; if (b) bombUsed = true; later(() => { if (running) launch(b); }, i * 140); }
    }

    // ───── 효과 ─────
    function addSprite(tex, color, x, y, size, life, o) {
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
      const e = document.createElement('div'); e.className = 'pop ' + (cls || ''); e.textContent = text; e.style.left = x + 'px'; e.style.top = y + 'px'; box.append(e); later(() => e.remove(), 1000);
    }
    function slice(f) {
      f.dead = true; scene.remove(f.mesh);
      if (f.bomb) {
        score = Math.max(0, score - 3); sfx.bad(); shake = .45;
        addSprite(A.flashTex, '#ffffff', f.x, f.y, f.r * 7, .35, { add: true, grow: 2, ro: 5 }); addSprite(A.glowTex, '#ff9a2e', f.x, f.y, f.r * 4, .6, { add: true, grow: 3, ro: 4 });
        drops(f, '#ffb02e', 18, 520); drops(f, '#555a66', 10, 420);
        pop('💥 -3', f.x, f.y, 'bad');
      } else {
        score++; swipeHits++; sfx.pop();
        const a = trail.length > 1 ? Math.atan2(trail[trail.length - 1].y - trail[trail.length - 2].y, trail[trail.length - 1].x - trail[trail.length - 2].x) : 0;
        const nx = -Math.sin(a), ny = Math.cos(a); // 칼날과 수직 방향(위: 화면 아래쪽 y)
        [-1, 1].forEach((s) => {
          const g = halfParts(f.K, s), outer = new T.Group(); outer.add(g); outer.scale.copy(f.mesh.scale); outer.position.copy(f.mesh.position);
          outer.rotation.z = -a - Math.PI / 2; // 안쪽 Y축이 칼날 방향과 나란하도록
          g.rotation.y = s * 0.85; scene.add(outer);
          halves.push({ outer, g, x: f.x, y: f.y, vx: f.vx + s * nx * 140, vy: f.vy * .35 + s * ny * 140, g_: f.g, r: f.r, wy: s * rnd(2, 4), wz: rnd(-2.5, 2.5) * s, wx: rnd(-1, 1), life: 1.6, mats: null });
        });
        drops(f, f.K.k.juice, 16, 460);
        addSprite(A.splatTex, f.K.k.juice, f.x + rnd(-8, 8), f.y + rnd(-8, 8), f.r * 3.2, 2.4, { z: -250, op: .55, ro: 0, rot: 1 });
        addSprite(A.flashTex, '#ffffff', f.x, f.y, f.r * 2.6, .18, { add: true, ro: 5 });
        pop('+1', f.x, f.y - f.r * .6);
      }
      sc.textContent = '⭐ ' + score;
      clearTimeout(swipeTimer);
      swipeTimer = setTimeout(() => { if (swipeHits >= 3) { score += swipeHits; sc.textContent = '⭐ ' + score; pop(`콤보 ${swipeHits}! +${swipeHits}`, W / 2, H * .3, 'combo'); sfx.ok(); } swipeHits = 0; }, 260);
    }
    function hit(f, a, b) {
      const vx = b.x - a.x, vy = b.y - a.y, l2 = vx * vx + vy * vy, t = l2 ? Math.max(0, Math.min(1, ((f.x - a.x) * vx + (f.y - a.y) * vy) / l2)) : 0;
      const px = a.x + vx * t - f.x, py = a.y + vy * t - f.y; return px * px + py * py <= f.r * f.r * 1.15;
    }
    function addPoint(e) {
      const r = cv.getBoundingClientRect(), p = { x: e.clientX - r.left, y: e.clientY - r.top, t: clock }, a = trail[trail.length - 1] || p;
      trail.push(p); if (trail.length > 16) trail.shift();
      if (!running) return;
      for (const f of fruits) if (!f.dead && hit(f, a, p)) slice(f);
    }
    const onDown = (e) => { e.preventDefault(); drawing = true; trail = []; try { cv.setPointerCapture(e.pointerId); } catch (x) {} addPoint(e); };
    const onMove = (e) => { if (!drawing) return; e.preventDefault(); const list = e.getCoalescedEvents ? e.getCoalescedEvents() : [e]; (list.length ? list : [e]).forEach(addPoint); };
    const onUp = () => { drawing = false; };
    cv.addEventListener('pointerdown', onDown); cv.addEventListener('pointermove', onMove); cv.addEventListener('pointerup', onUp); cv.addEventListener('pointercancel', onUp); cv.addEventListener('lostpointercapture', onUp);

    // 칼자국: 두 겹 띠(밝은 파랑 + 흰 심지)를 매 프레임 다시 만든다
    function ribbon(color, op) {
      const geo = new T.BufferGeometry(); geo.setAttribute('position', new T.Float32BufferAttribute(new Float32Array(40 * 2 * 3), 3)); geo.attributes.position.setUsage(T.DynamicDrawUsage);
      const idx = []; for (let i = 0; i < 39; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } geo.setIndex(idx);
      const m = new T.Mesh(geo, new T.MeshBasicMaterial({ color, transparent: true, opacity: op, depthTest: false, blending: T.AdditiveBlending, side: T.DoubleSide })); m.frustumCulled = false; m.renderOrder = 10; scene.add(m); return m;
    }
    const rb1 = ribbon('#6fc3ff', .9), rb2 = ribbon('#ffffff', 1);
    function fillRibbon(m, w) {
      const pts = trail.filter((p) => clock - p.t < .25), pos = m.geometry.attributes.position, n = pts.length;
      for (let i = 0; i < 40; i++) {
        const p = pts[Math.min(i, n - 1)] || { x: 0, y: 0, t: -9 }, q = pts[Math.min(i + 1, n - 1)] || p, pr = pts[Math.max(i - 1, 0)] || p;
        let dx = q.x - pr.x, dy = q.y - pr.y; const l = Math.hypot(dx, dy) || 1; dx /= l; dy /= l;
        const age = n ? Math.max(0, 1 - (clock - p.t) / .22) : 0, taper = i < n ? age * Math.min(1, (i + 1) / 3 + .3) : 0, hw = w * taper;
        pos.setXYZ(i * 2, wx(p.x) - dy * hw, wy(p.y) + dx * hw, 40); pos.setXYZ(i * 2 + 1, wx(p.x) + dy * hw, wy(p.y) - dx * hw, 40);
      }
      pos.needsUpdate = true;
    }

    function step(ts) {
      const dt = Math.min(0.05, (ts - (last || ts)) / 1000); last = ts; clock += dt;
      if (running) { nextWave -= dt * 1000; if (nextWave <= 0) { spawnWave(); nextWave = M.gap * rnd(.8, 1.3); } }
      fruits.forEach((f) => {
        f.vy += f.g * dt; f.x += f.vx * dt; f.y += f.vy * dt;
        f.mesh.position.set(wx(f.x), wy(f.y), 0); f.mesh.rotation.x += f.w[0] * dt; f.mesh.rotation.y += f.w[1] * dt; f.mesh.rotation.z += f.w[2] * dt;
        if (f.mesh.userData.spark) f.mesh.userData.spark.scale.setScalar(.9 + .35 * Math.sin(clock * 30) + Math.random() * .15);
      });
      halves.forEach((h) => {
        h.vy += h.g_ * dt; h.x += h.vx * dt; h.y += h.vy * dt; h.life -= dt;
        h.outer.position.set(wx(h.x), wy(h.y), 0); h.g.rotation.y += h.wy * dt; h.outer.rotation.z += h.wz * dt; h.g.rotation.x += h.wx * dt;
      });
      bits.forEach((b) => { b.vy += 900 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.life -= dt; b.m.position.set(wx(b.x), wy(b.y), 20); b.m.material.opacity = Math.max(0, Math.min(1, b.life * 2)); b.m.scale.setScalar(b.sz * (.6 + b.life * .5)); });
      sprites.forEach((p) => { p.life -= dt; const k = Math.max(0, p.life / p.max); p.s.material.opacity = p.op * (p.rot ? Math.min(1, k * 1.6) : k); if (p.grow) p.s.scale.setScalar(p.size * (1 + p.grow * (1 - k))); });
      shake = Math.max(0, shake - dt);
      fruits = fruits.filter((f) => { const out = f.dead || (f.vy > 0 && f.y > H + f.r * 1.6); if (out && !f.dead) scene.remove(f.mesh); return !out; });
      halves = halves.filter((h) => { const out = h.life <= 0 || h.y > H + h.r * 2; if (out) scene.remove(h.outer); return !out; });
      bits = bits.filter((b) => { if (b.life <= 0) { scene.remove(b.m); b.m.material.dispose(); return false; } return true; });
      sprites = sprites.filter((p) => { if (p.life <= 0) { scene.remove(p.s); p.s.material.dispose(); return false; } return true; });
      trail = trail.filter((p) => clock - p.t < .25);
      fillRibbon(rb1, 12); fillRibbon(rb2, 4.5);
      camera.position.x = shake > 0 ? (Math.random() - .5) * 16 * shake : 0; camera.position.y = shake > 0 ? (Math.random() - .5) * 16 * shake : 0;
      renderer.render(scene, camera); raf = requestAnimationFrame(step);
    }
    function begin() {
      $('#over').hidden = true; running = true; window.aieduLog && aieduLog('start', 'fruit'); sfx.tap(); score = 0; left = TIME; nextWave = 300;
      sc.textContent = '⭐ 0'; tm.textContent = '⏰ ' + TIME;
      tick = setInterval(() => { left--; tm.textContent = '⏰ ' + left; if (left <= 0) end(); }, 1000);
    }
    function end() {
      running = false; clearInterval(tick); drawing = false;
      const st = score >= M.thr[0] ? 3 : score >= M.thr[1] ? 2 : 1;
      starCount += st + (hard ? 1 : 0); store.set('stars', starCount); $('#stars').textContent = '⭐ ' + starCount; sfx.win(); window.aieduLog && aieduLog('finish', 'fruit');
      $('#ovT').textContent = '참 잘했어요! 🎉'; $('#ovS').textContent = '⭐'.repeat(st) + '☆'.repeat(3 - st);
      $('#ovP').textContent = score + '점!' + (hard ? ' 🔥 어려움 보너스 ⭐ +1' : ''); $('#go').textContent = '다음 판'; $('#over').dataset.done = '1'; $('#over').hidden = false;
    }
    resize(); const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(resize) : null; if (ro) ro.observe(box); else addEventListener('resize', resize);
    raf = requestAnimationFrame(step);
    return {
      begin,
      stop() {
        running = false; clearInterval(tick); clearTimeout(swipeTimer); timers.forEach(clearTimeout); cancelAnimationFrame(raf);
        if (ro) ro.disconnect(); else removeEventListener('resize', resize);
        cv.removeEventListener('pointerdown', onDown); cv.removeEventListener('pointermove', onMove); cv.removeEventListener('pointerup', onUp); cv.removeEventListener('pointercancel', onUp); cv.removeEventListener('lostpointercapture', onUp);
        box.querySelectorAll('.pop').forEach((e) => e.remove());
        scene.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) [].concat(o.material).forEach((m) => { if (m.map) m.map.dispose(); m.dispose(); }); });
        renderer.dispose(); try { renderer.forceContextLoss(); } catch (e) {}
      },
    };
  }

  const over = $('#over');
  function showStars() { $('#stars').textContent = '⭐ ' + starCount; }
  function setMode(h) { hardMode = h; store.set('hard', h); $('#mEasy').setAttribute('aria-pressed', String(!h)); $('#mHard').setAttribute('aria-pressed', String(h)); }
  let cur = null;
  function fresh() {
    over.dataset.done = ''; if (cur) cur.stop();
    // 같은 캔버스에서 WebGL 컨텍스트를 새로 만들 수 없으므로 캔버스를 통째로 바꾼다
    const old = $('#cv'), nu = old.cloneNode(false); old.replaceWith(nu);
    cur = startGame({ hard: hardMode }); $('#ovT').textContent = '🍉 과일 썰기'; $('#ovS').textContent = '';
    $('#ovP').textContent = '40초 동안 과일을 쓱쓱 그어서 잘라요\n💣은 피해요!'; $('#go').textContent = '시작!'; over.hidden = false; $('#sc').textContent = '⭐ 0'; $('#tm').textContent = '⏰ ' + TIME;
  }
  $('#go').addEventListener('click', () => { if (!cur || over.dataset.done === '1') fresh(); cur.begin(); });
  $('#mEasy').addEventListener('click', () => { sfx.tap(); setMode(false); fresh(); });
  $('#mHard').addEventListener('click', () => { sfx.tap(); setMode(true); fresh(); });
  $('#btnSound').addEventListener('click', () => { soundOn = !soundOn; store.set('sound', soundOn); $('#btnSound').textContent = soundOn ? '🔊' : '🔇'; });
  $('#btnSound').textContent = soundOn ? '🔊' : '🔇';
  setMode(hardMode); showStars(); fresh();
})();
