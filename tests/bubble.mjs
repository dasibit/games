// 방울 대작전 시험: python3 tests/runner.py bubble
const task = await createTaskSpace("game room bubble __RUN__");
const page = task.page("p1");
const B = "http://127.0.0.1:__PORT__", SHOT = "__SHOT__/";
let pass = 0, fail = 0;
const ok = (name, cond, info) => { cond ? pass++ : fail++; console.log((cond ? "PASS  " : "FAIL  ") + name + (cond ? "" : "  " + JSON.stringify(info))); };
const sleep = ms => page.evaluate(ms => new Promise(r => setTimeout(r, ms)), ms);
const center = sel => page.evaluate(sel => { const el = document.querySelector(sel); el.scrollIntoView({ block: "center" }); const r = el.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; }, sel);
const click = async sel => { const c = await center(sel); await page.cdp("Input.dispatchMouseEvent", { type: "mousePressed", x: c.x, y: c.y, button: "left", clickCount: 1 }); await page.cdp("Input.dispatchMouseEvent", { type: "mouseReleased", x: c.x, y: c.y, button: "left", clickCount: 1 }); };
const touch = (type, p) => page.cdp("Input.dispatchTouchEvent", { type, touchPoints: p ? [{ x: p.x, y: p.y, id: 1 }] : [] });
const shot = async name => { try { await page.screenshot({ path: SHOT + name }); } catch (e) { console.log("shot failed", name); } };
const KEYS = ["lang", "bubble.best", "bubble.mute"];
const RE = "beginStage\\(\\);\\s*setMuted\\(sfx\\.muted\\);\\s*toMenu\\(\\);\\s*requestAnimationFrame\\(frame\\);\\s*\\}\\)\\(\\);\\s*$";
// 게임 안쪽(클로저)에서 실행되는 시험 도구. 시험용 페이지에서 게임 원본을 그대로 읽어 실행한다
const HOOK = `
  const sim = (sec, fn, hz = 120) => { for (let i = 0, n = Math.round(sec * hz); i < n; i++) { update(1 / hz); if (fn && fn(i) === false) break; } };
  const still = (type, x, y) => { const e = makeFoe(type, x, y); e.dx = e.dy = 0; foes.push(e); return e; };
  const go = (st = 1, keep = false) => { startGame(); stage = st; beginStage(); state = 'playing'; introT = 0; input.left = input.right = input.jump = false; if (!keep) { foes = []; still('fly', 592, 64); } };
  const bub = (x, y, o = {}) => { const b = { x, y, r: BUB_R, state: 'FLOATING', kind: 'plain', t: 0, life: 1e9, seed: 0, ty: y, tx: x, off: x - W / 2, ...o }; if (b.special) b.r = BUB_R + 2; bubbles.push(b); return b; };
  const put2 = (x, y) => Object.assign(p, { x, y, vx: 0, vy: 0, prevY: y, ground: false });
  const pops = () => popups.map(q => q.text).join('|');
  const stat = { overs: 0, clears: 0, maxStage: 1, bad: [], oob: 0, nan: 0, maxPlain: 0, maxPart: 0, states: new Set(), deaths: 0, kills: 0, stages: new Set(), maxScore: 0 };
  const bot = { t: 0 };
  const soak = (ticks, god) => {
    for (let i = 0; i < ticks; i++) {
      if (state === 'over') { stat.overs++; startGame(); }
      if (state === 'allclear') { stat.clears++; nextLoop(); }
      if (god && lives < 3) lives = 3;
      if ((bot.t -= 1) <= 0) { bot.t = 5 + (Math.random() * 40 | 0); const r = Math.random(); input.left = r < 0.4; input.right = r >= 0.4 && r < 0.85; input.jump = Math.random() < 0.5; if (input.jump) p.buf = JUMP_BUF; }
      if (Math.random() < 0.08) p.shotBuf = 0.12;
      const l0 = lives, f0 = foes.length + bubbles.filter(b => b.state === 'TRAPPED').length;
      try { update(1 / 60); if (i % 7 === 0) draw(); } catch (e) { stat.bad.push(String(e.stack || e).slice(0, 300)); break; }
      if (lives < l0) stat.deaths++;
      stat.states.add(state); stat.stages.add(stage); stat.maxStage = Math.max(stat.maxStage, stage); stat.maxPart = Math.max(stat.maxPart, particles.length); stat.maxScore = Math.max(stat.maxScore, score);
      stat.maxPlain = Math.max(stat.maxPlain, bubbles.filter(b => !b.special && b.state !== 'TRAPPED').length);
      if (!isFinite(p.x + p.y + score) || foes.some(e => !isFinite(e.x + e.y)) || bubbles.some(b => !isFinite(b.x + b.y))) stat.nan++;
      if (p.dead <= 0 && (p.x < TS + 9 || p.x > W - TS - 9)) stat.oob++;
      if (foes.some(e => e.x < TS || e.x > W - TS)) stat.oob++;
    }
    return { ...stat, states: [...stat.states].join('/'), stages: [...stat.stages].join('') };
  };
  window.__t = { ev: c => eval(c) };
`;
const load = async () => {
  await page.cdp("Network.setBlockedURLs", { urls: [] });
  await page.goto(B + "/bubble/index.html");
  await page.evaluate(async keys => { keys.forEach(k => localStorage.removeItem("gr." + k)); sessionStorage.src = await (await fetch("game.js", { cache: "no-store" })).text(); }, KEYS);
  await page.cdp("Network.setBlockedURLs", { urls: ["*/bubble/game.js"] });
  await page.reload();
  await page.evaluate(({ re, hook }) => {
    window.__hold = true;                      // 시험에서는 시간을 직접 넘긴다 (화면 그리기는 그대로)
    window.__errs = []; addEventListener("error", e => __errs.push(String(e.message)));
    const src = sessionStorage.src, a = "if (state === 'playing' || state === 'grace' || state === 'transition') update(dt);";
    if (!src.includes(a)) throw new Error("frame patch failed");
    const patched = src.replace(a, "if ((state === 'playing' || state === 'grace' || state === 'transition') && !window.__hold) update(dt);").replace(new RegExp(re), m => hook + m);
    if (!patched.includes("window.__t")) throw new Error("patch failed");
    (0, eval)(patched);
  }, { re: RE, hook: HOOK });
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

console.log("== 방울 대작전");
await load();
let r = await page.evaluate(() => {
  const cv = document.getElementById("field").getBoundingClientRect(), st = document.getElementById("btnStart").getBoundingClientRect();
  return { title: document.title, menu: document.getElementById("popMenu").classList.contains("show"), state: __t.ev("state"), ratio: +(cv.width / cv.height).toFixed(3), startBottom: Math.round(st.bottom), vh: innerHeight, errs: __errs };
});
ok("첫 화면: 메뉴 상태, 640x480 비율 캔버스, 시작 버튼이 화면 안", r.title === "Bubble Trap - Game Room" && r.menu && r.state === "menu" && Math.abs(r.ratio - 640 / 480) < 0.02 && r.startBottom <= r.vh && !r.errs.length, r);
await shot("bubble-menu.png");
await click("#btnStart");
await sleep(120);
r = await C(`const a = [state, lives, score, stage, loop, !!sfx.ctx && sfx.ctx.state].join(); sim(1.5); const b = state; sim(0.2); return { a, b, c: state, p: [p.x, p.y].join(), foes: foes.map(e => e.type).join() }`);
ok("시작 버튼(실제 클릭): 스테이지 전환 화면 1.6초 뒤 플레이, 목숨 3, 왼쪽 아래에서 출발", r.a === "transition,3,0,1,1,running" && r.b === "transition" && r.c === "playing" && r.p === "64,448" && r.foes === "walk,walk,walk", r);

// 맵
r = await C(`
  const out = { rows: true, hole: true, under: [], kinds: [], stand: true, sig: new Set(), boss: [] };
  for (let s = 1; s <= 5; s++) {
    stage = s; beginStage(); out.sig.add(tiles.join(''));
    if (tiles.length !== ROWS || tiles.some(t => t.length !== COLS)) out.rows = false;
    for (const r of [0, ROWS - 1]) if (tiles[r] !== '#########..#########') out.hole = false;
    if (tiles.some(t => t[0] !== '#' || t[COLS - 1] !== '#')) out.rows = false;
    out.under.push(tiles.slice(1, ROWS - 1).some(t => '=#'.includes(t[9]) && '=#'.includes(t[10])));
    out.kinds.push(foes.map(e => e.type[0]).join(''));
    for (const e of foes) if (e.type !== 'fly' && !floorAt(e.x, e.y + 1)) out.stand = false;
    if (s === 5) out.boss = [!!boss, boss.hp, [5, 8, 11].map(r => tiles[r]).join('|'), LEVELS[4].boss];
  }
  out.sig = out.sig.size; out.t = [tile(-1, 5), tile(20, 5), tile(9, -1), tile(10, 15), tile(8, -1), tile(11, 15)].join('');
  return out;`);
ok("맵 20x15칸: 바깥 벽은 단단한 벽, 천장·바닥 가운데 2칸 구멍(위아래 순환), 구멍 아래에는 받쳐 줄 발판", r.rows && r.hole && r.under.every(Boolean) && r.t === "##..##", r);
ok("스테이지 5개: 1~4는 서로 다른 배치와 적 구성(3종), 5는 좌·중·우 3단 발판의 보스 아레나", r.sig === 5 && r.kinds.join() === "www,wssw,wwsff,wwssff," && r.stand && r.boss[0] && r.boss[1] === 12 && r.boss[2] === "#.===....==....===.#|#.===....==....===.#|#.===....==....===.#", r);

// 이동과 점프
r = await C(`
  const out = {}; go(1); p.inv = 1e9;
  input.right = true; sim(1); out.run = +(p.x - 64).toFixed(0); input.right = false; out.dir = p.dir;
  input.left = true; sim(2); out.wall = +p.x.toFixed(1); out.dirL = p.dir; input.left = false;
  put2(48, 448); sim(0.05); press('jump'); let top = 448; sim(1, () => { top = Math.min(top, p.y); }); release('jump'); out.apex = +(448 - top).toFixed(0); out.land = [p.y, p.ground];
  power.shoe = true; put2(64, 448); input.right = true; sim(1); out.shoe = +(p.x - 64).toFixed(0); input.right = false; power = {};
  return out;`);
ok("좌우 이동 초당 150px, 벽에서 멈춤, 방향 전환", Math.abs(r.run - 150) <= 2 && r.dir === 1 && Math.abs(r.wall - 42) < 0.1 && r.dirL === -1, r);
ok("점프 높이 약 108px(3칸 위 발판에 올라갈 수 있음), 다시 착지", r.apex >= 104 && r.apex <= 111 && r.land.join() === "448,true", r);
ok("빨간 신발: 이동 속도 1.35배", Math.abs(r.shoe - 202.5) <= 3, r);
r = await C(`
  const out = {}; go(1); p.inv = 1e9;
  put2(128, 448); sim(0.05); press('jump'); let minY = 448; sim(1.2, () => { minY = Math.min(minY, p.y); }); out.up = [p.y, p.ground, minY < 352];   // 아래에서 발판(11행, y=352)을 통과해 올라선다
  input.right = true; sim(1.2, () => p.ground); input.right = false; sim(0.6); out.off = [p.y, p.x > 256];                    // 발판 끝에서 걸어 나가면 바닥으로
  put2(128, 356); p.vy = 100; sim(0.5); out.inside = p.y;                                           // 발끝이 이미 윗면 아래면 착지하지 않는다
  put2(128, 340); p.vy = 100; sim(0.5); out.cross = p.y;                                            // 위에서 윗면을 지나며 떨어지면 착지
  put2(128, 300); p.vy = -300; sim(0.05); out.rising = p.vy < 0 && p.y < 352;
  go(4); p.inv = 1e9; put2(176, 352); sim(0.05); press('jump'); let m2 = 352; sim(1, () => { m2 = Math.min(m2, p.y); }); out.bump = +m2.toFixed(0);   // 단단한 블록 아랫면(y=288)에 머리가 막힘
  go(2); p.inv = 1e9; put2(270, 380); p.vy = -150; input.right = true; sim(0.08); input.right = false; out.side = +p.x.toFixed(1);                                              // 단단한 블록 옆면
  return out;`);
ok("원웨이 발판: 아래에서 점프하면 통과해 올라서고, 끝에서 걸어 나가면 떨어짐", r.up.join() === "352,true,true" && r.off.join() === "448,true" && r.rising, r);
ok("착지 조건: 이전 프레임 발끝이 윗면 위 + 지금 발끝이 윗면 아래 + 하강 중일 때만", r.inside === 448 && r.cross === 352, r);
ok("단단한 블록: 아래에서는 머리가 막히고 옆으로도 못 지나감", r.bump === 314 && Math.abs(r.side - 277.99) < 0.1, r);
r = await C(`
  const out = {}, edge = () => { go(1); p.inv = 1e9; put2(250, 352); sim(0.05); input.right = true; sim(1, () => p.ground); input.right = false; };
  edge(); sim(0.06); press('jump'); update(1 / 120); out.coyote = p.vy < 0;
  edge(); sim(0.1); press('jump'); update(1 / 120); out.late = p.vy < 0;
  const fall = wait => { go(1); p.inv = 1e9; put2(64, 418); sim(wait); press('jump'); let jumped = false; sim(0.4, () => { if (p.vy < -100) jumped = true; }); return jumped; };
  out.buffer = fall(0.12); out.early = fall(0.04);
  return out;`);
ok("코요테 타임: 발판을 벗어난 뒤 0.08초 안에는 점프 가능, 지나면 불가", r.coyote === true && r.late === false, r);
ok("점프 버퍼: 착지 0.10초 전에 누른 점프는 착지하자마자 발동, 더 일찍 누르면 무시", r.buffer === true && r.early === false, r);
r = await C(`
  const out = {}; go(1); p.inv = 1e9; put2(320, 440); let lo = 0, hi = 1e9; sim(2, () => { lo = Math.max(lo, p.y); hi = Math.min(hi, p.y); return !p.ground; });
  out.down = [lo > 480, hi < 60, p.y, p.ground];
  const f = { x: 320, y: 440, vx: 0, vy: 0 }; for (let i = 0; i < 240 && !f.ground; i++) moveBody(f, 1 / 120, 8, 16); out.thing = [f.y, f.ground];
  go(2); p.inv = 1e9; put2(320, 64); sim(0.05); press('jump'); let seen = 0, n = 0; sim(3, () => { if (p.y > 440) seen = 1; n++; return !(seen && p.ground); });
  out.up = [seen, p.y, p.ground];
  return out;`);
ok("바닥 구멍으로 떨어지면 천장 구멍에서 나와 가운데 발판에 착지", r.down.join() === "true,true,256,true" && r.thing.join() === "256,true", r);
ok("천장 구멍으로 뛰어오르면 바닥 구멍에서 나옴", r.up.join() === "1,64,true", r);

// 방울 쏘기
r = await C(`
  const out = {}; go(1); p.inv = 1e9; put2(200, 448); sim(0.05);
  press('bubble'); update(1 / 120); const b = bubbles[0]; out.shot = [bubbles.length, b.state, b.dir, b.speed, b.range, p.pose > 0];
  const x0 = b.x; sim(0.1); out.speed = +((b.x - x0) / 0.1).toFixed(0); sim(0.5, () => b.state === 'SHOOTING'); out.float = [b.state, +(b.x - 214).toFixed(0)];
  const y0 = b.y; sim(1); out.rise = +(y0 - b.y).toFixed(0);
  sim(6.5, () => bubbles.length > 0); out.life = [bubbles.length, +b.t.toFixed(1)];
  press('bubble'); update(1 / 120); sim(0.1); press('bubble'); sim(0.05); out.cd1 = bubbles.length; sim(0.08); press('bubble'); update(1 / 120); out.cd2 = bubbles.length;
  bubbles = []; p.cd = 0; power.rapid = true; press('bubble'); update(1 / 120); sim(0.115); press('bubble'); update(1 / 120); out.rapid = bubbles.length; power = {};
  bubbles = []; p.cd = 0; power.far = true; press('bubble'); update(1 / 120); const f = bubbles[0]; out.far = [f.range, f.speed]; sim(0.6, () => f.state === 'SHOOTING'); out.farDist = +(f.x - 214).toFixed(0); power = {};
  bubbles = []; p.cd = 0; put2(560, 448); p.dir = 1; press('bubble'); update(1 / 120); sim(0.1); out.wall = [bubbles[0].state, bubbles[0].x <= W - TS - BUB_R];
  bubbles = []; p.inv = 1e9; put2(100, 448); p.dir = 1; for (let i = 0; i < 30; i++) { p.cd = 0; press('bubble'); update(1 / 120); for (const q of bubbles) { q.life = 1e9; q.x = 200 + i * 10; q.y = 300; q.state = 'FLOATING'; } }
  out.max = bubbles.filter(q => q.kind === 'plain').length;
  return out;`);
ok("방울: 보는 방향으로 초당 420px 직진, 135px 뒤 떠오르기 시작, 쏘는 포즈", r.shot.join() === "1,SHOOTING,1,420,135,true" && Math.abs(r.speed - 420) < 5 && r.float[0] === "FLOATING" && Math.abs(r.float[1] - 135) <= 4 && r.rise > 35, r);
ok("떠다니는 방울은 약 7초 뒤 사라짐", r.life[0] === 0 && Math.abs(r.life[1] - 7) < 0.1, r);
ok("쿨타임 0.22초(노란 사탕 0.11초), 파란 사탕은 사거리 220px·속도 1.4배", r.cd1 === 1 && r.cd2 === 2 && r.rapid === 2 && r.far.join() === "220,588" && Math.abs(r.farDist - 220) <= 5, r);
ok("벽에 닿으면 바로 떠오르고, 방울은 최대 24개", r.wall.join() === "FLOATING,true" && r.max === 24, r);
await C(`go(1); p.inv = 1e9; return 1`);
await key("Space"); let n1 = await C(`update(1 / 120); return bubbles.length`);
for (let i = 0; i < 5; i++) await key("Space", "keydown", true);
let n2 = await C(`sim(0.6); return bubbles.length`);
await key("Space", "keyup"); await key("KeyZ"); let n3 = await C(`update(1 / 120); return bubbles.length`); await key("KeyZ", "keyup");
ok("스페이스·Z로 발사, 꾹 눌러도(키 반복) 한 번만 나감", n1 === 1 && n2 === 1 && n3 === 2, { n1, n2, n3 });
r = await C(`
  go(1); p.inv = 1e9; put2(64, 448); const a = bub(200, 300, { life: 1e9, ty: 50 + 7, off: 40 }), b = bub(500, 420, { ty: 52, off: -40 });
  sim(14); return [+a.y.toFixed(0), +(a.x - W / 2).toFixed(0), +b.y.toFixed(0), +(b.x - W / 2).toFixed(0)]`);
ok("떠오른 방울은 천장 가운데 쪽으로 모임", Math.abs(r[0] - 57) <= 6 && Math.abs(r[1]) <= 80 && Math.abs(r[2] - 52) <= 6 && Math.abs(r[3]) <= 80, r);

// 가두기와 터뜨리기
r = await C(`
  const out = {}; go(1); p.inv = 1e9; foes = []; const e = makeFoe('walk', 450, 448); foes.push(e); e.dir = 1; put2(150, 448); sim(0.05);
  let v0 = e.x; sim(0.5); out.walkSpeed = +((e.x - v0) / 0.5).toFixed(0);
  put2(e.x - 100, 448); p.dir = 1; p.cd = 0; press('bubble'); sim(0.5, () => bubbles[0].state === 'SHOOTING');
  const b = bubbles[0]; out.trap = [b.state, foes.length, b.foe === e, state];
  sim(4.4); out.warn = [b.t > TRAP_TIME - TRAP_WARN, foes.length]; sim(0.2); out.warn2 = b.t > TRAP_TIME - TRAP_WARN;
  sim(2.0, () => foes.length === 0); out.escape = [foes.length, e.angry, bubbles.includes(b), +b.t.toFixed(1)];
  sim(1.5, () => !e.ground); v0 = e.x; const d0 = e.dir; sim(0.3); out.angry = d0 === e.dir ? +(Math.abs(e.x - v0) / 0.3).toFixed(0) : 'turned';
  return out;`);
ok("방울이 적에 닿으면 가둠(TRAPPED), 걷는 적 속도 70px/s", r.trap.join() === "TRAPPED,0,true,playing" && Math.abs(r.walkSpeed - 70) <= 2, r);
ok("갇힌 적은 6.5초 뒤 탈출(마지막 2초는 경고), 화난 상태로 1.45배 빨라짐", r.warn.join() === "false,0" && r.warn2 === true && r.escape.join() === "1,true,false,6.5" && (r.angry === "turned" || Math.abs(r.angry - 101.5) <= 3), r);
r = await C(`
  const out = {}; go(1); p.inv = 1e9; put2(100, 448); sim(0.05);
  const b = bub(130, 436, { state: 'TRAPPED', foe: makeFoe('walk', 0, 0) }); foes = [];
  input.right = true; sim(0.5, () => bubbles.length > 0); input.right = false;
  out.pop = [bubbles.length, score, fruits.length, fruits[0].kind, fruits[0].value, pops(), state];
  sim(2, () => !fruits[0].rest); const f = fruits[0]; out.rest = [f.rest, f.y]; put2(f.x, f.y); update(1 / 120); out.eat = [fruits.length, score, pops().includes('+500')];
  return out;`);
ok("갇힌 적의 방울을 건드리면 터지며 적 처치 +1000, 적은 날아가 과일(체리 500점)이 됨", r.pop.join() === "0,1010,1,0,500,+1000,grace" && r.rest[0] === true && r.eat.join() === "0,1510,true", r);
r = await C(`
  const out = {}; go(1); p.inv = 1e9; foes = [];
  for (let i = 0; i < 5; i++) bub(200 + i * 40, 300, { state: 'TRAPPED', foe: makeFoe('walk', 0, 0) });
  const far = bub(410, 300, { state: 'TRAPPED', foe: makeFoe('walk', 0, 0) }), plain = bub(200, 262), away = bub(120, 300);
  put2(186, 310); const times = []; let n = bubbles.length, t = 0;
  sim(0.5, () => { t += 1 / 480; if (bubbles.length < n) { for (let k = bubbles.length; k < n; k++) times.push(t); n = bubbles.length; } }, 480);
  out.gaps = times.slice(1).map((v, i) => +(v - times[i]).toFixed(3)); out.left = [bubbles.includes(far), bubbles.includes(away), bubbles.includes(plain)];
  out.score = score; out.pops = pops(); out.fruits = fruits.map(f => f.kind + ':' + f.value).join();
  return out;`);
console.log("      연쇄 간격(초):", JSON.stringify(r.gaps));
ok("연쇄 폭발: 46px 안의 이웃이 0.045초 간격으로 차례로 터짐(50px 떨어진 방울은 그대로)", r.gaps.length === 5 && r.gaps.every(v => v === 0 || Math.abs(v - 0.045) < 0.004) && r.gaps.filter(v => v > 0).length >= 4 && r.left.join() === "true,true,false", r);
ok("한 번에 잡은 수에 따라 1000/2000/4000/8000/16000(MEGA POP!), 과일은 체리→바나나→수박→다이아", r.score === 31060 && r.pops.includes("+1000|") && r.pops.includes("+8000") && r.pops.includes("MEGA POP! +16000") && r.fruits === "0:500,1:1000,2:2000,3:4000,3:4000", r);

// 방울 타기
r = await C(`
  const out = {}, drop = (jump, o) => { go(1); p.inv = 1e9; const b = bub(300, 400, o); put2(300, 360); p.vy = 100; input.jump = jump; let up = false; sim(0.3, () => { if (p.vy < -300) up = true; }); input.jump = false; return [up, bubbles.includes(b), score]; };
  out.ride = drop(true); out.noJump = drop(false); out.special = drop(true, { kind: 'fire', special: true });
  out.trapped = drop(true, { state: 'TRAPPED', foe: makeFoe('walk', 0, 0) });
  go(1); p.inv = 1e9; const s = bub(140, 436); put2(100, 448); sim(0.05); input.jump = true; input.right = true; sim(0.4); input.right = input.jump = false; out.side = [bubbles.includes(s), score];
  go(1); p.inv = 1e9; const u = bub(200, 380); put2(200, 448); sim(0.05); press('jump'); sim(0.3); out.below = [bubbles.includes(u), score];
  go(1); p.inv = 1e9; const c = bub(300, 400); put2(300, 360); p.vy = 100; input.jump = true; let hops = 0, was = 1; sim(3, () => { if (p.vy < -300 && was > 0) hops++; was = p.vy; }); out.hops = [hops, bubbles.includes(c)];
  return out;`);
ok("방울 타기: 떨어지며 점프를 누른 채 빈 방울·특수 방울 위를 밟으면 터뜨리지 않고 튀어 오름", r.ride.join() === "true,true,0" && r.special.join() === "true,true,0" && r.hops[0] >= 2 && r.hops[1] === true, r);
ok("점프를 안 누르거나, 옆·아래에서 닿거나, 적이 갇힌 방울이면 터짐", r.noJump.join() === "false,false,10" && r.side.join() === "false,10" && r.below.join() === "false,10" && r.trapped[1] === false && r.trapped[2] === 1010, r);

// 특수 방울
r = await C(`
  const out = {}; go(1); p.inv = 1e9; put2(64, 448); const seen = [];
  sim(8.9); out.before = bubbles.length; sim(0.2); out.first = bubbles.map(b => [b.special, b.x, b.y < 0 || b.y > H, ['bolt', 'water', 'fire'].includes(b.kind)].join()).join('|');
  sim(9); out.second = bubbles.filter(b => b.special).length; let max = 0; sim(30, () => { max = Math.max(max, bubbles.filter(b => b.special).length); for (const b of bubbles) if (!seen.includes(b.kind)) seen.push(b.kind); p.x = 64; p.y = 448; });
  out.max = max; out.inRoom = bubbles.every(b => b.x > TS && b.x < W - TS);
  return out;`);
ok("특수 방울: 9초마다 바닥·천장 구멍에서 하나씩, 화면에 최대 2개", r.before === 0 && r.first === "true,320,true,true" && r.second === 2 && r.max === 2 && r.inRoom, r);
r = await C(`
  const out = {}, run = (px, bx) => { go(1); p.inv = 1e9; foes = []; still('fly', 592, 64); const a = still('fly', 400, 312), b = still('fly', 500, 312), c = still('fly', 450, 380), d = still('fly', 100, 310);
    bub(bx, 300, { kind: 'bolt', special: true }); put2(px, 310); sim(0.03); const dir = bolts[0] && bolts[0].dir; sim(1.2); return [dir, foes.includes(a), foes.includes(b), foes.includes(c), foes.includes(d), bolts.length, fruits.map(f => f.kind).join(''), score].join(); };
  out.right = run(236, 250); out.left = run(264, 250);
  go(1); p.inv = 1e9; foes = []; still('fly', 592, 64); const t = bub(450, 300, { state: 'TRAPPED', foe: makeFoe('walk', 0, 0) }); bolts.push({ x: 100, y: 300, dir: 1, chain: { kills: 0 } }); sim(1.2); out.trapped = [bubbles.includes(t), fruits.length];
  return out;`);
ok("번개 방울: 플레이어 반대쪽으로 가로 번개, 같은 높이의 적을 모두 관통해 과일로, 옆벽에서 소멸", r.right === "1,false,false,true,true,0,01,10" && r.left === "-1,true,true,true,false,0,0,10" && r.trapped.join() === "false,1", r);
r = await C(`
  const out = {}; go(1); p.inv = 1e9; foes = []; still('fly', 592, 64); const e = still('fly', 330, 262), safe = still('fly', 330, 200);
  put2(64, 448); p.dir = 1; streams.push({ x: 200, y: 100, dir: 1, mode: 'fall', t: 0, tail: [], tick: 0 });
  const lands = new Set(), modes = new Set(); let maxTail = 0, t = 0, wet = false, rev = false; sim(5, () => { t += 1 / 120; const s = streams[0]; if (!s) return false; modes.add(s.mode); if (s.mode === 'flow') lands.add(s.y); maxTail = Math.max(maxTail, s.tail.length); if (sfx.water) wet = true; if (s.dir < 0) rev = true; });
  out.path = [[...lands].join('/'), [...modes].sort().join('/'), maxTail, rev, +t.toFixed(1), streams.length, wet, !!sfx.water];
  out.swept = [foes.includes(e), foes.includes(safe), fruits.map(f => f.kind + ':' + f.value).join(), score];
  streams.push({ x: 320, y: 300, dir: 1, mode: 'fall', t: 0, tail: [], tick: 0 }); t = 0; sim(3, () => { t += 1 / 120; return streams.length > 0; }); out.hole = [streams.length, t < 1.2];
  go(1); p.inv = 1e9; put2(150, 150); p.dir = -1; bub(150, 140, { kind: 'water', special: true }); sim(0.05); out.face = streams[0] && streams[0].dir;
  return out;`);
ok("물 방울: 물줄기가 떨어져 발판을 따라 흐르고 끝에서 다시 떨어지며 벽에서 방향 전환, 꼬리 12마디, 3.8초 뒤 끝", r.path.join() === "160/256/352/448,fall/flow,12,true,3.8,0,true,false", r);
ok("물에 휩쓸린 적은 6,000점 다이아가 되고, 물줄기는 바닥 구멍으로 빠지면 끝나며 플레이어가 보는 쪽으로 흐름", r.swept.join() === "false,true,3:6000,0" && r.hole.join() === "0,true" && r.face === -1, r);
r = await C(`
  const out = {}; go(1); p.inv = 0; foes = []; still('fly', 592, 64); const a = still('fly', 230, 162), b = still('fly', 252, 162), c = still('fly', 230, 120);
  put2(150, 160); bub(160, 100, { kind: 'fire', special: true }); p.x = 160; p.y = 112; sim(0.02); put2(150, 160); out.ember = [embers.length, bubbles.length];
  sim(0.5, () => flames.length === 0); out.flame = flames.map(f => [Math.round(f.x), f.y, +f.t.toFixed(1)].join()).join('|'); sim(0.2);
  out.burn = [foes.includes(a), foes.includes(b), foes.includes(c), lives, p.dead > 0, fruits.length];
  let t = 0; sim(5, () => { t += 1 / 120; return flames.length > 0; }); out.end = [flames.length, +t.toFixed(1)];
  return out;`);
ok("불 방울: 불씨가 떨어져 5칸 너비 불꽃 지대 4초, 닿은 적만 타서 과일이 되고 플레이어는 무사", r.ember.join() === "1,0" && r.flame === "160,160,4" && r.burn.join() === "false,true,true,3,false,1" && r.end[0] === 0 && Math.abs(r.end[1] - 3.8) < 0.15, r);

// 적
r = await C(`
  const out = {}; go(1); foes = []; const e = makeFoe('walk', 320, 256); foes.push(e); let lo = 1e9, hi = 0, turns = 0, d = e.dir, minY = 1e9;
  sim(12, () => { p.inv = 5; put2(64, 256); lo = Math.min(lo, e.x); hi = Math.max(hi, e.x); if (e.dir !== d) { turns++; d = e.dir; } e.jumpT = 9; minY = Math.min(minY, e.y); });
  out.patrol = [lo >= 224, hi <= 416, turns >= 3, e.y, minY];
  let jumped = false; e.jumpT = 0.5; sim(4, () => { p.inv = 5; put2(64, 100); if (e.vy < -200) jumped = true; }); out.jump = jumped;
  go(1); foes = []; const w = makeFoe('walk', 320, 256); foes.push(w); let fell = false; sim(6, () => { p.inv = 5; put2(64, 448); w.jumpT = 9; if (w.y > 300) fell = true; }); out.drop = fell;
  return out;`);
ok("걷는 적: 발판 위를 순찰하다 끝에서 돌아서고, 플레이어가 위에 있으면 점프, 아래에 있으면 뛰어내림", r.patrol.join() === "true,true,true,256,256" && r.jump && r.drop, r);
r = await C(`
  const out = {}; go(2); foes = []; const e = makeFoe('shoot', 112, 160); foes.push(e);
  sim(4, () => { p.inv = 5; put2(64, 448); }); out.other = shots.length;
  let first = null; sim(3, () => { p.inv = 5; put2(540, 160); if (shots.length && !first) first = { ...shots[0] }; }); out.same = first && [Math.sign(first.vx), Math.abs(first.vx), first.vy, Math.abs(first.y - 147) < 2].join();
  shots = []; let n = 0, last = 0; sim(5.5, () => { p.inv = 5; put2(540, 160); if (shots.length > last) n++; last = shots.length; }); out.rate = n;
  go(2); foes = []; still('fly', 592, 64); put2(450, 448); sim(0.05); p.inv = 0; shots.push({ x: 400, y: 435, vx: 200, vy: 0, r: 6 }); sim(0.4, () => p.dead <= 0); out.hit = [lives, p.dead > 0];
  shots = [{ x: 560, y: 300, vx: 200, vy: 0, r: 6 }]; sim(0.5); out.gone = shots.length;
  return out;`);
ok("쏘는 적: 플레이어와 같은 높이일 때만 가로로 불씨 발사(1.8초 간격), 불씨는 벽에서 사라지고 맞으면 목숨 -1", r.other === 0 && r.same === "1,200,0,true" && r.rate === 3 && r.hit.join() === "2,true" && r.gone === 0, r);
r = await C(`
  go(3); foes = []; const e = makeFoe('fly', 176, 208); foes.push(e); let bad = 0, rows = new Set(), bx = 0, by = 0, dx = e.dx, dy = e.dy; const x0 = e.x, y0 = e.y;
  update(1 / 120); const v = Math.hypot(e.x - x0, e.y - y0) * 120, diag = Math.abs(Math.abs(e.x - x0) - Math.abs(e.y - y0)) < 1e-6;
  sim(25, () => { p.inv = 5; put2(64, 448); if (e.x < TS + 11 || e.x > W - TS - 11 || e.y < TS + 24 || e.y > H - TS) bad++; rows.add(Math.floor(e.y / TS)); if (e.dx !== dx) { bx++; dx = e.dx; } if (e.dy !== dy) { by++; dy = e.dy; } });
  return { v: Math.round(v), diag, bad, rows: rows.size, bx, by };`);
ok("나는 적: 초당 88px 대각선 비행, 벽·천장·바닥에서 튕기고 발판은 통과", r.v === 88 && r.diag && r.bad === 0 && r.rows >= 10 && r.bx >= 2 && r.by >= 2, r);

// 피격과 파워업
r = await C(`
  const out = {}; go(1); foes = []; p.inv = 1e9; const e = still('fly', 400, 448); put2(400, 448); sim(0.02); power = { shoe: true, rapid: true, far: true }; p.inv = 0; update(1 / 120);
  out.hit = [lives, p.dead > 0, Object.keys(power).length]; foes = [still('fly', 592, 64)]; sim(1.2, () => p.dead > 0); out.back = [p.x, p.y, +p.inv.toFixed(1), state];
  still('fly', 64, 448); update(1 / 120); out.inv = lives; sim(2.6); out.after = lives;
  go(1); lives = 1; still('fly', 64, 448); put2(64, 448); sim(1.3);
  out.over = [state, lives, document.getElementById('popOver').classList.contains('show'), sfx.theme];
  return out;`);
ok("적에 닿으면 목숨 -1, 파워업 초기화, 왼쪽 아래에서 2.5초 무적으로 부활", r.hit.join() === "2,true,0" && r.back.join() === "64,448,2.5,playing" && r.inv === 2 && r.after === 1, r);
ok("목숨이 0이 되면 게임 오버(배경음 정지)", r.over.join() === "over,0,true,", r);
r = await C(`
  const out = {}; go(1); p.inv = 1e9; put2(64, 448);
  sim(5.9); out.before = !!item; sim(0.2); out.at6 = item && [tiles[item.y / TS][(item.x - 16) / TS], tiles[item.y / TS - 1][(item.x - 16) / TS], Object.keys(POWERS).includes(item.type), Math.abs(item.x - p.x) > 90].join();
  const type = item.type; put2(item.x, item.y); const s0 = score; update(1 / 120); out.got = [power[type], score - s0, !!item, pops().includes(POWERS[type] + ' +1000')];
  sim(8); out.once = !!item;
  go(1); p.inv = 1e9; put2(64, 448); for (let i = 0; i < 12; i++) { p.cd = 0; press('bubble'); update(1 / 120); } update(1 / 120); out.shots = [shotCount, !!item, stageTime < 1];
  go(1); p.inv = 1e9; power = { shoe: true, rapid: true }; sim(6.2); out.missing = item && item.type; power = { shoe: true, rapid: true, far: true }; item = null; powerDone = false; sim(0.1); out.full = !!item;
  go(1); p.inv = 1e9; power = { far: true }; foes = []; sim(0.05); const st = state; sim(6.5, () => state !== 'playing' || true); out.keep = [st, stage, power.far, state];
  return out;`);
ok("파워업: 스테이지 시작 6초 뒤(또는 방울 12발 뒤) 아직 없는 것 1개가 발판 위에 나타남", r.before === false && r.at6 === "=,.,true,true" && r.once === false && r.shots.join() === "12,true,true" && r.missing === "far" && r.full === false, r);
ok("파워업 획득 +1,000점과 안내, 다음 스테이지에도 유지", r.got.join() === "true,1000,false,true" && r.keep[2] === true && r.keep[1] === 2, r);

// 스테이지 클리어
r = await C(`
  const out = {}; go(1); p.inv = 1e9; put2(64, 448); foes = []; bub(300, 300, { state: 'TRAPPED', foe: makeFoe('walk', 0, 0) }); shots.push({ x: 300, y: 200, vx: 0, vy: 0, r: 6 });
  sim(0.1); out.wait = state; pop(bubbles[0], { kills: 0, bonus: true }); sim(0.05); out.grace = [state, graceT > 4.9, fruits.length, shots.length];
  sim(4.8); out.still = [state, stage]; sim(0.3); out.next = [state, stage]; sim(1.7); out.play = [state, foes.length, sfx.theme];
  go(1); p.inv = 1e9; put2(64, 448); foes = []; bub(300, 300, { state: 'TRAPPED', foe: makeFoe('walk', 0, 0) }); pop(bubbles[0], { kills: 0, bonus: true });
  sim(3, () => !(fruits[0] && fruits[0].rest)); const f = fruits[0]; put2(f.x, f.y); let t = 0; sim(3, () => { t += 1 / 120; return state === 'grace'; }); out.fast = [state, stage, +t.toFixed(1)];
  return out;`);
ok("마지막 적을 잡으면 5초 동안 과일 수집 시간, 그 뒤 스테이지 전환 → 다음 스테이지", r.wait === "playing" && r.grace.join() === "grace,true,1,0" && r.still.join() === "grace,1" && r.next.join() === "transition,2" && r.play.join() === "playing,4,normal", r);
ok("과일을 다 주우면 1초 뒤 바로 다음 스테이지로", r.fast.join() === "transition,2,1", r);

// 시간 재촉
r = await C(`
  const out = {}; go(1); p.inv = 1e9; put2(64, 448); const e = foes[0]; stageTime = 44.9; sim(0.05); out.before = [hurry, sfx.rate, e.angry];
  sim(0.2); out.hurry = [hurry, banner && banner.text, e.angry, sfx.rate, !!ghost];
  stageTime = 59.9; sim(0.2); out.ghost = [!!ghost, ghost && Math.round(ghost.x), ghost && ghost.y > 60];
  put2(600, 448); const d0 = Math.hypot(ghost.x - p.x, ghost.y - (p.y - 13)); sim(2, () => { p.x = 600; p.y = 448; }); out.chase = Math.round(d0 - Math.hypot(ghost.x - p.x, ghost.y - (p.y - 13)));
  ghost.x = 320; ghost.y = 366; put2(320, 448); sim(1, () => { p.x = 320; p.y = 448; }); out.wall = ghost.y > 390;        // 발판(352)을 통과
  bub(ghost.x, ghost.y, { state: 'SHOOTING', dir: 1, dist: 0, range: 135, speed: 0 }); update(1 / 120); out.immune = [!!ghost, bubbles[bubbles.length - 1].state];
  p.inv = 0; ghost.x = p.x; ghost.y = p.y - 13; update(1 / 120); out.kill = [lives, p.dead > 0]; sim(1.3); out.reset = [hurry, !!ghost, stageTime < 1, sfx.rate];
  go(5, true); p.inv = 1e9; put2(64, 448); boss.dx = boss.dy = 0; boss.shotT = 1e9; stageTime = 89.9; sim(0.05); const a = hurry; sim(0.2); out.boss = [a, hurry];
  return out;`);
ok("45초가 지나면 HURRY UP!: 모든 적이 화내고 배경음 1.25배", r.before.join() === "false,1,false" && r.hurry.join() === "true,HURRY UP!,true,1.25,false", r);
ok("15초 더 지나면 벽을 통과하는 무적 추격자 등장, 닿으면 목숨 -1 (부활하면 시간 재촉 초기화)", r.ghost[0] && r.chase >= 150 && r.chase <= 160 && r.wall && r.immune.join() === "true,SHOOTING" && r.kill.join() === "2,true" && r.reset.join() === "false,false,true,1", r);
ok("보스전의 시간 재촉은 90초", r.boss.join() === "false,true", r);

// 보스
r = await C(`
  const out = {}; go(5, true); p.inv = 1e9; put2(64, 448); out.start = [boss.hp, boss.state, foes.length, !!item, sfx.theme];
  boss.shotT = 1e9; let max = 0, ok = true, xs = new Set(); sim(3, () => { for (const b of bubbles) if (b.t < 0.01) xs.add(b.x); }); out.three = bubbles.filter(b => b.kind === 'bolt').length;
  let spawns = [], t = 0, lastN = bubbles.length; sim(30, () => { t += 1 / 120; const n = bubbles.filter(b => b.kind === 'bolt').length; max = Math.max(max, n); for (const b of bubbles) if (b.t < 0.01) { xs.add(b.x); spawns.push(+t.toFixed(2)); } if (boss.x < 80 - 0.01 || boss.x > 560.01 || boss.y < 80 - 0.01 || boss.y > 400.01) ok = false; boss.shotT = 1e9; p.x = 64; p.y = 448; });
  out.vents = [max, [...xs].sort((a, b) => a - b).join('/'), ok]; out.gap = Math.min(...spawns.slice(1).map((v, i) => +(v - spawns[i]).toFixed(1)));
  return out;`);
ok("보스전 시작: HP 12, 보스 음악, 환풍구 2곳에서 번개 방울이 올라와 화면에 3~5개 유지(2.2초 간격)", r.start.join() === "12,active,0,false,boss" && r.three >= 3 && r.vents[0] <= 5 && r.vents[0] >= 3 && r.vents[1] === "144/496" && r.gap === 2.2, r);
ok("보스는 대각선으로 튕기며 아레나 안에서만 이동", r.vents[2] === true, r);
r = await C(`
  const out = {}, fix = () => { boss.dx = boss.dy = 0; boss.x = 400; boss.y = 300; boss.shotT = 1e9; ventT = 1e9; bubbles = []; };
  go(5, true); p.inv = 1e9; fix(); put2(250, 314); p.dir = 1; p.cd = 0; press('bubble'); sim(0.5); out.plain = [bubbles.filter(b => b.kind === 'plain').length, boss.hp, boss.state];
  bolts.push({ x: 100, y: 300, dir: 1, chain: { kills: 0 } }); sim(0.5, () => boss.hp === 12); out.hit = [boss.hp, +boss.inv.toFixed(2), shake > 0];
  sim(0.6); out.one = [boss.hp, bolts.length];                                                    // 번개 한 발은 지나가는 동안 1만 깎는다
  bolts.push({ x: 300, y: 300, dir: 1, chain: { kills: 0 } }); sim(0.03); const h1 = boss.hp; bolts.push({ x: 300, y: 320, dir: 1, chain: { kills: 0 } }); sim(0.2); out.inv = [h1, boss.hp];
  sim(0.5); bolts.push({ x: 300, y: 200, dir: 1, chain: { kills: 0 } }); sim(0.5); out.miss = boss.hp;
  go(5, true); p.inv = 1e9; put2(64, 448); ventT = 1e9; boss.shotT = 0.01; let vol = [], last = 0, t = 0; sim(7, () => { t += 1 / 120; ventT = 1e9; if (shots.length > last) vol.push([+t.toFixed(1), shots.length - last]); last = shots.length; });
  out.p1 = vol.map(v => v.join(':')).join(); const x0 = boss.x, y0 = boss.y; update(1 / 120); out.sp1 = Math.round(Math.hypot(boss.x - x0, boss.y - y0) * 120);
  const sp = shots.length ? Math.round(Math.hypot(shots[shots.length - 1].vx, shots[shots.length - 1].vy)) : 0; out.shotSpeed = sp;
  boss.hp = 5; shots = []; boss.shotT = 0.01; vol = []; last = 0; t = 0; sim(5, () => { t += 1 / 120; ventT = 1e9; if (shots.length > last) vol.push([+t.toFixed(1), shots.length - last]); last = shots.length; });
  out.p2 = vol.map(v => v.join(':')).join(); const x1 = boss.x, y1 = boss.y; update(1 / 120); out.sp2 = +(Math.hypot(boss.x - x1, boss.y - y1) * 120).toFixed(1);
  go(5, true); fix(); put2(400, 313); sim(0.02); p.inv = 0; update(1 / 120); out.touch = [lives, p.dead > 0];
  sim(1.3); out.respawn = [!!item, state];
  return out;`);
ok("보스는 일반 방울에 면역(닿으면 튕겨 터짐)", r.plain.join() === "0,12,active", r);
ok("번개 한 발에 정확히 1 대미지, 0.35초 무적(화면 흔들림), 높이가 안 맞으면 빗나감", r.hit.join() === "11,0.35,true" && r.one.join() === "11,0" && r.inv.join() === "11,10" && r.miss === 10, r);
ok("1페이즈: 2.2초마다 3방향 탄, 이동 속도 95", r.p1 === "0:3,2.2:3,4.4:3,6.6:3" && r.sp1 === 95 && r.shotSpeed === 150, r);
ok("2페이즈(HP 5 이하): 1.6초마다 4방향 + 조준탄, 이동 속도 1.35배", r.p2 === "0:5,1.6:5,3.2:5,4.8:5" && Math.abs(r.sp2 - 128.3) < 0.2, r);
ok("보스 몸에 닿으면 목숨 -1, 보스전에서는 부활할 때 파워업 1개 등장", r.touch.join() === "2,true" && r.respawn.join() === "true,playing", r);
r = await C(`
  const out = {}; go(5, true); p.inv = 1e9; put2(64, 448); boss.dx = boss.dy = 0; boss.x = 400; boss.y = 300; boss.hp = 1; boss.shotT = 1e9; ventT = 1e9; score = 0; localStorage.setItem('gr.bubble.best', '5'); best = 5;
  shots.push({ x: 300, y: 100, vx: 0, vy: 0, r: 7 }); bolts.push({ x: 300, y: 300, dir: 1, chain: { kills: 0 } }); sim(0.1);
  out.giant = [boss.hp, boss.state, shots.length, banner && banner.text, state]; boss.shotT = 0.01; sim(3, () => { p.x = 64; p.y = 448; }); out.calm = [shots.length, Math.round(boss.x), Math.round(boss.y), lives];
  bub(320, 200, { state: 'SHOOTING', dir: 1, dist: 0, range: 135, speed: 0 }); update(1 / 120); out.shotAtGiant = bubbles.some(b => b.kind === 'plain');
  put2(320, 250); sim(0.02); out.pop = boss.state; put2(64, 448);
  sim(1.4, () => { p.x = 64; p.y = 448; }); out.boom = [!!boss, state, particles.length > 0]; sim(0.2, () => { p.x = 64; p.y = 448; });
  out.done = [boss, state, fruits.length, fruits.filter(f => f.kind === 4).map(f => f.value).join(), score];
  sim(3, () => { p.x = 64; p.y = 448; return fruits.some(f => !f.rest); }); const crown = fruits.find(f => f.kind === 4); out.crownAt = [crown.x, crown.y]; put2(crown.x, crown.y); const s0 = score; update(1 / 120); out.crown = [score - s0 >= 10000, fruits.some(f => f.kind === 4)].join();
  put2(64, 448); sim(5, () => { p.x = 64; p.y = 448; return state === 'grace'; });
  out.clear = [state, document.getElementById('popClear').classList.contains('show'), document.getElementById('clearScore').textContent === String(score), document.getElementById('clearBest').textContent === String(score), document.getElementById('clearNew').hidden, localStorage.getItem('gr.bubble.best') === String(score), sfx.theme];
  return out;`);
ok("HP 0: 탄환이 모두 사라지고 거대 황금 방울에 갇혀 가운데로 떠오름(POP THE BOSS!), 더는 공격하지 않음", r.giant.join() === "0,giant,0,POP THE BOSS!,playing" && r.calm.join() === "0,320,200,3", r);
ok("거대 방울을 터뜨리면 1.5초 연쇄 폭발 뒤 왕관 다이아(+10,000)와 과일 6개", r.pop === "exploding" && r.boom.join() === "true,playing,true" && r.done[0] === null && r.done[1] === "grace" && r.done[2] === 7 && r.done[3] === "10000" && r.crown === "true,false" && r.crownAt[1] === 256, r);
ok("5초 수집 시간 뒤 ALL STAGE CLEAR 화면: 최종 점수, 신기록 표시와 저장, 배경음 정지", r.clear.join() === "allclear,true,true,true,false,true,", r);
await shot("bubble-clear.png");
await page.evaluate(() => document.getElementById("btnLoop").click());
r = await C(`
  const a = [state, loop, stage, document.getElementById('popClear').classList.contains('show'), lives].join(); const s = score; sim(1.7); hud();
  const e = foes[0]; put2(64, 448); p.inv = 1e9; sim(1.5, () => !e.ground); const x0 = e.x, d0 = e.dir; sim(0.2); const v = d0 === e.dir ? Math.round(Math.abs(e.x - x0) / 0.2) : 'turned';
  return { a, kept: score === s, round: document.getElementById('round').textContent, v, state };`);
ok("2회차 버튼: 점수·목숨을 유지한 채 1스테이지부터, 적 속도 1.25배", r.a === "transition,2,1,false,3" && r.kept && r.round === "2-1" && (r.v === "turned" || Math.abs(r.v - 87.5) <= 2) && r.state === "playing", r);

// 배경음, 일시정지, 키
await C(`go(1); p.inv = 1e9; sim(0.1); return 1`);
let a1 = await C(`return [sfx.theme, sfx.rate, state].join()`);
await key("KeyP"); let a2 = await C(`return [sfx.theme, state, document.getElementById('popPause').classList.contains('show'), !!sfx.water].join()`);
await key("Escape"); let a3 = await C(`sim(0.05); return [sfx.theme, state].join()`);
await key("KeyM"); let a4 = await C(`return [sfx.muted, sfx.out.gain.value, localStorage.getItem('gr.bubble.mute'), document.getElementById('btnMute').textContent].join()`);
await key("KeyM"); let a5 = await C(`return [sfx.muted, sfx.out.gain.value].join()`);
ok("배경음 반복 재생, P·Esc 일시정지 때 정지, 다시 누르면 계속", a1 === "normal,1,playing" && a2 === ",paused,true,false" && a3 === "normal,playing", { a1, a2, a3 });
ok("M 음소거(저장됨)", a4 === "true,0,true,🔇" && a5 === "false,0.5", { a4, a5 });
r = await C(`
  go(1); sfx.music('normal', 1); const s0 = sfx.step; const t0 = sfx.next; sfx.music('normal', 1); const out = { ahead: +(sfx.next - sfx.ctx.currentTime).toFixed(2) <= 0.3, len: [TUNES.normal.lead.length, TUNES.normal.bass.length, TUNES.boss.lead.length, TUNES.boss.bass.length].join() };
  stage = 2; beginStage(); sim(0.1); out.trans = [state, sfx.theme]; return out;`);
ok("배경음은 0.3초 이내로만 앞서 예약(멈추면 곧 끊김), 스테이지 전환 중에는 정지", r.ahead && r.len === "32,32,32,32" && r.trans.join() === "transition,", r);
await C(`go(1); p.inv = 1e9; put2(200, 448); sim(0.05); return 1`);
const pd = [await key("ArrowLeft"), await key("ArrowRight"), await key("ArrowUp"), await key("Space"), await key("KeyA")];
r = await C(`const a = [input.left, input.right, input.jump, p.buf > 0, p.shotBuf > 0].join(); return a`);
for (const k of ["ArrowLeft", "ArrowRight", "ArrowUp", "Space", "KeyA"]) await key(k, "keyup");
let k2 = await C(`return [input.left, input.right, input.jump].join()`);
await key("KeyD"); await key("KeyW"); let k3 = await C(`const a = [input.right, input.jump].join(); return a`); await key("KeyD", "keyup"); await key("KeyW", "keyup");
await key("KeyX"); let k4 = await C(`return input.jump`); await key("KeyX", "keyup");
ok("방향키·스페이스는 화면 스크롤을 막고(preventDefault), ←/→·A/D 이동, ↑/W/X 점프", pd.join() === "true,true,true,true,false" && r === "true,true,true,true,true" && k2 === "false,false,false" && k3 === "true,true" && k4 === true, { pd, r, k2, k3, k4 });
r = await C(`
  go(1); for (let i = 0; i < 60; i++) puff(300, 200, '#fff', 10); const part = particles.length;
  go(1); p.inv = 1e9; put2(64, 448); input.right = true; window.__hold = false; lastTs = 1000; frame(1000); frame(4000); window.__hold = true; input.right = false;
  return { part, moved: +(p.x - 64).toFixed(1), errs: window.__errs };`);
ok("파티클 최대 140개, 프레임 간격이 길어도 0.05초까지만 반영", r.part === 140 && r.moved <= 7.6 && !r.errs.length, r);

// 무작위 장시간 실행
let st;
for (let i = 0; i < 6; i++) st = await C(`if (${i} === 0) startGame(); return soak(5000, false)`);
console.log("      무작위 조작 30,000틱:", JSON.stringify(st));
const st1 = st;
for (let s = 1; s <= 5; s++) for (let i = 0; i < 3; i++) st = await C(`if (${i} === 0) { startGame(); stage = ${s}; beginStage(); } return soak(5000, true)`);
console.log("      목숨 무한, 스테이지별 15,000틱씩:", JSON.stringify(st));
ok("무작위 조작 105,000틱: 오류·NaN 없음, 캐릭터가 맵 밖으로 나가지 않음, 방울 24개·파티클 140개 이하", st.bad.length === 0 && st.nan === 0 && st.oob === 0 && st.maxPlain <= 24 && st.maxPart <= 140 && st1.deaths > 0 && st1.overs > 0 && st.stages.includes("5"), st);
r = await page.evaluate(() => __errs);
ok("실행 중 페이지 오류 없음", r.length === 0, r);

// 화면 캡처
for (const s of [1, 2, 3, 4]) {
  await C(`go(${s}, true); p.inv = 0; put2(${s === 1 ? 150 : 420}, 448); sim(0.05); p.walk = 1; input.right = false;
    bub(250, 120, { state: 'TRAPPED', foe: makeFoe('walk', 0, 0), t: 2 }); bub(290, 110, { state: 'TRAPPED', foe: makeFoe('shoot', 0, 0), t: 5.5 }); bub(330, 118); bub(200, 300); bub(520, 240, { kind: 'bolt', special: true }); bub(120, 200, { kind: 'water', special: true }); bub(430, 330, { kind: 'fire', special: true });
    fruits.push({ x: 500, y: 448, kind: 0, value: 500, rest: true, t: 1 }, { x: 530, y: 448, kind: 1, value: 1000, rest: true, t: 1 }, { x: 560, y: 448, kind: 2, value: 2000, rest: true, t: 1 }, { x: 590, y: 448, kind: 3, value: 4000, rest: true, t: 1 });
    item = { x: 80, y: 352, type: ['shoe', 'rapid', 'far', 'shoe'][${s} - 1] }; power = { shoe: ${s > 1}, rapid: ${s > 2}, far: ${s > 3} }; p.pose = 0.2; say(300, 200, 'MEGA POP! +16000', '#ff7ad9', 18); hud(); return 1`);
  await sleep(200); await shot(`bubble-s${s}.png`);
}
await C(`go(1, true); foes = [still('fly', 592, 64)]; put2(120, 448); sim(0.05); flames.push({ x: 176, y: 160, t: 3, chain: { kills: 0 } }); bolts.push({ x: 400, y: 300, dir: 1, chain: { kills: 0 } });
  const s = { x: 300, y: 256, dir: 1, mode: 'flow', t: 1, tail: [], tick: 0 }; for (let i = 1; i <= 12; i++) s.tail.push({ x: 300 - i * 6, y: i > 8 ? 256 - (i - 8) * 8 : 256 }); streams.push(s); embers.push({ x: 500, y: 200 });
  hurry = true; banner = { text: 'HURRY UP!', t: 9 }; clock = 0.1; ghost = { x: 450, y: 120 }; shots.push({ x: 250, y: 435, vx: 0, vy: 0, r: 6 }); p.inv = 0; return 1`);
await sleep(200); await shot("bubble-fx.png");
await C(`go(5, true); put2(150, 448); sim(0.05); boss.x = 420; boss.y = 220; for (const [x, y] of [[150, 300], [500, 380], [144, 200], [480, 120]]) bub(x, y, { kind: 'bolt', special: true }); for (let i = 0; i < 3; i++) shots.push({ x: 330 - i * 40, y: 260 + i * 30, vx: 0, vy: 0, r: 7 }); hud(); return 1`);
await sleep(200); await shot("bubble-boss.png");
await C(`boss.hp = 3; boss.inv = 0; shots = []; return 1`); await sleep(200); await shot("bubble-boss2.png");
await C(`boss.hp = 0; boss.state = 'giant'; boss.x = 320; boss.y = 200; banner = { text: 'POP THE BOSS!', t: 9 }; clock = 0.1; return 1`); await sleep(200); await shot("bubble-giant.png");
await C(`stage = 3; beginStage(); return 1`); await sleep(200); await shot("bubble-intro.png");
await C(`toMenu(); return 1`);

console.log("== 한국어와 로비");
await page.evaluate(() => { localStorage.setItem("gr.lang", JSON.stringify("ko")); localStorage.setItem("gr.bubble.best", "4321"); });
await page.cdp("Network.setBlockedURLs", { urls: [] });
await page.goto(B + "/bubble/index.html");
await sleep(300);
r = await page.evaluate(() => ({ title: document.title, tab: document.querySelector("h1.tab").textContent, goal: document.querySelector("[data-i18n=bubbleGoal]").textContent, best: document.getElementById("menuBest").textContent, round: document.querySelector("[data-i18n=round]").textContent, jump: document.querySelector("[data-key=jump]").textContent, clear: document.querySelector("#popClear h2").textContent, loop: document.getElementById("btnLoop").textContent }));
ok("한국어: 제목·설명·버튼 문구, 저장된 최고 점수 표시", r.title === "방울 대작전 - 게임방" && r.tab === "방울 대작전" && r.goal.includes("보스 공략") && r.best === "4321" && r.round === "라운드" && r.jump === "점프" && r.clear === "올 스테이지 클리어!" && r.loop === "2회차 도전", r);
await shot("bubble-menu-ko.png");
await page.goto(B + "/bricks/index.html");
await sleep(200);
r = await page.evaluate(() => GR.t("allClear") + "|" + GR.t("stageClear", 3));
ok("벽돌깨기의 기존 문구는 그대로", r === "모든 단계 클리어|3단계 클리어", r);
await page.goto(B + "/index.html");
await sleep(300);
r = await page.evaluate(() => ({ cards: [...document.querySelectorAll("a.card")].map(a => a.getAttribute("href") + ":" + a.querySelector("h2").textContent), best: document.getElementById("bestBubble").textContent }));
ok("로비: 방울 대작전 카드(8번째)와 최고 점수", r.cards.length === __GAMES__ && r.cards[7] === "bubble/index.html:방울 대작전" && r.best === "4321", r);
await page.evaluate(() => document.querySelector('a.card[href="bubble/index.html"]').scrollIntoView({ block: "center" }));
await sleep(150); await shot("bubble-lobby.png");

console.log("== 휴대폰 화면");
await mobile(true);
await page.evaluate(() => localStorage.setItem("gr.lang", JSON.stringify("en")));
await load();
r = await page.evaluate(() => {
  const q = s => { const b = document.querySelector(s).getBoundingClientRect(); return { l: Math.round(b.left), t: Math.round(b.top), r: Math.round(b.right), b: Math.round(b.bottom), w: Math.round(b.width), h: Math.round(b.height) }; };
  return { touch: document.body.classList.contains("touch"), cv: q("#field"), pad: q(".pad"), keys: [...document.querySelectorAll(".pad .key")].map(k => Math.round(k.getBoundingClientRect().width)).join(), menu: q("#popMenu .panel"), start: q("#btnStart"), hud: q(".hud"),
    vw: innerWidth, vh: innerHeight, scrollW: document.documentElement.scrollWidth, keysPc: getComputedStyle(document.querySelector(".keys-pc")).display, keysTouch: getComputedStyle(document.querySelector(".keys-touch")).display };
});
console.log("      배치:", JSON.stringify(r));
ok("휴대폰: 캔버스와 패드가 화면 안에 들어가고 가로 넘침 없음, 패드 버튼 4개(좌·우·방울·점프)", r.touch && r.cv.l >= 0 && r.cv.r <= 390 && r.cv.w >= 340 && Math.abs(r.cv.w / r.cv.h - 640 / 480) < 0.03 && r.pad.b <= 844 && r.cv.b <= r.pad.t + 1 && r.scrollW <= 390 && r.keys === "80,80,80,80" && r.keysPc === "none" && r.keysTouch !== "none" && r.start.b <= 844, r);
await shot("m-bubble-menu.png");
let c = await center("#btnStart");
await touch("touchStart", c); await touch("touchEnd");
await sleep(200);
r = await C(`const s = state; sim(1.7); foes = [still('fly', 592, 64)]; p.inv = 1e9; return [s, state].join()`);
const kc = {}; for (const k of ["left", "right", "bubble", "jump"]) kc[k] = await center(`[data-key="${k}"]`);
await touch("touchStart", kc.right); let t1 = await C(`const x0 = p.x; sim(0.5); return [input.right, p.x > x0 + 60, p.dir].join()`); await touch("touchEnd");
await touch("touchStart", kc.left); let t2 = await C(`const i = input.right; const x0 = p.x; sim(0.3); return [i, input.left, p.x < x0 - 30, p.dir].join()`); await touch("touchEnd");
await touch("touchStart", kc.jump); let t3 = await C(`const j = input.jump; update(1 / 120); const v = p.vy < 0; sim(1); return [j, v].join()`); await touch("touchEnd");
await touch("touchStart", kc.bubble); let t4 = await C(`update(1 / 120); return [bubbles.length, input.jump].join()`); await touch("touchEnd");
ok("터치: 시작 버튼, 좌·우 이동, 점프, 방울 버튼", r === "transition,playing" && t1 === "true,true,1" && t2 === "false,true,true,-1" && t3 === "true,true" && t4 === "1,false", { r, t1, t2, t3, t4 });
await C(`go(2, true); put2(150, 448); sim(0.05); bub(250, 120, { state: 'TRAPPED', foe: makeFoe('walk', 0, 0), t: 2 }); bub(330, 118); bub(520, 240, { kind: 'bolt', special: true }); power = { shoe: true }; hud(); return 1`);
await sleep(200); await shot("m-bubble.png");
await mobile(false);
await page.evaluate(keys => keys.forEach(k => localStorage.removeItem("gr." + k)), KEYS);

console.log(`\nRESULT: ${pass} passed, ${fail} failed`);
await task.finish({ keep: [] });
