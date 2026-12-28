// 숫자 합치기 시험: python3 tests/runner.py merge
const task = await createTaskSpace("game room merge __RUN__");
const page = task.page("p1");
const B = "http://127.0.0.1:__PORT__", SHOT = "__SHOT__/";
let pass = 0, fail = 0;
const ok = (name, cond, info) => { cond ? pass++ : fail++; console.log((cond ? "PASS  " : "FAIL  ") + name + (cond ? "" : "  " + JSON.stringify(info))); };
const sleep = ms => page.evaluate(ms => new Promise(r => setTimeout(r, ms)), ms);
const center = sel => page.evaluate(sel => { const r = document.querySelector(sel).getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; }, sel);
const mouse = (type, x, y, buttons = 1) => page.cdp("Input.dispatchMouseEvent", { type, x, y, button: "left", buttons, clickCount: 1 });
const click = async sel => { const c = await center(sel); await mouse("mousePressed", c.x, c.y); await mouse("mouseReleased", c.x, c.y, 0); };
const touch = (type, p) => page.cdp("Input.dispatchTouchEvent", { type, touchPoints: p ? [{ x: p.x, y: p.y, id: 1 }] : [] });
const shot = async name => { try { await page.screenshot({ path: SHOT + name }); } catch (e) { console.log("shot failed", name); } };
const KEYS = ["lang", "merge.best"];
const HOOK = `
  const setB = rows => { cells = rows.map((row, r) => row.map((v, c) => v ? { v, r, c, fr: r, fc: c, fresh: false, merged: false } : null)); ghosts = []; state = 'playing'; overT = 0; };
  const getB = skip => cells.map(row => row.map(t => t && !(skip && t.fresh) ? t.v : 0).join()).join('|');
  const sum = () => tilesOf().reduce((a, t) => a + t.v, 0);
  window.__t = { ev: c => eval(c) };
`;
const load = async () => {
  await page.cdp("Network.setBlockedURLs", { urls: [] });
  await page.goto(B + "/merge/index.html");
  await page.evaluate(async keys => { keys.forEach(k => localStorage.removeItem("gr." + k)); sessionStorage.src = await (await fetch("game.js", { cache: "no-store" })).text(); }, KEYS);
  await page.cdp("Network.setBlockedURLs", { urls: ["*/merge/game.js"] });
  await page.reload();
  await page.evaluate(hook => {
    window.__errs = []; addEventListener("error", e => __errs.push(String(e.message)));
    const patched = sessionStorage.src.replace(/hud\(\);\s*requestAnimationFrame\(frame\);\s*\}\)\(\);\s*$/, m => hook + m);
    if (!patched.includes("window.__t")) throw new Error("patch failed");
    (0, eval)(patched);                       // 게임 원본을 그대로 실행하고 시험 도구만 덧붙인다
  }, HOOK);
  await sleep(250);
};
const C = code => page.evaluate(c => __t.ev(c), `(() => { ${code} })()`);
const key = (code, type = "keydown", repeat = false) => page.evaluate(({ code, type, repeat }) => !dispatchEvent(new KeyboardEvent(type, { code, repeat, bubbles: true, cancelable: true })), { code, type, repeat });
const mobile = async on => {
  if (on) {
    await page.cdp("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 2, mobile: false });
    await page.cdp("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 5 });
  } else {
    await page.cdp("Emulation.setTouchEmulationEnabled", { enabled: false });
    await page.cdp("Emulation.clearDeviceMetricsOverride");
  }
};
await page.cdp("Network.enable");
await page.cdp("Network.setCacheDisabled", { cacheDisabled: true });
await mobile(false);

console.log("== 숫자 합치기");
await load();
let r = await page.evaluate(() => {
  const cv = document.getElementById("field").getBoundingClientRect(), st = document.getElementById("btnStart").getBoundingClientRect();
  return { title: document.title, tab: document.querySelector("h1.tab").textContent, start: document.getElementById("popStart").classList.contains("show"), state: __t.ev("state"), sq: Math.abs(cv.width - cv.height) < 1, w: Math.round(cv.width), startBottom: Math.round(st.bottom), vh: innerHeight,
    hud: ["score", "best", "top"].map(id => document.getElementById(id).textContent).join(), errs: __errs };
});
ok("첫 화면: 시작 안내, 정사각 판, 점수 0·최고 0·최고 타일 2", r.title === "Number Merge - Game Room" && r.tab === "Number Merge" && r.start && r.state === "ready" && r.sq && r.w > 250 && r.startBottom <= r.vh && r.hud === "0,0,2" && !r.errs.length, r);
await shot("merge-menu.png");
const before = await C(`move('left'); return [state, cells === undefined].join()`);
await click("#btnStart");
await sleep(100);
r = await C(`const t = tilesOf(); return { before: ${JSON.stringify(before)}, state, n: t.length, vals: t.every(x => x.v === 2 || x.v === 4), score, pop: document.getElementById('popStart').classList.contains('show'), top: document.getElementById('top').textContent === String(Math.max(...t.map(x => x.v))) }`);
ok("시작 전에는 밀리지 않고, 시작 버튼(실제 클릭)을 누르면 타일 2개(2 또는 4)로 시작", r.before === "ready,true" && r.state === "playing" && r.n === 2 && r.vals && r.score === 0 && !r.pop && r.top, r);

// 밀기와 합치기
r = await C(`
  const out = {}, run = (rows, dir) => { setB(rows); const s0 = score, n0 = tilesOf().length; move(dir); const f = tilesOf().filter(t => t.fresh); return [getB(true), score - s0, f.length, f.every(t => t.v === 2 || t.v === 4), tilesOf().length].join(' '); };
  out.left = run([[2, 2, 0, 0], [2, 2, 2, 2], [4, 4, 8, 0], [2, 0, 0, 2]], 'left');
  out.right = run([[2, 2, 4, 0], [2, 2, 2, 0], [0, 0, 0, 0], [0, 0, 0, 0]], 'right');
  out.up = run([[2, 0, 0, 0], [2, 0, 0, 0], [4, 0, 0, 0], [4, 0, 0, 0]], 'up');
  out.down = run([[2, 0, 0, 16], [2, 0, 0, 0], [4, 0, 0, 16], [4, 0, 0, 32]], 'down');
  out.three = run([[2, 2, 2, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]], 'left');
  out.chain = run([[4, 4, 8, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]], 'left');
  out.gap = run([[2, 0, 0, 2], [0, 4, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]], 'right');
  return out;`);
ok("왼쪽으로 밀기: 벽 쪽부터 같은 숫자끼리 합쳐지고 점수는 합쳐진 숫자만큼", r.left === "4,0,0,0|4,4,0,0|8,8,0,0|4,0,0,0 24 1 true 7", r);
ok("오른쪽·위·아래로 밀기", r.right === "0,0,4,4|0,0,2,4|0,0,0,0|0,0,0,0 8 1 true 5" && r.up === "4,0,0,0|8,0,0,0|0,0,0,0|0,0,0,0 12 1 true 3" && r.down === "0,0,0,0|0,0,0,0|4,0,0,32|8,0,0,32 44 1 true 5", r);
ok("한 번 밀 때 한 타일은 한 번만 합쳐짐(2,2,2 → 4,2 / 4,4,8 → 8,8), 빈칸을 건너서도 합쳐짐", r.three === "4,2,0,0|0,0,0,0|0,0,0,0|0,0,0,0 4 1 true 3" && r.chain === "8,8,0,0|0,0,0,0|0,0,0,0|0,0,0,0 8 1 true 3" && r.gap === "0,0,0,4|0,0,0,4|0,0,0,0|0,0,0,0 4 1 true 3", r);
r = await C(`
  setB([[2, 4, 0, 0], [4, 2, 0, 0], [8, 0, 0, 0], [2, 4, 8, 0]]); const s0 = score, b0 = getB(); move('left');
  const same = [getB() === b0, score === s0, tilesOf().length].join();
  setB([[2, 2, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]]); move('left');
  const g = ghosts.length, m = cells[0][0].merged, fresh = tilesOf().filter(t => t.fresh).length, a0 = animT; const f = tilesOf().find(t => t.fresh); const free = !(f.r === 0 && f.c === 0);
  f.v = 16; move('up'); return { same, anim: [g, m, fresh, a0, free].join(), settled: [ghosts.length, tilesOf().filter(t => t.merged).length].join() };`);
ok("움직일 타일이 없는 방향으로 밀면 아무 일도 없음(새 타일도 안 나옴)", r.same === "true,true,8", r);
ok("민 뒤 새 타일 1개가 빈칸에 나오고, 연출 도중 다시 밀어도 판이 정리된 상태에서 이어짐", r.anim === "1,true,1,0,true" && r.settled === "0,0", r);
r = await C(`
  let four = 0, badCell = 0; const n = 4000;
  for (let i = 0; i < n; i++) { const rows = [[8, 16, 8, 16], [16, 8, 16, 8], [8, 16, 8, 16], [16, 8, 16, 8]]; const rr = i % 4, cc = (i >> 2) % 4; rows[rr][cc] = 0; setB(rows); spawn(); const t = cells[rr][cc]; if (!t || !t.fresh) badCell++; else if (t.v === 4) four++; else if (t.v !== 2) badCell++; }
  return { rate: four / n, badCell };`);
ok("새 타일은 항상 빈칸에, 2가 약 90%·4가 약 10%", r.badCell === 0 && r.rate > 0.07 && r.rate < 0.13, r);

// 점수, 최고 기록, 최고 타일
r = await C(`
  start(); score = 0; best = 100; setB([[64, 64, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]]); top = 64; move('left');
  const a = [score, top, best, localStorage.getItem('gr.merge.best'), document.getElementById('score').textContent, document.getElementById('top').textContent, document.getElementById('best').textContent].join();
  score = 50; best = 5000; setB([[2, 2, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]]); move('left');
  return { a, b: [score, best, document.getElementById('best').textContent].join() };`);
ok("점수·최고 타일 표시, 최고 점수를 넘으면 바로 저장", r.a === "128,128,128,128,128,128,128" && r.b === "54,5000,5000", r);

// 게임 오버
r = await C(`
  start(); score = 300; best = 1000; top = 128; setB([[0, 8, 16, 32], [64, 128, 8, 16], [32, 16, 64, 128], [8, 32, 16, 8]]); move('left');
  const a = [state, tilesOf().length, document.getElementById('popOver').classList.contains('show')].join(); const b0 = getB(); move('up'); move('right');
  return { a, frozen: getB() === b0 };`);
await key("Space");
const early = await C(`return state`);
await sleep(1000);
let r2 = await page.evaluate(() => ({ pop: document.getElementById("popOver").classList.contains("show"), txt: ["overScore", "overBest", "overTop"].map(id => document.getElementById(id).textContent).join() }));
ok("판이 가득 차고 합칠 곳이 없으면 게임 오버: 0.7초 뒤 결과 창(점수·최고 점수·최고 타일), 그 뒤로는 밀리지 않음", r.a === "over,16,false" && r.frozen && early === "over" && r2.pop && r2.txt === "300,1000,128", { r, early, r2 });
await shot("merge-over.png");
r = await C(`setB([[2, 4, 2, 4], [4, 2, 4, 2], [2, 4, 2, 4], [4, 2, 4, 0]]); move('right'); const a = state; setB([[2, 4, 2, 4], [4, 2, 4, 2], [2, 4, 2, 4], [4, 2, 8, 8]]); return [a, canMove()].join()`);
ok("판이 가득 차도 합칠 수 있는 이웃이 있으면 계속", r.split(",")[1] === "true", r);
await C(`state = 'over'; overT = 0; return 1`);
await page.evaluate(() => document.querySelector("#popOver [data-restart]").click());
r = await C(`return [state, score, tilesOf().length, document.getElementById('popOver').classList.contains('show'), document.getElementById('score').textContent].join()`);
ok("결과 창의 다시 하기: 점수 0, 타일 2개로 새 판", r === "playing,0,2,false,0", r);

// 일시정지와 키
await page.evaluate(() => document.getElementById("btnPause").click());
r = await C(`const b0 = getB(); move('left'); move('up'); move('right'); move('down'); return [state, document.getElementById('popPause').classList.contains('show'), getB() === b0].join()`);
await page.evaluate(() => document.getElementById("btnResume").click());
let p2 = await C(`return [state, document.getElementById('popPause').classList.contains('show')].join()`);
const sp = await key("Space"); let p3 = await C(`return state`);
await key("Space", "keydown", true); let p4 = await C(`return state`);
await key("Space"); let p5 = await C(`return state`);
ok("일시정지 버튼·스페이스: 멈춘 동안에는 밀리지 않고, 다시 누르면 계속(키 반복은 무시)", r === "paused,true,true" && p2 === "playing,false" && sp === true && p3 === "paused" && p4 === "paused" && p5 === "playing", { r, p2, sp, p3, p4, p5 });
await C(`score = 77; state = 'playing'; setPaused(true); return 1`);
await page.evaluate(() => document.querySelector("#popPause [data-restart]").click());
r = await C(`return [state, score, tilesOf().length, document.getElementById('popPause').classList.contains('show')].join()`);
ok("일시정지 창의 다시 하기", r === "playing,0,2,false", r);
const kres = [];
for (const [code, exp] of [["ArrowLeft", "0,0,0,0|2,0,0,0|0,0,0,0|0,0,0,0"], ["ArrowRight", "0,0,0,0|0,0,0,2|0,0,0,0|0,0,0,0"], ["ArrowDown", "0,0,0,0|0,0,0,0|0,0,0,0|0,2,0,0"], ["ArrowUp", "0,2,0,0|0,0,0,0|0,0,0,0|0,0,0,0"], ["KeyA", "0,0,0,0|2,0,0,0|0,0,0,0|0,0,0,0"], ["KeyD", "0,0,0,0|0,0,0,2|0,0,0,0|0,0,0,0"], ["KeyS", "0,0,0,0|0,0,0,0|0,0,0,0|0,2,0,0"], ["KeyW", "0,2,0,0|0,0,0,0|0,0,0,0|0,0,0,0"]]) {
  await C(`setB([[0, 0, 0, 0], [0, 2, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]]); return 1`);
  const pd = await key(code);
  const b = await C(`return getB(true)`);
  kres.push((b === exp) + ":" + pd);
}
ok("방향키·WASD로 밀기, 방향키는 화면 스크롤을 막음", kres.join() === "true:true,true:true,true:true,true:true,true:true,true:true,true:true,true:true", kres);

// 마우스로 끌기
const cv = await center("#field");
const drag = async (dx, dy, more) => {
  await C(`setB([[0, 0, 0, 0], [0, 2, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]]); window.__n = 0; return 1`);
  await mouse("mousePressed", cv.x, cv.y);
  for (let i = 1; i <= 6; i++) await mouse("mouseMoved", cv.x + dx * i / 6, cv.y + dy * i / 6);
  if (more) for (let i = 1; i <= 6; i++) await mouse("mouseMoved", cv.x + dx + dx * i / 6, cv.y + dy + dy * i / 6);
  await mouse("mouseReleased", cv.x + dx, cv.y + dy, 0);
  return C(`return getB(true) + ' ' + tilesOf().length`);
};
const d1 = await drag(70, 8), d2 = await drag(-70, -10), d3 = await drag(6, 70), d4 = await drag(-9, -70), d5 = await drag(20, 5), d6 = await drag(90, 0, true);
ok("끌어서 밀기(마우스): 네 방향, 28px보다 짧게 끌면 무시, 한 번 끌면 한 번만 밀림", d1 === "0,0,0,0|0,0,0,2|0,0,0,0|0,0,0,0 2" && d2 === "0,0,0,0|2,0,0,0|0,0,0,0|0,0,0,0 2" && d3 === "0,0,0,0|0,0,0,0|0,0,0,0|0,2,0,0 2" && d4 === "0,2,0,0|0,0,0,0|0,0,0,0|0,0,0,0 2" && d5 === "0,0,0,0|0,2,0,0|0,0,0,0|0,0,0,0 1" && d6 === "0,0,0,0|0,0,0,2|0,0,0,0|0,0,0,0 2", { d1, d2, d3, d4, d5, d6 });

// 무작위 장시간 실행
r = await C(`
  const dirs = ['left', 'right', 'up', 'down'], st = { moves: 0, overs: 0, bad: [], maxTop: 0, maxScore: 0 };
  start();
  for (let i = 0; i < 60000 && !st.bad.length; i++) {
    if (state === 'over') { st.overs++; if (canMove()) st.bad.push('over but can move'); st.maxScore = Math.max(st.maxScore, score); start(); }
    const s0 = sum(), sc0 = score, n0 = tilesOf().length, b0 = getB();
    try { move(dirs[Math.random() * 4 | 0]); update(0.03); if (i % 50 === 0) draw(); } catch (e) { st.bad.push(String(e.stack || e).slice(0, 200)); break; }
    const ts = tilesOf(), fresh = ts.filter(t => t.fresh);
    if (getB() !== b0) {
      st.moves++;
      if (fresh.length !== 1) st.bad.push('fresh ' + fresh.length);
      else if (sum() !== s0 + fresh[0].v) st.bad.push('sum');
      if (ts.length !== n0 + 1 - ghosts.length) st.bad.push('count');
      if (score - sc0 !== ts.filter(t => t.merged).reduce((a, t) => a + t.v, 0)) st.bad.push('score');
    } else if (score !== sc0 || fresh.length && state !== 'over' && animT === 0) st.bad.push('changed without move');
    for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) { const t = cells[r][c]; if (t && (t.r !== r || t.c !== c || !(t.v >= 2) || (t.v & (t.v - 1)))) st.bad.push('cell'); }
    if (top !== Math.max(top, ...ts.map(t => t.v)) || best < score) st.bad.push('hud');
    st.maxTop = Math.max(st.maxTop, top);
  }
  return st;`);
console.log("      무작위 60,000회 밀기:", JSON.stringify(r));
ok("무작위 60,000회: 오류 없음, 타일 합계·개수·점수가 항상 맞고 끝난 판은 정말 움직일 수 없음", r.bad.length === 0 && r.moves > 30000 && r.overs > 100, r);
r = await page.evaluate(() => __errs);
ok("실행 중 페이지 오류 없음", r.length === 0, r);

await C(`start(); score = 20480; best = 51200; top = 8192; setB([[2, 4, 8, 16], [32, 64, 128, 256], [512, 1024, 2048, 4096], [8192, 16384, 0, 2]]); animT = 1; hud(); return 1`);
await sleep(200); await shot("merge-play.png");

console.log("== 한국어와 로비");
await page.evaluate(() => { localStorage.setItem("gr.lang", JSON.stringify("ko")); localStorage.setItem("gr.merge.best", "4321"); });
await page.cdp("Network.setBlockedURLs", { urls: [] });
await page.goto(B + "/merge/index.html");
await sleep(300);
r = await page.evaluate(() => ({ title: document.title, tab: document.querySelector("h1.tab").textContent, goal: document.querySelector("[data-i18n=mergeGoal]").textContent, keys: document.querySelector("[data-i18n=mergeKeys]").textContent, top: document.querySelector("[data-i18n=topTile]").textContent, best: document.getElementById("best").textContent }));
ok("한국어: 제목·설명·조작 안내, 저장된 최고 점수 표시", r.title === "숫자 합치기 - 게임방" && r.tab === "숫자 합치기" && r.goal.includes("합쳐집니다") && r.keys.includes("밀기") && r.top === "최고 타일" && r.best === "4321", r);
await page.goto(B + "/index.html");
await sleep(300);
r = await page.evaluate(() => ({ cards: [...document.querySelectorAll("a.card")].map(a => a.getAttribute("href") + ":" + a.querySelector("h2").textContent), best: document.getElementById("bestMerge").textContent }));
ok("로비: 숫자 합치기 카드(9번째)와 최고 점수", r.cards.length === __GAMES__ && r.cards[8] === "merge/index.html:숫자 합치기" && r.best === "4321", r);
await page.evaluate(() => document.querySelector('a.card[href="merge/index.html"]').scrollIntoView({ block: "center" }));
await sleep(150); await shot("merge-lobby.png");

console.log("== 휴대폰 화면");
await mobile(true);
await page.evaluate(() => localStorage.setItem("gr.lang", JSON.stringify("en")));
await load();
r = await page.evaluate(() => {
  const q = s => { const b = document.querySelector(s).getBoundingClientRect(); return { l: Math.round(b.left), t: Math.round(b.top), r: Math.round(b.right), b: Math.round(b.bottom), w: Math.round(b.width) }; };
  return { touch: document.body.classList.contains("touch"), cv: q("#field"), start: q("#btnStart"), scrollW: document.documentElement.scrollWidth, scrollH: document.documentElement.scrollHeight, vh: innerHeight,
    keysPc: getComputedStyle(document.querySelector(".keys-pc")).display, keysTouch: getComputedStyle(document.querySelector(".keys-touch")).display, ta: getComputedStyle(document.querySelector(".stage")).touchAction };
});
console.log("      배치:", JSON.stringify(r));
ok("휴대폰: 판이 화면 폭에 맞고 넘침 없음, 밀기 안내 문구, 판 주변은 브라우저 스크롤 대신 밀기 입력", r.touch && r.cv.l >= 0 && r.cv.r <= 390 && r.cv.w >= 340 && r.cv.b <= 844 && r.scrollW <= 390 && r.scrollH <= r.vh && r.start.b <= 844 && r.keysPc === "none" && r.keysTouch === "block" && r.ta === "none", r);
await shot("m-merge-menu.png");
let c = await center("#btnStart");
await touch("touchStart", c); await touch("touchEnd");
await sleep(200);
const started = await C(`return state`);
const fc = await center("#field");
const swipe = async (x0, y0, dx, dy) => {
  await C(`setB([[0, 0, 0, 0], [0, 2, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]]); return 1`);
  await touch("touchStart", { x: x0, y: y0 });
  for (let i = 1; i <= 5; i++) await touch("touchMove", { x: x0 + dx * i / 5, y: y0 + dy * i / 5 });
  await touch("touchEnd");
  return C(`return getB(true)`);
};
const s1 = await swipe(fc.x, fc.y, 80, 5), s2 = await swipe(fc.x, fc.y, -5, 80), s3 = await swipe(fc.x, fc.y + 230, -80, 0), s4 = await swipe(fc.x, fc.y, 0, -80);
ok("터치: 시작 버튼, 판 위·판 아래 빈 곳에서 손가락으로 밀기", started === "playing" && s1 === "0,0,0,0|0,0,0,2|0,0,0,0|0,0,0,0" && s2 === "0,0,0,0|0,0,0,0|0,0,0,0|0,2,0,0" && s3 === "0,0,0,0|2,0,0,0|0,0,0,0|0,0,0,0" && s4 === "0,2,0,0|0,0,0,0|0,0,0,0|0,0,0,0", { started, s1, s2, s3, s4 });
await C(`start(); score = 1236; best = 5120; top = 256; setB([[2, 4, 8, 16], [0, 2, 32, 64], [0, 0, 4, 128], [0, 0, 2, 256]]); animT = 1; hud(); return 1`);
await sleep(200); await shot("m-merge.png");
await mobile(false);
await page.evaluate(keys => keys.forEach(k => localStorage.removeItem("gr." + k)), KEYS);

console.log(`\nRESULT: ${pass} passed, ${fail} failed`);
await task.finish({ keep: [] });
