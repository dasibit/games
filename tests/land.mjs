// 땅따먹기 시험: python3 tests/runner.py land
const task = await createTaskSpace("game room land __RUN__");
const page = task.page("p1");
const B = "http://127.0.0.1:__PORT__", SHOT = "__SHOT__/";
let pass = 0, fail = 0;
const ok = (name, cond, info) => { cond ? pass++ : fail++; console.log((cond ? "PASS  " : "FAIL  ") + name + (cond ? "" : "  " + JSON.stringify(info))); };
const sleep = ms => page.evaluate(ms => new Promise(r => setTimeout(r, ms)), ms);
const center = sel => page.evaluate(sel => { const el = document.querySelector(sel); el.scrollIntoView({ block: "center" }); const r = el.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; }, sel);
const click = async sel => { const c = await center(sel); await page.cdp("Input.dispatchMouseEvent", { type: "mousePressed", x: c.x, y: c.y, button: "left", clickCount: 1 }); await page.cdp("Input.dispatchMouseEvent", { type: "mouseReleased", x: c.x, y: c.y, button: "left", clickCount: 1 }); };
const touch = (type, p) => page.cdp("Input.dispatchTouchEvent", { type, touchPoints: p ? [{ x: p.x, y: p.y, id: 1 }] : [] });
const shot = async name => { try { await page.screenshot({ path: SHOT + name }); } catch (e) { console.log("shot failed", name); } };
const KEYS = ["lang", "land.best", "land.mute", "land.auto", "land.extend"];
const RE = "newStage\\(\\);\\s*setMuted\\(sfx\\.muted\\);\\s*toMenu\\(\\);\\s*requestAnimationFrame\\(frame\\);\\s*\\}\\)\\(\\);\\s*$";
const HOOK = `
  const sim = (sec, fn, hz = 120) => { for (let i = 0, n = Math.round(sec * hz); i < n; i++) { update(1 / hz); if (fn && fn(i) === false) break; } };
  const calm = () => { boss.x = 302.5; boss.y = 152.5; boss.vx = boss.vy = 0; minions = []; sparks = []; items = []; bullets = []; };
  const fresh = (st = 1) => { startGame(); stage = st; newStage(); calm(); held.length = 0; keys.clear(); };
  const at = (x, y) => { p.x = x; p.y = y; p.acc = 0; p.dir = null; };
  const cut = (mode, path) => { keys.clear(); keys.add(mode); let n = 0; for (const [d, k] of path) for (let i = 0; i < k; i++) if (step(d)) n++; keys.clear(); return n; };
  const count = v => { let n = 0; for (let i = 0; i < N; i++) if (grid[i] === v) n++; return n; };
  const pops = () => popups.map(q => q.text).join('|');
  const px = (cv, x, y) => [...cv.getContext('2d').getImageData(x, y, 1, 1).data].slice(0, 3).join();
  const stat = { overs: 0, crush: 0, clear: 0, maxStage: 1, bad: [], offBorder: 0, badTrail: 0, bossOut: 0, maxPart: 0, states: new Set(), deaths: 0, maxPct: 0 };
  const bot = { t: 0 };
  const soak = (ticks, god) => {
    for (let i = 0; i < ticks; i++) {
      if (state === 'over') { stat.overs++; startGame(); }
      const l0 = lives, f0 = fin;
      if (state === 'playing') {
        if (god) { lives = 3; minions = []; sparks = []; }           // 목숨 무한, 보스와 도화선만 남김
        if ((bot.t -= 1) <= 0) {
          bot.t = 4 + (Math.random() * 50 | 0); held.length = 0; keys.clear();
          if (Math.random() < 0.92) held.push(['up', 'down', 'left', 'right'][Math.random() * 4 | 0]);
          const r = Math.random(); if (r < 0.55) keys.add('fast'); else if (r < 0.75) keys.add('slow');
        }
        if (ready && Math.random() < 0.0015) safeClear();
      }
      try { update(1 / 60); if (i % 7 === 0) draw(); } catch (e) { stat.bad.push(String(e.stack || e).slice(0, 300)); break; }
      if (lives < l0) stat.deaths++;
      if (fin && fin !== f0) stat[fin.kind]++;
      stat.states.add(state); stat.maxStage = Math.max(stat.maxStage, stage); stat.maxPart = Math.max(stat.maxPart, particles.length); stat.maxPct = Math.max(stat.maxPct, pct);
      if (state === 'playing') {
        if (!p.drawing && p.dead <= 0 && grid[idx(p.x, p.y)] !== BORDER) stat.offBorder++;
        if (trail.some(j => grid[j] !== TRAIL) || (i % 40 === 0 && count(TRAIL) !== trail.length)) stat.badTrail++;
        const c = cellAt(boss.x, boss.y); if (c !== UNCLAIMED && c !== TRAIL) stat.bossOut++;
      }
    }
    return { ...stat, states: [...stat.states].join('/') };
  };
  window.__t = { ev: c => eval(c) };
`;
const load = async (path = "/land/index.html") => {
  await page.cdp("Network.setBlockedURLs", { urls: [] });
  await page.goto(B + path);
  await page.evaluate(async keys => { keys.forEach(k => localStorage.removeItem("gr." + k)); sessionStorage.src = await (await fetch("game.js", { cache: "no-store" })).text(); }, KEYS);
  await page.cdp("Network.setBlockedURLs", { urls: ["*/land/game.js"] });
  await page.reload();
  await page.evaluate(({ re, hook }) => {
    window.__hold = true;                      // 시험에서는 시간을 직접 넘긴다 (화면 그리기는 그대로)
    window.__errs = []; addEventListener("error", e => __errs.push(String(e.message)));
    const src = sessionStorage.src, a = "if (state === 'playing' || state === 'finale') update(dt);";
    if (!src.includes(a)) throw new Error("frame patch failed");
    const patched = src.replace(a, "if ((state === 'playing' || state === 'finale') && !window.__hold) update(dt);").replace(new RegExp(re), m => hook + m);
    if (!patched.includes("window.__t")) throw new Error("patch failed");
    (0, eval)(patched);
  }, { re: RE, hook: HOOK });
  await sleep(250);
};
const C = code => page.evaluate(c => __t.ev(c), `(() => { ${code} })()`);
const key = (code, type = "keydown") => page.evaluate(({ code, type }) => !dispatchEvent(new KeyboardEvent(type, { code, bubbles: true, cancelable: true })), { code, type });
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

console.log("== 땅따먹기");
await load();
let r = await page.evaluate(() => {
  const cv = document.getElementById("field").getBoundingClientRect(), up = document.querySelector("#popMenu .upload"), st = document.getElementById("btnStart").getBoundingClientRect();
  return { title: document.title, menu: document.getElementById("popMenu").classList.contains("show"), state: __t.ev("state"), ratio: +(cv.width / cv.height).toFixed(3),
    auto: document.getElementById("optAuto").checked, extend: document.getElementById("optExtend").checked, accept: up.accept, multiple: up.multiple, type: up.type,
    thumbs: document.querySelectorAll(".thumb").length, restores: document.querySelectorAll("[data-restore]").length, uploads: document.querySelectorAll(".upload").length,
    pauseHas: !!document.querySelector("#popPause .upload") && !!document.querySelector("#popPause [data-restore]") && !!document.querySelector("#popPause .thumb"),
    startBottom: Math.round(st.bottom), vh: innerHeight, errs: __errs };
});
console.log("      메뉴 시작 버튼 아래쪽 y / 화면 높이:", r.startBottom, "/", r.vh);
ok("첫 화면: 메뉴 상태, 600x450 비율, 연장 도전 기본 켜짐·자동 출격 기본 꺼짐(PC)", r.title === "Land Grab - Game Room" && r.menu && r.state === "menu" && Math.abs(r.ratio - 600 / 450) < 0.02 && r.extend && !r.auto && !r.errs.length, r);
ok("사진 올리기: image/* 여러 장 입력, 미리보기·기본 복원 버튼이 메뉴와 일시정지 양쪽에 있음", r.type === "file" && r.accept === "image/*" && r.multiple && r.thumbs === 2 && r.restores === 2 && r.uploads === 2 && r.pauseHas, r);
await shot("land-menu.png");
await click("#btnStart");
await sleep(120);
r = await C(`return { state, lives, score, stage, pct, ctx: !!sfx.ctx && sfx.ctx.state, un: count(UNCLAIMED), bd: count(BORDER), cl: count(CLAIMED), p: [p.x, p.y, grid[idx(p.x, p.y)]], minions: minions.length, items: items.length, sparks: sparks.length, itemTypes: items.map(i => i.type).sort().join('') }`);
ok("시작 버튼(실제 클릭): 플레이 상태, 소리 켜짐, 목숨 3", r.state === "playing" && r.ctx === "running" && r.lives === 3 && r.score === 0 && r.stage === 1, r);
ok("격자 120x90: 안쪽 10,384칸 미점령, 바깥 한 줄 416칸 경계선, 플레이어는 경계선 위", r.un === 10384 && r.bd === 416 && r.cl === 0 && r.p.join() === "60,89,2" && r.pct === 0, r);
ok("1스테이지: 부하 3마리, 아이템 3~4개(T·S·B), 스파크 1개", r.minions === 3 && r.items >= 3 && r.items <= 4 && /B/.test(r.itemTypes) && /S/.test(r.itemTypes) && /T/.test(r.itemTypes) && r.sparks === 1, r);

// 이동
r = await C(`
  fresh(); at(60, 89); const out = {};
  out.noCut = [step('up'), p.drawing, p.y];                        // 컷 키 없이 미점령 쪽: 못 감
  out.along = [step('left'), p.x, step('right'), step('right'), p.x, p.drawing];
  at(60, 89); held.push('left'); sim(1); out.walk = 60 - p.x; held.length = 0;
  at(60, 89); held.push('up'); sim(0.5); out.blocked = [p.x, p.y, p.drawing]; held.length = 0;
  at(0, 89); out.corner = [step('up'), p.x, p.y, step('left')];
  return out;`);
ok("경계선 위에서는 방향키만으로 경계선만 따라 이동(미점령 쪽은 막힘), 초당 22칸", r.noCut.join() === "false,false,89" && r.along.join() === "true,59,true,true,61,false" && r.walk >= 21 && r.walk <= 22 && r.blocked.join() === "60,89,false" && r.corner.join() === "true,0,88,false", r);

// 컷
r = await C(`
  fresh(); at(60, 89); const out = {};
  keys.add('fast'); out.go = [step('up'), p.drawing, p.mode, trail.length, grid[idx(60, 88)], p.start.x, p.start.y];
  keys.clear(); keys.add('slow'); step('up'); step('up'); out.fixed = [p.mode, trail.length];       // 출격 뒤에는 모드가 안 바뀐다
  out.reverse = [step('down'), p.y];                                // 180도 후진 무시
  step('left'); step('down'); out.cross = [step('right'), p.x, p.y, trail.length];                  // 자기 선 가로지르기 무시
  keys.clear(); hud(); out.badge = document.getElementById('cutMode').textContent;
  fresh(); at(60, 89); keys.add('slow'); step('up'); out.slow = [p.drawing, p.mode]; hud(); out.badge2 = [document.getElementById('cutMode').textContent, document.getElementById('cutMode').classList.contains('slow')];
  fresh(); at(60, 89); keys.add('fast'); held.push('up'); sim(1); out.fastSpeed = trail.length;
  fresh(); at(60, 89); keys.add('slow'); held.push('up'); sim(1); out.slowSpeed = trail.length;
  fresh(); at(60, 89); keys.add('slow'); keys.add('fast'); step('up'); out.both = p.mode;
  return out;`);
ok("고속 컷: 스페이스/Z + 방향으로 출격, 지나간 칸은 TRAIL, 출격 순간 모드 고정", r.go.join() === "true,true,FAST,1,3,60,89" && r.fixed.join() === "FAST,3" && r.badge === "FAST x1", r);
ok("그리는 중 180도 후진과 자기 선 가로지르기는 무시", r.reverse.join() === "false,86" && r.cross.join() === "false,59,87,5", r);
ok("저속 컷: Shift/X + 방향, 배지 SLOW x2, 속도 55%(초당 약 12칸 / 고속 22칸)", r.slow.join() === "true,SLOW" && r.badge2.join() === "SLOW x2,true" && r.fastSpeed >= 21 && r.fastSpeed <= 22 && r.slowSpeed === 12 && r.both === "SLOW", r);

r = await C(`
  const out = {};
  opts.auto = true; fresh(); at(60, 89); out.auto = [step('up'), p.mode];
  fresh(); at(60, 89); keys.add('slow'); out.autoSlow = [step('up'), p.mode];
  opts.auto = false; fresh(); at(60, 89); out.off = step('up');
  return out;`);
ok("자동 출격 옵션: 방향키만으로 고속 출격, Shift/X를 누르면 저속", r.auto.join() === "true,FAST" && r.autoSlow.join() === "true,SLOW" && r.off === false, r);

// 점령
r = await C(`
  fresh(); const v0 = board.version; sparks = [{ x: 0, y: 80, px: 0, py: 79, acc: 0 }];
  at(30, 89); const n = cut('fast', [['up', 20], ['left', 30]]);
  return { n, un: count(UNCLAIMED), tr: count(TRAIL), trail: trail.length, drawing: p.drawing, score, pct: +pct.toFixed(3), ver: board.version - v0,
    cells: [grid[idx(30, 80)], grid[idx(10, 80)], grid[idx(0, 80)], grid[idx(0, 69)], grid[idx(10, 69)], grid[idx(31, 80)], grid[idx(10, 89)]].join(''), p: [p.x, p.y], state,
    spark: grid[idx(sparks[0].x, sparks[0].y)], sparkAt: [sparks[0].x, sparks[0].y] };`);
ok("선이 경계선에 닿으면 보스 반대쪽을 한꺼번에 점령(600칸), 선과 옛 경계선 정리, 보드 캐시 1회 갱신", r.n === 50 && r.un === 9784 && r.tr === 0 && r.trail === 0 && !r.drawing && r.cells === "2112201" && r.ver === 1 && r.p.join() === "0,69" && r.state === "playing", r);
ok("점령 점수 = 점령률 x100 (5.78% → 578점), 점령률 표시 갱신, 스파크는 새 경계선으로 옮겨짐", r.score === 578 && r.pct === 5.778 && r.spark === 2, r);
r = await C(`
  fresh(); boss.x = 2.5; boss.y = 2.5;                              // 보스가 경계선과 겹침: 가장 가까운 미점령 칸에서 탐색
  at(30, 89); cut('fast', [['up', 20], ['left', 30]]);
  return { un: count(UNCLAIMED), state };`);
ok("보스가 경계선과 겹쳐 있어도 가까운 미점령 칸을 기준으로 올바른 쪽을 남김", r.un === 9784 && r.state === "playing", r);

// 배율
r = await C(`
  const run = (mode, c, bx) => { fresh(); if (bx) { boss.x = bx * 5 + 2.5; boss.y = 227.5; } at(c, 89); cut(mode, [['up', 89]]); return [score, pops()]; };
  const out = { big: run('fast', 13), mega: run('fast', 25), ultra: run('fast', 37), slowUltra: run('slow', 37), close: run('fast', 13, 21) };
  fresh(); at(30, 89); cut('slow', [['up', 20], ['left', 30]]); out.slowSmall = [score, pops()];
  fresh(); at(30, 89); cut('fast', [['up', 20], ['left', 30]]); out.plain = [score, pops()];
  return out;`);
ok("10%↑ BIG SLICE x2 / 20%↑ MEGA SLICE x4 / 30%↑ ULTRA SLICE x8", r.big.join() === "2204,BIG SLICE! x2" && r.mega.join() === "8476,MEGA SLICE! x4" && r.ultra.join() === "25088,ULTRA SLICE! x8" && r.plain.join() === "578,", r);
ok("저속 컷은 항상 2배, 배율과 겹쳐 SLOW ULTRA SLICE! x16", r.slowUltra.join() === "50176,SLOW ULTRA SLICE! x16" && r.slowSmall.join() === "1156,SLOW CUT x2", r);
ok("닫는 순간 보스가 선에서 10칸 이내면 CLOSE CALL! +500", r.close[0] === 2704 && r.close[1].includes("CLOSE CALL! +500"), r);

// 도화선
r = await C(`
  const out = {}; fresh(); at(60, 89); cut('fast', [['up', 10]]);
  sim(0.44); out.before = !!fuse; sim(0.02); out.lit = !!fuse; out.fusing = sfx.fusing; const i0 = fuse.i; sim(0.25); out.rate = +(fuse.i - i0).toFixed(2);
  held.push('left'); sim(0.1); held.length = 0; out.stillLit = [!!fuse, trail.length > 10];       // 다시 움직여도 불은 계속 따라온다
  sim(1, () => p.dead <= 0); out.dead = [lives, p.dead > 0, trail.length, count(TRAIL), p.x, p.y, p.drawing, !!fuse, sfx.fusing, sfx.drawing];
  sim(1.2, () => p.dead > 0); out.inv = +p.inv.toFixed(2);
  cut('fast', [['up', 5]]); boss.x = 302.5; boss.y = 432.5; update(1 / 120); out.safe = [lives, p.drawing];
  sim(2.05, () => { p.idle = 0; boss.x = 302.5; boss.y = 152.5; }); boss.x = 302.5; boss.y = 432.5; update(1 / 120); out.after = lives;
  fresh(); at(60, 89); cut('slow', [['up', 10]]); sim(0.46); const j0 = fuse.i; sim(0.25); out.slowRate = +(fuse.i - j0).toFixed(2);
  fresh(); at(60, 89); cut('fast', [['up', 3]]); sim(0.5); out.pre = !!fuse; for (let i = 0; i < 60; i++) step('left'); out.reach = [!!fuse, p.drawing, sfx.fusing, lives, count(TRAIL)];
  fresh(); at(60, 89); cut('fast', [['up', 20]]); sim(0.5); const k0 = fuse.i; freeze = 6; sim(0.3); out.frozen = [fuse.i === k0, sfx.fusing]; freeze = 0; sim(0.1); out.thaw = [fuse.i > k0, sfx.fusing];
  return out;`);
ok("도화선: 그리다 0.45초 멈추면 선의 시작점에서 점화, 고속은 82% 속도(0.25초에 4.5칸)", !r.before && r.lit && r.fusing && Math.abs(r.rate - 4.51) < 0.2 && r.stillLit.join() === "true,true", r);
ok("도화선에 따라잡히면 폭발: 목숨 -1, 선 삭제, 출발했던 경계선으로", r.dead.join() === "2,true,0,0,60,89,false,false,false," , r);
ok("부활 후 2.0초 무적(그동안 선이 닿아도 무사), 지나면 다시 위험", Math.abs(r.inv - 2) < 0.02 && r.safe.join() === "2,true" && r.after === 1, r);
ok("저속 컷의 도화선은 저속의 82%(0.25초에 2.5칸), 경계선에 닿으면 꺼짐", Math.abs(r.slowRate - 2.48) < 0.2 && r.pre && r.reach.join() === "false,false,false,3,0", r);
ok("시간 정지 중에는 도화선이 멈추고 타는 소리도 멈춤", r.frozen.join() === "true,false" && r.thaw.join() === "true,true", r);

// 적
r = await C(`
  startGame(); let bad = 0, mbad = 0, moved = 0, burst = 0; const b0 = [boss.x, boss.y]; sparks = [];
  sim(12, () => { p.inv = 5; if (cellAt(boss.x, boss.y) !== UNCLAIMED) bad++; for (const m of minions) if (cellAt(m.x, m.y) !== UNCLAIMED) mbad++; if (boss.burst > 0) burst++; });
  const sp = Math.hypot(boss.vx, boss.vy);
  startGame(); stage = 2; newStage(); sparks = []; let burst2 = 0, fastest = 0; sim(12, () => { p.inv = 5; if (boss.burst > 0) burst2++; });
  startGame(); stage = 3; newStage(); sparks = []; let shots = 0, maxB = 0; sim(5, () => { p.inv = 5; maxB = Math.max(maxB, bullets.length); if (bullets.some(q => cellAt(q.x, q.y) !== UNCLAIMED)) shots++; });
  const bsp = bullets.length ? Math.hypot(bullets[0].vx, bullets[0].vy) : 0;
  startGame(); stage = 4; newStage(); sparks = []; let maxB4 = 0; sim(4, () => { p.inv = 5; maxB4 = Math.max(maxB4, bullets.length); });
  return { bad, mbad, far: Math.hypot(boss.x - b0[0], boss.y - b0[1]) > 0, sp: Math.round(sp), burst, burst2, maxB, maxB4, shots, bsp: Math.round(bsp) };`);
ok("보스와 부하는 미점령 구역 안에서만 튕겨 다님(12초 관찰)", r.bad === 0 && r.mbad === 0 && r.sp === 84, r);
ok("1스테이지는 튕기기만, 2스테이지부터 주기적 추격 가속, 3스테이지부터 느린 에너지탄 2~3발", r.burst === 0 && r.burst2 > 0 && r.maxB === 3 && r.maxB4 === 2 && r.shots === 0 && r.bsp === 45, r);
r = await C(`
  const out = {}, trial = set => { fresh(); at(60, 89); cut('fast', [['up', 10]]); set(); update(1 / 120); return [lives, p.dead > 0, count(TRAIL), p.x, p.y].join(); };
  out.boss = trial(() => { boss.x = 302.5; boss.y = 422.5; });
  out.minion = trial(() => { minions = [{ x: 302.5, y: 422.5, vx: 0, vy: 0, r: 4 }]; });
  out.bullet = trial(() => { bullets = [{ x: 302.5, y: 412.5, vx: 0, vy: 0, t: 5 }]; });
  out.none = trial(() => {});
  fresh(); let offB = 0; const seen = new Set(); sparks = [{ x: 0, y: 0, px: -1, py: -1, acc: 0 }]; p.inv = 1e9;
  sim(40, () => { const s = sparks[0]; if (grid[idx(s.x, s.y)] !== BORDER) offB++; seen.add(idx(s.x, s.y)); });
  out.spark = [offB, seen.size];
  fresh(); at(60, 89); sparks = [{ x: 56, y: 89, px: 55, py: 89, acc: 0 }]; sim(0.6, () => p.dead <= 0); out.sparkKill = [lives, p.dead > 0];
  fresh(); at(60, 89); cut('fast', [['up', 6]]); sparks = [{ x: 56, y: 89, px: 55, py: 89, acc: 0 }]; sim(0.4, () => { p.idle = 0; }); out.sparkDraw = lives;
  fresh(); at(60, 89); sparks = [{ x: 58, y: 89, px: 57, py: 89, acc: 0 }, { x: 70, y: 89, px: 71, py: 89, acc: 0 }]; sim(0.6, () => p.dead <= 0); sim(1.2, () => p.dead > 0);
  out.respawn = sparks.map(s => Math.max(Math.abs(s.x - p.x), Math.abs(s.y - p.y))).concat(sparks.map(s => grid[idx(s.x, s.y)]));
  return out;`);
ok("보스·부하·에너지탄이 그리는 선에 닿으면 폭발, 목숨 -1, 선 삭제 후 출발점으로", r.boss === "2,true,0,60,89" && r.minion === r.boss && r.bullet === r.boss && r.none === "3,false,10,60,79", r);
ok("스파크는 경계선 위만 순찰하고 플레이어에 닿으면 폭발(선을 긋는 중에는 닿지 않음)", r.spark[0] === 0 && r.spark[1] > 300 && r.sparkKill.join() === "2,true" && r.sparkDraw === 3, r);
ok("부활할 때 스파크는 25칸 이상 떨어진 경계선으로 옮김", r.respawn[0] >= 24 && r.respawn[1] >= 24 && r.respawn[2] === 2 && r.respawn[3] === 2, r);

// 가두기와 아이템
r = await C(`
  const out = {}, m = (x, y) => ({ x: x * 5 + 2.5, y: y * 5 + 2.5, vx: 0, vy: 0, r: 4 }), go = () => { at(30, 89); cut('fast', [['up', 20], ['left', 30]]); };
  for (const n of [1, 2, 3]) { fresh(); minions = [m(10, 80), m(15, 80), m(20, 80)].slice(0, n).concat([m(80, 40)]); go(); out['t' + n] = [score, minions.length, pops()]; }
  fresh(); items = [{ x: 10, y: 80, type: 'T' }, { x: 80, y: 40, type: 'S' }]; boss.vx = 50; go(); out.T = [freeze, items.length, pops()]; hud(); out.gT = document.getElementById('fxT').style.width;
  const bx = boss.x; sim(3); out.still = boss.x === bx; out.left = +freeze.toFixed(1); sim(3.2); out.moves = boss.x !== bx; hud(); out.gT2 = document.getElementById('fxT').style.width;
  fresh(); items = [{ x: 10, y: 80, type: 'S' }]; go(); out.S = [fast, pops()]; at(110, 89); held.push('left'); sim(1); held.length = 0; out.sSpeed = 110 - p.x; out.fastLeft = +fast.toFixed(1); hud(); out.gS = document.getElementById('fxS').style.width;
  fresh(); items = [{ x: 10, y: 80, type: 'B' }]; minions = [m(40, 60), m(100, 20)]; go(); out.B = [score, minions.length, minions[0].x, pops()];
  return out;`);
ok("새 땅에 갇힌 부하는 연쇄 폭발: TRAP! +1000 / TRAP x2! +3000 / TRAP x3! +6000", r.t1.join() === "1578,1,TRAP! +1000" && r.t2.join() === "3578,1,TRAP x2! +3000" && r.t3.join() === "6578,1,TRAP x3! +6000", r);
ok("[T] 시간 정지 6초: 적이 멈췄다가 다시 움직임, 게이지 표시", r.T[0] === 6 && r.T[1] === 1 && r.T[2].includes("TIME FREEZE") && r.gT === "100%" && r.still && r.left === 3 && r.moves && r.gT2 === "0%", r);
ok("[S] 스피드 업 10초: 이동 속도 1.5배(초당 33칸), 게이지 표시", r.S[0] === 10 && r.S[1].includes("SPEED UP") && r.sSpeed >= 32 && r.sSpeed <= 33 && r.fastLeft === 9 && r.gS === "90%", r);
ok("[B] 보너스 +1,500점, 가장 가까운 부하 1마리 제거", r.B[0] === 2078 && r.B[1] === 1 && r.B[2] === 502.5 && r.B[3].includes("BONUS +1500"), r);

// 클리어와 보스 폭파
r = await C(`
  const out = {}, inBox = () => { boss.x = 77.5; boss.y = 402.5; };
  opts.extend = true; fresh(); inBox(); at(30, 89); cut('fast', [['up', 20], ['left', 30]]);
  hud(); out.ready = [state, ready, +pct.toFixed(2), count(UNCLAIMED), score, document.getElementById('area').textContent, getComputedStyle(document.querySelector('.tile.crush span'), '::after').content, document.getElementById('btnClear').hidden, pops()];
  return out;`);
ok("연장 도전 모드: 80%를 넘겨도 계속 진행, CLEAR READY 안내와 95% BOSS CRUSH 표시", r.ready.join("~") === "playing~true~94.69~551~75752~94.7% / 95.0%~\" → BOSS CRUSH\"~false~ULTRA SLICE! x8", r);
await sleep(200); await shot("land-ready.png");
r = await page.evaluate(() => { const b = document.getElementById("btnClear").getBoundingClientRect(); return { w: b.width, shown: getComputedStyle(document.getElementById("btnClear")).display }; });
ok("안전 클리어 버튼이 화면에 보임", r.w > 0 && r.shown !== "none", r);
await key("KeyE");
r = await C(`
  const out = { e: [state, fin.kind, score, ready, pops().includes('STAGE CLEAR! +3939')] }; hud(); out.btn = getComputedStyle(document.getElementById('btnClear')).display + document.querySelectorAll('.tile.crush').length;
  sim(2.1); out.view = state; sim(0.2); out.next = [state, stage, +pct.toFixed(1), lives, score, count(UNCLAIMED)];
  return out;`);
ok("[E] 안전 클리어: 클리어 보너스 후 2.2초 감상하고 다음 스테이지", r.e.join() === "finale,clear,79691,false,true" && r.btn === "none0" && r.view === "finale" && r.next.join() === "playing,2,0,3,79691,10384", r);
r = await C(`
  const out = {}, inBox = () => { boss.x = 77.5; boss.y = 402.5; };
  opts.extend = true; fresh(); inBox(); at(30, 89); cut('fast', [['up', 20], ['left', 30]]); const s0 = score;
  minions = [{ x: 100, y: 400, vx: 40, vy: 0, r: 4 }]; sparks = [{ x: 0, y: 75, px: 0, py: 74, acc: 0 }];
  at(10, 69); cut('fast', [['down', 20]]);
  out.start = [state, fin.kind, count(UNCLAIMED), !!boss, score - s0];
  const mx = minions[0].x, sy = sparks[0].y; sim(1.55); out.hold = [state, fin.booms, !!boss, minions[0].x === mx, sparks[0].y === sy, sfx.drawing, sfx.fusing];
  sim(0.2); out.mid = [fin.booms > 0 && fin.booms < 5, !!boss, rings.length > 0, shake > 0];
  const s1 = score; sim(0.45); out.done = [state, fin.booms, boss, +pct.toFixed(0), count(CLAIMED) === N, score - s1, pops().includes('BOSS CRUSH! +10,000'), minions.length, sparks.length];
  sim(2.3); out.view = [state, +fin.t.toFixed(2)]; sim(0.2); out.next = [state, stage, pct, lives];
  return out;`);
ok("보스 공간이 540칸 이하가 되면 BOSS CRUSH: 1.6초 동안 적이 모두 멈춤", r.start[0] === "finale" && r.start[1] === "crush" && r.start[2] === 361 && r.start[3] && r.hold.join() === "finale,0,true,true,true,,false", r);
ok("5연속 대폭발과 충격파·화면 흔들림, +10,000점, 남은 땅 100% 개방", r.mid.join() === "true,true,true,true" && r.done.join() === "finale,5,,100,true,10000,true,0,0", r);
ok("그림을 2.5초 감상한 뒤 다음 스테이지", r.view[0] === "finale" && r.next.join() === "playing,2,0,3", r);
r = await C(`
  const out = {}, inBox = () => { boss.x = 77.5; boss.y = 402.5; };
  opts.extend = true; fresh(); inBox(); at(30, 89); cut('fast', [['up', 19], ['left', 30]]); out.cells = [state, fin && fin.kind, count(UNCLAIMED), +pct.toFixed(2), score];
  opts.extend = false; fresh(); inBox(); at(30, 89); cut('fast', [['up', 20], ['left', 30]]); out.basic = [state, fin && fin.kind, ready, score];
  fresh(); inBox(); at(30, 89); cut('fast', [['up', 19], ['left', 30]]); out.basicCrush = [state, fin && fin.kind];
  fresh(); boss.x = 12.5; boss.y = 12.5; at(4, 0); cut('fast', [['down', 4], ['left', 4]]); out.p95 = [state, fin && fin.kind, count(UNCLAIMED), +pct.toFixed(1)];
  opts.extend = true; fresh(); at(96, 89); cut('fast', [['up', 89]]); out.under80 = [state, ready, +pct.toFixed(1)];
  return out;`);
ok("한 번의 컷으로 보스 공간이 540칸 이하(522칸, 94.97%)가 되어도 폭파", r.cells.join() === "finale,crush,522,94.97,76476", r);
ok("기본 아케이드 방식: 80% 달성 즉시 클리어, 단 한 번에 가둘 만큼 좁히면 폭파", r.basic.join() === "finale,clear,false,79691" && r.basicCrush.join() === "finale,crush", r);
ok("점령률 95% 이상이면 폭파, 80% 미만이면 계속 진행", r.p95.join() === "finale,crush,9,99.9" && r.under80[0] === "playing" && r.under80[1] === false && r.under80[2] < 80, r);

// 게임 오버
r = await C(`
  fresh(); lives = 1; score = 777; at(60, 89); cut('fast', [['up', 5]]); boss.x = 302.5; boss.y = 432.5; update(1 / 120);
  const a = [lives, state]; sim(1.1);
  return { a, state, show: document.getElementById('popOver').classList.contains('show'), over: document.getElementById('overScore').textContent, best: document.getElementById('overBest').textContent, saved: localStorage.getItem('gr.land.best'), drawing: sfx.drawing, fusing: sfx.fusing };`);
ok("목숨이 0이 되면 게임 오버, 최고 점수 저장", r.a.join() === "0,playing" && r.state === "over" && r.show && r.over === "777" && r.best === "777" && r.saved === "777" && !r.drawing && !r.fusing, r);
await page.evaluate(() => document.querySelector("#popOver [data-restart]").click());
r = await C(`return [state, lives, score, stage, document.getElementById('popOver').classList.contains('show')].join()`);
ok("다시 시작: 점수·목숨·스테이지 초기화", r === "playing,3,0,1,false", r);
r = await C(`
  fresh(); lives = 1; at(60, 89); cut('fast', [['up', 5]]); boss.x = 302.5; boss.y = 432.5; update(1 / 120); sim(1.1); const s = state;
  document.querySelector('#popOver [data-menu]').click();
  return [s, state, document.getElementById('popMenu').classList.contains('show'), document.getElementById('menuBest').textContent].join();`);
ok("게임 오버에서 메뉴로: 최고 점수 표시", r === "over,menu,true,777", r);

// 소리 상태
r = await C(`
  const out = {}; fresh(); at(60, 89); keys.add('fast'); held.push('up'); sim(0.2); out.fast = [sfx.drawing, !!sfx.dn]; held.length = 0; sim(0.5); out.fuse = [sfx.fusing, !!sfx.fn];
  setPaused(true); out.paused = [state, sfx.drawing, sfx.fusing, !!sfx.dn, !!sfx.fn]; setPaused(false); sim(0.02); out.resume = [state, sfx.drawing, sfx.fusing];
  fresh(); at(60, 89); keys.add('slow'); held.push('up'); sim(0.2); out.slow = sfx.drawing; held.length = 0; held.push('left'); sim(6, () => p.drawing); out.back = [p.drawing, sfx.drawing, !!sfx.dn];
  return out;`);
ok("선 긋는 소리: 고속·저속이 다르고, 경계선 복귀·일시정지 때 멈춤", r.fast.join() === "FAST,true" && r.slow === "SLOW" && r.back.join() === "false,,false" && r.paused.join() === "paused,,false,false,false" && r.resume.join() === "playing,FAST,true", r);
ok("도화선 소리: 점화되면 나고 일시정지 때 멈춤", r.fuse.join() === "true,true", r);

// 키보드
r = await C(`fresh(); at(60, 89); return 1`);
const pd = [await key("ArrowUp"), await key("Space"), await key("ArrowLeft"), await key("KeyA")];
r = await C(`const a = [held.join(), [...keys].join()]; sim(0.3); const b = [p.drawing, p.mode]; return { a, b }`);
ok("방향키·스페이스는 화면 스크롤을 막고(preventDefault), 스페이스 + 방향으로 고속 출격", pd.join() === "true,true,true,false" && r.a[0] === "up,left" && r.a[1] === "fast", { pd, r });
for (const k of ["ArrowUp", "ArrowLeft", "Space"]) await key(k, "keyup");
await C(`fresh(); at(60, 89); return 1`);
await key("ShiftLeft"); await key("KeyW");
r = await C(`sim(0.3); const a = [p.drawing, p.mode, trail.length >= 3]; return a.join()`);
await key("ShiftLeft", "keyup"); await key("KeyW", "keyup");
ok("Shift + W로 저속 출격(WASD 이동)", r === "true,SLOW,true", r);
await C(`fresh(); return 1`);
await key("KeyP"); let s1 = await C(`return [state, document.getElementById('popPause').classList.contains('show')].join()`);
await key("Escape"); let s2 = await C(`return [state, document.getElementById('popPause').classList.contains('show')].join()`);
await key("Escape"); let s3 = await C(`return state`);
await key("KeyM"); let m1 = await C(`return [sfx.muted, localStorage.getItem('gr.land.mute'), document.getElementById('btnMute').textContent, sfx.out.gain.value].join()`);
await key("KeyM"); let m2 = await C(`return [sfx.muted, sfx.out.gain.value].join()`);
await key("Escape");
ok("P·Esc 일시정지/계속, M 음소거(저장됨)", s1 === "paused,true" && s2 === "playing,false" && s3 === "paused" && m1 === "true,true,🔇,0" && m2 === "false,0.5", { s1, s2, s3, m1, m2 });
await page.evaluate(() => document.getElementById("optAuto").click());
r = await C(`return [opts.auto, localStorage.getItem('gr.land.auto')].join()`);
ok("옵션 체크는 저장됨", r === "true,true", r);
await page.evaluate(() => document.getElementById("optAuto").click());

// 사진 올리기
await C(`fresh(); return 1`);
r = await C(`const a = px(bg, 50, 225), b = px(board, 300, 225); stage = 2; makeBg(); const c = px(bg, 50, 225) + '/' + px(bg, 300, 100) + '/' + px(bg, 420, 300); stage = 1; makeBg(); return { a, b, c, again: px(bg, 50, 225), d: px(bg, 300, 100) + '/' + px(bg, 420, 300) }`);
const near = (a, b) => a.split(/[,/]/).every((v, i) => Math.abs(v - b.split(/[,/]/)[i]) <= 6);
ok("사진이 없으면 스테이지마다 다른 네온 아트(같은 스테이지는 같은 그림)", near(r.again, r.a) && !near(r.a + "/" + r.d, r.c), r);
await page.evaluate(async () => {
  const mk = (w, h, vertical) => new Promise(res => {
    const c = document.createElement("canvas"); c.width = w; c.height = h; const x = c.getContext("2d");
    ["#ff0000", "#00ff00", "#0000ff"].forEach((col, i) => { x.fillStyle = col; vertical ? x.fillRect(i * w / 3, 0, w / 3, h) : x.fillRect(0, i * h / 3, w, h / 3); });
    c.toBlob(b => res(new File([b], "a.png", { type: "image/png" })), "image/png");
  });
  const dt = new DataTransfer(); dt.items.add(await mk(1200, 450, true)); dt.items.add(await mk(300, 900, false));
  const inp = document.querySelector("#popPause .upload"); inp.files = dt.files; inp.dispatchEvent(new Event("change"));
  window.__v0 = __t.ev("board.version");
  for (let i = 0; i < 100 && __t.ev("images.length") < 2; i++) await new Promise(r => setTimeout(r, 30));
});
r = await C(`
  const out = { n: images.length, wide: [px(bg, 50, 225), px(bg, 300, 225), px(bg, 550, 225)].join('/'), ver: board.version > window.__v0, hidden: px(board, 300, 225),
    thumb: [...document.querySelectorAll('.thumb')].map(t => px(t, 48, 36)).join('/') };
  at(30, 89); cut('fast', [['up', 20], ['left', 30]]); out.claimed = px(board, 52, 402); out.unclaimed = px(board, 300, 225);
  stage = 2; newStage(); out.tall = [px(bg, 300, 20), px(bg, 300, 225), px(bg, 300, 430)].join('/');
  stage = 3; newStage(); out.third = px(bg, 50, 225);
  return out;`);
ok("사진 2장 업로드: 600x450에 가운데 맞춰 꽉 채움(가로로 긴 사진은 좌우, 세로로 긴 사진은 위아래가 잘림)", r.n === 2 && r.wide === "255,0,0/0,255,0/0,0,255" && r.tall === "0,255,0/0,255,0/0,255,0", r);
ok("업로드 즉시 보드 캐시 갱신·미리보기 반영, 사진은 점령한 곳에서만 보임", r.ver && r.thumb === "0,255,0/0,255,0" && r.claimed === "255,0,0" && r.unclaimed !== "0,255,0" && r.hidden !== "0,255,0", r);
ok("여러 장이면 스테이지마다 돌아가며 사용(3스테이지는 다시 첫 사진)", r.third === "255,0,0", r);
await C(`fresh(); at(30, 89); cut('fast', [['up', 40], ['left', 30]]); at(100, 89); cut('slow', [['up', 12]]); return 1`);
await sleep(200); await shot("land-photo.png");
await page.evaluate(() => document.querySelector("#popMenu [data-restore]").click());
r = await C(`return { n: images.length, p: px(bg, 50, 225), thumb: px(document.querySelector('.thumb'), 48, 36) }`);
ok("기본 네온 아트로 복원", r.n === 0 && r.p !== "255,0,0" && r.thumb !== "0,255,0", r);

// 성능과 한도
r = await C(`
  startGame(); let n = 0, total = 0, rects = 0; const d0 = g.drawImage, f0 = g.fillRect, v0 = board.version;
  g.drawImage = function (im) { total++; if (im === board) n++; return d0.apply(this, arguments); }; g.fillRect = function () { rects++; return f0.apply(this, arguments); };
  for (let i = 0; i < 120; i++) { p.inv = 5; update(1 / 60); draw(); }
  g.drawImage = d0; g.fillRect = f0; const same = board.version === v0;
  for (let i = 0; i < 12; i++) boom(300, 200, 40, ['#fff'], 100);
  const part = particles.length; let big = 0; for (let i = 0; i < 30; i++) { const y0 = p.y, x0 = p.x; update(0.5); big = Math.max(big, Math.abs(p.x - x0) + Math.abs(p.y - y0)); }
  at(60, 89); held.push('left'); const x1 = p.x; frame(1000); frame(3000); held.length = 0;
  return { n, total, rects: Math.round(rects / 120), same, part, errs: window.__errs };`);
ok("60fps 캐싱: 프레임마다 보드 캔버스를 1번만 찍고(칸 단위 그리기 없음), 점령 전에는 보드를 다시 그리지 않음", r.n === 120 && r.total === 120 && r.rects < 60 && r.same && !r.errs.length, r);
ok("파티클 최대 150개", r.part === 150, r);
r = await C(`fresh(); at(60, 89); held.push('left'); window.__hold = false; lastTs = 1000; frame(1000); frame(4000); window.__hold = true; held.length = 0; return 60 - p.x`);
ok("프레임 간격이 길어도 0.05초까지만 반영(3초 멈춤 → 1칸 이하 이동)", r <= 2, r);

// 무작위 장시간 실행
let st;
for (let i = 0; i < 6; i++) st = await C(`if (${i} === 0) { opts.extend = true; opts.auto = false; startGame(); } return soak(4000, false)`);
console.log("      무작위 조작 24,000틱:", JSON.stringify(st));
const st1 = st;
for (let i = 0; i < 10; i++) st = await C(`if (${i} === 5) opts.extend = false; return soak(4000, true)`);
console.log("      목숨 무한 무작위 조작 40,000틱:", JSON.stringify(st));
ok("무작위 조작 64,000틱: 오류 없음, 플레이어는 늘 경계선 위, 선·보스 위치 일관, 파티클 150개 이하", st.bad.length === 0 && st.offBorder === 0 && st.badTrail === 0 && st.bossOut === 0 && st.maxPart <= 150 && st1.deaths > 0 && st1.overs > 0, st);
ok("무작위 조작 중 클리어/보스 폭파와 다음 스테이지 진행이 일어남", st.maxStage > 1 && st.crush + st.clear > 0 && st.states.includes("finale"), st);
r = await page.evaluate(() => __errs);
ok("실행 중 페이지 오류 없음", r.length === 0, r);

// 화면 캡처
await C(`
  opts.extend = true; startGame(); p.inv = 0; sparks = [{ x: 119, y: 30, px: 119, py: 29, acc: 0 }];
  boss.x = 380; boss.y = 150; minions = [{ x: 300, y: 250, vx: 30, vy: 30, r: 4 }, { x: 470, y: 90, vx: 30, vy: 30, r: 4 }, { x: 250, y: 120, vx: 30, vy: 30, r: 4 }];
  items = [{ x: 60, y: 60, type: 'T' }, { x: 90, y: 25, type: 'S' }, { x: 45, y: 30, type: 'B' }];
  at(30, 89); cut('fast', [['up', 45], ['left', 30]]); at(110, 89); cut('slow', [['up', 30], ['right', 10]]); popups = [];
  at(70, 89); cut('fast', [['up', 22], ['left', 14], ['up', 6]]); return 1`);
await sleep(200); await shot("land-play.png");
await C(`stopDraw(); for (const i of trail) grid[i] = UNCLAIMED; trail = []; at(70, 89); cut('slow', [['up', 22], ['left', 14], ['up', 6]]); fuse = { i: 9 }; freeze = 3; fast = 6; hud(); return 1`);
await sleep(200); await shot("land-slow.png");
await C(`opts.extend = true; fresh(); boss.x = 77.5; boss.y = 402.5; at(30, 89); cut('fast', [['up', 19], ['left', 30]]); sim(1.75); return 1`);
await sleep(150); await shot("land-crush.png");
await C(`sim(0.6); return 1`);
await sleep(150); await shot("land-crush2.png");
await C(`fresh(); setPaused(true); return 1`);
await sleep(150); await shot("land-pause.png");
await C(`setPaused(false); toMenu(); return 1`);

console.log("== 한국어와 로비");
await page.evaluate(() => { localStorage.setItem("gr.lang", JSON.stringify("ko")); localStorage.setItem("gr.land.best", "4321"); });
await page.cdp("Network.setBlockedURLs", { urls: [] });
await page.goto(B + "/land/index.html");
await sleep(300);
r = await page.evaluate(() => ({ title: document.title, tab: document.querySelector("h1.tab").textContent, up: document.querySelector("#popMenu .gbtn span").textContent, opt: document.querySelector("#optExtend + span").textContent, best: document.getElementById("menuBest").textContent, area: document.querySelector("[data-i18n=area]").textContent, fastBtn: document.querySelector("[data-key=fast]").textContent }));
ok("한국어: 제목·옵션·버튼 문구, 저장된 최고 점수 표시", r.title === "땅따먹기 - 게임방" && r.tab === "땅따먹기" && r.up === "내 사진 올리기" && r.opt.includes("보스 폭파") && r.best === "4321" && r.area === "점령률" && r.fastBtn === "고속", r);
await shot("land-menu-ko.png");
await page.goto(B + "/index.html");
await sleep(300);
r = await page.evaluate(() => ({ cards: [...document.querySelectorAll("a.card")].map(a => a.getAttribute("href") + ":" + a.querySelector("h2").textContent), best: document.getElementById("bestLand").textContent }));
ok("로비: 땅따먹기 카드(7번째)와 최고 점수", r.cards.length === __GAMES__ && r.cards[6] === "land/index.html:땅따먹기" && r.best === "4321", r);
await page.evaluate(() => document.querySelector('a.card[href="land/index.html"]').scrollIntoView({ block: "center" }));
await sleep(150); await shot("land-lobby.png");

console.log("== 휴대폰 화면");
await mobile(true);
await page.evaluate(() => { localStorage.setItem("gr.lang", JSON.stringify("en")); localStorage.removeItem("gr.land.auto"); });
await load();
r = await page.evaluate(() => {
  const q = s => { const b = document.querySelector(s).getBoundingClientRect(); return { l: Math.round(b.left), t: Math.round(b.top), r: Math.round(b.right), b: Math.round(b.bottom), w: Math.round(b.width), h: Math.round(b.height) }; };
  return { touch: document.body.classList.contains("touch"), auto: document.getElementById("optAuto").checked, cv: q("#field"), pad: q(".pad"), keys: [...document.querySelectorAll(".pad .key")].map(k => getComputedStyle(k).display !== "none" && k.getBoundingClientRect().width > 40).join(), menu: q("#popMenu .panel"), start: q("#btnStart"), row: q(".land-row"), hud: q(".land-hud"),
    vw: innerWidth, vh: innerHeight, scrollW: document.documentElement.scrollWidth, scrollH: document.documentElement.scrollHeight, keysPc: getComputedStyle(document.querySelector(".keys-pc")).display, menuScroll: document.getElementById("popMenu").scrollHeight };
});
console.log("      배치:", JSON.stringify(r));
ok("휴대폰: 캔버스와 패드가 화면 안에 들어가고 가로 넘침 없음, 터치에서는 자동 출격 기본 켜짐", r.touch && r.auto && r.cv.l >= 0 && r.cv.r <= 390 && r.cv.w >= 340 && Math.abs(r.cv.w / r.cv.h - 600 / 450) < 0.03 && r.pad.b <= 844 && r.cv.b <= r.pad.t + 1 && r.scrollW <= 390 && r.keysPc === "none", r);
ok("휴대폰: 패드 버튼 6개(방향 4 + 고속 + 저속)가 모두 보임, 메뉴 시작 버튼이 화면 안", r.keys === "true,true,true,true,true,true" && r.start.b <= 844 && r.start.t >= 0, r);
await shot("m-land-menu.png");
let c = await center("#btnStart");
await touch("touchStart", c); await touch("touchEnd");
await sleep(200);
r = await C(`calm(); at(60, 89); return state`);
const up = await center('[data-key="up"]'), slow = await center('[data-key="slow"]'), left = await center('[data-key="left"]');
await touch("touchStart", up);
let t1 = await C(`const h = held.join(); sim(0.3); return [h, p.drawing, p.mode, trail.length > 3].join()`);
await touch("touchEnd");
let t2 = await C(`const h = held.length; stopDraw(); for (const i of trail) grid[i] = UNCLAIMED; trail = []; at(60, 89); return h`);
await page.cdp("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: slow.x, y: slow.y, id: 1 }] });
await page.cdp("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: slow.x, y: slow.y, id: 1 }, { x: up.x, y: up.y, id: 2 }] });
let t3 = await C(`const k = [...keys].join(); sim(0.3); return [k, p.drawing, p.mode].join()`);
await touch("touchEnd");
ok("터치: 시작 버튼, 위 버튼만으로 고속 출격, 저속 버튼 + 위로 저속 출격", r === "playing" && t1 === "up,true,FAST,true" && t2 === 0 && t3 === "slow,true,SLOW", { r, t1, t2, t3 });
await C(`
  startGame(); sparks = [{ x: 119, y: 30, px: 119, py: 29, acc: 0 }]; boss.x = 380; boss.y = 150;
  at(30, 89); cut('fast', [['up', 45], ['left', 30]]); popups = []; at(70, 89); cut('slow', [['up', 22], ['left', 14]]); hud(); return 1`);
await sleep(200); await shot("m-land.png");
await mobile(false);
await page.evaluate(keys => keys.forEach(k => localStorage.removeItem("gr." + k)), KEYS);

console.log(`\nRESULT: ${pass} passed, ${fail} failed`);
await task.finish({ keep: [] });
