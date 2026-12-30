// 탑 쌓기 시험: python3 tests/runner.py tower
const task = await createTaskSpace("game room tower __RUN__");
const page = await task.newPage();
const B = "http://127.0.0.1:__PORT__", SHOT = "__SHOT__/";
let pass = 0, fail = 0;
const ok = (name, cond, info) => { cond ? pass++ : fail++; console.log((cond ? "PASS  " : "FAIL  ") + name + (cond ? "" : "  " + JSON.stringify(info))); };
const sleep = ms => page.evaluate(ms => new Promise(r => setTimeout(r, ms)), ms);
const center = sel => page.evaluate(sel => { const r = document.querySelector(sel).getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; }, sel);
const mouse = (type, x, y) => page.cdp("Input.dispatchMouseEvent", { type, x, y, button: "left", buttons: type === "mousePressed" ? 1 : 0, clickCount: 1 });
const click = async sel => { const c = await center(sel); await mouse("mousePressed", c.x, c.y); await mouse("mouseReleased", c.x, c.y); };
const touch = (type, p) => page.cdp("Input.dispatchTouchEvent", { type, touchPoints: p ? [{ x: p.x, y: p.y, id: 1 }] : [] });
const shot = async name => { try { await page.screenshot({ path: SHOT + name }); } catch (e) { console.log("shot failed", name); } };
const KEYS = ["lang", "tower.best"];
const HOOK = `
  const sim = sec => { for (let i = 0, n = Math.round(sec / STEP); i < n; i++) step(STEP); };
  const put = off => { age = LOCK; mover.x = floors[count].x + off; drop(); };   // 탑에서 off px 어긋나게 멈춘다
  window.__t = { ev: c => eval(c) };
`;
const load = async () => {
  await page.cdp("Network.setBlockedURLs", { urls: [] });
  await page.goto(B + "/tower/index.html");
  await page.evaluate(async keys => { keys.forEach(k => localStorage.removeItem("gr." + k)); sessionStorage.src = await (await fetch("game.js", { cache: "no-store" })).text(); }, KEYS);
  await page.cdp("Network.setBlockedURLs", { urls: ["*/tower/game.js"] });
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

console.log("== 탑 쌓기");
await load();
let r = await page.evaluate(() => ({ title: document.title, start: document.getElementById("popStart").classList.contains("show"), state: __t.ev("state"), hud: ["score", "best", "perfects"].map(id => document.getElementById(id).textContent).join(), pad: getComputedStyle(document.querySelector(".pad")).display, startBottom: document.getElementById("btnStart").getBoundingClientRect().bottom, vh: innerHeight, errs: __errs }));
ok("첫 화면: 시작 안내, 층·최고·딱 맞음 0, PC에서는 패드 숨김", r.title === "Sky Tower - Game Room" && r.start && r.state === "ready" && r.hud === "0,0,0" && r.pad === "none" && r.startBottom <= r.vh && !r.errs.length, r);
await shot("tower-menu.png");
await click("#btnStart");
ok("시작 버튼(실제 클릭)", await C(`return state`) === "playing" && !(await pop("popStart")), 0);

// 움직임과 속도
r = await C(`
  start(); const x0 = mover.x; sim(0.5); const v = (mover.x - x0) / 0.5; let lo = 999, hi = 0;
  for (let i = 0; i < 1200; i++) { step(STEP); const m = mover.x + mover.w / 2; lo = Math.min(lo, m); hi = Math.max(hi, m); }
  return { v, lo, hi };`);
ok("층이 초당 150px로 50~310 사이를 오감", Math.abs(r.v - 150) < 1 && r.lo > 46 && r.lo <= 50 && r.hi >= 310 && r.hi < 314, r);
r = await C(`start(); const d = [mover.dir]; put(0); d.push(mover.dir, speed()); for (let i = 0; i < 80; i++) put(0); d.push(speed()); return d.join()`);
ok("좌우에서 번갈아 나오고, 한 층마다 4씩 빨라져 340에서 멈춤", r === "1,-1,154,340", r);

// 자르기
r = await C(`
  start(); put(30); const a = [floors[1].x, floors[1].w, scraps[0].x, scraps[0].w, mover.w];
  put(-20); return [...a, floors[2].x, floors[2].w, scraps[1].x, scraps[1].w, count, perfects].join();`);
ok("오른쪽·왼쪽으로 어긋난 만큼 잘리고 남은 폭이 다음 층이 됨", r === "120,150,270,30,150,120,130,100,20,2,0", r);
r = await C(`start(); put(4); put(-4); const a = [floors[2].x, floors[2].w, perfects, scraps.length]; put(5); return [...a, floors[3].w, perfects].join()`);
ok("4px까지는 딱 맞음(잘리지 않음), 5px부터 잘림", r === "90,180,2,0,175,2", r);
r = await C(`start(); put(174); const a = [state, floors[1].w]; start(); put(175); return [...a, state, count].join()`);
ok("6px 겹치면 살고, 그보다 좁으면 빗나감", r === "playing,6,dead,0", r);
r = await C(`start(); drop(); sim(0.1); drop(); const a = count; sim(0.1); drop(); return [a, count].join()`);
ok("새 층이 나온 뒤 0.15초 안의 연타는 무시", r === "0,1", r);
r = await C(`start(); for (let i = 0; i < 30; i++) put(0); sim(2); const y = topY(count + 1) + cam; put(50); sim(2); return [y > 60 && y < 300, scraps.length].join()`);
ok("높이 쌓아도 움직이는 층이 화면 안에 있고, 떨어진 조각은 치워짐", r === "true,0", r);

// 끝, 기록, 다시 하기
await C(`best = 2; start(); put(0); put(10); put(10); put(300); return 1`);
const early = await C(`return [state, document.getElementById('popOver').classList.contains('show')].join()`);
await key("Space");
const still = await C(`return state`);
await C(`sim(0.9); return 1`);
r = await page.evaluate(() => ({ txt: ["overScore", "overBest", "overPerfects"].map(id => document.getElementById(id).textContent).join(), saved: localStorage.getItem("gr.tower.best") }));
ok("빗나가면 0.8초 뒤 결과 창과 기록 저장, 그 사이 스페이스는 무시", early === "dead,false" && still === "dead" && await pop("popOver") && r.txt === "3,3,1" && r.saved === "3", { early, still, r });
await sleep(100); await shot("tower-over.png");
await click("#popOver [data-restart]");
r = await C(`return [state, count, perfects, floors.length, floors[0].w, scraps.length, cam].join()`);
ok("다시 하기: 모두 초기화", r === "playing,0,0,1,180,0,0" && !(await pop("popOver")), r);
await C(`put(0); put(300); sim(1); return 1`);
await key("Space");
r = await page.evaluate(() => localStorage.getItem("gr.tower.best"));
ok("스페이스로 바로 다시 시작, 낮은 점수는 기록을 덮지 않음", await C(`return state`) === "playing" && r === "3", r);

// 일시정지와 입력
await C(`start(); sim(0.3); return 1`);
await click("#btnPause");
r = await C(`const x = mover.x; drop(); sim(1); return [state, mover.x === x, count].join()`);
await click("#btnResume");
const p = [r, await C(`return state`)];
for (const k of ["KeyP", "KeyP", "Escape", "Space"]) { await key(k); p.push(await C(`return state`)); }
ok("일시정지 버튼·P·Esc로 멈추고 다시 누르거나 스페이스로 계속", p.join() === "paused,true,0,playing,paused,playing,paused,playing", p);
await page.evaluate(() => { Object.defineProperty(document, "hidden", { configurable: true, get: () => true }); document.dispatchEvent(new Event("visibilitychange")); delete document.hidden; });
ok("다른 탭으로 가면 자동 일시정지", await C(`return state`) === "paused", 0);
await C(`start(); sim(0.7); return 1`);
const inp = [await key("Space"), await C(`return count`)];
await C(`sim(0.7); return 1`); inp.push(await key("ArrowDown"), await C(`return count`));
await C(`sim(0.7); return 1`); await key("Space", true); inp.push(await C(`return count`));
await click("#field"); inp.push(await C(`return count`));
ok("스페이스·↓·클릭으로 멈춤, 스크롤 방지, 키 반복은 무시", inp.join() === "true,1,true,2,2,3", inp);
r = await page.evaluate(() => __errs);
ok("실행 중 페이지 오류 없음", r.length === 0, r);

// 손의 오차(표준편차 ms)를 흉내 내 한 판 길이를 잰다
r = await C(`
  const gauss = () => Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(2 * Math.PI * Math.random());
  return [60, 35, 20].map(ms => {
    const runs = Array.from({ length: 60 }, () => {
      start(); let t = 0;
      while (state === 'playing' && count < 500) { t += Math.abs(floors[count].x - mover.x) / speed(); put(gauss() * ms / 1000 * speed()); }
      return [count, t];
    }).sort((a, b) => a[0] - b[0]);
    return { ms, floors: runs[30][0], sec: Math.round(runs[30][1]) };
  });`);
console.log("      실력별 중간 기록:", JSON.stringify(r));
ok("손이 정확할수록 높이 쌓고, 한 판이 2분을 넘지 않음", r[0].floors < r[1].floors && r[1].floors < r[2].floors && r[0].floors >= 5 && r[2].sec < 120, r);

// 화면 캡처
for (const [name, n] of [["tower-play.png", 4], ["tower-sunset.png", 22], ["tower-night.png", 40]]) {
  await C(`start(); for (let i = 0; i < ${n}; i++) put(i % 4 === 1 ? (i % 8 === 1 ? 9 : -9) : 0); sim(1.2); put(${n} === 4 ? 0 : 12); sim(0.12); hud(); return 1`);
  await sleep(150); await shot(name);
}

console.log("== 한국어와 로비");
await page.evaluate(() => { localStorage.setItem("gr.lang", JSON.stringify("ko")); localStorage.setItem("gr.tower.best", "43"); });
await page.cdp("Network.setBlockedURLs", { urls: [] });
await page.goto(B + "/tower/index.html");
await sleep(300);
r = await page.evaluate(() => ({ title: document.title, tab: document.querySelector("h1.tab").textContent, goal: document.querySelector("[data-i18n=towerGoal]").textContent, best: document.getElementById("best").textContent }));
ok("한국어: 제목·설명, 저장된 최고 기록", r.title === "탑 쌓기 - 게임방" && r.tab === "탑 쌓기" && r.goal.includes("멈추세요") && r.best === "43", r);
await page.goto(B + "/index.html");
await sleep(300);
r = await page.evaluate(() => ({ cards: [...document.querySelectorAll("a.card")].map(a => a.getAttribute("href") + ":" + a.querySelector("h2").textContent), best: document.getElementById("bestTower").textContent }));
ok("로비: 탑 쌓기 카드(13번째)와 최고 기록", r.cards.length === __GAMES__ && r.cards[12] === "tower/index.html:탑 쌓기" && r.best === "43", r);
await page.evaluate(() => document.querySelector('a.card[href="tower/index.html"]').scrollIntoView({ block: "center" }));
await sleep(150); await shot("tower-lobby.png");

console.log("== 휴대폰 화면");
await mobile(true);
await load();
r = await page.evaluate(() => {
  const q = s => { const b = document.querySelector(s).getBoundingClientRect(); return { l: b.left, t: b.top, r: b.right, b: b.bottom, w: b.width }; };
  return { touch: document.body.classList.contains("touch"), cv: q("#field"), key: q(".pad .key"), scrollW: document.documentElement.scrollWidth, scrollH: document.documentElement.scrollHeight, vh: innerHeight, keysTouch: getComputedStyle(document.querySelector(".keys-touch")).display };
});
ok("휴대폰: 화면과 큰 버튼이 넘침 없이 들어감, 터치 안내", r.touch && r.cv.l >= 0 && r.cv.r <= 390 && r.cv.w >= 340 && r.cv.b <= r.key.t && r.key.b <= 844 && r.key.w >= 300 && r.scrollW <= 390 && r.scrollH <= r.vh && r.keysTouch === "block", r);
await shot("m-tower-menu.png");
const tap = async p => { await touch("touchStart", p); await touch("touchEnd"); };
await tap(await center("#btnStart"));
await sleep(200);
await C(`sim(0.7); return 1`); await tap(await center("#field")); const t1 = await C(`return count`);
await C(`sim(0.7); return 1`); await tap(await center(".pad .key")); const t2 = await C(`return count`);
ok("터치: 화면과 버튼으로 한 번에 한 층씩", t1 === 1 && t2 === 2, { t1, t2 });
await C(`start(); for (let i = 0; i < 9; i++) put(i % 3 ? 0 : 8); sim(1); put(0); sim(0.1); return 1`);
await sleep(200); await shot("m-tower.png");
await mobile(false);
await page.evaluate(keys => keys.forEach(k => localStorage.removeItem("gr." + k)), KEYS);

console.log(`\nRESULT: ${pass} passed, ${fail} failed`);
await task.finish({ keep: [] });
