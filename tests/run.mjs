// 끝없는 달리기 시험: python3 tests/runner.py run
const task = await createTaskSpace("game room run __RUN__");
const page = task.page("p1");
const B = "http://127.0.0.1:__PORT__", SHOT = "__SHOT__/";
let pass = 0, fail = 0;
const ok = (name, cond, info) => { cond ? pass++ : fail++; console.log((cond ? "PASS  " : "FAIL  ") + name + (cond ? "" : "  " + JSON.stringify(info))); };
const sleep = ms => page.evaluate(ms => new Promise(r => setTimeout(r, ms)), ms);
const center = sel => page.evaluate(sel => { const r = document.querySelector(sel).getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; }, sel);
const mouse = (type, x, y) => page.cdp("Input.dispatchMouseEvent", { type, x, y, button: "left", buttons: type === "mousePressed" ? 1 : 0, clickCount: 1 });
const click = async sel => { const c = await center(sel); await mouse("mousePressed", c.x, c.y); await mouse("mouseReleased", c.x, c.y); };
const touch = (type, p) => page.cdp("Input.dispatchTouchEvent", { type, touchPoints: p ? [{ x: p.x, y: p.y, id: 1 }] : [] });
const shot = async name => { try { await page.screenshot({ path: SHOT + name }); } catch (e) { console.log("shot failed", name); } };
const KEYS = ["lang", "run.best"];
const HOOK = `
  const sim = sec => { for (let i = 0, n = Math.round(sec / STEP); i < n; i++) step(STEP); };
  const clear = () => { things = []; coins = []; nextAt = 1e9; };
  const bot = () => { const o = things.find(o => o.kind !== 'bird' && o.x + o.w > PX - PW / 2); if (o && onGround && o.x + o.w / 2 - PX <= speed * AIR / 2) jump(); };
  window.__t = { ev: c => eval(c) };
`;
const load = async () => {
  await page.cdp("Network.setBlockedURLs", { urls: [] });
  await page.goto(B + "/run/index.html");
  await page.evaluate(async keys => { keys.forEach(k => localStorage.removeItem("gr." + k)); sessionStorage.src = await (await fetch("game.js", { cache: "no-store" })).text(); }, KEYS);
  await page.cdp("Network.setBlockedURLs", { urls: ["*/run/game.js"] });
  await page.reload();
  await page.evaluate(hook => {
    window.__errs = []; addEventListener("error", e => __errs.push(String(e.message)));
    const src = sessionStorage.src, loop = "rest -= STEP) step(STEP);";
    if (!src.includes(loop)) throw new Error("loop patch failed");
    const patched = src.replace(loop, "rest -= STEP) if (!window.__hold) step(STEP);").replace(/hud\(\);\s*requestAnimationFrame\(frame\);\s*\}\)\(\);\s*$/, m => hook + m);
    if (!patched.includes("window.__t")) throw new Error("patch failed");
    window.__hold = true;                    // 시간은 시험이 직접 흘린다
    (0, eval)(patched);                      // 게임 원본을 그대로 실행하고 시험 도구만 덧붙인다
  }, HOOK);
  await sleep(250);
};
const C = code => page.evaluate(c => __t.ev(c), `(() => { ${code} })()`);
const key = (code, repeat = false) => page.evaluate(({ code, repeat }) => !dispatchEvent(new KeyboardEvent("keydown", { code, repeat, bubbles: true, cancelable: true })), { code, repeat });
const pop = id => page.evaluate(id => document.getElementById(id).classList.contains("show"), id);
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

console.log("== 끝없는 달리기");
await load();
let r = await page.evaluate(() => {
  const cv = document.getElementById("field").getBoundingClientRect(), st = document.getElementById("btnStart").getBoundingClientRect();
  return { title: document.title, start: document.getElementById("popStart").classList.contains("show"), state: __t.ev("state"), ratio: cv.width / cv.height, startBottom: st.bottom, vh: innerHeight, hud: ["score", "best", "stars"].map(id => document.getElementById(id).textContent).join(), pad: getComputedStyle(document.querySelector(".pad")).display, errs: __errs };
});
ok("첫 화면: 시작 안내, 4:3 화면, 점수·최고·별 0, PC에서는 패드 숨김", r.title === "Endless Dash - Game Room" && r.start && r.state === "ready" && Math.abs(r.ratio - 4 / 3) < 0.01 && r.startBottom <= r.vh && r.hud === "0,0,0" && r.pad === "none" && !r.errs.length, r);
await shot("dash-menu.png");
await click("#btnStart");
r = await C(`sim(1); const a = [state, things.length]; sim(0.3); return [...a, things.length].join()`);
ok("시작 버튼(실제 클릭): 달리기 시작, 처음 1.2초는 빈 길, 그 뒤 장애물 등장", r === "playing,0,1" && !(await pop("popStart")), r);

// 점프
r = await C(`
  start(); clear(); jump(); let high = y, t = 0, left = false;
  while (t < 2) { step(STEP); t += STEP; high = Math.min(high, y); if (!onGround) left = true; if (left && onGround) break; }
  return { apex: GROUND - high, air: t, land: y === GROUND };`);
ok("점프 한 번: 높이 약 111px, 공중에 약 0.64초 뒤 땅에 착지", r.apex > 105 && r.apex < 116 && r.air > 0.6 && r.air < 0.68 && r.land, r);
r = await C(`
  start(); clear(); jump(); sim(0.2); const v0 = vy; jump(); sim(STEP); const twice = vy < v0; sim(1);
  const again = early => { start(); clear(); jump(); sim(AIR - early); jump(); sim(early + 0.05); return !onGround; };
  const late = again(0.06), tooEarly = again(0.25);
  start(); clear(); things = [{ kind: 'pit', x: PX - 3, w: 400 }]; sim(0.03); jump(); sim(STEP); const coy = vy < 0;
  start(); clear(); things = [{ kind: 'pit', x: PX - 3, w: 400 }]; sim(0.09); jump(); sim(STEP); const noCoy = vy > 0;
  return [twice, late, tooEarly, coy, noCoy].join();`);
ok("공중 재점프 없음, 착지 직전 입력은 기억, 너무 이른 입력은 무시, 가장자리를 0.06초 안에 벗어나면 점프 가능", r === "false,true,false,true,true", r);

// 속도
r = await C(`start(); clear(); const a = speed; sim(10); const b = speed; sim(100); return [a, Math.round(b), speed].join()`);
ok("속도: 220px/s에서 1초마다 4씩 빨라져 460에서 멈춤", r === "220,260,460", r);

// 충돌
const crash = (kind, jumpAt) => C(`
  start(); clear(); things = [{ kind: '${kind}', x: 200, w: KINDS['${kind}'].w || 80 }];
  for (let i = 0; i < 240 && state === 'playing'; i++) { ${jumpAt ? `if (things[0] && onGround && things[0].x + things[0].w / 2 - PX <= speed * AIR / 2) jump();` : ""} step(STEP); }
  if (state !== 'playing') sim(1);
  return state;`);
const stay = {}, hop = {};
for (const k of ["rock", "crate", "pit", "bird"]) { stay[k] = await crash(k, false); hop[k] = await crash(k, true); }
ok("뛰지 않으면: 바위·상자에 부딪히고 구멍에 빠지며, 새 밑은 그냥 지나감", stay.rock === "over" && stay.crate === "over" && stay.pit === "over" && stay.bird === "playing", stay);
ok("제때 뛰면: 바위·상자·구멍을 넘고, 새도 정확히 맞추면 넘음", ["rock", "crate", "pit", "bird"].every(k => hop[k] === "playing"), hop);
r = await C(`start(); clear(); things = [{ kind: 'bird', x: 103, w: 34 }]; jump(); sim(0.5); return state`);
ok("새 바로 앞에서 뛰면 부딪힘", r === "dead" || r === "over", r);
r = await C(`start(); clear(); things = [{ kind: 'pit', x: PX - 10, w: 90 }]; sim(0.2); const a = [state, y > GROUND + 14]; sim(1); return [...a, state].join()`);
ok("구멍에 빠지면 아래로 떨어진 뒤 게임 오버", r === "falling,true,over", r);
r = await C(`start(); clear(); things = [{ kind: 'pit', x: 130, w: 60 }]; let i = 0; while (state === 'playing' && i++ < 300) step(STEP); return state`);
ok("좁은 구멍도 뛰지 않고 달려서는 건널 수 없음", r === "falling", r);
r = await C(`
  start(); clear(); speed = 460; things = [{ kind: 'pit', x: 200, w: 56 }]; let i = 0; while (state === 'playing' && i++ < 300) step(STEP); return state`);
ok("최고 속도에서 가장 좁은 구멍도 뛰어야 건넘", r === "falling", r);

// 별, 점수, 최고 기록
r = await C(`
  start(); clear(); sim(1); const s0 = score; coins = [{ x: PX + 40, y: GROUND - 18 }]; sim(0.4);
  return { s0, stars, score, dist: Math.floor(dist / UNIT), shown: ['score', 'stars', 'best'].map(id => +document.getElementById(id).textContent) };`);
ok("별을 주우면 +10점, 점수는 달린 거리 + 별", r.stars === 1 && r.score === r.dist + 10 && r.shown[0] === r.score && r.shown[1] === 1 && r.shown[2] === r.score, r);
await C(`best = 5; GR.store.set('run.best', 5); start(); clear(); sim(2); things = [{ kind: 'rock', x: PX - 5, w: 26 }]; step(STEP); return 1`);
const early = await C(`return [state, score, document.getElementById('popOver').classList.contains('show')].join()`);
await key("Space");
const still = await C(`return state`);
await C(`sim(0.8); return 1`);
r = await page.evaluate(() => ({ pop: document.getElementById("popOver").classList.contains("show"), txt: ["overScore", "overBest", "overStars"].map(id => document.getElementById(id).textContent), saved: localStorage.getItem("gr.run.best") }));
ok("부딪히면 0.7초 뒤 결과 창(점수·최고·별), 최고 점수 저장, 그 사이 스페이스는 무시", early.startsWith("dead,") && early.endsWith(",false") && still === "dead" && r.pop && r.txt[0] === r.txt[1] && +r.txt[0] > 5 && r.saved === r.txt[0], { early, still, r });
await shot("dash-over.png");
await click("#popOver [data-restart]");
r = await C(`return [state, score, stars, things.length, speed, y === GROUND].join()`);
ok("다시 하기: 점수·속도·장애물 초기화", r === "playing,0,0,0,220,true" && !(await pop("popOver")), r);
await C(`things = [{ kind: 'rock', x: PX - 5, w: 26 }]; step(STEP); sim(1); return 1`);
await key("Space");
ok("게임 오버 뒤 스페이스로 바로 다시 시작", await C(`return state`) === "playing" && !(await pop("popOver")), 0);

// 장애물 배치 규칙 (봇이 오래 달리며 검사)
r = await C(`
  const out = { runs: 0, died: [], bad: [], kinds: {}, earlyBird: 0, max: 0, stars: 0 };
  for (let run = 0; run < 8; run++) {
    start(); out.runs++;
    let prev = null;
    for (let i = 0; i < 180 / STEP; i++) {           // 한 판 3분
      bot(); const n = things.length, sc = score, sp = speed; step(STEP);
      const o = things[things.length - 1];
      if (o && o !== prev) {
        out.kinds[o.kind] = (out.kinds[o.kind] || 0) + 1;
        if (o.kind === 'bird' && sc < BIRD_FROM) out.earlyBird++;
        if (o.kind === 'pit' && (o.w < 56 || o.w > Math.min(110, speed * 0.42) + 0.01)) out.bad.push('pit ' + o.w);
        if (prev) { const gap = o.x - (prev.x + prev.w); if (gap < sp * (AIR + 0.3) - 6) out.bad.push('gap ' + gap.toFixed(1) + ' at ' + sp.toFixed(0)); }
        prev = o;
      }
      if (state !== 'playing') { out.died.push([run, +(i * STEP).toFixed(2), Math.round(speed), prev.kind]); break; }
    }
    out.max = Math.max(out.max, score); out.stars += stars;
  }
  out.bad = out.bad.slice(0, 5); return out;`);
console.log("      봇 8판(판마다 3분):", JSON.stringify(r));
ok("제때 뛰기만 하면 최고 속도까지 3분씩 8판을 한 번도 죽지 않음(피할 수 없는 배치 없음)", r.died.length === 0, r);
ok("장애물 4종이 모두 나오고, 새는 150점부터, 구멍 폭과 최소 간격 지킴", ["rock", "crate", "pit", "bird"].every(k => r.kinds[k] > 20) && r.earlyBird === 0 && r.bad.length === 0, r);

// 일시정지
await C(`start(); sim(1); return 1`);
await click("#btnPause");
r = await C(`const d = dist; jump(); sim(1); return [state, dist === d, document.getElementById('popPause').classList.contains('show')].join()`);
await click("#btnResume");
let p2 = await C(`return state`);
await key("KeyP"); let p3 = await C(`return state`); await key("KeyP"); let p4 = await C(`return state`);
await key("Escape"); let p5 = await C(`return state`); await key("Space"); let p6 = await C(`return state`);
ok("일시정지 버튼·P·Esc로 멈추고(시간 정지), 다시 누르거나 스페이스로 계속", r === "paused,true,true" && p2 === "playing" && p3 === "paused" && p4 === "playing" && p5 === "paused" && p6 === "playing", { r, p2, p3, p4, p5, p6 });
await page.evaluate(() => { Object.defineProperty(document, "hidden", { configurable: true, get: () => true }); document.dispatchEvent(new Event("visibilitychange")); delete document.hidden; });
ok("다른 탭으로 가면 자동 일시정지", await C(`return state`) === "paused", 0);
await C(`start(); clear(); sim(0.1); return 1`);
const prevent = [];
for (const k of ["Space", "ArrowUp", "KeyW"]) { await C(`y = GROUND; vy = 0; onGround = true; buffer = 0; return 1`); prevent.push(await key(k)); prevent.push(await C(`sim(0.05); return y < GROUND`)); }
await C(`sim(1); return 1`);
await key("Space", true);
const rep = await C(`sim(0.05); return y === GROUND`);
ok("스페이스·↑·W로 점프, 화면 스크롤 방지, 키 반복은 무시", prevent.every(Boolean) && rep, { prevent, rep });
await click("#field");
r = await C(`sim(0.05); return y < GROUND`);
ok("화면을 클릭해도 점프", r, r);
r = await page.evaluate(() => __errs);
ok("실행 중 페이지 오류 없음", r.length === 0, r);

// 화면 캡처
await C(`start(); clear(); sim(3); things = [{ kind: 'rock', x: 170, w: 26 }, { kind: 'crate', x: 250, w: 30 }, { kind: 'pit', x: 320, w: 70 }, { kind: 'bird', x: 420, w: 34 }]; coins = [{ x: 205, y: 204 }, { x: 233, y: 196 }, { x: 140, y: 272 }]; jump(); sim(0.25); hud(); return 1`);
await sleep(200); await shot("dash-play.png");

console.log("== 한국어와 로비");
await page.evaluate(() => { localStorage.setItem("gr.lang", JSON.stringify("ko")); localStorage.setItem("gr.run.best", "4321"); });
await page.cdp("Network.setBlockedURLs", { urls: [] });
await page.goto(B + "/run/index.html");
await sleep(300);
r = await page.evaluate(() => ({ title: document.title, tab: document.querySelector("h1.tab").textContent, goal: document.querySelector("[data-i18n=runGoal]").textContent, stars: document.querySelector(".hud [data-i18n=stars]").textContent, best: document.getElementById("best").textContent }));
ok("한국어: 제목·설명·표시, 저장된 최고 점수", r.title === "끝없는 달리기 - 게임방" && r.tab === "끝없는 달리기" && r.goal.includes("뛰어넘") && r.stars === "별" && r.best === "4321", r);
await page.goto(B + "/index.html");
await sleep(300);
r = await page.evaluate(() => ({ cards: [...document.querySelectorAll("a.card")].map(a => a.getAttribute("href") + ":" + a.querySelector("h2").textContent), best: document.getElementById("bestRun").textContent }));
ok("로비: 끝없는 달리기 카드(11번째)와 최고 점수", r.cards.length === __GAMES__ && r.cards[10] === "run/index.html:끝없는 달리기" && r.best === "4321", r);
await page.evaluate(() => document.querySelector('a.card[href="run/index.html"]').scrollIntoView({ block: "center" }));
await sleep(150); await shot("dash-lobby.png");

console.log("== 휴대폰 화면");
await mobile(true);
await page.evaluate(() => localStorage.setItem("gr.lang", JSON.stringify("en")));
await load();
r = await page.evaluate(() => {
  const q = s => { const b = document.querySelector(s).getBoundingClientRect(); return { l: Math.round(b.left), t: Math.round(b.top), r: Math.round(b.right), b: Math.round(b.bottom), w: Math.round(b.width), h: Math.round(b.height) }; };
  return { touch: document.body.classList.contains("touch"), cv: q("#field"), key: q(".pad .key"), start: q("#btnStart"), scrollW: document.documentElement.scrollWidth, scrollH: document.documentElement.scrollHeight, vh: innerHeight,
    keysPc: getComputedStyle(document.querySelector(".keys-pc")).display, keysTouch: getComputedStyle(document.querySelector(".keys-touch")).display };
});
console.log("      배치:", JSON.stringify(r));
ok("휴대폰: 화면과 큰 점프 버튼이 넘침 없이 들어감, 터치 안내", r.touch && r.cv.l >= 0 && r.cv.r <= 390 && r.cv.w >= 340 && r.cv.b <= r.key.t && r.key.b <= 844 && r.key.w >= 300 && r.scrollW <= 390 && r.scrollH <= r.vh && r.keysPc === "none" && r.keysTouch === "block", r);
await shot("m-dash-menu.png");
const tap = async p => { await touch("touchStart", p); await touch("touchEnd"); };
await tap(await center("#btnStart"));
await sleep(200);
await C(`clear(); sim(0.1); return 1`);
await tap(await center("#field"));
const t1 = await C(`sim(0.1); const a = y < GROUND; sim(1); return a`);
await tap(await center(".pad .key"));
const t2 = await C(`sim(0.1); return y < GROUND`);
ok("터치: 시작 버튼, 화면 누르기와 점프 버튼으로 점프", await C(`return state`) === "playing" && t1 && t2, { t1, t2 });
await C(`sim(1); clear(); things = [{ kind: 'crate', x: 220, w: 30 }, { kind: 'bird', x: 380, w: 34 }]; coins = [{ x: 160, y: 272 }, { x: 190, y: 272 }]; hud(); return 1`);
await sleep(200); await shot("m-dash.png");
await mobile(false);
await page.evaluate(keys => keys.forEach(k => localStorage.removeItem("gr." + k)), KEYS);

console.log(`\nRESULT: ${pass} passed, ${fail} failed`);
await task.finish({ keep: [] });
