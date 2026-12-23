// 과일 썰기 자동 시험. 실행: NODE_PATH=$(npm root -g) node .github/tests/run.js
// 작은 서버를 띄워 허브와 같은 주소(/funin/)로 열고, 시험을 몇 개씩 동시에 돌린다. 하나라도 틀리면 종료 코드 1.
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const ROOT = path.resolve(__dirname, '../..'), TYPE = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' };
const server = http.createServer((q, r) => {
  const u = decodeURIComponent(q.url.split('?')[0]), f = path.join(ROOT, u.replace(/^\/funin\//, '') || 'index.html');
  if (!u.startsWith('/funin/') || !f.startsWith(ROOT) || !fs.existsSync(f)) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'content-type': TYPE[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r);
});
let browser, base, bad = 0;
const check = (name, ok, got) => { if (!ok) bad++; console.log((ok ? '✔ ' : '✘ ') + name + (got === undefined ? '' : '  → ' + got)); };
// speed: 게임 시간을 빠르게, save: 저장된 기록, patch: 시험용으로 game.js 를 바꿔 읽기
async function open({ w = 480, h = 480, speed = 1, save = {}, patch } = {}) {
  const c = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: true }), p = await c.newPage(); p.errs = [];
  p.on('pageerror', (e) => p.errs.push(e.message));
  await p.addInitScript(([s, sv]) => { const o = requestAnimationFrame.bind(window); window.requestAnimationFrame = (f) => o((t) => f(t * s)); if (!sessionStorage.t) { sessionStorage.t = 1; Object.entries(sv).forEach(([k, v]) => localStorage.setItem('funin:' + k, JSON.stringify(v))); } }, [speed, save]);
  if (patch) await p.route('**/game.js', (r) => { const s = fs.readFileSync(ROOT + '/js/game.js', 'utf8'), n = patch(s); if (n === s) throw new Error('patch 가 맞지 않음'); r.fulfill({ contentType: 'text/javascript', body: n }); });
  await p.goto(base); return p;
}
const score = (p) => p.evaluate(() => +document.querySelector('#sc').textContent.replace(/\D/g, ''));
const until = (p, sec) => p.waitForFunction((x) => +document.querySelector('#tm').textContent.replace(/\D/g, '') <= x, sec, { timeout: 30000 });   // 남은 시간이 sec 초가 될 때까지
const finish = (p) => p.waitForFunction(() => !document.body.classList.contains('playing'), null, { timeout: 45000 });
const done = async (name, p) => { check(name + ': 오류 없음', !p.errs.length, p.errs.join(' | ') || undefined); await p.context().close(); };
const board = (p) => p.evaluate(() => { const r = document.querySelector('#cv').getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; });
async function swipe(cdp, a, b) {
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: a[0], y: a[1] }] });
  for (let i = 1; i <= 6; i++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: a[0] + (b[0] - a[0]) * i / 6, y: a[1] + (b[1] - a[1]) * i / 6 }] });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
}
const blind = (s) => s.replace('if (!lost) renderer.render(scene, camera);', '');   // 화면이 필요 없는 시험은 그리지 않는다
const quick = (s) => blind(s).replace('const TIME = 40', 'const TIME = 6');   // 결과만 보는 시험은 짧은 판으로
const noBombs = (s) => s.replace(/const b = bombs < M\.maxBomb[^;]*;/, 'const b = false;');

const TESTS = {
  async '판 어디서 시작해도 잘림'() {
    await Promise.all(['판 안', '왼쪽 여백', '위쪽 줄'].map(async (from) => {
      const p = await open({ w: 700, h: 560, patch: noBombs }); await p.click('#mHard'); await p.click('#go'); await until(p, 38);
      const cdp = await p.context().newCDPSession(p), r = await board(p);
      for (let k = 0; k < 10; k++) {
        const y = r.y + r.h * (.4 + .15 * (k % 4)), x = r.x + r.w * (.2 + .06 * k);
        await swipe(cdp, from === '판 안' ? [r.x + 5, y] : from === '왼쪽 여백' ? [r.x - 6, y] : [70 + k * 8, r.y - 12], from === '위쪽 줄' ? [x + 80, r.y + r.h * .95] : [r.x + r.w - 5, y]); await p.waitForTimeout(150);
      }
      const n = await score(p); check('칼질 시작: ' + from, n > 0, n + '점'); await done('칼질 ' + from, p);
    }));
  },
  async '두 손가락'() {
    const p = await open({ patch: noBombs }); await p.click('#mHard'); await p.click('#go'); await until(p, 39);
    const run = (still) => p.evaluate(async (still) => {
      const c = document.querySelector('#cv'), r = c.getBoundingClientRect(), y = r.top + r.height * .5, f = (t, id, x, yy) => c.dispatchEvent(new PointerEvent(t, { pointerId: id, clientX: x, clientY: yy, bubbles: true, cancelable: true }));
      f('pointerdown', 11, r.left + 2, y); f('pointerdown', 12, r.right - 2, y);
      for (let i = 0, t = performance.now(); performance.now() - t < 6000; i++) { const s = Math.sin(i * .6) * r.width * .24; f('pointermove', 11, still ? r.left + 2 : r.left + r.width * .25 + s, y + (still ? i % 2 : 0)); f('pointermove', 12, still ? r.right - 2 : r.right - r.width * .25 - s, y + (still ? i % 2 : 0)); await new Promise((q) => setTimeout(q, 40)); }
      f('pointerup', 11, 0, 0); f('pointerup', 12, 0, 0);
    }, still);
    await run(true); const a = await score(p); check('가만히 댄 두 손가락은 자르지 않음', a <= 2, a + '점'); await run(false); const b = await score(p); check('두 손으로 그으면 잘림', b > a + 3, b + '점'); await done('두 손가락', p);
  },
  async '별 주기'() {
    const p = await open({ w: 300, h: 300, speed: 4, patch: quick }); await p.click('#mXhard'); await p.click('#go'); await finish(p);
    check('0점이면 별 없음', (await p.textContent('#stars')).trim() === '⭐ 0', await p.textContent('#ovT')); await done('별 주기', p);
    const auto = (n) => (s) => quick(noBombs(s)).replace("      if (state === 'play') {\n", `      if (state === 'play') { score = ${n};\n`);
    for (const [n, want] of [[39, 1], [40, 5], [78, 6]]) { const q = await open({ w: 300, h: 300, speed: 4, patch: auto(n) }); await q.click('#mXhard'); await q.click('#go'); await finish(q); const g = (await q.textContent('#stars')).trim(); check(`매우 어려움 ${n}점 → 별 ${want}개`, g === '⭐ ' + want, g); await done(n + '점', q); }
  },
  async '칼과 기록 지우기'() {
    const p = await open({ w: 360, h: 640, speed: 4, save: { stars: 19, best: [5, 6, 7, 8, 9] }, patch: (s) => quick(s).replace("      if (state === 'play') {\n", "      if (state === 'play') { score = 1;\n") });
    await p.click('#mVeasy'); await p.click('#go'); await finish(p); check('별 20개에 불꽃 칼', /불꽃 칼이 열렸어요/.test(await p.textContent('#ovT')), await p.textContent('#ovT'));
    await p.click('#stars'); check('짧게 누르면 안 물어봄', !(await p.isVisible('#ask')));
    await p.click('#stars', { delay: 2200 }); check('꾹 누르면 물어봄', await p.isVisible('#ask')); await p.click('#askNo'); check('그대로 두기', (await p.textContent('#stars')).trim() === '⭐ 20');
    await p.click('#stars', { delay: 2200 }); await p.click('#askYes'); await p.reload();
    check('지우면 처음으로', (await p.evaluate(() => [localStorage['funin:stars'], localStorage['funin:best'], localStorage['funin:blade']].join())) === '0,[],0' && /파랑/.test(await p.textContent('#btnBlade'))); await done('칼과 기록', p);
  },
  async '멈춤과 그래픽 끊김'() {
    const p = await open({}); await p.click('#go'); await until(p, 39);
    await p.evaluate(() => { Object.defineProperty(document, 'hidden', { value: true, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); }); const t = await p.textContent('#tm'); await p.waitForTimeout(2200);
    check('다른 앱으로 가면 멈춤', (await p.textContent('#tm')) === t && await p.isVisible('#quit'), t);
    await p.click('#go'); await until(p, +t.replace(/\D/g, '') - 1); check('이어서 하기', !(await p.isVisible('#over')), await p.textContent('#tm'));
    await p.evaluate(() => { const g = document.querySelector('#cv').getContext('webgl2'); window.__e = g.getExtension('WEBGL_lose_context'); __e.loseContext(); }); await p.waitForTimeout(300); check('그래픽이 끊기면 멈춤', await p.isVisible('#quit'), await p.textContent('#ovP'));
    await p.evaluate(() => __e.restoreContext()); await p.waitForTimeout(500); check('돌아오면 이어서 할 수 있음', /남았어요/.test(await p.textContent('#ovP'))); await done('멈춤', p);
  },
  async '특별 과일'() {
    const p = await open({ w: 300, h: 300, speed: 6, patch: (s) => blind(s).replace('function launch(bomb, special) {', 'function launch(bomb, special) { if (special) (window.S = window.S || []).push(special);') });
    await p.click('#mNormal'); await p.click('#go'); await finish(p); const s = await p.evaluate(() => S.join()); check('한 판에 황금 2·얼음 1', s === 'gold,ice,gold', s); await done('특별 과일', p);
  },
  async '결과 화면·폭탄 판정·소리 크기'() {
    const p = await open({ w: 1024, h: 768, speed: 2, patch: quick }); await p.click('#go');
    await p.evaluate(() => { window.E = []; new MutationObserver(() => E.push([performance.now(), document.querySelector('#over').hidden])).observe(document.querySelector('#over'), { attributes: true, attributeFilter: ['hidden'] }); });
    const g = { x: 512, y: 540 }; const over = () => p.evaluate(() => { const i = E.findIndex((e) => !e[1]); return i >= 0 && (!!E[i + 1] || performance.now() - E[i][0] > 3000); });   // 다음 판이 시작됐거나 결과가 3초 보였거나
    for (let i = 0; i < 400 && !(await over()); i++) { await p.mouse.click(g.x - 120 + (i * 37) % 240, g.y - 60 + (i * 23) % 120); await p.waitForTimeout(90); }
    const ms = await p.evaluate(() => { const i = E.findIndex((e) => !e[1]); return i < 0 ? -1 : Math.round((E[i + 1] ? E[i + 1][0] : performance.now()) - E[i][0]); }); check('계속 두드려도 결과가 1초 넘게 보임', ms >= 1100, ms + 'ms'); await done('결과 화면', p);
    const q = await open({ w: 640, h: 480, patch: (s) => s.replace('    function resize() {', '    window.X = { launch: (b) => { launch(b); return fruits[fruits.length - 1]; }, slice: (f) => slice(f, 0), hit };\n    function resize() {') });
    await q.evaluate(() => { const o = AudioNode.prototype.connect; AudioNode.prototype.connect = function (d, ...r) { if (d instanceof AudioDestinationNode) { const a = d.context.createAnalyser(); a.fftSize = 16384; window.__a = a; o.call(this, a); } return o.call(this, d, ...r); }; });
    for (const m of ['#mVeasy', '#mXhard']) { await q.click(m); const v = await q.evaluate(() => [true, false].map((b) => { const f = X.launch(b); let d = 0; while (X.hit(f, { x: f.x + d, y: f.y - 999 }, { x: f.x + d, y: f.y + 999 })) d += .25; return +(d / (f.mesh.scale.x / f.near)).toFixed(2); })); check(m + ' 폭탄 판정 ≤ 보이는 크기 ≤ 과일 판정', v[0] <= 1 && v[1] >= 1, v.join(' / ')); }
    await q.click('#go'); await until(q, 38);
    const pk = await q.evaluate(async () => { let m = 0; for (let i = 0; i < 8; i++) { X.slice(X.launch(true)); X.slice(X.launch(false)); for (let k = 0; k < 4; k++) { await new Promise((r) => setTimeout(r, 120)); const f = new Float32Array(16384); __a.getFloatTimeDomainData(f); m = Math.max(m, ...f.map(Math.abs)); } } return +m.toFixed(2); }); check('폭발음과 음악이 겹쳐도 깨지지 않음', pk > .1 && pk < 1, '최대 ' + pk); await done('판정과 소리', q);
  },
  async '화면 크기'() {
    await Promise.all([[1280, 800], [1280, 560], [1024, 768], [768, 1024], [800, 1280], [390, 780], [360, 640], [800, 360], [1920, 1000]].map(async ([w, h]) => {
      const p = await open({ w, h, save: { stars: 1280, best: [10, 20, 30, 40, 150], blade: 4, lv4: 4 } }), out = [];
      const look = async (n) => out.push(...(await p.evaluate(() => {
        const v = (e) => e.getClientRects().length, i = document.querySelector('.aiedu-home').getBoundingClientRect(), r = [];
        document.querySelectorAll('#bar button,#bar a,#bar span,#bar h1,.btn').forEach((e) => { if (!v(e)) return; const b = e.getBoundingClientRect(), id = e.id || e.tagName; if (b.left < i.right && b.top < i.bottom) r.push(id + ' 가 복귀 아이콘과 겹침'); if (b.left < 0 || b.right > innerWidth + 1 || b.bottom > innerHeight + 1) r.push(id + ' 가 화면 밖'); if (/^(BUTTON|A)$/.test(e.tagName) && (b.height < 43.5 || b.width < 43.5)) r.push(id + ' 가 작음'); });
        const st = document.querySelector('#stars'); if (v(st)) { const g = document.createRange(); g.selectNodeContents(st); if (g.getBoundingClientRect().height > parseFloat(getComputedStyle(st).fontSize) * 1.9) r.push('별 숫자가 두 줄'); }
        if (document.documentElement.scrollHeight > innerHeight) r.push('스크롤'); document.querySelectorAll('.over').forEach((o) => { if (v(o) && o.scrollHeight > o.clientHeight + 1) r.push('안내 화면 넘침 ' + (o.scrollHeight - o.clientHeight)); }); return r;
      })).map((x) => n + ' ' + x));
      await look('시작'); await p.click('#go'); await p.waitForTimeout(150); await look('놀이'); await p.click('#btnPause'); await look('멈춤'); await p.click('#quit');
      await p.evaluate(() => { document.querySelector('#ovT').textContent = '🗡️ 무지개 칼이 열렸어요!'; document.querySelector('#ovS').textContent = '⭐⭐☆'; document.querySelector('#ovP').textContent = '151점!  🏆 최고 151점\n🍉 자른 과일 120  ✨ 최고 콤보 5  💣 12\n💀 매우 어려움 40점부터 보너스 ⭐ +3'; document.querySelector('#go').textContent = '다음 판'; }); await look('결과');
      await p.evaluate(() => { document.querySelector('#over').hidden = true; document.querySelector('#ask').hidden = false; }); await look('지우기');
      check(`${w}×${h}`, !out.length, out.join(', ') || undefined); await done(`${w}×${h}`, p);
    }));
  },
};

(async () => {
  await new Promise((r) => server.listen(0, '127.0.0.1', r)); base = `http://127.0.0.1:${server.address().port}/funin/`;
  browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
  const only = process.argv[2], list = Object.entries(TESTS).filter(([n]) => !only || n.includes(only)); let next = 0;
  await Promise.all([0, 1, 2].map(async () => { while (next < list.length) { const [n, f] = list[next++]; try { await f(); } catch (e) { check(n, false, String(e.message || e).split('\n')[0]); } } }));
  await browser.close(); server.close(); console.log(bad ? `\n실패 ${bad}개` : '\n모두 통과'); process.exit(bad ? 1 : 0);
})();
