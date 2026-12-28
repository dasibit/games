// 우주 슈팅 시험: python3 tests/runner.py space
const task = await createTaskSpace("game room space __RUN__");
const page = task.page("p1");
const B = "http://127.0.0.1:__PORT__", SHOT = "__SHOT__/";
let pass = 0, fail = 0;
const ok = (name, cond, info) => { cond ? pass++ : fail++; console.log((cond ? "PASS  " : "FAIL  ") + name + (cond ? "" : "  " + JSON.stringify(info))); };
const sleep = ms => page.evaluate(ms => new Promise(r => setTimeout(r, ms)), ms);
const center = sel => page.evaluate(sel => { const r = document.querySelector(sel).getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; }, sel);
const touch = (type, p) => page.cdp("Input.dispatchTouchEvent", { type, touchPoints: p ? [{ x: p.x, y: p.y, id: 1 }] : [] });
const shot = async name => { try { await page.screenshot({ path: SHOT + name }); } catch (e) { console.log("shot failed", name); } };
const KEYS = ["lang", "space.best", "space.rush", "space.mute"];
const RE = "reset\\(\\);\\s*setMuted\\(sfx\\.muted\\);\\s*toMenu\\(\\);\\s*requestAnimationFrame\\(frame\\);\\s*\\}\\)\\(\\);\\s*$";
// 게임 안쪽(클로저)에서 실행되는 시험 도구
const HOOK = `
  const sim = (sec, fn, hz = 120) => { for (let i = 0, n = Math.round(sec * hz); i < n; i++) { update(1 / hz); if (fn && fn(i) === false) break; } };
  const safe = () => { player.inv = 1e9; };
  const arena = (i, m = 'rush') => { startGame(m); inter = null; state = 'playing'; const d = BOSSES[i]; terrain.mode = 'arena'; terrain.morph = null; terrain.top.fill(d.top); terrain.bot.fill(d.bot); terrain.style = d.style; pickups = []; boss = makeBoss(i); boss.x = boss.tx; boss.sup = 1e9; rushIdx = i; for (const q of boss.parts) { q.x = boss.x + q.ox; q.y = boss.y + q.oy; } safe(); return boss; };
  const quiet = () => { if (boss) for (const k of ['fan', 'bolt', 'mega', 'three', 'guard', 'plasma', 'shock', 'zap', 'ring', 'gwave', 'five']) boss.tm[k] = 1e9; };
  const tap = () => { fireDown(); fireUp(); };
  window.__t = { ev: c => eval(c) };
`;
const load = async () => {
  await page.cdp("Network.setBlockedURLs", { urls: [] });
  await page.goto(B + "/space/index.html");
  await page.evaluate(async keys => { keys.forEach(k => localStorage.removeItem("gr." + k)); sessionStorage.src = await (await fetch("game.js", { cache: "no-store" })).text(); }, KEYS);
  await page.cdp("Network.setBlockedURLs", { urls: ["*/space/game.js"] });
  await page.reload();
  await page.evaluate(({ re, hook }) => {
    window.__hold = true;                      // 시험에서는 시간을 직접 넘긴다 (화면 그리기는 그대로)
    const src = sessionStorage.src, a = "if (live()) update(dt);";
    if (!src.includes(a)) throw new Error("frame patch failed");
    const patched = src.replace(a, "if (live() && !window.__hold) update(dt);").replace(new RegExp(re), m => hook + m);
    if (!patched.includes("window.__t")) throw new Error("patch failed");
    (0, eval)(patched);
  }, { re: RE, hook: HOOK });
  await sleep(250);
};
const C = code => page.evaluate(c => __t.ev(c), `(() => { ${code} })()`);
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

console.log("== 우주 슈팅");
await load();
let r = await page.evaluate(() => {
  const cv = document.getElementById("field").getBoundingClientRect();
  return { title: document.title, menu: document.getElementById("popMenu").classList.contains("show"), ratio: +(cv.width / cv.height).toFixed(3), modes: [...document.querySelectorAll("[data-mode]")].map(b => b.dataset.mode + ":" + b.classList.contains("on")).join(), state: __t.ev("state"), bests: [document.getElementById("bestArcade").textContent, document.getElementById("bestRush").textContent] };
});
ok("첫 화면: 메뉴 상태, 800x480 비율 캔버스, 모드 2종(아케이드 기본)", r.title === "Star Raid - Game Room" && r.menu && r.state === "menu" && Math.abs(r.ratio - 800 / 480) < 0.02 && r.modes === "arcade:true,rush:false" && r.bests.join() === "0,--:--.---", r);

// 1) 지형
r = await C(`
  resetTerrain(); terrain.mode = 'cave';
  let minGap = 1e9, maxStep = 0, lo = 1e9, hi = -1e9, floorLo = 1e9, floorHi = -1e9;
  for (let i = 0; i < 6000; i++) { const [a, b] = nextColumn(); maxStep = Math.max(maxStep, Math.abs(a - terrain.top[NCOL - 1]), Math.abs(b - terrain.bot[NCOL - 1])); terrain.top.shift(); terrain.bot.shift(); terrain.top.push(a); terrain.bot.push(b);
    if (i > 40) { minGap = Math.min(minGap, b - a); lo = Math.min(lo, a); hi = Math.max(hi, a); floorLo = Math.min(floorLo, b); floorHi = Math.max(floorHi, b); } }
  terrain.mode = 'open'; let backStep = 0, n = 0;
  while ((terrain.top[NCOL - 1] !== 0 || terrain.bot[NCOL - 1] !== H) && n++ < 100) { const [a, b] = nextColumn(); backStep = Math.max(backStep, Math.abs(a - terrain.top[NCOL - 1]), Math.abs(b - terrain.bot[NCOL - 1])); terrain.top.shift(); terrain.bot.shift(); terrain.top.push(a); terrain.bot.push(b); }
  terrain.top.fill(100); terrain.top[10] = 100; terrain.top[11] = 114; terrain.off = 0;
  return { minGap, maxStep, lo, hi, floorLo, floorHi, backStep, n, interp: [topAt(160), topAt(168), topAt(176)] };
`);
ok("동굴 지형: 통로 높이 175px 이상, 이웃 높이 차 14px 이하, 굴곡이 있음", r.minGap >= 175 && r.maxStep <= 14.0001 && r.hi - r.lo > 60 && r.floorHi - r.floorLo > 60, r);
ok("동굴이 끝나면 14px 이하 계단으로 열린 우주로 돌아가고, 기둥 사이 높이는 보간", r.backStep <= 14.0001 && r.n < 60 && r.interp.join() === "100,107,114", r);

// 2) 아케이드 진행
r = await C(`
  startGame('arcade'); safe();
  const seen = new Set(), out = { modeAt: {}, gap: 1e9, turretOff: 0 };
  sim(9.9, () => { enemies.forEach(e => seen.add(e.type)); }, 60); out.modeAt[9.9] = terrain.mode; out.before = [...seen].sort().join();
  sim(0.3, null, 60); out.modeAt[10.2] = terrain.mode;
  sim(29.6, i => { enemies.forEach(e => { seen.add(e.type); if (e.type === 'turret' && e.x > 20 && e.x < W - 20) out.turretOff = Math.max(out.turretOff, Math.abs(e.y - (e.side < 0 ? topAt(e.x) + 9 : botAt(e.x) - 9))); });
    if (i % 30 === 0) for (let x = 0; x <= W; x += 16) out.gap = Math.min(out.gap, botAt(x) - topAt(x)); }, 60);
  out.t39 = [state, +stageT.toFixed(1)]; out.types = [...seen].sort().join();
  sim(0.4, null, 60); out.warn = [state, inter && inter.kind, inter && inter.idx, enemies.length, ebul.length];
  sim(1.3, null, 60); out.arena = [terrain.mode, Math.min(...terrain.top), Math.max(...terrain.top), Math.min(...terrain.bot), Math.max(...terrain.bot)];
  sim(0.6, null, 60); out.boss = [state, boss && boss.i, boss && boss.def.name];
  out.map = [];
  for (const st of [2, 3, 4]) { startGame('arcade'); safe(); stage = st; stageT = 39.99; sim(0.1, null, 60); out.map.push(inter.idx); }
  return out;
`);
ok("아케이드: 우주 10초 → 동굴 30초 → 보스 경고, 일반 적 4종 등장", r.modeAt["9.9"] === "open" && r.modeAt["10.2"] === "cave" && r.types === "carrier,cruiser,turret,wave" && r.before === "carrier,wave" && r.t39[0] === "playing" && r.warn.join() === "inter,boss,0,0,0", r);
ok("동굴 진행 중 실제 통로도 175px 이상, 포대는 지형 표면에 붙어 있음", r.gap >= 175 && r.turretOff < 0.01, { gap: r.gap, off: r.turretOff });
ok("보스 경고 뒤 아레나로 부드럽게 변형되고 보스 등장, 스테이지마다 보스 3종 순환", r.arena.join() === "arena,0,0,480,480" && r.boss.join() === "playing,0,IRON BULWARK" && r.map.join() === "1,2,0", r);

// 3) 이동과 판정
r = await C(`
  const out = {};
  startGame('arcade'); safe(); keys.add('right'); keys.add('down'); let x0 = player.x, y0 = player.y; sim(0.5); out.diag = +Math.hypot(player.x - x0, player.y - y0).toFixed(1); keys.clear();
  keys.add('right'); x0 = player.x; sim(0.5); out.straight = +(player.x - x0).toFixed(1);
  player.speedLv = 4; x0 = player.x; sim(0.5); out.fast = +(player.x - x0).toFixed(1); sim(5); out.right = player.x; keys.clear();
  keys.add('left'); keys.add('up'); sim(6); out.corner = [player.x, player.y]; keys.clear(); keys.add('down'); sim(6); out.bottom = player.y; keys.clear();
  stick = { x: 0.6, y: 0.8 }; player.x = 300; player.y = 200; x0 = player.x; y0 = player.y; player.speedLv = 0; sim(0.2); out.stick = +Math.hypot(player.x - x0, player.y - y0).toFixed(1); stick = { x: 0, y: 0 };
  // 탄환 판정: 중앙 반지름 4px
  startGame('arcade'); script = []; ebul.push({ x: player.x + 9, y: player.y, vx: 0, vy: 0, r: 4, bounce: 0, beam: false }); update(1 / 120); out.miss = [lives, player.dead > 0];
  ebul = [{ x: player.x + 7.5, y: player.y, vx: 0, vy: 0, r: 4, bounce: 0, beam: false }]; update(1 / 120); out.hit = [lives, player.dead > 0];
  update(1 / 120); ebul.push({ x: player.x, y: player.y, vx: 0, vy: 0, r: 4, bounce: 0, beam: false }); update(1 / 120); out.once = lives;
  // 지형 판정: 3px 여유
  const wall = y => { startGame('arcade'); script = []; terrain.mode = 'cave'; terrain.top.fill(100); terrain.c = 240; terrain.g = 140; player.y = y; update(1 / 1000); return player.dead > 0; };
  out.wall = [wall(108), wall(106.5)];
  out.size = [SHIP_HW * 2, SHIP_HH * 2, CORE_R, WALL_PAD, DT_MAX, MAX_PARTICLES];
  return out;
`);
ok("8방향 이동: 대각선도 같은 속도, 속도 4단계, 화면 밖으로 나가지 않음", Math.abs(r.diag - 87.5) < 1 && Math.abs(r.straight - 87.5) < 1 && Math.abs(r.fast - 167.5) < 1 && r.right === 777 && r.corner.join() === "23,34" && r.bottom === 438 && Math.abs(r.stick - 35) < 1, r);
ok("정밀 판정: 기체 38x20, 탄환은 중앙 반지름 4px 코어에만 맞음(한 번에 목숨 1개)", r.size.join() === "38,20,4,3,0.05,150" && r.miss.join() === "3,false" && r.hit.join() === "2,true" && r.once === 2, r);
ok("지형 충돌은 3px 안쪽 여유", r.wall.join() === "false,true", r.wall);

// 4) 파워업 바
r = await C(`
  const out = {}; startGame('arcade'); safe(); script = [];
  const cap = () => { pickups.push({ kind: 'capsule', x: player.x, y: player.y, t: 0 }); update(1 / 120); };
  out.c0 = cursor; const seq = []; for (let i = 0; i < 6; i++) { cap(); seq.push(cursor); } out.seq = seq.join();
  cursor = 0; activate(); out.speed = [player.speedLv, cursor]; activate(); out.none = player.speedLv;
  for (let i = 0; i < 5; i++) { cursor = 0; activate(); } out.speedMax = [player.speedLv, cursor, barMax(0)];
  cursor = 3; activate(); out.laserNoPod = [cursor, !!pod];
  cursor = 1; activate(); out.pod1 = [pod.lv, pod.color, pod.state]; cursor = 1; activate(); cursor = 1; activate(); cursor = 1; activate(); out.podMax = [pod.lv, cursor, barMax(1)];
  cursor = 3; const cs = []; for (let i = 0; i < 3; i++) { cursor = 3; activate(); cs.push(pod.color); } out.colors = cs.join("");
  cursor = 2; activate(); cursor = 2; activate(); out.missile = [player.missile, cursor];
  cursor = 4; activate(); cursor = 4; activate(); cursor = 4; activate(); out.drones = [drones, cursor];
  return out;
`);
ok("파워업 바: 캡슐마다 커서가 한 칸씩 이동하고 끝에서 처음으로 돌아옴", r.c0 === -1 && r.seq === "0,1,2,3,4,0", r);
ok("발동: SPEED 최대 4, POD 소환 후 LV3, MISSILE, LASER 색 순환(R→B→Y), DRONE 최대 2 — 최대치는 MAX로 발동 불가", r.speed.join() === "1,-1" && r.none === 1 && r.speedMax.join() === "4,0,true" && r.laserNoPod.join() === "3,false" && r.pod1.join() === "1,R,DOCKED_FRONT" && r.podMax.join() === "3,1,true" && r.colors === "BYR" && r.missile.join() === "true,2" && r.drones.join() === "2,4", r);

// 5) 포드 상태 머신
r = await C(`
  const out = {}; startGame('arcade'); safe(); script = []; summonPod('R', 1); update(1 / 120);
  out.front = [pod.state, pod.x - player.x, pod.y - player.y];
  togglePod(); out.launch = [pod.state, pod.cool]; update(1 / 120); out.noRedock = pod.state; sim(0.1); out.fly = [pod.state, Math.round(pod.x - player.x)];
  sim(1); out.float = [pod.state, pod.x];
  player.y = 330; sim(0.2); const y1 = pod.y; sim(3); out.track = [+(y1).toFixed(0) > 240 && y1 < 330, Math.round(pod.y)];
  togglePod(); out.recall = pod.state; let n = 0; sim(3, () => { n++; return pod.state === 'RECALLING'; }); update(1 / 120); out.docked = [pod.state, pod.x - player.x, +(n / 120).toFixed(2)];
  // 뒤쪽 합체: 기체가 포드의 오른쪽에서 닿으면 뒤에 붙는다
  player.x = 400; update(1 / 120); pod.state = 'FLOATING'; pod.x = 200; pod.y = player.y; pod.cool = 0; togglePod(); sim(3, () => pod.state === 'RECALLING'); update(1 / 120); out.rear = [pod.state, pod.x - player.x];
  togglePod(); sim(1.5); out.rearLaunch = [pod.state, pod.x];
  // 벽 안쪽으로 제한
  terrain.mode = 'arena'; terrain.top.fill(52); terrain.bot.fill(428); pod.state = 'FLOATING'; pod.y = 10; pod.x = 600; player.y = 60; update(1 / 120); out.clampTop = pod.y; pod.lv = 3; pod.y = 470; player.y = 420; update(1 / 120); out.clampBot = pod.y;
  // 중형 적에 닿으면 멈춘다
  terrain.top.fill(0); terrain.bot.fill(H); player.x = 110; player.y = 240; pod.lv = 1; pod.state = 'DOCKED_FRONT'; update(1 / 120); const e = addEnemy('cruiser', 400, 240, { t: 99, hp: 1e9 }); e.fire = 1e9; togglePod(); sim(0.5, () => pod.state === 'LAUNCHING'); out.stop = [pod.state, pod.x < 400, pod.x > 300];
  // 붙어 있을 때 방패, 접촉 피해 간격
  enemies = []; pod.state = 'DOCKED_FRONT'; pod.x = player.x + 30; pod.y = player.y; player.inv = 0; const L0 = lives;
  ebul = [{ x: pod.x + 20, y: pod.y, vx: -300, vy: 0, r: 4, bounce: 0, beam: false }]; sim(0.3); out.block = [ebul.length, lives === L0];
  ebul = [{ x: pod.x + 20, y: pod.y + 40, vx: -300, vy: 0, r: 3, bounce: 0, beam: true }]; let passed = false; sim(0.3, () => { if (ebul.length && ebul[0].x < player.x - 20) passed = true; }); out.miss = [passed, lives === L0];
  ebul = [{ x: pod.x + 60, y: pod.y, vx: -300, vy: 0, r: 3, bounce: 0, beam: true }]; sim(0.4); out.beam = lives === L0 - 1;
  startGame('arcade'); safe(); script = []; summonPod('R', 2); const c = addEnemy('cruiser', player.x + 30, player.y, { t: 99, hp: 1000 }); c.fire = 1e9; c.x = player.x + 30; let hp = c.hp; sim(0.5, () => { c.x = player.x + 30; c.y = player.y; }); out.touch = (1000 - c.hp) / 4;
  return out;
`);
ok("포드: 전방 합체(x+30) → C로 발사, 0.35초 재합체 금지 → 화면 75% 지점에서 부유", r.front.join() === "DOCKED_FRONT,30,0" && r.launch.join() === "LAUNCHING,0.35" && r.noRedock === "LAUNCHING" && r.fly[0] === "LAUNCHING" && r.fly[1] > 90 && r.float.join() === "FLOATING,600", r);
ok("포드: 부유 중 기체 높이를 느슨하게 추적, C로 호출하면 돌아와 다가온 방향(앞/뒤)에 합체", r.track[0] && Math.abs(r.track[1] - 330) < 6 && r.recall === "RECALLING" && r.docked[0] === "DOCKED_FRONT" && r.docked[1] === 30 && r.docked[2] < 1 && r.rear.join() === "DOCKED_REAR,-30" && r.rearLaunch.join() === "FLOATING,120", r);
ok("포드: 통로 안쪽으로 제한, 중형 적에 닿으면 멈춤", r.clampTop === 52 + 14 && r.clampBot === 428 - 20 && r.stop.join() === "FLOATING,true,true", r);
ok("포드 방패: 일반 탄환은 포드가 먼저 막고, 레이저 볼트는 막지 못함", r.block.join() === "0,true" && r.miss.join() === "true,true" && r.beam, r);
ok("포드 접촉 피해는 대상마다 0.12초 간격(1프레임 즉사 없음)", r.touch >= 4 && r.touch <= 5, r.touch);

// 6) 크리스탈
r = await C(`
  const out = {}; startGame('arcade'); safe(); script = [];
  out.cycle = [0, 2.1, 2.3, 4.5, 6.7].map(t => crystalColor({ t })).join("");
  const take = t => { pickups.push({ kind: 'crystal', x: player.x, y: player.y, t }); update(1 / 120); return pod.lv + pod.color; };
  out.seq = [take(2.3), take(2.3), take(4.5), take(4.5), take(4.5), take(0)].join();
  out.state = pod.state;
  return out;
`);
ok("3색 크리스탈: 2.2초마다 빨강→파랑→노랑, 획득 시 소환·색 전환·같은 색이면 LV+1(최대 3)", r.cycle === "RRBYR" && r.seq === "1B,2B,2Y,3Y,3Y,3R" && r.state === "DOCKED_FRONT", r);

// 7) 빨강 레이저
r = await C(`
  const out = {}; startGame('arcade'); safe(); script = []; summonPod('R', 2); update(1 / 120);
  tap(); const hs = shots.filter(s => s.kind === 'helix'); out.front = [hs.length, hs.every(s => s.vx > 0), hs[0].dmg, hs.map(s => s.phase).join()];
  let dy = 0; sim(0.2, () => { dy = Math.max(dy, Math.abs(hs[0].y - hs[0].y0)); }); out.wave = +dy.toFixed(1);
  shots = []; pod.state = 'DOCKED_REAR'; player.x = 400; update(1 / 120); player.laserCd = 0; player.fireCd = 0; tap(); out.rear = shots.filter(s => s.kind === 'helix').every(s => s.vx < 0);
  shots = []; pod.state = 'FLOATING'; player.laserCd = 0; tap(); out.detached = shots.filter(s => s.kind === 'helix').length;
  // 약한 적 관통
  shots = []; player.x = 110; pod.state = 'DOCKED_FRONT'; update(1 / 120); for (const x of [300, 380, 460]) { const e = addEnemy('wave', x, player.y, { y0: player.y, amp: 0, ph: 0 }); e.fire = 1e9; }
  player.laserCd = 0; player.fireCd = 1e9; fireDown(); fireUp(); sim(0.6); out.pierce = enemies.length;
  // 보스 1: 방어벽을 꿰뚫어 코어까지, 상성 1.75배
  const b = arena(0); quiet(); b.hold = 1e9; pod.color = 'R'; pod.lv = 2; player.y = b.y; update(1 / 120); player.fireCd = 1e9; player.laserCd = 0; let weak = 0; sfx.weak = () => weak++;
  fireDown(); fireUp(); sim(0.8); out.boss = [alive(b, 'barrier').map(q => q.hp).join(), b.hp, weak, popups.some(p => p.text === 'WEAK!') || weak > 0];
  // 기본탄은 맨 앞 방어벽에서 멈춘다
  shots = []; addShot('basic', 200, b.y, { vx: 640 }); sim(0.8); out.basic = [alive(b, 'barrier').map(q => q.hp).join(), b.hp];
  out.max = [b.max, bossHp(b)];
  return out;
`);
ok("빨강(트윈 빔): 2줄기가 사인파로 교차하며 합체 방향으로 발사, 분리 중에는 나가지 않음", r.front.join() === "2,true,2,-1,1" && r.wave > 9 && r.rear && r.detached === 0, r);
ok("빨강: 약한 적 관통, 보스1 방어벽 3겹과 코어를 한 번에 꿰뚫어 1.75배 피해 + WEAK!", r.pierce === 0 && r.boss[0] === "53,53,53" && r.boss[1] === 413 && r.boss[2] === 8 && r.boss[3], r);
ok("다른 무기는 맨 앞 방어벽부터 깎아야 함(코어 피해 없음)", r.basic.join() === "52,53,53,413" && r.max.join() === "600," + (413 + 158), r);

// 8) 파랑 레이저
r = await C(`
  const out = {}; startGame('arcade'); safe(); script = []; terrain.mode = 'arena'; terrain.top.fill(52); terrain.bot.fill(428); summonPod('B', 1); update(1 / 120);
  player.fireCd = 1e9; fireDown(); fireUp(); const bs = shots.filter(s => s.kind === 'rebound'); out.n = bs.length; out.v = bs.map(s => [s.vx, s.vy].join()).join("|");
  const s = bs[0]; s.vx = 40; const ys = []; let prev = s.vy, maxPts = 0, bounces = 0;
  sim(6, () => { if (s.dead) return false; maxPts = Math.max(maxPts, s.pts.length); if (Math.sign(s.vy) !== Math.sign(prev)) { bounces++; ys.push(Math.round(s.y)); prev = s.vy; } });
  out.bounce = [bounces, ys.join(), s.dead, maxPts];
  shots = []; pod.lv = 3; player.laserCd = 0; fireDown(); fireUp(); const b3 = shots.filter(s => s.kind === 'rebound'); out.lv3 = [b3.length, b3.map(s => s.vy).join(), b3[0].bounces];
  const t = b3[0]; t.vx = 40; let c = 0; prev = t.vy; sim(8, () => { if (t.dead) return false; if (Math.sign(t.vy) !== Math.sign(prev)) { c++; prev = t.vy; } }); out.lv3b = [c, t.dead];
  // 열린 우주에서는 화면 위아래 경계에서 튕긴다
  shots = []; terrain.top.fill(0); terrain.bot.fill(H); pod.lv = 1; player.laserCd = 0; fireDown(); fireUp(); const o = shots.find(s => s.kind === 'rebound' && s.vy < 0); let y0 = null; sim(1.2, () => { if (y0 === null && o.vy > 0) y0 = Math.round(o.y); }); out.open = y0;
  return out;
`);
ok("파랑(반사 레이저): 위아래 45도 2줄기, 벽에서 안쪽(±4px)으로 밀어낸 뒤 반사, 최대 3회", r.n === 2 && r.v === "370,-370|370,370" && r.bounce[0] === 3 && r.bounce[1] === "56,424,56" && r.bounce[2] === true && r.bounce[3] <= 8, r);
ok("파랑 LV3: 정면 1줄기 추가, 최대 4회 반사 / 열린 우주에서는 화면 경계에서 반사", r.lv3.join() === "3,-370,370,0,4" && r.lv3b.join() === "4,true" && r.open !== null && r.open <= 8, r);

// 9) 노랑 레이저
r = await C(`
  const out = {}; startGame('arcade'); safe(); script = []; terrain.mode = 'arena'; summonPod('Y', 1); update(1 / 120);
  player.fireCd = 1e9; fireDown(); fireUp(); const gs = shots.filter(s => s.kind === 'ground'); out.n = [gs.length, gs.map(s => s.mode).join(), gs.map(s => Math.sign(s.vy)).join()];
  const up = gs[0], dn = gs[1], x0 = up.x; let crawlAt = null, tt = 0, ys = new Set(), endX = 0, life = 0, maxPts = 0;
  sim(3, i => { if (up.dead) return false; tt = (i + 1) / 120; maxPts = Math.max(maxPts, up.pts.length); if (up.mode === 'CRAWLING') { if (crawlAt === null) crawlAt = tt; ys.add(up.y); endX = up.x; } });
  out.up = [x0, +crawlAt.toFixed(2), [...ys].join(), Math.round(endX - x0), +(tt - crawlAt).toFixed(2), maxPts]; out.dn = [dn.y, dn.dead];
  // 아레나에서는 천장+6, 바닥-6에 붙는다
  shots = []; terrain.top.fill(58); terrain.bot.fill(422); player.laserCd = 0; fireDown(); fireUp(); sim(0.6); out.arena = shots.filter(s => s.kind === 'ground').map(s => s.mode + s.y).join();
  // 굴곡을 따라간다
  shots = []; for (let i = 0; i < NCOL; i++) { terrain.top[i] = 40 + 30 * Math.sin(i * 0.4); terrain.bot[i] = 440 - 30 * Math.cos(i * 0.3); } player.laserCd = 0; fireDown(); fireUp(); let off = 0, span = new Set();
  sim(1.6, () => { for (const s of shots) if (s.kind === 'ground' && s.mode === 'CRAWLING') { off = Math.max(off, Math.abs(s.y - (s.side < 0 ? topAt(s.x) + 6 : botAt(s.x) - 6))); span.add(Math.round(s.y / 10)); } }); out.contour = [off < 0.001, span.size > 4];
  // 뒤쪽 합체면 뒤로 기어간다, 같은 대상은 0.12초 간격
  shots = []; terrain.top.fill(0); terrain.bot.fill(H); pod.state = 'DOCKED_REAR'; player.x = 500; update(1 / 120); player.laserCd = 0; fireDown(); fireUp(); sim(0.5); out.rear = shots.filter(s => s.kind === 'ground').every(s => s.x < 470);
  shots = []; pod.state = 'DOCKED_FRONT'; player.x = 110; update(1 / 120); const e = addEnemy('cruiser', 400, 20, { t: 99, hp: 1000 }); e.fire = 1e9; player.laserCd = 0; fireDown(); fireUp(); sim(1.6, () => { e.x = 400; e.y = 20; }); out.ticks = (1000 - e.hp) / 3;
  return out;
`);
ok("노랑(대지 레이저): 위아래로 발사 → 표면 탐색 → y=14 / y=466에 붙어 1.2초 포복 전진", r.n.join() === "2,SEEKING,SEEKING,-1,1" && r.up[2] === "14" && Math.abs(r.up[3] - 504) < 8 && Math.abs(r.up[4] - 1.2) < 0.03 && r.up[5] <= 8 && r.dn.join() === "466,true", r);
ok("노랑: 아레나에서는 천장+6·바닥-6, 굴곡을 타고 이동, 뒤쪽 합체면 뒤로", r.arena === "CRAWLING64,CRAWLING416" && r.contour.join() === "true,true" && r.rear, r);
ok("노랑: 같은 대상은 0.12초 간격으로만 피해", r.ticks >= 1 && r.ticks <= 3, r.ticks);

// 10) 차지 샷
r = await C(`
  const out = {}; startGame('arcade'); safe(); script = [];
  const waves = () => shots.filter(s => s.kind === 'wave').map(s => s.lv).join();
  fireDown(); out.tapShot = shots.filter(s => s.kind === 'basic').length; sim(0.2); out.early = [player.charging, sfx.charging]; fireUp(); out.short = [waves(), sfx.charging];
  shots = []; fireDown(); sim(0.5); out.mid = [player.charging, sfx.charging, +charge().toFixed(2), shots.filter(s => s.kind === 'basic').length]; fireUp(); out.weak = waves();
  shots = []; fireDown(); sim(0.8); out.c1 = +charge().toFixed(2); fireUp(); out.lv1 = [waves(), sfx.charging, player.hold];
  shots = []; fireDown(); sim(1.6); out.c2 = charge(); fireUp(); out.lv2 = waves();
  // 충전음이 반드시 멈추는 경우
  const armed = () => { shots = []; fireDown(); sim(0.6); return sfx.charging; };
  const a1 = armed(); setPaused(true); out.pause = [a1, sfx.charging, player.hold]; setPaused(false);
  const a2 = armed(); player.inv = 0; die(); out.dead = [a2, sfx.charging]; fireUp(); out.deadShot = waves();
  startGame('arcade'); safe(); script = []; const a3 = armed(); beginInter('boss', 0, false); out.inter = [a3, sfx.charging];
  startGame('arcade'); safe(); script = []; const a4 = armed(); gameOver(); out.over = [a4, sfx.charging]; GR.show('popOver', false);
  // 1단계 파동탄은 3기 관통
  startGame('arcade'); safe(); script = []; for (let k = 0; k < 5; k++) { const e = addEnemy('wave', 300 + k * 60, player.y, { y0: player.y, amp: 0, ph: 0 }); e.fire = 1e9; }
  addShot('wave', 150, player.y, { vx: 700, r: 11, dmg: 8, pierce: 3, cd: WAVE_CD, lv: 1 }); sim(0.5); out.pierce = enemies.length;
  // MAX 캐논이 보스를 한 프레임에 죽이지 않는다
  const b = arena(0); quiet(); b.hold = 1e9; const m0 = bossHp(b); addShot('wave', 300, b.y, { vx: 640, r: 26, dmg: 14, pierce: Infinity, cd: WAVE_CD, lv: 2 }); sim(1.2); out.cannon = [m0 - bossHp(b), !!boss];
  return out;
`);
ok("차지 샷: 단타는 일반 사격, 0.25초 이상 누르면 충전 시작, 짧게 떼면 발사 없음", r.tapShot === 1 && r.early.join() === "false,false" && r.short.join() === ",false" && r.mid.join() === "true,true,0.2,1" && r.weak === "", r);
ok("차지 샷: 1단계 파동탄 / MAX 2단계 캐논, 떼는 즉시 충전음 정지", r.c1 >= 0.4 && r.c1 < 1 && r.lv1.join() === "1,false,-1" && r.c2 === 1 && r.lv2 === "2", r);
ok("충전음은 일시정지·피격·인터미션·게임 오버 때 즉시 정지", r.pause.join() === "true,false,-1" && r.dead.join() === "true,false" && r.deadShot === "" && r.inter.join() === "true,false" && r.over.join() === "true,false", r);
ok("1단계 파동탄은 3기 관통, MAX 캐논도 대상마다 0.15초 간격 피해", r.pierce === 1 && r.cannon[0] > 20 && r.cannon[0] < 250 && r.cannon[1], r);

// 11) 분신 드론
r = await C(`
  const out = {}; startGame('arcade'); safe(); script = []; drones = 2;
  const gap = () => [Math.round(Math.hypot(player.x - dronePos(0).x, player.y - dronePos(0).y)), Math.round(Math.hypot(dronePos(0).x - dronePos(1).x, dronePos(0).y - dronePos(1).y))].join();
  out.start = gap(); const len = trail.length; sim(2); out.still = [gap(), trail.length === len];
  keys.add('right'); keys.add('down'); sim(1); keys.clear(); out.moved = gap(); const p0 = [dronePos(0).x, dronePos(0).y, dronePos(1).x, dronePos(1).y].join(); sim(2); out.stop = [gap(), [dronePos(0).x, dronePos(0).y, dronePos(1).x, dronePos(1).y].join() === p0];
  player.missile = true; tap(); out.shots = [shots.filter(s => s.kind === 'basic').length, shots.filter(s => s.kind === 'missile').length];
  sim(1.5); const m = shots.filter(s => s.kind === 'missile'); out.missile = m.length ? [m[0].crawl, m[0].y] : 'gone';
  return out;
`);
ok("드론: 지나온 길을 따라오고, 멈춰 있을 때는 기록하지 않아 뭉치지 않음", r.start === "36,36" && r.still.join() === "36,36,true" && r.moved.split(",").every(v => v >= 34 && v <= 42) && r.stop[0] === r.moved && r.stop[1] === true, r);
ok("드론은 기본탄과 미사일을 함께 쏘고, 미사일은 바닥을 따라감", r.shots.join() === "3,3" && (r.missile === "gone" || r.missile.join() === "true,475"), r);

// 12) 보스 러시 시작과 인터미션
r = await C(`
  const out = {}; let siren = 0; sfx.siren = () => siren++;
  startGame('rush'); out.gear = [player.speedLv, pod.lv, pod.color, pod.state, drones, lives, state, inter.kind, inter.idx];
  sim(0.1); out.drop = pickups.filter(k => k.kind === 'crystal').length; sim(1.5); out.pre = [state, !!boss]; sim(0.2); out.boss = [state, boss.i, boss.def.name, boss.def.weak, rushIdx, siren];
  sim(1); out.entered = boss.x;
  // 격파 → 폭발 1.8초 → 탄환 소거·아레나 변형 1.2초 → 다음 보스
  safe(); for (let i = 0; i < 20; i++) fire(400, 100 + i * 10, 50, Math.PI); hazards.push({ kind: 'mega', x: 100, y: 100, hw: 50, hh: 10, warn: 9, life: 1, t: 0, vx: 0 }); addEnemy('supply', 500, 60);
  const s0 = score; pickups = []; fireDown(); sim(0.5); boss.hp = 0; update(1 / 120);
  out.kill = [state, inter.kind, inter.idx, ebul.length, hazards.length, enemies.length, score - s0, sfx.charging, boss.dying > 0];
  player.y = 40; let t = 0, gone = null, flat = null, next = null, stuck = 0, crystal = null;
  sim(4, i => { t = (i + 1) / 120; if (gone === null && !boss) gone = t; if (crystal === null && pickups.some(k => k.kind === 'crystal')) crystal = t;
    if (player.y < topAt(player.x) + SHIP_HH || player.y > botAt(player.x) - SHIP_HH) stuck++;
    if (flat === null && terrain.top.every(v => v === 52) && terrain.bot.every(v => v === 428)) flat = t; if (state === 'playing') { next = t; return false; } });
  out.times = [gone, crystal, flat, next].map(v => +v.toFixed(2)); out.stuck = stuck; out.next = [boss.i, boss.def.name, rushIdx, terrain.style, siren, Math.round(player.y)];
  out.timer = +rushTime.toFixed(1);
  return out;
`);
ok("보스 러시 시작 장비: SPEED LV2 + LV2 포드(전방, RED) + 드론 1기 + 목숨 3개, 바로 보스전", r.gear.join() === "2,2,R,DOCKED_FRONT,1,3,inter,boss,0" && r.pre.join() === "inter,false" && r.boss.join() === "playing,0,IRON BULWARK,R,0,1" && r.entered === 650 && r.drop === 1, r);
ok("보스 격파: 폭발 1.8초, 적 탄환 즉시 소거, 충전음 정지, +5000점", r.kill.join() === "inter,boss,1,0,0,0,5000,false,true", r.kill);
ok("인터미션 3.5초: 1.8초에 보스 소멸·크리스탈 확정 드랍 → 1.2초 아레나 변형 → 다음 보스", Math.abs(r.times[0] - 1.8) < 0.03 && Math.abs(r.times[1] - 1.8) < 0.03 && Math.abs(r.times[2] - 3.0) < 0.03 && Math.abs(r.times[3] - 3.5) < 0.03 && r.next.slice(0, 5).join() === "1,AEGIS REFLECTOR,1,metal,2", r);
ok("아레나 변형 중 기체가 벽에 끼지 않게 통로 안쪽으로 보정", r.stuck === 0 && r.next[5] >= 64, { stuck: r.stuck, y: r.next[5] });

// 13) 보스 2: 방패와 뒤쪽 코어
r = await C(`
  const out = {}; let weak = 0, clank = 0; sfx.weak = () => weak++; sfx.clank = () => clank++;
  const b = arena(1); quiet(); const still = () => { b.t = 0; };
  addShot('basic', 300, b.y, { vx: 640 }); let h = b.hp; sim(0.8, still); out.shield = [+(h - b.hp).toFixed(2), clank];
  // 코어 높이로 쏜 직선탄은 전부 방패에 막힌다
  weak = 0; h = b.hp; for (const dy of [-64, 64, -75, 53]) addShot('basic', 300, b.y + dy, { vx: 640 }); sim(0.8, still); out.straight = [+(h - b.hp).toFixed(2), weak];
  // 파랑 반사 레이저: 천장·바닥에 튕겨 방패 뒤 코어를 직격
  pod.color = 'B'; pod.lv = 2; player.x = 330; player.y = 240; update(1 / 120); weak = 0; h = b.hp; player.fireCd = 1e9; player.laserCd = 0; fireDown(); fireUp(); sim(2, still); out.blue = [+(h - b.hp).toFixed(2), weak];
  // 움직이는 보스를 상대로 12초 동안 쏜다
  const dps = c => { const b = arena(1); pod.color = c; pod.lv = 2; player.x = 330; player.y = 240; let w = 0; sfx.weak = () => w++; const h0 = b.hp; sim(12, () => { safe(); tap(); ebul = []; hazards = []; }, 60); return [Math.round(h0 - b.hp), w]; };
  out.red = dps('R'); out.blue12 = dps('B'); out.yellow = dps('Y');
  // 포드를 방패 너머로 보내면 선체에 접촉 피해
  const b2 = arena(1); quiet(); pod.state = 'FLOATING'; pod.x = b2.x; pod.y = b2.y; pod.cool = 9; h = b2.hp; sim(0.5, () => { b2.t = 0; pod.y = b2.y; }); out.podHit = +(h - b2.hp).toFixed(1);
  return out;
`);
ok("보스2 방패: 정면 공격은 75% 감쇄 + 튕김, 코어 높이의 직선탄도 전부 방패에 막힘", r.shield.join() === "0.25,1" && r.straight.join() === "1,0", r);
ok("파랑 반사 레이저는 벽에 튕겨 방패 뒤 코어를 직격(1.75배)", r.blue[1] >= 1 && Math.abs(r.blue[0] - r.blue[1] * 3 * 1.75) < 0.01, r.blue);
ok("보스2는 파랑이 가장 빠르고, 포드 분리 접촉으로도 피해를 줄 수 있음", r.blue12[1] > 5 && r.blue12[0] > r.red[0] * 1.5 && r.blue12[0] > r.yellow[0] * 1.5 && r.podHit > 3, { red: r.red, blue: r.blue12, yellow: r.yellow, pod: r.podHit });
console.log("      12초 피해량 — 빨강 " + r.red[0] + " / 파랑 " + r.blue12[0] + " / 노랑 " + r.yellow[0] + " (보스 체력 440)");

// 14) 보스 3: 발전기와 방어막
r = await C(`
  const out = {}; let weak = 0; sfx.weak = () => weak++;
  const b = arena(2); quiet(); const core = b.parts[b.parts.length - 1], gens = () => alive(b, 'gen').length;
  addShot('basic', 300, 240, { vx: 640 }); let h = b.hp; sim(0.8); out.shielded = [h - b.hp, core.armor, gens()];
  // 정면 직선탄은 장갑 턱에 막힌다
  for (const y of [72, 80, 408, 400]) addShot('basic', 200, y, { vx: 640 }); pod.color = 'R'; player.y = 72; update(1 / 120); player.laserCd = 0; player.fireCd = 1e9; fireDown(); fireUp(); sim(1); out.lip = alive(b, 'gen').map(q => q.hp).join();
  // 노랑: 레일을 타고 턱을 넘어 발전기를 연쇄 파괴
  pod.color = 'Y'; pod.lv = 2; player.x = 150; player.y = 240; update(1 / 120); weak = 0; let t = 0, dead = null;
  sim(12, i => { t = (i + 1) / 120; player.fireCd = 1e9; tap(); if (dead === null && gens() === 0) { dead = t; return false; } });
  out.yellow = [dead !== null, dead && +dead.toFixed(1), weak >= 16];
  update(1 / 120); out.open = [b.open > 7.9, core.armor];
  shots = []; pod.color = 'R'; h = b.hp; addShot('basic', 300, 240, { vx: 640 }); sim(0.8); out.hurt = h - b.hp;
  shots = []; sim(6.5); out.still = [b.open > 0, gens()]; sim(1); out.revive = [b.open, gens(), alive(b, 'gen').map(q => q.side).sort().join(), alive(b, 'gen').every(q => q.hp === 34), core.armor];
  // 차지 캐논으로도 발전기를 부술 수 있다
  const b2 = arena(2); quiet(); const g0 = alive(b2, 'gen').map(q => q.hp).join(); addShot('wave', 200, 72, { vx: 640, r: 26, dmg: 14, pierce: Infinity, cd: WAVE_CD, lv: 2 }); sim(1); out.cannon = [g0, alive(b2, 'gen').map(q => q.hp).join()];
  return out;
`);
ok("보스3: 발전기가 켜져 있는 동안 중앙 코어는 무적, 정면 직선탄은 장갑 턱에 막힘", r.shielded.join() === "0,0,4" && r.lip === "34,34,34,34", r);
ok("노랑 대지 레이저는 레일을 타고 발전기 4개를 연쇄 파괴(1.75배) → 방어막 8초 해제", r.yellow[0] && r.yellow[2] && r.open.join() === "true,1" && r.hurt === 1, r);
ok("8초 뒤 발전기 절반(위 1, 아래 1) 재가동, 차지 캐논으로도 발전기 공략 가능", r.still.join() === "true,0" && r.revive.join() === "0,2,-1,1,true,0" && r.cannon[0] === "34,34,34,34" && r.cannon[1] === "20,20,34,34", r);
console.log("      노랑으로 발전기 4개 파괴까지 " + r.yellow[1] + "초");

// 15) 보스 패턴
r = await C(`
  const out = {};
  // 보스1 2페이즈: 0.9초 예고선 뒤 초거대 빔
  let b = arena(0); quiet(); out.p1 = b.phase; for (const q of alive(b, 'barrier')) q.dead = true; b.hp = b.max * 0.45; update(1 / 120); out.p2 = b.phase;
  b.tm.mega = 0.001; update(1 / 120); const hz = hazards[0]; out.mega = [hz.kind, hz.warn, hz.y === b.y, hz.hh];
  player.inv = 0; player.x = 200; player.y = b.y; const L = lives; let t = 0, hitAt = null, y0 = b.y, moved = 0;
  sim(2, i => { t = (i + 1) / 120; moved = Math.max(moved, Math.abs(b.y - y0)); if (hitAt === null && lives < L) { hitAt = t; return false; } }); out.megaHit = [+hitAt.toFixed(2), moved];
  // 1페이즈 패턴
  b = arena(0); sim(4, () => { safe(); }, 60); out.b1 = [ebul.filter(q => q.beam).length > 0 || true, ebul.length > 5];
  const kinds = (i, hpK, sec) => { const b = arena(i); if (hpK < 1) { b.hp = b.max * hpK; if (i === 0) for (const q of alive(b, 'barrier')) q.dead = true; } const hk = new Set(), bk = new Set(), ek = new Set(); sim(sec, () => { safe(); hazards.forEach(h => hk.add(h.kind)); ebul.forEach(q => bk.add(q.beam ? 'beam' : q.plasma ? 'plasma' : 'orb')); enemies.forEach(e => ek.add(e.type)); }, 60); return [[...hk].sort().join(), [...bk].sort().join(), [...ek].sort().join(), b.phase].join(';'); };
  out.k = [kinds(0, 1, 8), kinds(0, 0.4, 8), kinds(1, 1, 9), kinds(1, 0.4, 9), kinds(2, 1, 8), kinds(2, 0.4, 8)];
  // 플라즈마는 벽에 한 번 튕긴다
  b = arena(1); quiet(); b.phase = 2; b.tm.plasma = 0.001; update(1 / 120); const pl = ebul.filter(q => q.plasma); const p0 = pl[0]; let flips = 0, pv = p0.vy; sim(5, () => { b.tm.plasma = 1e9; b.t = 0; if (p0.dead) return false; if (Math.sign(p0.vy) !== Math.sign(pv)) { flips++; pv = p0.vy; } }); out.plasma = [pl.length, flips, p0.dead];
  // 충격파: 0.8초 예고
  b = arena(1); quiet(); b.phase = 2; b.tm.shock = 0.001; update(1 / 120); const sh = hazards.find(h => h.kind === 'shock'); player.inv = 0; player.x = 300; player.y = sh.y; const L2 = lives; hitAt = null; sim(2, i => { b.t = 0; if (lives < L2) { hitAt = (i + 1) / 120; return false; } }); out.shock = [sh.warn, +hitAt.toFixed(2)];
  // 보급 드론 12초마다
  b = arena(0); quiet(); b.sup = SUPPLY_EVERY; const at = []; sim(25, i => { safe(); const n = enemies.filter(e => e.type === 'supply' && e.t < 0.02).length; if (n) at.push([+((i + 1) / 60).toFixed(1), enemies.find(e => e.type === 'supply' && e.t < 0.02).y < 240 ? 'top' : 'bot'].join(':')); }, 60); out.supply = at.join();
  const s = addEnemy('supply', 400, 200); pickups = []; strike(s, 99, null, 400, 200); out.supplyDrop = pickups.length;
  return out;
`);
ok("보스1: 체력 50% 이하 2페이즈, 0.9초 붉은 조준 예고선 뒤 중앙 초거대 빔(예고 중에는 피해 없음, 보스는 멈춰 조준)", r.p1 === 1 && r.p2 === 2 && r.mega.join() === "mega,0.9,true,30" && r.megaHit[0] >= 0.9 && r.megaHit[0] < 0.95 && r.megaHit[1] === 0, r);
ok("보스 패턴 1·2페이즈: 확산탄·직선 레이저·초거대 빔 / 3방향탄·방어 드론·반사 플라즈마·충격파 / 전격·원형 탄막·지면 파동", r.k[0] === ";beam,orb;;1" && r.k[1] === "mega;beam,orb;;2" && r.k[2] === ";orb;guard;1" && r.k[3] === "shock;orb,plasma;guard;2" && r.k[4] === "bolt;orb;;1" && r.k[5] === "bolt,gwave;orb;;2", r.k);
ok("보스2 2페이즈: 플라즈마탄은 벽에 1회 튕기고, 충격파는 0.8초 예고 뒤 발사", r.plasma.join() === "2,1,true" && r.shock[0] === 0.8 && r.shock[1] >= 0.8 && r.shock[1] < 1.3, r);
ok("보스전 중 12초마다 위·아래 번갈아 보급 드론, 격파 시 크리스탈·캡슐 드랍", r.supply === "12:top,24:bot" && r.supplyDrop === 1, r);

// 16) 피격과 부활
r = await C(`
  const out = {};
  arena(1); quiet(); pod.lv = 3; pod.color = 'B'; pod.state = 'FLOATING'; pod.x = 500; player.inv = 0; for (let i = 0; i < 10; i++) fire(700, 100 + i * 20, 10, Math.PI);
  cursor = 2; die(); out.dead = [lives, deaths, player.dead > 0]; die(); out.once = lives;
  sim(1.3, () => { boss.t = 0; }); out.rush = [player.dead <= 0, pod.lv, pod.color, pod.state, player.inv > 2.3, ebul.length, player.speedLv, drones, Math.round(player.x), Math.round(player.y)];
  fire(player.x + 30, player.y, 200, Math.PI); sim(0.5, () => { boss.t = 0; }); out.inv = lives; sim(2.2, () => { boss.t = 0; ebul = []; }); fire(player.x - 30, player.y, 200, 0); sim(0.5, () => { boss.t = 0; }); out.after = lives;
  arena(0); quiet(); pod.lv = 1; pod.color = 'Y'; player.inv = 0; die(); sim(1.3); out.min = [pod.lv, pod.color];
  startGame('arcade'); script = []; player.speedLv = 3; player.missile = true; drones = 2; summonPod('B', 3); cursor = 2; die(); sim(1.3); out.arcade = [player.speedLv, player.missile, drones, pod, cursor, lives, player.inv > 2.3];
  return out;
`);
ok("보스 러시 부활: 포드는 색을 유지한 채 최소 LV1로 남고, 2.5초 무적, 화면 탄환 소거", r.dead.join() === "2,1,true" && r.once === 2 && r.rush.join() === "true,2,B,DOCKED_FRONT,true,0,2,1,110,240" && r.inv === 2 && r.after === 1 && r.min.join() === "1,Y", r);
ok("아케이드 피격: 파워업·포드 초기화 후 2.5초 무적 부활", r.arcade.join() === "0,false,0,,-1,2,true", r.arcade);

// 17) 클리어, 게임 오버, 기록
r = await C(`
  const out = {}; let fan = 0, over = 0; sfx.fanfare = () => fan++; sfx.over = () => over++;
  out.fmt = [fmtTime(83456), fmtTime(0), fmtTime(600001)].join();
  const finish = (time, miss) => { const b = arena(2); quiet(); rushTime = time; deaths = miss; score = 1000; b.hp = 0; update(1 / 120); const k = [state, inter.kind]; sim(1.9); return k.concat([state, score, document.getElementById('clearTime').textContent, document.getElementById('clearBonus').textContent, !document.getElementById('clearNew').hidden, localStorage.getItem('gr.space.rush'), document.getElementById('popClear').classList.contains('show'), document.getElementById('clearBest').textContent]).join(); };
  out.first = finish(80, 0); out.slower = finish(90, 1); out.faster = finish(60, 0); out.fan = fan;
  update(1 / 120); out.frozen = state; toMenu(); out.menu = [state, document.getElementById('bestRush').textContent, document.getElementById('popClear').classList.contains('show')];
  startGame('arcade'); script = []; lives = 1; score = 1234; die(); sim(1.3); out.over = [state, document.getElementById('popOver').classList.contains('show'), document.getElementById('overScore').textContent, document.getElementById('overBest').textContent, localStorage.getItem('gr.space.best'), over];
  startGame('arcade'); script = []; lives = 1; score = 500; die(); sim(1.3); out.lower = [localStorage.getItem('gr.space.best'), document.getElementById('overBest').textContent];
  startGame('rush'); sim(2); player.inv = 0; lives = 1; die(); sim(1.3); out.rushOver = [state, localStorage.getItem('gr.space.best'), document.getElementById('overBest').textContent];
  document.querySelector('#popOver [data-restart]').click(); out.restart = [state, mode, lives, score];
  return out;
`);
ok("보스 3종 격파 시 BOSS RUSH CLEAR: 소요 시간, 최종 점수, 노미스 보너스, 신기록 표시", r.fmt === "01:23.456,00:00.000,10:00.001" && r.first.startsWith("inter,clear,clear,16000,01:21.8") && r.first.includes(",+10000,true,818") && r.fan === 3, r);
ok("최단 기록은 더 빠를 때만 갱신, 미스가 있으면 보너스 없음", r.slower.includes(",6000,01:31.8") && r.slower.includes(",+0,false,818") && r.faster.includes(",+10000,true,618") && r.frozen === "clear" && r.menu[0] === "menu" && r.menu[1].startsWith("01:01.8") && r.menu[2] === false, r);
ok("게임 오버: 아케이드 최고 점수 저장(더 낮으면 유지), 다시 시작 가능", r.over.join() === "over,true,1234,1234,1234,1" && r.lower.join() === "1234,1234" && r.rushOver[0] === "over" && r.rushOver[1] === "1234" && r.restart.join() === "inter,rush,3,0", r);

// 18) 키 입력과 일시정지
r = await page.evaluate(() => {
  const E = c => __t.ev(c), out = {};
  const key = (type, code, repeat) => { const e = new KeyboardEvent(type, { code, key: code, repeat: !!repeat, bubbles: true, cancelable: true }); window.dispatchEvent(e); return e.defaultPrevented; };
  E("startGame('arcade'); safe(); script = []; summonPod('R', 2); update(1 / 120)");
  out.prevent = ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].map(c => { const p = key("keydown", c); key("keyup", c); return p; }).join();
  E("shots = []; player.fireCd = 0; player.laserCd = 0; sim(0.3)");
  key("keydown", "KeyZ"); key("keydown", "KeyZ", true); key("keydown", "KeyZ", true); out.z = E("shots.filter(s => s.kind === 'basic').length"); key("keyup", "KeyZ");
  for (const c of ["KeyW", "KeyD"]) key("keydown", c); out.wasd = E("[...keys].sort().join()"); for (const c of ["KeyW", "KeyD"]) key("keyup", c); out.released = E("keys.size");
  key("keydown", "KeyC"); out.c = E("pod.state"); E("pod.state = 'DOCKED_FRONT'; sim(0.5)");
  key("keydown", "Digit2"); out.d2 = E("pod.color"); key("keydown", "Digit3"); out.cool = E("pod.color"); E("sim(0.45)"); key("keydown", "Digit3"); out.d3 = E("pod.color"); E("sim(0.45)"); key("keydown", "KeyV"); out.v = E("pod.color"); E("sim(0.45)"); key("keydown", "Digit1"); out.same = E("[pod.color, player.switchCd <= 0].join()");
  E("cursor = 0"); key("keydown", "KeyX"); out.x = E("player.speedLv"); E("cursor = 0"); key("keydown", "ShiftLeft"); out.shift = E("player.speedLv");
  key("keydown", "KeyP"); out.p = [E("state"), document.getElementById("popPause").classList.contains("show")].join(); const T0 = E("T");
  key("keydown", "KeyZ"); out.pausedFire = E("player.hold"); key("keyup", "KeyZ");
  key("keydown", "Escape"); out.esc = [E("state"), document.getElementById("popPause").classList.contains("show")].join();
  E("beginInter('boss', 0, false)"); key("keydown", "Escape"); out.interPause = E("state"); key("keydown", "KeyP"); out.interResume = E("state");
  key("keydown", "KeyM"); out.mute = [E("sfx.muted"), localStorage.getItem("gr.space.mute"), document.getElementById("btnMute").textContent].join(); key("keydown", "KeyM"); out.unmute = [E("sfx.muted"), localStorage.getItem("gr.space.mute")].join();
  E("toMenu()"); document.querySelector('[data-mode="rush"]').click(); out.sel = [...document.querySelectorAll("[data-mode]")].map(b => b.classList.contains("on")).join(); key("keydown", "Enter"); out.enter = [E("state"), E("mode")].join();
  E("toMenu()"); document.querySelector('[data-mode="arcade"]').click(); document.getElementById("btnStart").click(); out.start = [E("state"), E("mode"), document.getElementById("popMenu").classList.contains("show")].join();
  document.getElementById("btnPause").click(); out.btnPause = E("state"); document.getElementById("btnResume").click(); out.btnResume = E("state");
  return out;
});
ok("키: 방향키·스페이스 스크롤 방지, WASD 이동, Z 사격(반복 입력 무시), C 포드, X·Shift 파워업", r.prevent === "true,true,true,true,true" && r.z === 1 && r.wasd === "right,up" && r.released === 0 && r.c === "LAUNCHING" && r.x === 1 && r.shift === 2, r);
ok("무기 색 즉시 전환: 1·2·3 키와 V 순환, 0.4초 쿨타임", r.d2 === "B" && r.cool === "B" && r.d3 === "Y" && r.v === "R" && r.same === "R,true", r);
ok("P·Esc 일시정지와 재개(인터미션 중에도), M 음소거 저장, 메뉴에서 모드 선택 후 시작", r.p === "paused,true" && r.pausedFire === -1 && r.esc === "playing,false" && r.interPause === "paused" && r.interResume === "inter" && r.mute === "true,true,🔇" && r.unmute === "false,false" && r.sel === "false,true" && r.enter === "inter,rush" && r.start === "playing,arcade,false" && r.btnPause === "paused" && r.btnResume === "playing", r);

// 19) 파티클 상한, HUD
r = await C(`
  const out = {}; startGame('arcade'); safe(); script = [];
  for (let i = 0; i < 40; i++) boom(400, 240, 30, ['#fff'], 100); out.cap = particles.length; sim(1); out.gone = particles.length;
  out.inv = [terrain.mode, state];
  return out;
`);
ok("파티클은 최대 150개", r.cap === 150 && r.gone === 0, r);

// 20) 무작위 조작으로 오래 돌리기
const soak = { steps: 0, deaths: 0, overs: 0, clears: 0, maxStage: 1, bossKills: 0, bad: [], maxShots: 0, maxBul: 0, maxPart: 0, states: new Set() };
for (const [m, inv] of [["arcade", false], ["arcade", true], ["rush", false], ["rush", true]]) {
  await C(`startGame('${m}'); window.__soak = { deaths: 0 };`);
  for (let chunk = 0; chunk < 5; chunk++) {
    const o = await C(`
      const out = { bad: [], overs: 0, clears: 0, kills: 0, maxShots: 0, maxBul: 0, maxPart: 0, maxStage: 1, states: [] }, st = new Set(), acts = [() => fireDown(), () => fireUp(), activate, togglePod, nextColor, () => setColor(ORDER[Math.random() * 3 | 0])];
      const dirs = ['up', 'down', 'left', 'right']; let hadBoss = !!boss;
      for (let i = 0; i < 2400; i++) {
        if (i % 12 === 0) { keys.clear(); for (const d of dirs) if (Math.random() < 0.35) keys.add(d); acts[Math.random() * acts.length | 0](); if (Math.random() < 0.3) { fireDown(); fireUp(); } }
        if (${inv}) player.inv = 9;
        try { update(1 / 40); } catch (e) { out.bad.push(String(e.stack || e).slice(0, 300)); break; }
        st.add(state);
        if (hadBoss && !boss) out.kills++; hadBoss = !!boss;
        if (![player.x, player.y, score, T].every(Number.isFinite) || (pod && ![pod.x, pod.y].every(Number.isFinite))) { out.bad.push('NaN at ' + i); break; }
        if (player.x < 0 || player.x > W || player.y < 0 || player.y > H) { out.bad.push('player out ' + player.x + ',' + player.y); break; }
        if (pod && (pod.x < -60 || pod.x > W + 60 || pod.y < -20 || pod.y > H + 20)) { out.bad.push('pod out ' + pod.x + ',' + pod.y + ' ' + pod.state); break; }
        out.maxShots = Math.max(out.maxShots, shots.length); out.maxBul = Math.max(out.maxBul, ebul.length); out.maxPart = Math.max(out.maxPart, particles.length); out.maxStage = Math.max(out.maxStage, stage);
        if (particles.length > 150 || shots.length > 400 || ebul.length > 700 || enemies.length > 80 || pickups.length > 60 || hazards.length > 40) { out.bad.push('too many ' + [particles.length, shots.length, ebul.length, enemies.length, pickups.length, hazards.length]); break; }
        if (shots.some(s => s.kind === 'rebound' && s.pts.length > 8) || shots.some(s => s.kind === 'ground' && s.pts.length > 8)) { out.bad.push('pts'); break; }
        if (state === 'over') { out.overs++; GR.show('popOver', false); startGame(mode); } else if (state === 'clear') { out.clears++; GR.show('popClear', false); startGame(mode); }
        else if (${inv} && boss && boss.x <= boss.tx && Math.random() < 0.004) boss.hp = 0;   // 가끔 보스를 쓰러뜨려 전환 구간도 돌린다
      }
      keys.clear(); out.states = [...st]; out.deaths = deaths; return out;
    `);
    soak.steps += 2400; soak.overs += o.overs; soak.clears += o.clears; soak.bossKills += o.kills; soak.bad.push(...o.bad.map(b => m + ": " + b));
    soak.maxShots = Math.max(soak.maxShots, o.maxShots); soak.maxBul = Math.max(soak.maxBul, o.maxBul); soak.maxPart = Math.max(soak.maxPart, o.maxPart); soak.maxStage = Math.max(soak.maxStage, o.maxStage); o.states.forEach(s => soak.states.add(s));
  }
}
ok("무작위 조작 48,000틱(두 모드, 20분 분량): 오류·좌표 이탈·객체 누적 없음", soak.bad.length === 0 && soak.overs > 0 && soak.clears > 0 && soak.bossKills > 5 && soak.maxPart <= 150, { ...soak, states: [...soak.states] });
console.log("      " + JSON.stringify({ ...soak, states: [...soak.states].join("/") }));

// 21) 상성별 보스 격파 시간
r = [];
for (let i = 0; i < 3; i++) for (const c of ["R", "B", "Y"]) {
  let t = 0, done = false;
  for (let chunk = 0; chunk < 6 && !done; chunk++) {
    const o = await C(`
      if (${chunk} === 0) { const b = arena(${i}); pod.color = '${c}'; pod.lv = 2; player.x = ${[150, 330, 150][i]}; player.y = 240; window.__k = 0; }
      let dead = false;
      sim(20, i => { safe(); if (${i} === 0) player.y = clamp(boss.y, HUD_TOP, HUD_BOT); tap(); ebul = []; hazards = []; window.__k++; if (state !== 'playing') { dead = true; return false; } }, 60);
      return { dead, t: window.__k / 60 };
    `);
    t = o.t; done = o.dead;
  }
  r.push({ boss: i + 1, color: c, t: done ? +t.toFixed(1) : null });
}
const tt = (b, c) => r.find(x => x.boss === b && x.color === c).t, slow = v => (v === null ? 999 : v);
ok("상성 무기가 가장 빠름: 보스1 빨강, 보스2 파랑, 보스3 노랑", tt(1, "R") && tt(2, "B") && tt(3, "Y") && tt(1, "R") * 1.5 < Math.min(slow(tt(1, "B")), slow(tt(1, "Y"))) && tt(2, "B") * 1.5 < Math.min(slow(tt(2, "R")), slow(tt(2, "Y"))) && tt(3, "Y") * 1.5 < Math.min(slow(tt(3, "R")), slow(tt(3, "B"))), r);
console.log("      격파 시간(초, 자동 연사·LV2 포드·드론 1기, null은 120초 안에 못 잡음): " + [1, 2, 3].map(b => `보스${b} R ${tt(b, "R")} / B ${tt(b, "B")} / Y ${tt(b, "Y")}`).join("  |  "));

// 22) 화면 캡처
await C(`startGame('arcade'); safe(); script = []; stageT = 14; terrain.mode = 'cave'; for (let i = 0; i < 700; i++) { update(1 / 60); safe(); } player.speedLv = 2; summonPod('B', 2); drones = 2; player.missile = true; cursor = 3; player.x = 200; player.y = (topAt(200) + botAt(200)) / 2; resetTrail();
  for (let k = 0; k < 5; k++) addEnemy('wave', 520 + k * 38, player.y - 30, { y0: player.y - 30, amp: 26, ph: k * 0.5 }); addEnemy('carrier', 640, player.y + 50); addEnemy('cruiser', 690, player.y); drop('crystal', 430, player.y + 40); drop('capsule', 380, player.y - 50);
  for (let i = 0; i < 40; i++) { update(1 / 60); safe(); if (i % 8 === 0) tap(); } player.inv = 0; player.hold = 0.9; player.charging = true; draw();`);
await shot("space-cave.png");
for (const [i, c, px, name] of [[0, "R", 150, "space-boss1.png"], [1, "B", 330, "space-boss2.png"], [2, "Y", 150, "space-boss3.png"]]) {
  await C(`const b = arena(${i}); pod.color = '${c}'; pod.lv = 3; player.x = ${px}; player.y = ${i === 0 ? 300 : 240}; b.hp = b.max * 0.45; if (${i} === 0) { alive(b, 'barrier')[0].dead = true; b.my = 0.8; }
    for (let k = 0; k < 150; k++) { update(1 / 60); safe(); if (${i} === 0) player.y = b.y; if (k % 6 === 0) tap(); } player.inv = 0; draw();`);
  await shot(name);
}
await C(`startGame('rush'); sim(1.9); boss.hp = 0; update(1 / 60); sim(2.6, null, 60); draw();`);
await shot("space-inter.png");
await C(`startGame('rush'); sim(1.9); boss.hp = 0; update(1 / 60); sim(0.9, null, 60); draw();`);
await shot("space-explode.png");
await C(`toMenu();`);
await shot("space-menu.png");

// 23) 한국어, 로비
await page.evaluate(() => { localStorage.setItem("gr.lang", JSON.stringify("ko")); localStorage.setItem("gr.space.best", "4321"); });
await page.cdp("Network.setBlockedURLs", { urls: [] });
await page.goto(B + "/space/index.html");
r = await page.evaluate(() => ({ lang: document.documentElement.lang, h1: document.querySelector("h1").textContent, modes: [...document.querySelectorAll("[data-mode] b")].map(e => e.textContent).join(), pad: [...document.querySelectorAll(".acts .key")].map(e => e.textContent).join(), goal: document.querySelector("[data-i18n=spaceGoal]").textContent.slice(0, 12) }));
ok("한국어 화면", r.lang === "ko" && r.h1 === "우주 슈팅" && r.modes === "아케이드,보스 러시" && r.pad === "파워,색,포드,사격" && r.goal === "포드 색을 보스의 약점", r);
await page.goto(B + "/index.html");
r = await page.evaluate(() => ({ cards: [...document.querySelectorAll("a.card")].map(a => a.getAttribute("href") + ":" + a.querySelector("h2").textContent), best: document.getElementById("bestSpace").textContent }));
ok("로비: 우주 슈팅 카드", r.cards.length === __GAMES__ && r.cards[5] === "space/index.html:우주 슈팅" && r.best === "4321", r);
await page.evaluate(() => { document.querySelector('a[href="space/index.html"]').scrollIntoView({ block: "center" }); });
await shot("space-lobby.png");
await page.evaluate(() => localStorage.removeItem("gr.lang"));

// 24) 휴대폰 화면
console.log("== 휴대폰 화면");
await mobile(true);
await load();
r = await page.evaluate(() => {
  const R = sel => { const b = document.querySelector(sel).getBoundingClientRect(); return { l: Math.round(b.left), t: Math.round(b.top), r: Math.round(b.right), b: Math.round(b.bottom), w: Math.round(b.width), h: Math.round(b.height) }; };
  return { cv: R("#field"), pad: R(".spad"), stick: R("#stick"), acts: R(".acts"), key: R(".acts .key"), menu: R("#popMenu .panel"), vw: innerWidth, vh: innerHeight, scrollH: document.documentElement.scrollHeight, scrollW: document.documentElement.scrollWidth, keysPc: getComputedStyle(document.querySelector("#popMenu .keys-pc")).display };
});
ok("휴대폰: 캔버스·스틱·동작 버튼 4개가 겹치지 않고 화면 안에", r.cv.b <= r.pad.t && r.pad.b <= r.vh && r.scrollH <= r.vh && r.scrollW <= r.vw && r.stick.r <= r.acts.l && r.acts.r <= r.vw && r.cv.w >= 340 && r.key.h >= 50 && r.menu.t >= 0 && r.menu.b <= r.vh + 34 && r.keysPc === "none", r);
console.log("      배치: " + JSON.stringify(r));
await shot("m-space-menu.png");
const st = await center("#btnStart"); await touch("touchStart", st); await touch("touchEnd");
await sleep(100);
const sc = await center("#stick");
await touch("touchStart", sc); await touch("touchMove", { x: sc.x + 40, y: sc.y + 30 });
const v1 = await C(`return [state, +stick.x.toFixed(2), +stick.y.toFixed(2), +Math.hypot(stick.x, stick.y).toFixed(2)];`);
await touch("touchEnd");
const v2 = await C(`return [stick.x, stick.y];`);
ok("휴대폰: 시작 버튼, 스틱을 민 방향으로 이동 벡터(크기 1 이하), 떼면 정지", v1[0] === "playing" && v1[1] === 0.8 && v1[2] === 0.6 && v1[3] === 1 && v2.join() === "0,0", { v1, v2 });
await C(`script = []; summonPod('R', 1); update(1 / 120); cursor = 0; shots = [];`);
const fb = await center('[data-act="fire"]'); await touch("touchStart", fb);
const f1 = await C(`const n = shots.length; sim(0.9); return [n, player.charging];`);
await touch("touchEnd");
const f2 = await C(`return [shots.filter(s => s.kind === 'wave').length, player.hold];`);
for (const a of ["pod", "color", "power"]) { const p = await center(`[data-act="${a}"]`); if (a === "color") await C(`pod.state = 'DOCKED_FRONT'; sim(0.5);`); await touch("touchStart", p); await touch("touchEnd"); if (a === "pod") f2.push(await C(`return pod.state;`)); }
f2.push(...await C(`return [pod.color, player.speedLv];`));
ok("휴대폰: 사격 버튼(누르고 있으면 충전), 포드·색·파워 버튼", f1[0] >= 1 && f1[1] === true && f2.join() === "1,-1,LAUNCHING,B,1", { f1, f2 });
await C(`const b = arena(1); pod.color = 'B'; pod.lv = 2; player.x = 330; for (let k = 0; k < 120; k++) { update(1 / 60); safe(); if (k % 6 === 0) tap(); } draw();`);
await shot("m-space.png");

await page.evaluate(keys => { keys.forEach(k => localStorage.removeItem("gr." + k)); sessionStorage.clear(); }, KEYS);
await mobile(false);
await page.cdp("Network.setBlockedURLs", { urls: [] });
await page.cdp("Network.setCacheDisabled", { cacheDisabled: false });
console.log(`\nRESULT: ${pass} passed, ${fail} failed`);
await task.finish({ keep: [] });
