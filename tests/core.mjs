// 언어, 블록 쌓기, 벽돌깨기, 스네이크, 휴대폰 화면 시험: python3 tests/runner.py core
const task = await createTaskSpace("game room core __RUN__");
const page = task.page("p1");
const B = "http://127.0.0.1:__PORT__", SHOT = "__SHOT__/";
let pass = 0, fail = 0;
const ok = (name, cond, info) => { cond ? pass++ : fail++; console.log((cond ? "PASS  " : "FAIL  ") + name + (cond ? "" : "  " + JSON.stringify(info))); };
const sleep = ms => page.evaluate(ms => new Promise(r => setTimeout(r, ms)), ms);
const shown = id => page.evaluate(id => document.getElementById(id).classList.contains("show"), id);
const center = sel => page.evaluate(sel => { const r = document.querySelector(sel).getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; }, sel);
const touch = (type, p) => page.cdp("Input.dispatchTouchEvent", { type, touchPoints: p ? [{ x: p.x, y: p.y, id: 1 }] : [] });
const tap = async sel => { await touch("touchStart", await center(sel)); await touch("touchEnd"); };
const shot = async name => { try { await page.screenshot({ path: SHOT + name }); } catch (e) { console.log("shot failed", name); } };
const clearStore = keys => page.evaluate(keys => keys.forEach(k => localStorage.removeItem("gr." + k)), keys);
const SCORE_KEYS = ["blocks.best", "bricks.best", "bricks.unlocked", "snake.best"];

// 원본 game.js는 막고, 같은 소스에 내부 상태를 보는 훅만 붙인 것 하나만 실행한다
const BLOCKS_RE = "requestAnimationFrame\\(frame\\);\\s*\\}\\)\\(\\);\\s*$";
const BLOCKS_HOOK = `window.__t = { get s() { return { board, piece, score, lines, level, state, held }; },
  set(b, p) { if (b) board = b; if (p) piece = p; }, setLines(n) { lines = n; level = 1 + Math.floor(n / 10); }, interval, newBoard, SHAPES };`;
const BRICKS_RE = "showSelect\\(\\);\\s*requestAnimationFrame\\(frame\\);\\s*\\}\\)\\(\\);\\s*$";
const BRICKS_HOOK = `window.__t = {
  get s() { return { level, score, lives, grid, remaining, balls, items, fx, time, state, padX, held }; },
  set(o) { if (o.grid) { grid = o.grid; remaining = grid.flat().filter(v => v && v !== STEEL).length; }
    if ("lives" in o) lives = o.lives; if (o.balls) balls = o.balls; if (o.items) items = o.items;
    if ("padX" in o) padX = o.padX; if (o.state) state = o.state; },
  empty() { return Array.from({ length: ROWS }, () => Array(COLS).fill(0)); },
  item(id) { applyItem(ITEMS.find(i => i.id === id)); }, ITEMS, padW, speed, startLevel, launch, brickX, brickY };`;
const loadPatched = async (dir, re, hook) => {
  await page.cdp("Network.setBlockedURLs", { urls: [] });
  await page.goto(B + dir);
  await page.evaluate(async keys => {
    keys.forEach(k => localStorage.removeItem("gr." + k));
    sessionStorage.src = await (await fetch("game.js", { cache: "no-store" })).text();
  }, SCORE_KEYS);
  await page.cdp("Network.setBlockedURLs", { urls: ["*" + dir.replace("index.html", "game.js")] });
  await page.reload();
  await page.evaluate(({ re, hook }) => {
    const src = sessionStorage.src, patched = src.replace(new RegExp(re), m => hook + m);
    if (patched === src) throw new Error("patch failed");
    (0, eval)(patched);
  }, { re, hook });
};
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
await page.cdp("Network.setBlockedURLs", { urls: [] });
await mobile(false);

// ───────── 1. 언어 ─────────
console.log("== 언어");
await page.goto(B + "/index.html");
await clearStore(["lang", ...SCORE_KEYS]);
await page.reload();
const txt = () => page.evaluate(() => ({
  lang: document.documentElement.lang, title: document.title, h1: document.querySelector("h1").textContent,
  texts: [...document.querySelectorAll("[data-i18n]")].map(e => e.textContent),
  labels: [...document.querySelectorAll("[data-i18n-label]")].map(e => e.getAttribute("aria-label")),
  on: [...document.querySelectorAll("[data-lang].on")].map(e => e.dataset.lang).join(),
}));
const noBlank = t => t.texts.every(s => s && !/undefined/.test(s)) && t.labels.every(s => s && !/undefined/.test(s));
let t = await txt();
ok("기본 언어는 영어(로비)", t.lang === "en" && t.title === "Game Room" && t.h1 === "Game Room" && t.on === "en" && t.texts.includes("Block Stack") && t.texts.includes("Brick Breaker") && t.texts.includes("Hardcore Snake") && t.texts.includes("Play") && noBlank(t), t);
await shot("lobby-en.png");
await page.goto(B + "/blocks/index.html"); t = await txt();
ok("블록 쌓기 영어", t.lang === "en" && t.title === "Block Stack - Game Room" && t.h1 === "Block Stack" && ["Score", "Level", "Lines", "Next", "Paused", "Game Over"].every(s => t.texts.includes(s)) && t.labels.includes("Rotate") && noBlank(t), t);
ok("조작 안내 줄바꿈 유지", await page.evaluate(() => { const p = document.querySelector("#popStart .keys-pc"); return p.textContent.split("\n").length === 3 && p.getBoundingClientRect().height > 60; }));
await page.goto(B + "/bricks/index.html"); t = await txt();
ok("벽돌깨기 영어", t.lang === "en" && t.title === "Brick Breaker - Game Room" && ["Stage", "Score", "Lives", "Launch", "Select Stage"].every(s => t.texts.includes(s)) && noBlank(t), t);
const GAME_KEYS = ["stageUp", "stageClear", "allClear", "launchPc", "launchTouch", ...["multi", "bomb", "spawn", "wide", "slow", "pierce", "life"].flatMap(i => ["item." + i, "got." + i]), "fx.wide", "fx.slow", "fx.pierce"];
const keysOk = () => page.evaluate(keys => keys.map(k => GR.t(k, 7)).every(s => typeof s === "string" && s.length > 0), GAME_KEYS);
ok("게임 안 문구 키가 영어에 모두 있음", await keysOk());
ok("단계 클리어 문구(영어)", await page.evaluate(() => GR.t("stageClear", 7) === "Stage 7 Clear"));

await page.goto(B + "/snake/index.html"); t = await txt();
ok("스네이크 영어", t.lang === "en" && t.title === "Hardcore Snake - Game Room" && t.h1 === "Hardcore Snake" && ["Stage", "Map", "Food", "Score", "Best", "Shield"].every(s => t.texts.includes(s)) && t.labels.includes("Up") && noBlank(t), t);
ok("단계 전환 문구(영어)", await page.evaluate(() => GR.t("stageUp", 3) === "STAGE 3 - Map expanded!"));
await page.goto(B + "/index.html");
await page.click('[data-lang="ko"]');
await page.waitForFunction(() => document.documentElement.lang === "ko", undefined, { timeout: 5000 });
t = await txt();
ok("한국어로 전환(로비) + 저장", t.title === "게임방" && t.h1 === "게임방" && t.on === "ko" && t.texts.includes("블록 쌓기") && t.texts.includes("시작") && noBlank(t) && await page.evaluate(() => localStorage.getItem("gr.lang") === '"ko"'), t);
await shot("lobby-ko.png");
await page.goto(B + "/blocks/index.html"); t = await txt();
ok("블록 쌓기 한국어(선택 유지)", t.lang === "ko" && t.h1 === "블록 쌓기" && ["점수", "레벨", "줄", "다음"].every(s => t.texts.includes(s)) && t.labels.includes("회전") && noBlank(t), t);
await page.goto(B + "/bricks/index.html"); t = await txt();
ok("벽돌깨기 한국어", t.lang === "ko" && t.h1 === "벽돌깨기" && ["단계", "목숨", "발사", "단계 선택"].every(s => t.texts.includes(s)) && noBlank(t), t);
ok("게임 안 문구 키가 한국어에 모두 있음", await keysOk());
ok("단계 클리어 문구(한국어)", await page.evaluate(() => GR.t("stageClear", 7) === "7단계 클리어"));
await page.goto(B + "/snake/index.html"); t = await txt();
ok("스네이크 한국어", t.lang === "ko" && t.h1 === "하드코어 스네이크" && ["단계", "맵", "먹이", "점수", "최고", "무적"].every(s => t.texts.includes(s)) && t.labels.includes("위") && noBlank(t), t);
ok("단계 전환 문구(한국어)", await page.evaluate(() => GR.t("stageUp", 3) === "STAGE 3 - 맵 확장!"));
await page.goto(B + "/index.html");
await page.click('[data-lang="en"]');
await page.waitForFunction(() => document.documentElement.lang === "en", undefined, { timeout: 5000 });
ok("다시 영어로 전환", (await txt()).h1 === "Game Room");

// ───────── 2. 블록 쌓기 (PC) ─────────
console.log("== 블록 쌓기");
const S = () => page.evaluate(() => { const s = __t.s; return { x: s.piece.x, y: s.piece.y, m: s.piece.m, score: s.score, lines: s.lines, level: s.level, state: s.state, bottom: s.board[19] }; });
await loadPatched("/blocks/index.html", BLOCKS_RE, BLOCKS_HOOK);
ok("시작 팝업 표시", await shown("popStart"));
await page.click("#btnStart");
ok("시작 후 팝업 닫힘·진행 상태", !(await shown("popStart")) && (await S()).state === "playing");
const T = (x = 4, y = 0) => page.evaluate(({ x, y }) => __t.set(null, { m: __t.SHAPES[2], c: 3, x, y }), { x, y });
await T();
await page.keyboard.press("ArrowLeft"); let a = await S();
ok("← 한 칸 왼쪽", a.x === 3, a.x);
await page.keyboard.press("ArrowRight"); await page.keyboard.press("ArrowRight"); a = await S();
ok("→ 오른쪽", a.x === 5, a.x);
const m0 = JSON.stringify(a.m);
await page.keyboard.press("ArrowUp"); a = await S();
ok("↑ 회전(모양 바뀜)", JSON.stringify(a.m) !== m0 && a.m.length === 3 && a.m[0].length === 2, a.m);
for (let i = 0; i < 3; i++) await page.keyboard.press("ArrowUp");
a = await S();
ok("4번 돌리면 원래 모양·위치", JSON.stringify(a.m) === m0 && a.x === 5, a);
await page.evaluate(() => __t.set(null, { m: [[1], [1], [1], [1]], c: 1, x: 9, y: 3 }));
await page.keyboard.press("ArrowUp"); a = await S();
ok("벽 옆 회전 시 판 안에 유지", a.m[0].length === 4 && a.x >= 0 && a.x + 4 <= 10, a);
await page.evaluate(() => __t.set(null, { m: __t.SHAPES[1], c: 2, x: 8, y: 0 }));
await page.keyboard.down("ArrowLeft"); await sleep(600); await page.keyboard.up("ArrowLeft"); a = await S();
ok("← 누르고 있으면 연속 이동 후 벽에서 멈춤", a.x === 0, a.x);

const iv = await page.evaluate(() => { const r = []; for (let n = 0; n <= 200; n += 10) { __t.setLines(n); r.push(Math.round(__t.interval())); } __t.setLines(0); return r; });
ok("레벨이 오르면 낙하 간격 감소", iv.every((v, i) => i === 0 || v <= iv[i - 1]) && iv[0] > iv[10], iv);
console.log("      레벨1~21 낙하 간격(ms): " + iv.join(","));
await page.evaluate(() => { __t.set(__t.newBoard(), { m: __t.SHAPES[1], c: 2, x: 4, y: 0 }); __t.setLines(0); });
await sleep(1700); const slow = (await S()).y;
await page.evaluate(() => { __t.set(__t.newBoard(), { m: __t.SHAPES[1], c: 2, x: 4, y: 0 }); __t.setLines(100); });
await sleep(1700); const fast = (await S()).y;
ok("레벨 11이 레벨 1보다 실제로 빨리 떨어짐", fast >= slow * 3 && slow >= 1, { slow, fast });

// ↓: 낙하 대기 시간이 쌓인 뒤에 눌러도 순간 이동하지 않고 일정하게 빨라져야 한다
for (const wait of [0, 300, 650]) {
  await page.evaluate(() => { __t.setLines(0); __t.set(__t.newBoard(), { m: __t.SHAPES[1], c: 2, x: 4, y: 0 }); });
  await sleep(wait);
  const y0 = (await S()).y;
  await page.keyboard.down("ArrowDown"); await sleep(150); const y1 = (await S()).y; await sleep(250); const y2 = (await S()).y;
  await page.keyboard.up("ArrowDown");
  ok(`↓ 누르면 빠르게, 순간 이동 없음 (${wait}ms 뒤 누름)`, y1 - y0 >= 1 && y1 - y0 <= 5 && y2 - y1 >= 3 && y2 - y1 <= 8, { y0, y1, y2 });
}

await page.evaluate(() => {
  const b = __t.newBoard(); for (let c = 4; c < 10; c++) b[19][c] = 1;
  __t.setLines(0); __t.set(b, { m: __t.SHAPES[0], c: 1, x: 0, y: 0 });
});
let before = (await S()).score;
await page.keyboard.down("ArrowDown");
await page.waitForFunction(() => __t.s.lines === 1, undefined, { timeout: 8000 });
a = await S();
ok("한 줄 완성 시 지워짐(줄 1, 맨 아래 비움)", a.lines === 1 && a.bottom.every(v => !v), a);
ok("한 줄 점수 100 + 내리기 점수", a.score - before >= 100 && a.score - before <= 120, a.score - before);
await sleep(350); a = await S();
ok("블록이 놓인 뒤 다음 블록은 빠르게 안 떨어짐", a.y <= 1, a.y);
await page.keyboard.up("ArrowDown");

await page.evaluate(() => {
  const b = __t.newBoard(); for (let r = 16; r < 20; r++) for (let c = 0; c < 9; c++) b[r][c] = 2;
  __t.setLines(8); __t.set(b, { m: [[1], [1], [1], [1]], c: 1, x: 9, y: 0 });
});
before = (await S()).score;
await page.keyboard.down("ArrowDown");
await page.waitForFunction(() => __t.s.lines === 12, undefined, { timeout: 8000 });
await page.keyboard.up("ArrowDown");
a = await S();
ok("네 줄 동시 지우기 → 줄 12, 레벨 2", a.lines === 12 && a.level === 2 && a.bottom.every(v => !v), a);
ok("네 줄 점수 1600 + 내리기 점수", a.score - before >= 1600 && a.score - before <= 1620, a.score - before);
ok("HUD 표시 일치", await page.evaluate(() => document.getElementById("lines").textContent === "12" && document.getElementById("level").textContent === "2" && +document.getElementById("score").textContent === __t.s.score));

await page.keyboard.press("p"); a = await S(); await sleep(1000); let b2 = await S();
ok("P 일시정지: 멈춤 + 팝업", a.state === "paused" && b2.y === a.y && await shown("popPause"), { a: a.y, b: b2.y });
await page.click("#btnResume");
ok("계속 버튼으로 재개", (await S()).state === "playing");

await page.evaluate(() => {
  const b = __t.newBoard(); for (let r = 1; r < 20; r++) for (let c = 0; c < 9; c++) b[r][c] = 3;
  __t.set(b, { m: __t.SHAPES[1], c: 2, x: 0, y: -1 });
});
await page.keyboard.down("ArrowDown");
await page.waitForFunction(() => __t.s.state === "over", undefined, { timeout: 8000 });
await page.keyboard.up("ArrowDown");
const over = await page.evaluate(() => ({ pop: document.getElementById("popOver").classList.contains("show"), score: __t.s.score, shown: +document.getElementById("overScore").textContent, best: JSON.parse(localStorage.getItem("gr.blocks.best")), bestShown: +document.getElementById("overBest").textContent }));
ok("게임 오버 팝업 + 최고 점수 저장", over.pop && over.shown === over.score && over.best === over.score && over.bestShown === over.best && over.score > 0, over);
await shot("blocks-over.png");
await page.click("#popOver [data-restart]");
a = await S();
ok("다시 시작: 점수·줄 초기화", a.state === "playing" && a.score === 0 && a.lines === 0 && a.level === 1, a);

// ───────── 3. 벽돌깨기 (PC) ─────────
console.log("== 벽돌깨기");
await loadPatched("/bricks/index.html", BRICKS_RE, BRICKS_HOOK);
ok("단계 선택: 100개 중 1단계만 열림", await page.evaluate(() => document.querySelectorAll("#levels button").length === 100 && document.querySelectorAll("#levels button:not(:disabled)").length === 1));
await page.click('loc=role:button[name="1"]');
let s = await page.evaluate(() => { const s = __t.s; return { state: s.state, remaining: s.remaining, lives: s.lives, pop: document.getElementById("popSelect").classList.contains("show") }; });
ok("1단계 시작: 대기 상태, 벽돌 40개, 목숨 3", s.state === "ready" && s.remaining === 40 && s.lives === 3 && !s.pop, s);
await page.keyboard.down("ArrowRight"); await sleep(700); await page.keyboard.up("ArrowRight");
let px = await page.evaluate(() => ({ padX: __t.s.padX, ballX: __t.s.balls[0].x }));
ok("→ 패들이 오른쪽 끝까지, 공도 따라감", px.padX === 438 && px.ballX === 438, px);
await page.keyboard.down("ArrowLeft"); await sleep(1000); await page.keyboard.up("ArrowLeft");
px = await page.evaluate(() => __t.s.padX);
ok("← 패들이 왼쪽 끝까지", px === 42, px);
await page.keyboard.press("Space");
await sleep(200);
s = await page.evaluate(() => ({ state: __t.s.state, y: __t.s.balls[0].y }));
ok("스페이스로 발사", s.state === "playing" && s.y < 580, s);

const it = await page.evaluate(() => {
  const r = {}, t = __t;
  t.set({ grid: t.s.grid, balls: [{ x: 240, y: 400, dx: 0, dy: -1, bomb: false }] });
  t.item("multi"); r.multi1 = t.s.balls.length; t.item("multi"); r.multi2 = t.s.balls.length;
  for (let i = 0; i < 5; i++) t.item("multi");
  r.multiCap = t.s.balls.length;
  r.unit = t.s.balls.every(b => Math.abs(Math.hypot(b.dx, b.dy) - 1) < 1e-9 && Math.abs(b.dy) >= 0.25 - 1e-9);
  const w0 = t.padW(), v0 = t.speed();
  t.item("wide"); r.wide = [w0, t.padW()];
  t.item("slow"); r.slow = [v0, t.speed()];
  t.item("pierce"); r.pierce = t.s.fx.pierce > t.s.time;
  const l0 = t.s.lives; t.item("life"); r.life = [l0, t.s.lives, document.getElementById("lives").textContent];
  const rem0 = t.s.remaining; t.item("spawn"); r.spawn = t.s.remaining - rem0;
  r.spawnCount = t.s.grid.flat().filter(v => v && v !== 9).length === t.s.remaining;
  t.item("bomb"); r.bomb = t.s.balls.every(b => b.bomb);
  return r;
});
ok("멀티볼: 1→3→9개, 최대치 제한", it.multi1 === 3 && it.multi2 === 9 && it.multiCap <= 32 && it.multiCap >= 27 && it.unit, it);
ok("패들 확대 84→132", it.wide[0] === 84 && it.wide[1] === 132, it.wide);
ok("느린 공: 속도 0.62배", Math.abs(it.slow[1] / it.slow[0] - 0.62) < 1e-9, it.slow);
ok("관통 효과 켜짐", it.pierce);
ok("목숨 +1 (HUD 반영)", it.life[1] === it.life[0] + 1 && +it.life[2] === it.life[1], it.life);
ok("벽돌 생성: 깰 벽돌 8개 증가", it.spawn === 8 && it.spawnCount, it);
ok("폭탄: 모든 공에 장전", it.bomb);
await shot("bricks-items.png");

await page.evaluate(() => { const t = __t; t.startLevel(1, true); t.set({ padX: 240, items: [{ x: 240, y: 540, def: t.ITEMS.find(i => i.id === "wide") }, { x: 60, y: 540, def: t.ITEMS.find(i => i.id === "life") }] }); });
await page.keyboard.press("Space");
await page.waitForFunction(() => __t.s.items.length === 0, undefined, { timeout: 5000 });
s = await page.evaluate(() => ({ w: __t.padW(), lives: __t.s.lives }));
ok("패들에 닿은 아이템만 적용(놓친 아이템은 무효)", s.w === 132 && s.lives === 3, s);

const bombRes = await page.evaluate(async () => {
  const t = __t; t.startLevel(1, true);
  const g = t.empty(); for (let r = 0; r < 3; r++) for (let c = 0; c < 10; c++) g[r][c] = r === 1 && c === 4 ? 9 : 2;
  t.set({ grid: g, state: "playing", padX: 400, balls: [{ x: t.brickX(5) + 22, y: t.brickY(2) + 40, dx: 0, dy: -1, bomb: true }] });
  const rem0 = t.s.remaining, sc0 = t.s.score;
  await new Promise(r => setTimeout(r, 400));
  const gg = t.s.grid; let gone = 0;
  for (let r = 1; r <= 2; r++) for (let c = 4; c <= 6; c++) if (!gg[r][c]) gone++;
  return { gone, removed: rem0 - t.s.remaining, score: t.s.score - sc0, bombLeft: t.s.balls.some(b => b.bomb) };
});
ok("폭탄 폭발: 주변 칸 제거(강철 포함), 1회용", bombRes.gone === 6 && bombRes.removed === 5 && bombRes.score === 60 && !bombRes.bombLeft, bombRes);

const hp = await page.evaluate(async () => {
  const t = __t, wait = ms => new Promise(r => setTimeout(r, ms)), r = {};
  const shoot = async (v, opt = {}) => {
    t.startLevel(1, true);
    const g = t.empty(); g[5][5] = v; g[0][0] = 1; if (opt.stack) g[4][5] = 3;
    t.set({ grid: g, state: "playing", padX: 60, balls: [{ x: t.brickX(5) + 22, y: t.brickY(5) + 60, dx: 0, dy: -1, bomb: false }] });
    if (opt.pierce) t.item("pierce");
    await wait(250);
    return { cell: t.s.grid[5][5], above: t.s.grid[4][5], dy: t.s.balls[0] && t.s.balls[0].dy };
  };
  r.hp3 = await shoot(3); r.hp1 = await shoot(1); r.steel = await shoot(9); r.pierce = await shoot(3, { pierce: true, stack: true });
  return r;
});
ok("내구도 3 벽돌: 한 번 맞으면 2, 공은 튕김", hp.hp3.cell === 2 && hp.hp3.dy > 0, hp.hp3);
ok("내구도 1 벽돌: 한 번에 깨짐", hp.hp1.cell === 0 && hp.hp1.dy > 0, hp.hp1);
ok("강철 벽돌: 안 깨지고 튕김", hp.steel.cell === 9 && hp.steel.dy > 0, hp.steel);
ok("관통 공: 내구도 무시하고 뚫고 지나감", hp.pierce.cell === 0 && hp.pierce.above === 0 && hp.pierce.dy < 0, hp.pierce);

await page.evaluate(() => { __t.startLevel(1, true); });
await page.keyboard.press("Space"); await sleep(100);
await page.keyboard.press("p");
const y1 = await page.evaluate(() => __t.s.balls[0].y); await sleep(400);
const y2 = await page.evaluate(() => ({ y: __t.s.balls[0].y, state: __t.s.state }));
ok("P 일시정지: 공 멈춤 + 팝업", y2.state === "paused" && y2.y === y1 && await shown("popPause"), { y1, y2 });
await page.click("#btnResume");
ok("계속 버튼으로 재개", await page.evaluate(() => __t.s.state === "playing"));

await page.evaluate(() => { const t = __t; t.startLevel(1, true); t.set({ state: "playing", padX: 400, balls: [{ x: 30, y: 620, dx: 0, dy: 1, bomb: false }] }); });
await page.waitForFunction(() => __t.s.lives === 2, undefined, { timeout: 5000 });
s = await page.evaluate(() => ({ state: __t.s.state, balls: __t.s.balls.length, hud: document.getElementById("lives").textContent }));
ok("공을 놓치면 목숨 -1, 공이 패들 위로 복귀", s.state === "ready" && s.balls === 1 && s.hud === "2", s);
await page.evaluate(() => { const t = __t; t.set({ lives: 1, state: "playing", padX: 400, balls: [{ x: 30, y: 620, dx: 0, dy: 1, bomb: false }] }); });
await page.waitForFunction(() => __t.s.state === "over", undefined, { timeout: 5000 });
ok("목숨 0 → 게임 오버 팝업", await shown("popOver"));
await page.click("#popOver [data-retry]");
s = await page.evaluate(() => ({ state: __t.s.state, lives: __t.s.lives, score: __t.s.score, level: __t.s.level }));
ok("다시 하기: 같은 단계, 목숨 3, 점수 0", s.state === "ready" && s.lives === 3 && s.score === 0 && s.level === 1, s);

await page.evaluate(() => {
  const t = __t, g = t.empty(); g[5][5] = 1;
  t.set({ grid: g, lives: 2, state: "playing", padX: 60, balls: [{ x: t.brickX(5) + 22, y: t.brickY(5) + 60, dx: 0, dy: -1, bomb: false }] });
});
await page.waitForFunction(() => __t.s.state === "clear", undefined, { timeout: 5000 });
s = await page.evaluate(() => ({ pop: document.getElementById("popClear").classList.contains("show"), title: document.getElementById("clearTitle").textContent, unlocked: JSON.parse(localStorage.getItem("gr.bricks.unlocked")), best: JSON.parse(localStorage.getItem("gr.bricks.best")), score: __t.s.score, nextHidden: document.getElementById("btnNext").hidden }));
ok("마지막 벽돌을 깨면 클리어 팝업, 2단계 열림, 최고 점수 저장", s.pop && s.title === "Stage 1 Clear" && s.unlocked === 2 && s.best === s.score && s.score === 10 && !s.nextHidden, s);
await shot("bricks-clear.png");
await page.click("#btnNext");
s = await page.evaluate(() => ({ state: __t.s.state, level: __t.s.level, lives: __t.s.lives, score: __t.s.score, hud: document.getElementById("level").textContent, remaining: __t.s.remaining }));
ok("다음 단계: 2단계, 목숨·점수 유지", s.state === "ready" && s.level === 2 && s.lives === 2 && s.score === 10 && s.hud === "2" && s.remaining > 0, s);
await page.click("#btnPause"); await page.click("#popPause [data-select]");
ok("단계 선택 다시 열면 2단계까지 열림", await page.evaluate(() => document.querySelectorAll("#levels button:not(:disabled)").length === 2 && document.getElementById("popSelect").classList.contains("show")));

await page.evaluate(() => {
  const t = __t; t.startLevel(100, true);
  const g = t.empty(); g[5][5] = 1;
  t.set({ grid: g, state: "playing", padX: 60, balls: [{ x: t.brickX(5) + 22, y: t.brickY(5) + 60, dx: 0, dy: -1, bomb: false }] });
});
await page.waitForFunction(() => __t.s.state === "clear", undefined, { timeout: 5000 });
s = await page.evaluate(() => ({ title: document.getElementById("clearTitle").textContent, nextVisible: getComputedStyle(document.getElementById("btnNext")).display, unlocked: JSON.parse(localStorage.getItem("gr.bricks.unlocked")) }));
ok("100단계 클리어: 다음 버튼 숨김, 101단계 없음", s.title === "All Stages Clear" && s.nextVisible === "none" && s.unlocked === 100, s);

// 100단계를 15초 자동 플레이: 패들이 공을 조금 비껴 받게 해서 여러 방향으로 튀게 한다
await page.evaluate(() => {
  const t = __t; t.startLevel(100, true);
  const hp = () => t.s.grid.flat().filter(v => v && v !== 9).reduce((a, b) => a + b, 0);
  const r = window.__soak = { start: t.s.remaining, hp0: hp(), bad: 0, frames: 0, maxBalls: 0, done: false };
  t.launch();
  const end = performance.now() + 15000;
  (function tick() {
    if (performance.now() >= end || t.s.state === "clear" || t.s.state === "over") {
      Object.assign(r, { hp1: hp(), remaining: t.s.remaining, score: t.s.score, lives: t.s.lives, state: t.s.state, done: true });
      return;
    }
    if (t.s.state === "ready") t.launch();
    const bs = t.s.balls; r.frames++; r.maxBalls = Math.max(r.maxBalls, bs.length);
    for (const b of bs) if (!isFinite(b.x) || !isFinite(b.y) || b.x < 6.9 || b.x > 473.1 || b.y < 6.9 || Math.abs(Math.hypot(b.dx, b.dy) - 1) > 1e-6) r.bad++;
    const low = bs.reduce((a, b) => (b.dy > 0 && (!a || b.y > a.y) ? b : a), null);
    if (low) t.set({ padX: Math.max(42, Math.min(438, low.x + 28 * Math.sin(performance.now() / 700))) });
    requestAnimationFrame(tick);
  })();
});
await page.waitForFunction(() => window.__soak.done, undefined, { timeout: 40000 });
const soak = await page.evaluate(() => window.__soak);
ok("100단계 15초 자동 플레이: 공이 판 밖으로 안 나가고 값 이상 없음, 벽돌 내구도 합계 감소", soak.bad === 0 && soak.hp1 < soak.hp0 && soak.frames > 300, soak);
console.log("      " + JSON.stringify(soak));
await shot("bricks-100.png");

// ───────── 4. 하드코어 스네이크 (PC) ─────────
console.log("== 스네이크");
const SNAKE_HOOK = `window.__t = {
  get s() { return { state, stage, N, score, best, snake, dir, nextDir, turned, enemies, food, star, eaten, invLeft, starTimer, tickNo, bannerLeft, overDelay, particles: particles.length }; },
  set(o) { if ("snake" in o) snake = o.snake; if ("dir" in o) dir = nextDir = DIRS[o.dir]; if ("enemies" in o) enemies = o.enemies;
    if ("food" in o) food = o.food; if ("star" in o) star = o.star; if ("invLeft" in o) invLeft = o.invLeft; if ("starTimer" in o) starTimer = o.starTimer;
    if ("stage" in o) stage = o.stage; if ("state" in o) state = o.state; if ("eaten" in o) eaten = o.eaten; if ("tickAcc" in o) tickAcc = o.tickAcc;
    if ("tickNo" in o) tickNo = o.tickNo; if ("score" in o) score = o.score; if ("overDelay" in o) overDelay = o.overDelay; },
  tick, update, moveEnemies, setupStage, start, mapSize, cam, visible };`;
await loadPatched("/snake/index.html", BLOCKS_RE, SNAKE_HOOK);
// 시험용 도우미: 직선 몸통 만들기, 멈춘 상태에서 한 단계씩 진행
await page.evaluate(() => {
  window.line = (x, y, dx, dy, n) => Array.from({ length: n }, (_, i) => ({ x: x - dx * i, y: y - dy * i }));
  window.foe = (x, y, dx, dy, chase = false) => ({ body: line(x, y, dx, dy, 6), dir: { x: dx, y: dy }, chase });
  window.stageOf = n => { __t.set({ stage: n, state: "paused" }); __t.setupStage(); __t.set({ enemies: [], food: { x: 0, y: 0 } }); };
  window.key = code => { const e = new KeyboardEvent("keydown", { code, cancelable: true, bubbles: true }); window.dispatchEvent(e); return e.defaultPrevented; };
});
ok("시작 대기 상태 + 시작 팝업", await page.evaluate(() => __t.s.state === "ready") && await shown("popStart"));

let r = await page.evaluate(() => {
  const sizes = [1, 2, 3, 4, 5, 6, 7, 8, 9].map(__t.mapSize), counts = [];
  for (let st = 1; st <= 9; st++) { __t.set({ stage: st, state: "paused" }); __t.setupStage(); counts.push(__t.s.enemies.length); }
  return { sizes: sizes.join(), counts: counts.join() };
});
ok("단계별 맵 크기 25→85(최대), 나쁜 뱀 1→8마리(최대)", r.sizes === "25,35,45,55,65,75,85,85,85" && r.counts === "1,2,3,4,5,6,7,8,8", r);

r = await page.evaluate(() => {
  let bad = 0, runs = 0, minDist = 99;
  for (let st = 1; st <= 9; st++) for (let k = 0; k < 40; k++) {
    __t.set({ stage: st, state: "paused" }); __t.setupStage(); runs++;
    const s = __t.s, N = s.N, c = Math.floor(N / 2), head = s.snake[0], seen = new Set();
    if (s.snake.length !== 4 || head.x !== c || head.y !== c || s.eaten !== 0 || s.invLeft !== 0 || s.star || s.starTimer !== 10) bad++;
    for (const e of s.enemies) {
      if (e.body.length !== 6 || e.chase) bad++;
      e.body.forEach((p, i) => {
        const d = Math.abs(p.x - head.x) + Math.abs(p.y - head.y); minDist = Math.min(minDist, d);
        if (p.x < 0 || p.y < 0 || p.x >= N || p.y >= N || d <= 9 || seen.has(p.y * N + p.x)) bad++;
        if (i && Math.abs(p.x - e.body[i - 1].x) + Math.abs(p.y - e.body[i - 1].y) !== 1) bad++;
        seen.add(p.y * N + p.x);
      });
    }
    const f = s.food;
    if (f.x < 0 || f.y < 0 || f.x >= N || f.y >= N || seen.has(f.y * N + f.x) || s.snake.some(p => p.x === f.x && p.y === f.y)) bad++;
  }
  return { bad, runs, minDist };
});
ok("단계 시작 360회: 내 뱀은 중앙, 나쁜 뱀은 맨해튼 9칸 밖·맵 안·겹침 없음, 먹이는 빈 칸", r.bad === 0 && r.minDist >= 10, r);

r = await page.evaluate(() => {
  const at = (st, x, y) => { stageOf(st); __t.set({ snake: [{ x, y }, { x: x - 1, y }] }); const c = __t.cam(); return c.x + "," + c.y; };
  return [at(1, 1, 0), at(1, 24, 24), at(1, 12, 12), at(3, 20, 30), at(7, 84, 1)].join(" ");
});
ok("카메라: 머리를 가운데 두되 맵 안으로 제한", r === "0,0 4,4 2,2 10,20 64,0", r);

r = await page.evaluate(() => {
  stageOf(3); __t.set({ snake: line(12, 12, 1, 0, 4) });
  return [[18, 14], [12, 18], [17, 17], [12, 19], [18, 15], [6, 9]].map(([x, y]) => __t.visible({ x, y })).join();
});
ok("시야: 직선 거리 6.5칸 이하만 보임", r === "true,true,false,false,false,false", r);

r = await page.evaluate(() => {
  stageOf(3); __t.set({ snake: line(22, 22, 1, 0, 4), dir: "right", state: "playing", tickAcc: -1000 });
  const o = {}, pos = () => __t.s.snake[0].x + "," + __t.s.snake[0].y;
  o.prevent = ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "KeyW", "KeyA", "KeyS", "KeyD"].every(c => { const p = key(c); __t.set({ dir: "right" }); __t.tick(); return p; });
  __t.set({ snake: line(22, 22, 1, 0, 4), dir: "right" }); __t.tick();
  key("ArrowUp"); key("ArrowLeft"); __t.tick(); o.oneTurn = pos();          // 한 틱에 한 번만: 위만 적용
  key("ArrowDown"); __t.tick(); o.noReverse = pos();                          // 정반대는 무시
  key("KeyA"); __t.tick(); o.wasd = pos();
  key("KeyS"); __t.tick(); key("KeyD"); __t.tick(); key("KeyW"); __t.tick(); o.wasd2 = pos();
  __t.set({ state: "paused" });
  return o;
});
ok("방향키·WASD 입력 시 페이지 스크롤 방지", r.prevent, r);
ok("한 틱에 방향 전환 1회, 180도 회전 무시, WASD 이동", r.oneTurn === "23,21" && r.noReverse === "23,20" && r.wasd === "22,20" && r.wasd2 === "23,20", r);

r = await page.evaluate(() => {
  const o = {};
  stageOf(1); __t.set({ snake: line(24, 5, 1, 0, 4), dir: "right" }); __t.tick(); o.wall = __t.s.state;
  stageOf(1); __t.set({ snake: line(24, 5, 1, 0, 4), dir: "right", invLeft: 5 }); __t.tick(); o.wallInv = __t.s.state;
  stageOf(1); __t.set({ snake: line(5, 0, 0, -1, 4), dir: "up", invLeft: 5 }); __t.tick(); o.wallTop = __t.s.state;
  const loop = [[5, 5], [5, 6], [4, 6], [4, 5], [4, 4], [5, 4], [6, 4]].map(([x, y]) => ({ x, y }));
  stageOf(1); __t.set({ snake: loop.map(p => ({ ...p })), dir: "up" }); __t.tick(); o.self = __t.s.state;
  stageOf(1); __t.set({ snake: loop.map(p => ({ ...p })), dir: "up", invLeft: 5 }); __t.tick(); o.selfInv = __t.s.state + ":" + __t.s.snake.length;
  stageOf(1); __t.set({ snake: loop.slice(0, 4).map(p => ({ ...p })), dir: "left" }); __t.tick(); o.tail = __t.s.state + ":" + __t.s.snake[0].x + "," + __t.s.snake[0].y;
  return o;
});
ok("외벽 충돌 = 게임 오버 (무적 중에도)", r.wall === "over" && r.wallInv === "over" && r.wallTop === "over", r);
ok("자기 몸통 충돌 = 게임 오버, 무적 중엔 통과, 비는 꼬리 칸은 안전", r.self === "over" && r.selfInv === "paused:7" && r.tail === "paused:4,5", r);

r = await page.evaluate(() => {
  const o = {};
  stageOf(2); __t.set({ score: 100, snake: line(10, 10, 1, 0, 4), dir: "right", food: { x: 11, y: 10 } });
  __t.tick();
  const s = __t.s; o.one = { eaten: s.eaten, score: s.score, len: s.snake.length, foodMoved: !(s.food.x === 11 && s.food.y === 10), foodFree: !s.snake.some(p => p.x === s.food.x && p.y === s.food.y), hud: document.getElementById("food").textContent + " " + document.getElementById("score").textContent };
  for (let i = 0; i < 4; i++) { const h = __t.s.snake[0]; __t.set({ food: { x: h.x + 1, y: h.y } }); __t.tick(); }
  const t = __t.s;
  o.up = { state: t.state, stage: t.stage, N: t.N, enemies: t.enemies.length, score: t.score, eaten: t.eaten, len: t.snake.length, head: t.snake[0].x + "," + t.snake[0].y, banner: t.bannerLeft,
    hud: ["stage", "map", "food", "score"].map(id => document.getElementById(id).textContent).join(" ") };
  return o;
});
ok("먹이: 개수·점수(10×단계)·길이 증가, 새 먹이는 빈 칸", r.one.eaten === 1 && r.one.score === 120 && r.one.len === 5 && r.one.foodMoved && r.one.foodFree && r.one.hud === "1/5 120", r.one);
ok("먹이 5개 → 다음 단계: 맵 45x45, 나쁜 뱀 3마리, 점수 유지, 중앙에서 새로 시작", r.up.state === "transition" && r.up.stage === 3 && r.up.N === 45 && r.up.enemies === 3 && r.up.score === 200 && r.up.eaten === 0 && r.up.len === 4 && r.up.head === "22,22" && r.up.banner === 1.5 && r.up.hud === "3 45x45 0/5 200", r.up);
await shot("snake-stageup.png");
await sleep(1000);
const mid = await page.evaluate(() => ({ state: __t.s.state, head: __t.s.snake[0].x }));
await page.waitForFunction(() => __t.s.state === "playing", undefined, { timeout: 3000 });
const after = await page.evaluate(() => { const b = __t.s.bannerLeft; __t.set({ state: "paused" }); return b; });
ok("단계 전환 중 1.5초 정지 후 재개", mid.state === "transition" && mid.head === 22 && after <= 0, { mid, after });

r = await page.evaluate(() => {
  const o = {}, run = (dist, chase) => { stageOf(5); __t.set({ snake: line(30, 30, 1, 0, 4), enemies: [foe(30, 30 + dist, 1, 0, chase)] }); __t.moveEnemies(); return __t.s.enemies[0].chase; };
  o.t8 = run(8, false); o.t7 = run(7, false); o.t9stay = run(9, true); o.t9off = run(9, false); o.t11 = run(11, true); o.t12 = run(12, true);
  return o;
});
ok("추격 시작은 7칸 이하, 해제는 11칸 초과 (그 사이에서는 상태 유지)", r.t8 === false && r.t7 === true && r.t9stay === true && r.t9off === false && r.t11 === true && r.t12 === false, r);

r = await page.evaluate(() => {
  const o = {}, head = e => e.body[0].x + "," + e.body[0].y;
  const base = () => { stageOf(3); __t.set({ snake: line(20, 20, 1, 0, 4) }); };
  base(); __t.set({ enemies: [foe(20, 25, -1, 0, true)] }); __t.moveEnemies(); o.toward = head(__t.s.enemies[0]);
  base(); __t.set({ enemies: [foe(20, 25, -1, 0, true), foe(20, 24, 0, -1 + 2, false)] });
  // 두 번째 뱀 몸통이 (20,24)를 막고 있으면 그 칸을 피해 다음으로 가까운 칸으로
  __t.set({ enemies: [foe(20, 25, -1, 0, true), { body: line(20, 24, 1, 0, 6).map(p => ({ x: p.x + 0, y: p.y })), dir: { x: 1, y: 0 }, chase: false }] });
  const blockers = __t.s.enemies[1].body.map(p => p.x + "," + p.y);
  __t.moveEnemies(); o.avoid = head(__t.s.enemies[0]); o.blocked = blockers.includes("20,24");
  base(); __t.set({ snake: line(20, 1, 1, 0, 4), enemies: [foe(22, 0, 0, -1, true)] }); __t.moveEnemies(); o.wall = head(__t.s.enemies[0]);
  base(); __t.set({ snake: line(40, 40, 1, 0, 4), enemies: [foe(0, 0, -1, 0, false), { body: line(0, 1, 0, -1, 6), dir: { x: 0, y: -1 }, chase: false }] });
  const e0 = __t.s.enemies[0]; __t.moveEnemies(); o.reverse = head(e0) + " " + e0.dir.x + "," + e0.dir.y + " len" + e0.body.length;
  return o;
});
ok("추격: 안전한 칸 중 내 머리에 가장 가까운 칸 선택", r.toward === "20,24", r);
ok("추격: 다른 나쁜 뱀이 막은 칸은 피함", r.blocked && r.avoid !== "20,24" && ["19,25", "20,26"].includes(r.avoid), r);
ok("추격: 벽 밖으로 나가지 않음", ["21,0", "23,0"].includes(r.wall), r);
ok("막다른 곳에서는 몸을 뒤집어 빠져나옴", r.reverse === "5,0 1,0 len6", r);

r = await page.evaluate(() => {
  __t.set({ stage: 9, state: "paused" }); __t.setupStage();
  __t.set({ snake: line(42, 42, 1, 0, 4) });
  let bad = 0, chases = 0, moved = 0;
  const N = __t.s.N;
  for (let t = 0; t < 6000; t++) {
    if (t % 500 === 0) __t.set({ snake: line(5 + (t / 500) * 6, 10 + (t / 500) * 5, 1, 0, 4) });   // 내 뱀 위치를 바꿔 가며 추격·배회를 섞는다
    const before = __t.s.enemies.map(e => e.body[0].x + "," + e.body[0].y).join("|");
    __t.moveEnemies();
    if (before !== __t.s.enemies.map(e => e.body[0].x + "," + e.body[0].y).join("|")) moved++;
    const seen = new Set();
    for (const e of __t.s.enemies) {
      if (e.chase) chases++;
      if (e.body.length !== 6) bad++;
      e.body.forEach((p, i) => {
        if (p.x < 0 || p.y < 0 || p.x >= N || p.y >= N || seen.has(p.y * N + p.x)) bad++;
        if (i && Math.abs(p.x - e.body[i - 1].x) + Math.abs(p.y - e.body[i - 1].y) !== 1) bad++;
        seen.add(p.y * N + p.x);
      });
    }
  }
  return { bad, chases, moved };
});
ok("나쁜 뱀 8마리 6000틱: 맵 이탈·몸통 끊김·서로 겹침 없음, 추격 상태 발생", r.bad === 0 && r.chases > 0 && r.moved > 5900, r);

r = await page.evaluate(() => {
  const o = {};
  const intoBody = inv => { stageOf(3); __t.set({ snake: line(20, 20, 1, 0, 4), dir: "right", invLeft: inv, tickNo: 3, enemies: [{ body: line(21, 20, 0, -1, 6), dir: { x: 0, y: -1 }, chase: false }] }); __t.tick(); return __t.s.state; };
  o.hit = intoBody(0); o.hitInv = intoBody(5);
  const bitten = inv => { stageOf(3); __t.set({ snake: line(20, 20, 1, 0, 7), dir: "right", invLeft: inv, tickNo: 0, enemies: [{ body: line(18, 21, 0, -1, 6), dir: { x: 0, y: -1 }, chase: true }] }); __t.tick(); return __t.s.state + ":" + __t.s.enemies[0].body[0].x + "," + __t.s.enemies[0].body[0].y; };
  o.bite = bitten(0); o.biteInv = bitten(5);
  stageOf(3); __t.set({ snake: line(20, 20, 1, 0, 4), dir: "right", invLeft: 99, tickNo: 0, enemies: [foe(5, 5, 1, 0, false)] });
  let moves = 0;
  for (let i = 0; i < 8; i++) { const b = JSON.stringify(__t.s.enemies[0].body[0]); __t.tick(); if (b !== JSON.stringify(__t.s.enemies[0].body[0])) moves++; }
  o.rest = moves;
  return o;
});
ok("내 머리가 나쁜 뱀에 닿으면 게임 오버, 무적 중엔 통과", r.hit === "over" && r.hitInv === "paused", r);
ok("나쁜 뱀 머리가 내 몸통에 닿으면 게임 오버, 무적 중엔 통과", r.bite === "over:18,20" && r.biteInv === "paused:18,20", r);
ok("나쁜 뱀은 4틱 중 3틱만 이동", r.rest === 6, r);

r = await page.evaluate(() => {
  const o = {};
  stageOf(2); __t.set({ snake: line(10, 10, 1, 0, 4), dir: "right", state: "playing", tickAcc: -1000, starTimer: 10 });
  __t.update(9.9); o.before = !!__t.s.star;
  __t.update(0.2); const st = __t.s.star, s = __t.s;
  o.spawn = !!st && st.x >= 0 && st.y >= 0 && st.x < s.N && st.y < s.N && !s.snake.some(p => p.x === st.x && p.y === st.y) && !(st.x === s.food.x && st.y === s.food.y);
  __t.update(30); o.onlyOne = !!__t.s.star && __t.s.star.x === st.x && __t.s.star.y === st.y;
  __t.set({ star: { x: 11, y: 10 } }); __t.tick(); o.got = [__t.s.invLeft, !!__t.s.star];
  __t.update(5.1); o.warn = +__t.s.invLeft.toFixed(2); o.noStarWhileInv = !__t.s.star;
  __t.update(2); o.end = [__t.s.invLeft, __t.s.starTimer];
  __t.update(14.9); o.notYet = !!__t.s.star; __t.update(0.2); o.again = !!__t.s.star;
  __t.set({ state: "paused", invLeft: 3.5 });
  return o;
});
ok("실드 스타: 단계 시작 10초 뒤 빈 칸에 1개만 생성", r.before === false && r.spawn && r.onlyOne, r);
ok("실드 스타 획득 → 7초 무적, 무적 중에는 새 별 없음", r.got[0] === 7 && r.got[1] === false && r.warn === 1.9 && r.noStarWhileInv, r);
ok("무적 종료 15초 뒤 다시 생성", r.end[0] === 0 && r.end[1] === 15 && r.notYet === false && r.again === true, r);
await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
ok("HUD 무적 게이지가 남은 시간만큼 표시", await page.evaluate(() => document.getElementById("gauge").style.width === "50%"));
await shot("snake-shield.png");

// 화면 픽셀: 안개, 시야 안 적, 미니맵
const pix = () => page.evaluate(async () => {
  await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
  const cv = document.getElementById("field"), g = cv.getContext("2d"), k = cv.width / 420;
  const at = (x, y) => [...g.getImageData(Math.round(x * k), Math.round(y * k), 1, 1).data].slice(0, 3);
  const mini = g.getImageData(Math.round(326 * k), Math.round(8 * k), Math.round(86 * k), Math.round(86 * k)).data;
  let sum = 0; for (let i = 0; i < mini.length; i += 4) sum = (sum * 31 + mini[i] * 3 + mini[i + 1] * 5 + mini[i + 2] * 7) % 1000000007;
  const s = __t.s, c = __t.cam(), hx = (s.snake[0].x - c.x + 0.5) * 20, hy = (s.snake[0].y - c.y + 0.5) * 20;
  const mk = 86 / s.N;
  return { near: at(hx + 60, hy + 50), far: at(hx + 170, hy), corner: at(4, 400), foe4: at(hx + 80, hy), foe8: at(hx, hy - 160), miniFood: at(326 + (s.food.x + 0.5) * mk, 8 + (s.food.y + 0.5) * mk), miniSum: sum };
});
await page.evaluate(() => { stageOf(3); __t.set({ snake: line(22, 22, 1, 0, 4), invLeft: 0, food: { x: 5, y: 40 }, enemies: [foe(26, 22, -1, 0, false), foe(22, 14, 0, 1, true), foe(40, 4, 1, 0, false), foe(38, 8, 0, 1, true)] }); });
const FOES = "[foe(26, 22, -1, 0, false), foe(22, 14, 0, 1, true), foe(40, 4, 1, 0, false), foe(38, 8, 0, 1, true)]";
for (let i = 0; i < 3; i++) await pix();        // 브라우저가 캔버스 읽기 방식을 바꾸는 시점을 지나가게 한다
const withFoes = await pix();
await shot("snake-fog.png");
await page.evaluate(() => { __t.set({ enemies: [] }); });
const noFoes = await pix();
await page.evaluate(code => { __t.set({ enemies: eval(code) }); }, FOES);
const withAgain = await pix();
const dark = c => c[0] <= 6 && c[1] <= 8 && c[2] <= 16;
ok("안개: 시야 밖(8.5칸, 화면 구석)은 완전한 암흑, 시야 안은 바닥이 보임", dark(withFoes.far) && dark(withFoes.corner) && !dark(withFoes.near), withFoes);
ok("시야 안(4칸)의 나쁜 뱀은 보이고, 시야 밖(8칸) 마디는 안 보임", withFoes.foe4[0] > 120 && withFoes.foe4[0] > withFoes.foe4[1] * 2 && dark(withFoes.foe8) && noFoes.foe4[0] < 60, { withFoes, noFoes });
ok("미니맵: 나쁜 뱀이 있든 없든 똑같이 그려짐(적 숨김), 먹이는 표시", withFoes.miniSum === noFoes.miniSum && withAgain.miniSum === noFoes.miniSum && withFoes.miniFood[1] > 180 && withFoes.miniFood[1] > withFoes.miniFood[0], { a: withFoes.miniSum, b: noFoes.miniSum, c: withAgain.miniSum, f: withFoes.miniFood });

// 실제 진행: 스페이스 시작·정지, 죽음 연출 후 게임 오버, 최고 점수 저장, 재시작
await page.evaluate(() => { stageOf(1); __t.set({ state: "ready" }); });
ok("스페이스 스크롤 방지 + 시작", await page.evaluate(() => key("Space") && __t.s.state === "playing" && __t.s.stage === 1 && __t.s.score === 0));
ok("스페이스로 일시정지", await page.evaluate(() => { key("Space"); return __t.s.state === "paused"; }) && await shown("popPause"));
ok("스페이스로 재개", await page.evaluate(() => { key("Space"); return __t.s.state === "playing"; }) && !(await shown("popPause")));
await page.evaluate(() => { __t.set({ score: 990, enemies: [], snake: line(22, 3, 1, 0, 4), dir: "right" }); });
await page.waitForFunction(() => __t.s.state === "over", undefined, { timeout: 5000 });
r = await page.evaluate(() => ({ particles: __t.s.particles, popNow: document.getElementById("popOver").classList.contains("show"), ignored: (key("Space"), __t.s.state) }));
ok("벽에 부딪히면 조각 연출이 먼저 나오고(팝업은 아직), 그동안 스페이스는 무시", r.particles > 0 && r.popNow === false && r.ignored === "over", r);
await shot("snake-die.png");
await page.waitForFunction(() => document.getElementById("popOver").classList.contains("show"), undefined, { timeout: 3000 });
r = await page.evaluate(() => ({ score: document.getElementById("overScore").textContent, best: document.getElementById("overBest").textContent, saved: localStorage.getItem("gr.snake.best"), hudBest: document.getElementById("best").textContent }));
ok("게임 오버 팝업 + 최고 점수 저장", r.score === "990" && r.best === "990" && r.saved === "990" && r.hudBest === "990", r);
ok("스페이스로 재시작: 1단계, 점수 0, 최고 점수 유지", await page.evaluate(() => { key("Space"); const s = __t.s; __t.set({ state: "paused" }); return s.stage === 1 && s.score === 0 && s.best === 990 && s.N === 25; }) && !(await shown("popOver")));

// 무작위 자동 플레이 2만 틱: 규칙을 그대로 적용해 여러 단계를 오가며 값이 깨지지 않는지 본다
r = await page.evaluate(() => {
  let bad = 0, deaths = 0, maxStage = 1, foods = 0;
  __t.start(); __t.set({ state: "paused" });
  const D = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }, names = Object.keys(D);
  let cur = "right";
  for (let t = 0; t < 20000; t++) {
    let s = __t.s;
    if (s.state === "over") { deaths++; __t.start(); __t.set({ state: "paused" }); cur = "right"; s = __t.s; }
    if (s.state === "transition") { __t.set({ state: "paused" }); cur = "right"; }
    const h = s.snake[0];
    // 먹이 쪽으로 가되 벽·몸통은 피하는 단순한 조종
    const okDir = n => { const x = h.x + D[n][0], y = h.y + D[n][1]; return !(D[n][0] === -D[cur][0] && D[n][1] === -D[cur][1]) && x >= 0 && y >= 0 && x < s.N && y < s.N && !s.snake.some(p => p.x === x && p.y === y); };
    const opts = names.filter(okDir).sort((a, b) => (Math.abs(h.x + D[a][0] - s.food.x) + Math.abs(h.y + D[a][1] - s.food.y)) - (Math.abs(h.x + D[b][0] - s.food.x) + Math.abs(h.y + D[b][1] - s.food.y)));
    if (opts.length) cur = opts[Math.random() < 0.9 ? 0 : Math.floor(Math.random() * opts.length)];
    const e0 = s.eaten, st0 = s.stage;
    __t.set({ dir: cur }); __t.tick();
    s = __t.s;
    if (s.eaten > e0 || s.stage > st0) foods++;
    maxStage = Math.max(maxStage, s.stage);
    if (s.state !== "over") {
      if (s.snake.some(p => p.x < 0 || p.y < 0 || p.x >= s.N || p.y >= s.N)) bad++;
      if (!s.food || s.food.x < 0 || s.food.x >= s.N || s.food.y < 0 || s.food.y >= s.N) bad++;
      if (s.N !== Math.min(85, 25 + 10 * (s.stage - 1)) || s.enemies.length !== Math.min(8, s.stage)) bad++;
      if (!Number.isFinite(s.score) || s.eaten < 0 || s.eaten > 4) bad++;
    }
  }
  __t.set({ state: "paused" });
  return { bad, deaths, maxStage, foods };
});
ok("자동 플레이 2만 틱: 뱀·먹이가 맵 안, 단계별 크기·적 수 일치, 여러 번 죽고 단계 상승", r.bad === 0 && r.deaths > 0 && r.maxStage >= 2 && r.foods > 10, r);
console.log("      " + JSON.stringify(r));

// ───────── 5. 휴대폰 화면 + 터치 패드 ─────────
console.log("== 휴대폰 화면");
await mobile(true);
await loadPatched("/blocks/index.html", BLOCKS_RE, BLOCKS_HOOK);
let lay = await page.evaluate(() => {
  const pad = document.querySelector(".pad").getBoundingClientRect(), cv = document.getElementById("board").getBoundingClientRect();
  return { touch: document.body.classList.contains("touch"), padDisplay: getComputedStyle(document.querySelector(".pad")).display, padTop: Math.round(pad.top), padBottom: Math.round(pad.bottom), cvBottom: Math.round(cv.bottom), cvW: Math.round(cv.width), cvH: Math.round(cv.height), vw: innerWidth, vh: innerHeight, scroll: document.documentElement.scrollHeight,
    hint: getComputedStyle(document.querySelector("#popStart .keys-touch")).display, pcHint: getComputedStyle(document.querySelector("#popStart .keys-pc")).display };
});
ok("블록 쌓기: 터치 기기에서 패드 표시, 판과 겹치지 않고 화면 안", lay.touch && lay.padDisplay === "flex" && lay.cvBottom <= lay.padTop && lay.padBottom <= lay.vh && lay.cvW <= lay.vw && lay.scroll <= lay.vh, lay);
ok("터치 기기에서는 패드 안내 문구로 바뀜", lay.hint === "block" && lay.pcHint === "none", lay);
await shot("m-blocks-start.png");
await tap("#btnStart");
await page.waitForFunction(() => __t.s.state === "playing", undefined, { timeout: 5000 });
await T();
await tap('.key[data-key="left"]');
let p = await page.evaluate(() => __t.s.piece.x); await sleep(400);
let p2 = await page.evaluate(() => ({ x: __t.s.piece.x, held: __t.s.held }));
ok("패드 ← 톡 누르면 한 칸만 이동", p === 3 && p2.x === 3 && p2.held.left === 0, { p, p2 });
await T();
await touch("touchStart", await center('.key[data-key="right"]')); await sleep(700);
const on = await page.evaluate(() => document.querySelector('.key[data-key="right"]').classList.contains("on"));
await touch("touchEnd");
p = await page.evaluate(() => __t.s.piece.x); await sleep(300);
p2 = await page.evaluate(() => ({ x: __t.s.piece.x, held: __t.s.held, on: document.querySelector('.key[data-key="right"]').classList.contains("on") }));
ok("패드 → 누르고 있으면 오른쪽 끝까지, 떼면 멈춤", p === 7 && p2.x === 7 && p2.held.right === 0 && on && !p2.on, { p, p2, on });
await T();
const mm = await page.evaluate(() => JSON.stringify(__t.s.piece.m));
await tap('.key[data-key="up"]');
ok("패드 회전 버튼", await page.evaluate(mm => JSON.stringify(__t.s.piece.m) !== mm, mm));
await T(); await sleep(500);
const yA = await page.evaluate(() => __t.s.piece.y);
await touch("touchStart", await center('.key[data-key="down"]')); await sleep(300);
const yB = await page.evaluate(() => __t.s.piece.y);
await shot("m-blocks.png");
await touch("touchEnd");
ok("패드 ↓ 누르면 빠르게(순간 이동 없음), 떼면 해제", yB - yA >= 3 && yB - yA <= 9 && await page.evaluate(() => __t.s.held.down === false), { yA, yB });
await tap("#btnPause");
ok("일시정지 버튼(터치)", await page.evaluate(() => __t.s.state === "paused") && await shown("popPause"));

await loadPatched("/bricks/index.html", BRICKS_RE, BRICKS_HOOK);
await shot("m-select.png");
await tap("#levels button");
await page.waitForFunction(() => __t.s.state === "ready", undefined, { timeout: 5000 });
ok("단계 버튼 터치로 1단계 시작", true);
lay = await page.evaluate(() => {
  const pad = document.querySelector(".pad").getBoundingClientRect(), cv = document.getElementById("field").getBoundingClientRect();
  return { padDisplay: getComputedStyle(document.querySelector(".pad")).display, padTop: Math.round(pad.top), padBottom: Math.round(pad.bottom), cvBottom: Math.round(cv.bottom), cvW: Math.round(cv.width), cvH: Math.round(cv.height), vw: innerWidth, vh: innerHeight, scroll: document.documentElement.scrollHeight };
});
ok("벽돌깨기: 패드 표시, 판과 겹치지 않고 화면 안", lay.padDisplay === "flex" && lay.cvBottom <= lay.padTop && lay.padBottom <= lay.vh && lay.cvW <= lay.vw && lay.scroll <= lay.vh, lay);
await touch("touchStart", await center('.key[data-key="left"]')); await sleep(400); await touch("touchEnd");
const xl = await page.evaluate(() => __t.s.padX); await sleep(250);
const xl2 = await page.evaluate(() => ({ x: __t.s.padX, held: __t.s.held }));
ok("패드 ← 누르는 동안 패들 이동, 떼면 멈춤", xl < 240 && xl2.x === xl && !xl2.held.left, { xl, xl2 });
await touch("touchStart", await center('.key[data-key="right"]')); await sleep(900); await touch("touchEnd");
const xr = await page.evaluate(() => __t.s.padX);
ok("패드 → 로 오른쪽 끝까지", xr === 438, xr);
await tap('.key[data-key="launch"]');
await sleep(300);
ok("패드 발사 버튼", await page.evaluate(() => __t.s.state === "playing" && __t.s.balls[0].y < 560));
await shot("m-bricks.png");

await loadPatched("/snake/index.html", BLOCKS_RE, SNAKE_HOOK);
lay = await page.evaluate(() => {
  const rc = s => document.querySelector(s).getBoundingClientRect();
  const pad = rc(".pad"), cv = rc("#field"), up = rc('.key[data-key="up"]'), dn = rc('.key[data-key="down"]'), lf = rc('.key[data-key="left"]'), rt = rc('.key[data-key="right"]');
  return { padDisplay: getComputedStyle(document.querySelector(".pad")).display, padTop: Math.round(pad.top), padBottom: Math.round(pad.bottom), cvBottom: Math.round(cv.bottom), cvW: Math.round(cv.width), cvH: Math.round(cv.height), vw: innerWidth, vh: innerHeight, scroll: document.documentElement.scrollHeight,
    cross: Math.abs(up.x - dn.x) < 1 && up.bottom <= dn.top && lf.right <= dn.left && rt.left >= dn.right && Math.abs(lf.y - dn.y) < 1 && Math.abs(rt.y - dn.y) < 1, keyH: Math.round(up.height), hudFits: [...document.querySelectorAll(".hud .tile")].every(t => t.scrollWidth <= t.clientWidth) };
});
ok("스네이크: 십자 패드 표시(위 / 왼쪽·아래·오른쪽), 판과 겹치지 않고 화면 안", lay.padDisplay === "grid" && lay.cross && lay.cvBottom <= lay.padTop && lay.padBottom <= lay.vh && lay.cvW <= lay.vw && lay.cvW === lay.cvH && lay.scroll <= lay.vh && lay.hudFits, lay);
console.log("      스네이크 배치: " + JSON.stringify(lay));
await shot("m-snake-start.png");
await tap("#btnStart");
await page.waitForFunction(() => __t.s.state === "playing", undefined, { timeout: 5000 });
// 벽까지 여유가 있도록 가장 큰 맵에서, 적 없이 방향 전환만 본다
await page.evaluate(() => { __t.set({ stage: 7 }); __t.setupStage(); __t.set({ enemies: [] }); });
await tap('.key[data-key="up"]');
await page.waitForFunction(() => __t.s.dir.y === -1, undefined, { timeout: 2000 });
ok("패드 ▲ 로 위로 방향 전환", true);
await tap('.key[data-key="left"]');
await page.waitForFunction(() => __t.s.dir.x === -1, undefined, { timeout: 2000 });
ok("패드 ◀ 로 왼쪽 방향 전환", true);
await tap('.key[data-key="down"]');
await page.waitForFunction(() => __t.s.dir.y === 1, undefined, { timeout: 2000 });
await tap('.key[data-key="right"]');
await page.waitForFunction(() => __t.s.dir.x === 1, undefined, { timeout: 2000 });
ok("패드 ▼ ▶ 방향 전환", true);
await shot("m-snake.png");
await tap("#btnPause");
ok("스네이크 일시정지 버튼(터치)", await page.evaluate(() => __t.s.state === "paused") && await shown("popPause"));

await page.cdp("Network.setBlockedURLs", { urls: [] });
await page.goto(B + "/index.html");
ok("로비(휴대폰): 가로 넘침 없음", await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
await page.evaluate(() => { let i = 0; (function f() { document.body.style.outlineColor = (i++ % 2) ? "#000" : "#001"; requestAnimationFrame(f); })(); });
await shot("m-lobby.png");

// 정리
await page.evaluate(() => { ["lang", "blocks.best", "bricks.best", "bricks.unlocked", "snake.best"].forEach(k => localStorage.removeItem("gr." + k)); sessionStorage.clear(); });
await mobile(false);
await page.cdp("Network.setCacheDisabled", { cacheDisabled: false });
console.log(`\nRESULT: ${pass} passed, ${fail} failed`);
await task.finish({ keep: [] });
