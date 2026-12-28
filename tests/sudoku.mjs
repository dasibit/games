// 스도쿠 시험: python3 tests/runner.py sudoku
const task = await createTaskSpace("game room sudoku __RUN__");
const page = task.page("p1");
const B = "http://127.0.0.1:__PORT__", SHOT = "__SHOT__/";
let pass = 0, fail = 0;
const ok = (name, cond, info) => { cond ? pass++ : fail++; console.log((cond ? "PASS  " : "FAIL  ") + name + (cond ? "" : "  " + JSON.stringify(info))); };
const sleep = ms => page.evaluate(ms => new Promise(r => setTimeout(r, ms)), ms);
const mouse = (type, x, y) => page.cdp("Input.dispatchMouseEvent", { type, x, y, button: "left", buttons: type === "mousePressed" ? 1 : 0, clickCount: 1 });
const clickAt = async p => { await mouse("mousePressed", p.x, p.y); await mouse("mouseReleased", p.x, p.y); };
const center = sel => page.evaluate(sel => { const el = document.querySelector(sel); el.scrollIntoView({ block: "center" }); const r = el.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; }, sel);
const click = async sel => clickAt(await center(sel));
const cellAt = (r, c) => page.evaluate(({ r, c }) => { const b = document.getElementById("field").getBoundingClientRect(), n = __t.ev("n"); return { x: b.left + (c + 0.5) * b.width / n, y: b.top + (r + 0.5) * b.height / n }; }, { r, c });
const touch = (type, p) => page.cdp("Input.dispatchTouchEvent", { type, touchPoints: p ? [{ x: p.x, y: p.y, id: 1 }] : [] });
const tap = async p => { await touch("touchStart", p); await touch("touchEnd"); };
const shot = async name => { try { await page.screenshot({ path: SHOT + name }); } catch (e) { console.log("shot failed", name); } };
const KEYS = ["lang", "sudoku.size", "sudoku.unlocked.4", "sudoku.unlocked.6", "sudoku.unlocked.9"];
const HOOK = `
  const empties = () => val.map((v, i) => v ? -1 : i).filter(i => i >= 0);
  const valid = (g, n) => { const [bh, bw] = BOXES[n]; for (let k = 0; k < n; k++) { const row = new Set(), col = new Set(), box = new Set(); for (let j = 0; j < n; j++) { row.add(g[k * n + j]); col.add(g[j * n + k]); } for (let i = 0; i < n * n; i++) if (boxOf(Math.floor(i / n), i % n, bh, bw) === k) box.add(g[i]); if (row.size !== n || col.size !== n || box.size !== n) return false; } return g.every(v => v >= 1 && v <= n); };
  const solveAllBut = k => { const e = empties(); e.slice(0, e.length - k).forEach(i => { val[i] = sol[i]; }); findBad(); hud(); return empties(); };
  window.__t = { ev: c => eval(c) };
`;
const load = async (clear = true) => {
  await page.cdp("Network.setBlockedURLs", { urls: [] });
  await page.goto(B + "/sudoku/index.html");
  await page.evaluate(async ({ keys, clear }) => { if (clear) keys.forEach(k => localStorage.removeItem("gr." + k)); sessionStorage.src = await (await fetch("game.js", { cache: "no-store" })).text(); }, { keys: KEYS, clear });
  await page.cdp("Network.setBlockedURLs", { urls: ["*/sudoku/game.js"] });
  await page.reload();
  await page.evaluate(hook => {
    window.__errs = []; addEventListener("error", e => __errs.push(String(e.message)));
    const patched = sessionStorage.src.replace(/hud\(\);\s*showSelect\(\);\s*requestAnimationFrame\(frame\);\s*\}\)\(\);\s*$/, m => hook + m);
    if (!patched.includes("window.__t")) throw new Error("patch failed");
    (0, eval)(patched);                       // 게임 원본을 그대로 실행하고 시험 도구만 덧붙인다
  }, HOOK);
  await sleep(250);
};
const C = code => page.evaluate(c => __t.ev(c), `(() => { ${code} })()`);
const key = (code, repeat = false) => page.evaluate(({ code, repeat }) => !dispatchEvent(new KeyboardEvent("keydown", { code, repeat, bubbles: true, cancelable: true })), { code, repeat });
const mobile = async on => {
  if (on) {
    await page.cdp("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 2, mobile: false });
    await page.cdp("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 5 });
  } else {
    await page.cdp("Emulation.setTouchEmulationEnabled", { enabled: false });
    await page.cdp("Emulation.clearDeviceMetricsOverride");
  }
};
const pop = id => page.evaluate(id => document.getElementById(id).classList.contains("show"), id);
await page.cdp("Network.enable");
await page.cdp("Network.setCacheDisabled", { cacheDisabled: true });
await mobile(false);

console.log("== 스도쿠");
await load();
let r = await page.evaluate(() => {
  const lv = [...document.querySelectorAll("#levels button")], home = document.querySelector("#popSelect .pop-btns a").getBoundingClientRect();
  return { title: document.title, sel: document.getElementById("popSelect").classList.contains("show"), state: __t.ev("state"), n: __t.ev("n"), sizes: [...document.querySelectorAll("#sizes button")].map(b => b.textContent + (b.classList.contains("plain") ? "" : "*")).join(),
    goal: document.getElementById("goal").textContent, levels: lv.length, open: lv.filter(b => !b.disabled).map(b => b.textContent).join(), homeBottom: Math.round(home.bottom), vh: innerHeight, errs: __errs };
});
ok("첫 화면: 단계 선택 창, 크기 3가지(기본 9x9), 50단계 중 1단계만 열림, 창이 화면 안에 들어감", r.title === "Sudoku - Game Room" && r.sel && r.state === "select" && r.n === 9 && r.sizes === "4x4,6x6,9x9*" && r.goal.includes("1 to 9") && r.levels === 50 && r.open === "1" && r.homeBottom <= r.vh && !r.errs.length, r);
await shot("sudoku-select.png");

// 퍼즐 150개 전부 검사
const gen = {};
for (const n of [4, 6, 9]) {
  gen[n] = await C(`
    const n = ${n}, [bh, bw] = BOXES[n], out = { clues: [], bad: [], maxMs: 0, sigs: new Set() };
    for (let s = 1; s <= STAGE_MAX; s++) {
      const t0 = performance.now(), a = makePuzzle(n, s); out.maxMs = Math.max(out.maxMs, performance.now() - t0);
      const b = makePuzzle(n, s);
      if (a.puzzle.join() !== b.puzzle.join() || a.sol.join() !== b.sol.join()) out.bad.push('not repeatable ' + s);
      if (a.sol.length !== n * n || !valid(a.sol, n)) out.bad.push('solution ' + s);
      if (!a.puzzle.every((v, i) => v === 0 || v === a.sol[i])) out.bad.push('clue ' + s);
      if (countSolutions(a.puzzle.slice(), n, bh, bw, 2) !== 1) out.bad.push('not unique ' + s);
      out.clues.push(a.puzzle.filter(Boolean).length); out.sigs.add(a.puzzle.join(''));
    }
    out.sigs = out.sigs.size; out.maxMs = Math.round(out.maxMs); return out;`);
  console.log(`      ${n}x${n} 단계별 채워진 칸 수: ${gen[n].clues.join(" ")}  (가장 오래 걸린 생성 ${gen[n].maxMs}ms)`);
}
ok("퍼즐 150개(크기 3가지 x 50단계): 모두 규칙에 맞는 해답이 정확히 하나, 단계마다 다른 퍼즐, 다시 열어도 같은 퍼즐", [4, 6, 9].every(n => gen[n].bad.length === 0 && gen[n].sigs === 50), { 4: gen[4].bad, 6: gen[6].bad, 9: gen[9].bad, sigs: [gen[4].sigs, gen[6].sigs, gen[9].sigs] });
const mono = n => gen[n].clues.every((v, i, a) => i === 0 || v <= a[i - 1] + 2);
ok("단계가 올라갈수록 채워진 칸이 줄어듦: 4x4 10→5~6, 6x6 24→12~13, 9x9 46→26~28", gen[4].clues[0] === 10 && gen[4].clues[49] <= 6 && gen[6].clues[0] === 24 && gen[6].clues[49] <= 13 && gen[9].clues[0] === 46 && gen[9].clues[49] <= 28 && mono(4) && mono(6) && mono(9), { a: gen[4].clues, b: gen[6].clues, c: gen[9].clues });
ok("퍼즐 생성은 0.5초 안에 끝남", [4, 6, 9].every(n => gen[n].maxMs < 500), [gen[4].maxMs, gen[6].maxMs, gen[9].maxMs]);

// 크기 고르기와 시작
await click('#sizes [data-size="6"]');
r = await page.evaluate(() => ({ n: __t.ev("n"), saved: localStorage.getItem("gr.sudoku.size"), goal: document.getElementById("goal").textContent, sizes: [...document.querySelectorAll("#sizes button")].map(b => b.textContent + (b.classList.contains("plain") ? "" : "*")).join(), open: [...document.querySelectorAll("#levels button")].filter(b => !b.disabled).length }));
ok("크기 고르기(실제 클릭): 6x6 선택, 저장됨, 안내 문구가 1~6으로 바뀜", r.n === 6 && r.saved === "6" && r.goal.includes("1 to 6") && r.sizes === "4x4,6x6*,9x9" && r.open === 1, r);
await click("#levels button:nth-child(1)");
r = await page.evaluate(() => ({ state: __t.ev("state"), sel: document.getElementById("popSelect").classList.contains("show"), hud: ["stage", "size", "empty"].map(id => document.getElementById(id).textContent).join(), clues: __t.ev("given.filter(Boolean).length"), pad: [...document.querySelectorAll("#numpad button")].map(b => b.textContent).join(""), cols: getComputedStyle(document.getElementById("numpad")).gridTemplateColumns.split(" ").length, box: __t.ev("[bh, bw].join()") }));
ok("1단계 시작: 6x6 판(상자 2x3), 빈칸 수 표시, 숫자 버튼 1~6과 지우기", r.state === "playing" && !r.sel && r.hud === "1,6x6," + (36 - r.clues) && r.clues === 24 && r.pad === "123456⌫" && r.cols === 7 && r.box === "2,3", r);

// 칸 고르기와 숫자 넣기
const e0 = await C(`const e = empties()[0], g = given.indexOf(true); return { e, er: Math.floor(e / n), ec: e % n, g, gr: Math.floor(g / n), gc: g % n, gv: val[g], right: sol[e], wrong: sol[e] % n + 1 }`);
await clickAt(await cellAt(e0.er, e0.ec));
const picked = await C(`return sel`);
await click(`#numpad button:nth-child(${e0.right})`);
r = await C(`return [val[${e0.e}], document.getElementById('empty').textContent, bad.some(Boolean)].join()`);
await click("#numpad button:nth-child(7)");
let r2 = await C(`return [val[${e0.e}], document.getElementById('empty').textContent].join()`);
await clickAt(await cellAt(e0.gr, e0.gc));
await click(`#numpad button:nth-child(${e0.gv % 6 + 1})`);
await key("Backspace");
let r3 = await C(`return [sel, val[${e0.g}]].join()`);
ok("칸을 누르고 숫자 버튼을 누르면 입력, 지우기 버튼으로 지움, 빈칸 수 갱신", picked === e0.e && r === `${e0.right},11,false` && r2 === "0,12", { picked, e0, r, r2 });
ok("처음부터 채워진 칸은 바꾸거나 지울 수 없음", r3 === `${e0.g},${e0.gv}`, r3);
r = await C(`
  const e = empties(), i = e[0], r0 = Math.floor(i / n); let v = 0, j = -1;
  for (let c = 0; c < n; c++) if (given[r0 * n + c]) { v = val[r0 * n + c]; j = r0 * n + c; break; }
  sel = i; put(v); const a = [bad[i], bad[j], bad.filter(Boolean).length >= 2, state].join(); put(sol[i]); const b = bad.filter(Boolean).length; put(0);
  return { a, b };`);
ok("같은 줄·상자에 같은 숫자를 넣으면 두 칸 모두 겹침 표시, 고치면 사라짐", r.a === "true,true,true,playing" && r.b === 0, r);

// 키보드
await C(`sel = -1; return 1`);
const pd = [await key("ArrowRight")]; let k1 = await C(`return sel`);
pd.push(await key("ArrowRight"), await key("ArrowDown")); let k2 = await C(`return sel`);
pd.push(await key("ArrowLeft"), await key("ArrowLeft"), await key("ArrowLeft"), await key("ArrowUp"), await key("ArrowUp")); let k3 = await C(`return sel`);
await C(`sel = n * n - 1; return 1`); await key("ArrowRight"); await key("ArrowDown"); let k4 = await C(`return sel`);
await C(`sel = empties()[0]; return 1`);
await key("Digit3"); let k5 = await C(`return val[sel]`);
await key("Numpad5"); let k6 = await C(`return val[sel]`);
await key("Digit7"); let k7 = await C(`return val[sel]`);
const bs = await key("Backspace"); let k8 = await C(`return val[sel]`);
await key("Digit2"); await key("Delete"); let k9 = await C(`return val[sel]`);
await key("Digit4"); await key("Digit0"); let k10 = await C(`return val[sel]`);
ok("방향키로 칸 이동(판 끝에서 멈춤), 방향키는 화면 스크롤을 막음", k1 === 0 && k2 === 7 && k3 === 0 && k4 === 35 && pd.every(Boolean), { k1, k2, k3, k4, pd });
ok("숫자키·숫자패드로 입력, 판 크기보다 큰 숫자는 무시, 백스페이스·Delete·0으로 지움", k5 === 3 && k6 === 5 && k7 === 5 && bs === true && k8 === 0 && k9 === 0 && k10 === 0, { k5, k6, k7, k8, k9, k10 });

// 시간과 일시정지
r = await C(`time = 125.7; const a = clock(); time = 3; return a`);
await sleep(1300);
let t1 = await C(`return [time > 4 && time < 5.5, document.getElementById('time').textContent].join()`);
await click("#btnPause");
const ps = await C(`const t0 = time; const i = empties()[0]; sel = i; put(sol[i]); return [state, val[i], t0].join()`);
const pp = await pop("popPause");
await sleep(600);
let t2 = await C(`return time`);
await click("#btnResume");
let p2 = await C(`return state`);
const sp = await key("Space"); let p3 = await C(`return state`); await key("Space", true); let p4 = await C(`return state`); await key("Escape"); let p5 = await C(`return state`); await key("Escape"); let p6 = await C(`return state`); await key("Space");
ok("시간 표시(분:초)가 흐르고, 일시정지 중에는 멈추며 입력도 안 됨", r === "02:05" && t1 === "true,00:04" && ps.startsWith("paused,0,") && pp && Math.abs(t2 - +ps.split(",")[2]) < 1e-9, { r, t1, ps, pp, t2 });
ok("일시정지 버튼·스페이스·Esc로 멈추고 다시 계속(키 반복은 무시)", p2 === "playing" && sp === true && p3 === "paused" && p4 === "paused" && p5 === "playing" && p6 === "paused" && await C(`return state`) === "playing", { p2, p3, p4, p5, p6 });

// 클리어
r = await C(`
  const e = solveAllBut(1), i = e[0]; sel = i; time = 83; put(sol[i] % n + 1);
  const wrong = [state, empties().length, document.getElementById('popClear').classList.contains('show')].join(); put(sol[i]);
  return { wrong, done: [state, localStorage.getItem('gr.sudoku.unlocked.6'), localStorage.getItem('gr.sudoku.unlocked.9'), document.getElementById('clearTitle').textContent, document.getElementById('clearTime').textContent, document.getElementById('btnNext').hidden].join() };`);
ok("틀린 숫자로 다 채우면 끝나지 않고, 모두 맞으면 클리어 창(걸린 시간)과 함께 다음 단계가 열림", r.wrong === "playing,0,false" && r.done === "clear,2,,Stage 1 Clear,01:23,false" && await pop("popClear"), r);
await shot("sudoku-clear.png");
const frozen = await C(`const i = given.indexOf(false); sel = i; const v = val[i]; put(0); return val[i] === v`);
await click("#btnNext");
r = await C(`return [state, stage, time < 1, sel, empties().length === n * n - given.filter(Boolean).length, document.getElementById('stage').textContent].join()`);
ok("클리어 뒤에는 입력이 막히고, 다음 단계 버튼으로 2단계 시작", frozen && r === "playing,2,true,-1,true,2" && !(await pop("popClear")), { frozen, r });
await C(`sel = empties()[0]; put(sol[sel]); put(sol[sel]); time = 50; return 1`);
await click("#btnPause"); await click("#popPause [data-retry]");
r = await C(`return [state, stage, time < 1, empties().length === n * n - given.filter(Boolean).length].join()`);
ok("이 단계 다시: 같은 퍼즐을 처음 상태로", r === "playing,2,true,true" && !(await pop("popPause")), r);
await click("#btnPause"); await click("#popPause [data-select]");
r = await page.evaluate(() => ({ state: __t.ev("state"), sel: document.getElementById("popSelect").classList.contains("show"), pause: document.getElementById("popPause").classList.contains("show"), open: [...document.querySelectorAll("#levels button")].filter(b => !b.disabled).map(b => b.textContent).join() }));
ok("단계 선택으로 돌아가면 열린 단계(1·2)만 고를 수 있음", r.state === "select" && r.sel && !r.pause && r.open === "1,2", r);
await click('#sizes [data-size="4"]');
r = await page.evaluate(() => [...document.querySelectorAll("#levels button")].filter(b => !b.disabled).map(b => b.textContent).join());
ok("진행 단계는 판 크기별로 따로 저장됨(4x4는 아직 1단계)", r === "1", r);
r = await C(`
  n = 9; startStage(50); solveAllBut(1); sel = empties()[0]; put(sol[sel]);
  return [state, localStorage.getItem('gr.sudoku.unlocked.9'), document.getElementById('clearTitle').textContent, document.getElementById('btnNext').hidden, document.getElementById('size').textContent, document.querySelectorAll('#numpad button').length].join();`);
ok("50단계를 풀면 '모든 단계 클리어', 다음 단계 버튼 없음", r === "clear,50,All Stages Clear,true,9x9,10", r);
r = await page.evaluate(() => __errs);
ok("실행 중 페이지 오류 없음", r.length === 0, r);

// 화면 캡처
for (const [n, s] of [[9, 30], [6, 20], [4, 10]]) {
  await C(`n = ${n}; startStage(${s}); const e = empties(); e.slice(0, Math.floor(e.length / 2)).forEach(i => { val[i] = sol[i]; }); const i = empties()[0], r0 = Math.floor(i / n); sel = i; put(val[r0 * n + (i % n ? 0 : 1)] || sol[i]); time = 187; hud(); return 1`);
  await sleep(200); await shot(`sudoku-${n}.png`);
}

console.log("== 한국어와 로비");
await page.evaluate(() => { localStorage.setItem("gr.lang", JSON.stringify("ko")); localStorage.setItem("gr.sudoku.unlocked.6", "17"); localStorage.setItem("gr.sudoku.unlocked.9", "8"); localStorage.setItem("gr.sudoku.size", "9"); });
await page.cdp("Network.setBlockedURLs", { urls: [] });
await page.goto(B + "/sudoku/index.html");
await sleep(300);
r = await page.evaluate(() => ({ title: document.title, tab: document.querySelector("h1.tab").textContent, goal: document.getElementById("goal").textContent, labels: [...document.querySelectorAll(".hud span")].map(s => s.textContent).join(), keys: document.querySelector("[data-i18n=sudokuKeys]").textContent, open: [...document.querySelectorAll("#levels button")].filter(b => !b.disabled).length }));
ok("한국어: 제목·안내·표시 문구, 저장된 진행 단계까지 열림", r.title === "스도쿠 - 게임방" && r.tab === "스도쿠" && r.goal.includes("1부터 9까지") && r.labels === "단계,크기,시간,빈칸" && r.keys.includes("지우기") && r.open === 8, r);
await page.goto(B + "/bricks/index.html");
await sleep(200);
r = await page.evaluate(() => [...document.querySelectorAll("#levels button")].length + "|" + (getComputedStyle(document.getElementById("levels")).maxHeight === Math.round(innerHeight * 0.52 * 100) / 100 + "px"));
ok("벽돌깨기의 단계 선택은 그대로(100단계)", r === "100|true", r);
await page.goto(B + "/index.html");
await sleep(300);
r = await page.evaluate(() => ({ cards: [...document.querySelectorAll("a.card")].map(a => a.getAttribute("href") + ":" + a.querySelector("h2").textContent), reach: document.getElementById("reachSudoku").textContent }));
ok("로비: 스도쿠 카드(10번째)와 도달 단계", r.cards.length === __GAMES__ && r.cards[9] === "sudoku/index.html:스도쿠" && r.reach === "17", r);
await page.evaluate(() => document.querySelector('a.card[href="sudoku/index.html"]').scrollIntoView({ block: "center" }));
await sleep(150); await shot("sudoku-lobby.png");

console.log("== 휴대폰 화면");
await mobile(true);
await page.evaluate(() => localStorage.setItem("gr.lang", JSON.stringify("en")));
await load();
r = await page.evaluate(() => { const b = document.querySelector("#popSelect .pop-btns a").getBoundingClientRect(), p = document.querySelector("#popSelect .panel").getBoundingClientRect(); return { touch: document.body.classList.contains("touch"), top: Math.round(p.top), bottom: Math.round(b.bottom), vh: innerHeight }; });
ok("휴대폰: 단계 선택 창이 화면 안에 들어감", r.touch && r.top >= 0 && r.bottom <= r.vh, r);
await shot("m-sudoku-select.png");
await tap(await center("#levels button:nth-child(1)"));
await sleep(200);
const lay = {};
for (const n of [9, 6, 4]) {
  await C(`n = ${n}; startStage(1); return 1`); await sleep(150);
  lay[n] = await page.evaluate(() => {
    const q = s => { const b = document.querySelector(s).getBoundingClientRect(); return { l: Math.round(b.left), t: Math.round(b.top), r: Math.round(b.right), b: Math.round(b.bottom), w: Math.round(b.width), h: Math.round(b.height) }; };
    return { cv: q("#field"), pad: q("#numpad"), btn: q("#numpad button"), n: document.querySelectorAll("#numpad button").length, scrollW: document.documentElement.scrollWidth, scrollH: document.documentElement.scrollHeight, vh: innerHeight };
  });
}
console.log("      배치:", JSON.stringify(lay));
ok("휴대폰: 세 크기 모두 판과 숫자 패드가 화면 안에 들어가고 넘침 없음, 버튼 폭 40px 이상", [4, 6, 9].every(n => { const v = lay[n]; return v.cv.l >= 0 && v.cv.r <= 390 && v.cv.w >= 340 && v.cv.w === v.cv.h && v.cv.b <= v.pad.t + 1 && v.pad.b <= 844 && v.scrollW <= 390 && v.scrollH <= v.vh && v.btn.w >= 40 && v.n === n + 1; }), lay);
await C(`n = 9; startStage(1); return 1`); await sleep(150);
const m0 = await C(`const e = empties()[3]; return { e, r: Math.floor(e / n), c: e % n, v: sol[e] }`);
await tap(await cellAt(m0.r, m0.c));
const msel = await C(`return sel`);
await tap(await center(`#numpad button:nth-child(${m0.v})`));
const mval = await C(`return val[${m0.e}]`);
await tap(await center("#numpad button:nth-child(10)"));
const mdel = await C(`return val[${m0.e}]`);
ok("터치: 단계 고르기, 칸 누르기, 숫자 버튼, 지우기 버튼", msel === m0.e && mval === m0.v && mdel === 0, { m0, msel, mval, mdel });
await C(`const e = empties(); e.slice(0, 20).forEach(i => { val[i] = sol[i]; }); sel = empties()[2]; put(sol[sel]); time = 95; hud(); return 1`);
await sleep(200); await shot("m-sudoku.png");
await mobile(false);
await page.evaluate(keys => keys.forEach(k => localStorage.removeItem("gr." + k)), KEYS);

console.log(`\nRESULT: ${pass} passed, ${fail} failed`);
await task.finish({ keep: [] });
