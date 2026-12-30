// 물감 나누기 시험: python3 tests/runner.py paint
const task = await createTaskSpace("game room paint __RUN__");
const page = await task.newPage();
const B = "http://127.0.0.1:__PORT__", SHOT = "__SHOT__/";
let pass = 0, fail = 0;
const ok = (name, cond, info) => { cond ? pass++ : fail++; console.log((cond ? "PASS  " : "FAIL  ") + name + (cond ? "" : "  " + JSON.stringify(info))); };
const sleep = ms => page.evaluate(ms => new Promise(r => setTimeout(r, ms)), ms);
const mouse = (type, x, y) => page.cdp("Input.dispatchMouseEvent", { type, x, y, button: "left", buttons: type === "mousePressed" ? 1 : 0, clickCount: 1 });
const clickAt = async p => { await mouse("mousePressed", p.x, p.y); await mouse("mouseReleased", p.x, p.y); };
const center = sel => page.evaluate(sel => { const el = document.querySelector(sel); el.scrollIntoView({ block: "center" }); const r = el.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; }, sel);
const click = async sel => clickAt(await center(sel));
const bottleAt = i => page.evaluate(i => { const b = document.getElementById("field").getBoundingClientRect(), s = __t.ev(`spot(${i})`); return { x: b.left + s.x * b.width / 400, y: b.top + (s.y + 60) * b.height / 450 }; }, i);
const touch = (type, p) => page.cdp("Input.dispatchTouchEvent", { type, touchPoints: p ? [{ x: p.x, y: p.y, id: 1 }] : [] });
const tap = async p => { await touch("touchStart", p); await touch("touchEnd"); };
const shot = async name => { try { await page.screenshot({ path: SHOT + name }); } catch (e) { console.log("shot failed", name); } };
const KEYS = ["lang", "paint.unlocked"];
const HOOK = `
  const sim = sec => { for (let i = 0, n = Math.round(sec * 60); i < n; i++) step(1 / 60); };
  // 깊이 우선으로 풀이를 찾는다. 병의 순서는 무시하고 한 번 본 상태는 다시 보지 않는다
  const solve = start => {
    const seen = new Set();
    const go = (t, path) => {
      if (t.every(b => !b.length || isDone(b))) return path;
      const key = t.map(b => b.map(c => String.fromCharCode(97 + c)).join('')).sort().join('|');
      if (seen.has(key) || seen.size > 20000) return null;
      seen.add(key);
      const next = [];
      t.forEach((a, i) => { if (!isDone(a)) t.forEach((b, j) => { if (canPour(a, b) && (b.length || run(a) < a.length)) next.push([b.length ? 0 : 1, i, j]); }); });
      for (const [, i, j] of next.sort((p, q) => p[0] - q[0])) {
        const u = t.map(b => b.slice()); u[j].push(...u[i].splice(-Math.min(run(u[i]), CAP - u[j].length)));
        const done = go(u, [...path, [i, j]]);
        if (done) return done;
      }
      return null;
    };
    return go(start, []);
  };
  const text = () => tubes.map(b => b.join('.')).join('|');
  window.__t = { ev: c => eval(c) };
`;
const load = async (clear = true) => {
  await page.cdp("Network.setBlockedURLs", { urls: [] });
  await page.goto(B + "/paint/index.html");
  await page.evaluate(async ({ keys, clear }) => { if (clear) keys.forEach(k => localStorage.removeItem("gr." + k)); sessionStorage.src = await (await fetch("game.js", { cache: "no-store" })).text(); }, { keys: KEYS, clear });
  await page.cdp("Network.setBlockedURLs", { urls: ["*/paint/game.js"] });
  await page.reload();
  await page.evaluate(hook => {
    window.__errs = []; addEventListener("error", e => __errs.push(String(e.message)));
    const loop = "step(Math.min(0.05, (t - last) / 1000));", src = sessionStorage.src;
    if (!src.includes(loop)) throw new Error("loop patch failed");
    const patched = src.replace(loop, "if (!window.__hold) " + loop).replace(/hud\(\);\s*showSelect\(\);\s*requestAnimationFrame\(frame\);\s*\}\)\(\);\s*$/, m => hook + m);
    if (!patched.includes("window.__t")) throw new Error("patch failed");
    window.__hold = true;                    // 시간은 시험이 직접 흘린다
    (0, eval)(patched);                      // 게임 원본을 그대로 실행하고 시험 도구만 덧붙인다
  }, HOOK);
  await sleep(250);
};
const C = code => page.evaluate(c => __t.ev(c), `(() => { ${code} })()`);
const key = (code, repeat = false) => page.evaluate(({ code, repeat }) => !dispatchEvent(new KeyboardEvent("keydown", { code, repeat, bubbles: true, cancelable: true })), { code, repeat });
const pop = id => page.evaluate(id => document.getElementById(id).classList.contains("show"), id);
const screen = async (width, height, touchOn) => {
  await page.cdp("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: touchOn ? 2 : 1, mobile: false });
  await page.cdp("Emulation.setTouchEmulationEnabled", touchOn ? { enabled: true, maxTouchPoints: 5 } : { enabled: false });
};
await page.cdp("Network.enable");
await page.cdp("Network.setCacheDisabled", { cacheDisabled: true });
await screen(1280, 800, false);

console.log("== 물감 나누기");
await load();
let r = await page.evaluate(() => {
  const b = [...document.querySelectorAll("#levels button")], box = document.querySelector("#popSelect .pop").getBoundingClientRect(), un = document.getElementById("btnUndo").getBoundingClientRect();
  return { title: document.title, show: document.getElementById("popSelect").classList.contains("show"), n: b.length, open: b.filter(x => !x.disabled).length, fit: box.top >= 0 && box.bottom <= innerHeight, undo: un.width > 100 && un.bottom <= innerHeight, errs: __errs };
});
ok("첫 화면: 단계 50개 가운데 1단계만 열림, 창과 되돌리기 버튼이 화면 안에 있음", r.title === "Tidy Paints - Game Room" && r.show && r.n === 50 && r.open === 1 && r.fit && r.undo && !r.errs.length, r);
await shot("paint-menu.png");

// 문제 50개
r = await C(`
  const out = { bad: [], colors: [], len: [] };
  for (let s = 1; s <= STAGE_MAX; s++) {
    const d = deal(s), n = colorsAt(s), count = Array(n).fill(0), way = solve(d);
    d.flat().forEach(c => count[c]++);
    if (count.some(c => c !== CAP) || d.length !== n + SPARE || d.some(isDone) || JSON.stringify(d) !== JSON.stringify(deal(s)) || !way) out.bad.push(s);
    out.colors.push(n); out.len.push(way ? way.length : 0);
  }
  return out;`);
console.log("      색 수:", r.colors.join(" "), "\n      풀이 길이:", r.len.join(" "));
ok("50단계 모두 풀이가 있고, 색마다 4칸, 늘 같은 문제, 처음부터 완성된 병 없음", r.bad.length === 0 && r.len.length === 50, r.bad);
ok("색 수는 3색에서 12색까지 줄지 않고 늘어남", r.colors[0] === 3 && r.colors[49] === 12 && r.colors.every((c, i) => !i || c >= r.colors[i - 1]), r.colors);

// 규칙
r = await C(`
  startStage(1);
  const t = (a, b) => canPour(a, b);
  return [t([1, 2], [2]), t([1, 2], []), t([1, 2], [1]), t([], [1]), t([1], [1, 1, 1, 1]), t([1], [2, 2, 1])].join();`);
ok("같은 색 위나 빈 병에만 붓고, 가득 찬 병에는 못 부음", r === "true,true,false,false,false,true", r);
r = await C(`
  startStage(1); tubes = [[0, 1, 1, 1], [2, 1], [], [0]]; tap(0); tap(1); sim(1); const a = text();
  tap(1); tap(3); sim(1); const b = [text(), sel, log.length].join('/');
  tap(3); return [a, b, sel].join(' ');`);
ok("이어진 같은 색을 한꺼번에 붓되 자리가 모자라면 들어가는 만큼만, 못 붓는 병을 누르면 그 병을 새로 고름", r === "0.1|2.1.1.1||0 0.1|2.1.1.1||0/3/1 -1", r);
r = await C(`startStage(1); tubes = [[1, 1, 1, 1], [], [0, 2], [2]]; tap(0); const a = sel; tap(1); return [a, sel].join()`);
ok("다 모은 병과 빈 병은 고를 수 없음", r === "-1,-1", r);
r = await C(`
  startStage(20); const first = text(); let n = 0;
  for (let k = 0; k < 400 && state === 'playing'; k++) { tap(Math.floor(Math.random() * tubes.length)); if (k % 3 === 0) sim(0.05); n = Math.max(n, log.length); }
  for (let k = 0; k < 500; k++) undo();
  return { n, same: text() === first, moves: log.length };`);
ok("아무렇게나 부은 뒤 끝까지 되돌리면 처음 상태와 똑같음", r.n > 5 && r.same && r.moves === 0, r);
r = await C(`startStage(1); tubes = [[0, 1], [1], [0]]; tap(0); tap(1); const a = [text(), !!pouring]; tap(0); const b = [!!pouring, sel]; tap(2); return [...a, ...b, text(), log.length].join(' ')`);
ok("붓는 중에 다음 병을 누르면 기다리지 않고 바로 이어짐", r === "0|1.1|0 true false 0 |1.1|0.0 2", r);
r = await C(`
  startStage(1); tubes = [[0, 1, 2], [2, 0, 1, 0], [1, 2, 0, 1], [2]]; tap(3); tap(0); sim(1); const a = stuck;
  tubes = [[0, 1, 2, 2], [2, 0, 1, 0], [1, 2, 0, 1], [2, 1, 3]]; log = [[3, 0, 1]]; stuck = !anyMove(); const b = stuck; undo(); return [a, b, stuck].join();`);
ok("더 부을 곳이 없으면 알림이 뜨고, 되돌리면 사라짐", r === "false,true,false", r);

// 병을 기울인 그림
r = await C(`
  let worst = 0, lip = 0;
  for (const v of [0.3, 1, 1.6, 2, 3, 3.7, 4]) {
    for (const a of [0.0001, 0.3, 0.7, 1.1, 1.4, 1.55]) {      // 병 안의 점을 촘촘히 찍어 수면 아래 넓이를 잰다
      const level = surface(v, a); let n = 0;
      for (let i = 0; i < 100; i++) for (let j = 0; j < 200; j++) { const x = -BW * (i + 0.5) / 100, y = BH * (j + 0.5) / 200; if (x * Math.sin(a) + y * Math.cos(a) >= level) n++; }
      worst = Math.max(worst, Math.abs(n / 20000 * BH / UNIT - v));
    }
    lip = Math.max(lip, Math.abs(surface(v, tiltFor(v))));
  }
  return { worst, lip };`);
ok("기울여도 물감의 양이 그대로이고, 부을 때 물감이 입구 모서리에 닿음", r.worst < 0.06 && r.lip < 0.01, r);
r = await C(`
  startStage(50); let lo = 999, hi = -999, high = 999;
  tubes.forEach((_, a) => tubes.forEach((_, b) => { if (a === b) return;
    const s = spot(a), d = spot(b), side = d.x < 150 ? -1 : d.x > W - 150 ? 1 : s.x <= d.x ? 1 : -1;
    for (const v of [0, 1, 2, 3, 4]) { const t = tiltFor(v); for (const [x, y] of [[0, 0], [-BW, 0], [0, BH], [-BW, BH]]) { const X = d.x - side * 3 + side * (x * Math.cos(t) - y * Math.sin(t)), Y = d.y - 12 + x * Math.sin(t) + y * Math.cos(t); lo = Math.min(lo, X); hi = Math.max(hi, X); high = Math.min(high, Y); } }
  }));
  return { lo, hi, high };`);
ok("병 14개에서 어느 병에 부어도 기울인 병이 화면 밖으로 나가지 않음", r.lo >= 0 && r.hi <= 400 && r.high >= 0, r);

// 실제 클릭으로 한 단계 풀기
await C(`GR.store.set('paint.unlocked', 1); showSelect(); return 1`);
await click("#levels button:nth-child(1)");
ok("1단계 버튼(실제 클릭)으로 시작", await C(`return [state, stage, tubes.length].join()`) === "playing,1,5" && !(await pop("popSelect")), 0);
const way = await C(`return solve(tubes)`);
await clickAt(await bottleAt(way[0][0]));
r = await C(`sim(0.4); return [sel, lift[sel] > 14].join()`);
ok("병을 클릭하면 골라져 들림", r === way[0][0] + ",true", r);
await clickAt(await bottleAt(way[0][1]));
await C(`sim(0.26); return 1`); await sleep(120); await shot("paint-pour.png");
for (const [a, b] of way.slice(1)) { await clickAt(await bottleAt(a)); await clickAt(await bottleAt(b)); }
r = await C(`return [log.length, document.getElementById('moves').textContent, state].join()`);
await C(`sim(0.9); return 1`);
const wait = [await C(`return state`), await pop("popClear")];
await C(`sim(0.3); return 1`); await sleep(120); await shot("paint-done.png");
await C(`sim(1); return 1`);
r = await page.evaluate(n => ({ n, hud: ["stage", "moves", "sorted"].map(id => document.getElementById(id).textContent).join(), title: document.getElementById("clearTitle").textContent, moves: document.getElementById("clearMoves").textContent, saved: localStorage.getItem("gr.paint.unlocked"), next: document.getElementById("btnNext").hidden }), way.length);
ok("클릭만으로 1단계를 풀면 잠시 뒤 결과 창, 다음 단계가 열림", wait.join() === "done,false" && await pop("popClear") && r.hud === `1,${way.length},3/3` && r.title === "Stage 1 Clear" && r.moves === String(way.length) && r.saved === "2" && !r.next, { wait, r });
await click("#btnNext");
ok("다음 단계 버튼", await C(`return [state, stage, colorsAt(stage), log.length].join()`) === "playing,2,4,0", 0);
r = await C(`startStage(50); for (const [a, b] of solve(tubes)) { tap(a); tap(b); } sim(3); return [state, document.getElementById('clearTitle').textContent, document.getElementById('btnNext').hidden, GR.store.get('paint.unlocked')].join()`);
ok("마지막 단계를 풀면 모든 단계 클리어, 다음 버튼 없음, 기록은 50", r === "clear,All Stages Clear,true,50", r);
r = await C(`startStage(1); for (const [a, b] of solve(tubes)) { tap(a); tap(b); } sim(3); return GR.store.get('paint.unlocked')`);
ok("앞 단계를 다시 풀어도 열린 단계가 줄지 않음", r === 50, r);

// 버튼과 키보드
await C(`startStage(3); const w = solve(tubes); tap(w[0][0]); tap(w[0][1]); return 1`);
const m1 = await C(`return log.length`); await click("#btnUndo"); const m2 = await C(`return log.length`);
await C(`const w = solve(tubes); tap(w[0][0]); tap(w[0][1]); return 1`); await click(".tools [data-retry]");
r = await C(`return [log.length, JSON.stringify(tubes) === JSON.stringify(deal(3))].join()`);
ok("되돌리기·이 단계 다시 버튼(실제 클릭)", m1 === 1 && m2 === 0 && r === "0,true", { m1, m2, r });
await C(`startStage(3); return 1`);
const k = [];
await key("ArrowRight"); k.push(await C(`return cur`)); await key("ArrowRight"); k.push(await C(`return cur`)); await key("ArrowDown"); k.push(await C(`return cur`)); await key("ArrowUp"); k.push(await C(`return cur`));
await key("ArrowLeft"); await key("ArrowLeft"); k.push(await C(`return cur`));
const w3 = await C(`return solve(tubes)[0]`);
await C(`cur = ${w3[0]}; return 1`); k.push(await key("Space")); k.push(await C(`return sel === cur`));
await C(`cur = ${w3[1]}; return 1`); await key("Space"); k.push(await C(`return log.length`));
await C(`sim(0.6); return 1`); await sleep(100); await shot("paint-keys.png");
await key("KeyZ"); k.push(await C(`return log.length`));
await C(`const w = solve(tubes); tap(w[0][0]); tap(w[0][1]); return 1`); await key("KeyR"); k.push(await C(`return log.length`));
ok("방향키로 옮기고 스페이스로 고르기·붓기, Z 되돌리기, R 다시", k.join() === "0,1,5,1,0,true,true,1,0,0", k);
await click("#btnPause");
r = [await C(`tap(0); undo(); return [state, sel].join()`), await pop("popPause")];
await click("#btnResume"); r.push(await C(`return state`));
for (const c of ["KeyP", "Escape"]) { await key(c); r.push(await C(`return state`)); }
ok("일시정지 버튼·P·Esc, 멈춘 동안은 병이 움직이지 않음", r.join() === "paused,-1,true,playing,paused,playing", r);
r = await page.evaluate(() => __errs);
ok("실행 중 페이지 오류 없음", r.length === 0, r);

// 화면 캡처
await C(`startStage(50); for (const [a, b] of solve(tubes).slice(0, 26)) { tap(a); tap(b); } sim(1); const w = solve(tubes); tap(w[0][0]); sim(0.4); return 1`);
await sleep(150); await shot("paint-50.png");
await C(`tubes = [[0, 1, 2, 2], [2, 0, 1, 0], [1, 2, 0, 1], [2, 1, 0], [3, 4, 5], [5, 4, 3]]; stage = 1; capT = tubes.map(() => 9); lift = tubes.map(() => 0); sel = -1; pouring = null; stuck = true; return 1`);
await sleep(150); await shot("paint-stuck.png");

console.log("== 한국어와 로비");
await page.evaluate(() => { localStorage.setItem("gr.lang", JSON.stringify("ko")); localStorage.setItem("gr.paint.unlocked", "17"); });
await page.cdp("Network.setBlockedURLs", { urls: [] });
await page.goto(B + "/paint/index.html");
await sleep(300);
r = await page.evaluate(() => ({ title: document.title, goal: document.querySelector("[data-i18n=paintGoal]").textContent, undo: document.getElementById("btnUndo").textContent, open: [...document.querySelectorAll("#levels button")].filter(b => !b.disabled).length }));
ok("한국어: 제목·설명·버튼, 저장된 단계까지 열림", r.title === "물감 나누기 - 게임방" && r.goal.includes("한 가지 색") && r.undo === "되돌리기" && r.open === 17, r);
await page.goto(B + "/index.html");
await sleep(300);
r = await page.evaluate(() => ({ cards: [...document.querySelectorAll("a.card")].map(a => a.getAttribute("href") + ":" + a.querySelector("h2").textContent), reach: document.getElementById("reachPaint").textContent }));
ok("로비: 물감 나누기 카드(14번째)와 도달 단계", r.cards.length === __GAMES__ && r.cards[13] === "paint/index.html:물감 나누기" && r.reach === "17", r);
await page.evaluate(() => document.querySelector('a.card[href="paint/index.html"]').scrollIntoView({ block: "center" }));
await sleep(150); await shot("paint-lobby.png");

console.log("== 휴대폰 화면");
await screen(390, 844, true);
await load();
await shot("m-paint-menu.png");
r = await page.evaluate(() => {
  const q = s => { const b = document.querySelector(s).getBoundingClientRect(); return { l: b.left, t: b.top, r: b.right, b: b.bottom, w: b.width, h: b.height }; };
  __t.ev("startStage(50)");
  return { touch: document.body.classList.contains("touch"), cv: q("#field"), undo: q("#btnUndo"), retry: q(".tools [data-retry]"), gap: (__t.ev("spot(1).x") - __t.ev("spot(0).x")) * q("#field").w / 400, scrollW: document.documentElement.scrollWidth, scrollH: document.documentElement.scrollHeight, vh: innerHeight, keysTouch: getComputedStyle(document.querySelector(".keys-touch")).display };
});
ok("휴대폰: 병 14개와 버튼이 넘침 없이 들어가고, 병 하나를 누르는 폭이 44px 이상", r.touch && r.cv.l >= 0 && r.cv.r <= 390 && r.cv.b <= r.undo.t && r.undo.b <= 844 && r.undo.w > 150 && r.retry.w > 150 && r.gap >= 44 && r.scrollW <= 390 && r.scrollH <= r.vh && r.keysTouch === "block", r);
await C(`for (const [a, b] of solve(tubes).slice(0, 8)) { tap(a); tap(b); } sim(1); return 1`);
const w50 = await C(`return solve(tubes)[0]`), before = await C(`return log.length`);
await tap(await bottleAt(w50[0])); await C(`sim(0.3); return 1`);
const picked = await C(`return sel`);
await tap(await bottleAt(w50[1])); await C(`sim(0.27); return 1`); await sleep(150); await shot("m-paint-pour.png");
r = await C(`return log.length`);
await tap(await center("#btnUndo"));
ok("터치: 병을 고르고 붓기, 되돌리기 버튼", picked === w50[0] && r === before + 1 && await C(`return log.length`) === before, { picked, w50, r, before });
await screen(375, 667, true);
await sleep(200);
r = await page.evaluate(() => ({ b: document.getElementById("btnUndo").getBoundingClientRect().bottom, w: document.getElementById("field").getBoundingClientRect().width }));
ok("작은 휴대폰(375×667)에서도 버튼까지 다 보임", r.b <= 667 && r.w > 300, r);
await page.cdp("Emulation.setTouchEmulationEnabled", { enabled: false });
await page.cdp("Emulation.clearDeviceMetricsOverride");
await page.evaluate(keys => keys.forEach(k => localStorage.removeItem("gr." + k)), KEYS);

console.log(`\nRESULT: ${pass} passed, ${fail} failed`);
await task.finish({ keep: [] });
