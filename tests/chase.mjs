// 야간 추격전 시험: python3 tests/runner.py chase
const task = await createTaskSpace("game room chase __RUN__");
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
const RE = "setMuted\\(sfx\\.muted\\);\\s*buildRound\\(\\);\\s*updateHud\\(\\);\\s*requestAnimationFrame\\(frame\\);\\s*\\}\\)\\(\\);\\s*$";
const HOOK = `window.__t = {
  get s() { return { map, rocks, flags, foes, smokes, particles, pl, startAt, state, round, score, lives, best, fuel, collected, mult, foeSpeed, cool, clock }; },
  set(o) { if ("map" in o) map = o.map; if ("rocks" in o) rocks = o.rocks; if ("flags" in o) flags = o.flags; if ("foes" in o) foes = o.foes; if ("smokes" in o) smokes = o.smokes;
    if ("pl" in o) pl = o.pl; if ("startAt" in o) startAt = o.startAt; if ("state" in o) state = o.state; if ("round" in o) round = o.round; if ("fuel" in o) fuel = o.fuel;
    if ("score" in o) score = o.score; if ("lives" in o) lives = o.lives; if ("collected" in o) collected = o.collected; if ("mult" in o) mult = o.mult;
    if ("foeSpeed" in o) foeSpeed = o.foeSpeed; if ("cool" in o) cool = o.cool; if ("clock" in o) clock = o.clock; if ("best" in o) best = o.best; },
  buildRound, verify, update, steerInput, smoke, start, setPaused, setMuted, crash, collect, chase, pos, draw, drawRadar, lightPower, paintRadarMap, updateHud, sfx, car, MW, MH };`;
const load = async () => {
  await page.cdp("Network.setBlockedURLs", { urls: [] });
  await page.goto(B + "/chase/index.html");
  await page.evaluate(async () => { ["chase.best", "chase.mute", "lang"].forEach(k => localStorage.removeItem("gr." + k)); sessionStorage.src = await (await fetch("game.js", { cache: "no-store" })).text(); });
  await page.cdp("Network.setBlockedURLs", { urls: ["*/chase/game.js"] });
  await page.reload();
  await page.evaluate(({ re, hook }) => {
    const src = sessionStorage.src, patched = src.replace(new RegExp(re), m => hook + m);
    if (patched === src) throw new Error("patch failed");
    (0, eval)(patched);
    // 시험용 도구: 빈 맵에 길을 파고, 차를 놓고, 일정한 간격으로 시간을 흘린다
    window.H = {
      blank() { const t = __t; t.set({ map: new Uint8Array(t.MW * t.MH), rocks: new Set(), flags: [], foes: [], smokes: [], fuel: 100, collected: 0, mult: 1, cool: 0 }); },
      carve(cells) { const m = __t.s.map; for (const [x, y] of cells) m[y * __t.MW + x] = 1; },
      line(x0, y0, x1, y1) { const out = []; for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) out.push([x, y]); return out; },
      at(x, y, dir) { return { tx: x, ty: y, dir, p: 0, want: -1, ang: (dir - 1) * Math.PI / 2, spin: 0, immune: 0 }; },
      run(sec, each) { const n = Math.round(sec * 240); for (let i = 0; i < n; i++) { __t.update(1 / 240); if (each && each(i) === false) return i; } return n; },
      loop() { H.blank(); H.carve([...H.line(2, 2, 12, 2), ...H.line(2, 12, 12, 12), ...H.line(2, 2, 2, 12), ...H.line(12, 2, 12, 12)]); __t.set({ pl: H.at(2, 2, 1), state: "playing" }); },   // 네모 순환 도로
    };
  }, { re: RE, hook: HOOK });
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
await mobile(false);

console.log("== 야간 추격전");
await load();
await sleep(300);
let r = await page.evaluate(() => {
  const t = id => document.getElementById(id).textContent.trim();
  return { title: document.title, h1: document.querySelector("h1").textContent, state: __t.s.state, start: document.getElementById("popStart").classList.contains("show"),
    round: t("round"), score: t("score"), lives: document.querySelectorAll("#lives svg:not(.off)").length, mute: t("btnMute"),
    cv: [document.getElementById("field").getBoundingClientRect().width, document.getElementById("field").getBoundingClientRect().height].map(Math.round),
    side: Math.round(document.querySelector(".side").getBoundingClientRect().width), sideLeft: document.querySelector(".side").getBoundingClientRect().left > document.getElementById("field").getBoundingClientRect().right - 1 };
});
ok("첫 화면: 시작 대기, 라운드 1, 목숨 3, 오른쪽 정보 패널 220px, 정사각 주행 화면", r.title === "Night Chase - Game Room" && r.h1 === "Night Chase" && r.state === "ready" && r.start && r.round === "1" && r.score === "0" && r.lives === 3 && r.mute === "🔊" && r.cv[0] === r.cv[1] && r.side === 220 && r.sideLeft, r);

// 1) 맵: 라운드 1~9, 각 20개
r = await page.evaluate(() => {
  const t = __t, { MW, MH } = t, D = [[0, -1], [1, 0], [0, 1], [-1, 0]], bad = [], rockCount = {}, foeCount = {};
  let maps = 0;
  for (let round = 1; round <= 9; round++) for (let n = 0; n < 20; n++) {
    t.set({ round }); t.buildRound(); maps++;
    const s = t.s, open = (x, y) => x >= 0 && y >= 0 && x < MW && y < MH && s.map[y * MW + x] === 1 && !s.rocks.has(y * MW + x);
    const roadAt = (x, y) => x >= 0 && y >= 0 && x < MW && y < MH && s.map[y * MW + x] === 1;
    const seen = new Set([s.startAt.y * MW + s.startAt.x]), q = [s.startAt];                 // 시험 쪽에서 따로 짠 BFS
    for (let i = 0; i < q.length; i++) for (const [dx, dy] of D) { const x = q[i].x + dx, y = q[i].y + dy; if (open(x, y) && !seen.has(y * MW + x)) { seen.add(y * MW + x); q.push({ x, y }); } }
    let opens = 0;
    for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) {
      if ((x === 0 || y === 0 || x === MW - 1 || y === MH - 1) && roadAt(x, y)) bad.push("border road");
      if (!open(x, y)) continue;
      opens++;
      if (!seen.has(y * MW + x)) bad.push("unreachable " + x + "," + y);
      if (D.filter(([dx, dy]) => open(x + dx, y + dy)).length < 2) bad.push("dead end " + x + "," + y);
    }
    if (!open(s.startAt.x, s.startAt.y)) bad.push("start blocked");
    const types = s.flags.map(f => f.type).sort().join("");
    if (s.flags.length !== 10 || types !== "LNNNNNNNNS") bad.push("flags " + types);
    if (new Set(s.flags.map(f => (f.x < 15 ? 0 : 1) + "," + Math.floor((f.y - 1) / 8))).size !== 10) bad.push("flags not spread");
    for (const f of s.flags) if (!seen.has(f.y * MW + f.x) || f.got) bad.push("flag unreachable");
    for (const i of s.rocks) { const x = i % MW, y = Math.floor(i / MW); if (D.filter(([dx, dy]) => roadAt(x + dx, y + dy)).length < 3) bad.push("rock on narrow road"); if (Math.abs(x - s.startAt.x) + Math.abs(y - s.startAt.y) < 6) bad.push("rock near start"); }
    for (const e of s.foes) { if (Math.abs(e.home.x - s.startAt.x) + Math.abs(e.home.y - s.startAt.y) < 12) bad.push("foe near start"); if (!open(e.home.x, e.home.y)) bad.push("foe off road"); if (e.tx !== e.home.x || e.ty !== e.home.y) bad.push("foe not at home"); }
    (rockCount[round] = rockCount[round] || new Set()).add(s.rocks.size); (foeCount[round] = foeCount[round] || new Set()).add(s.foes.length);
    if (!t.verify()) bad.push("verify false");
    if (opens < 300) bad.push("too few roads " + opens);
  }
  const flat = o => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, [...v].join("/")]));
  t.set({ round: 1 }); t.buildRound();
  return { maps, bad: bad.slice(0, 8), badN: bad.length, rocks: flat(rockCount), foes: flat(foeCount), speed: [1, 2, 5, 9].map(n => (t.set({ round: n }), t.buildRound(), t.s.foeSpeed)), size: [t.MW, t.MH] };
});
ok("맵 180개: 30x40, 모든 도로·깃발 도달 가능, 막다른 길 없음, 깃발 10개(일반 8·S·L)가 10구역에 하나씩", r.badN === 0 && r.size.join() === "30,40", r);
ok("바위: 1라운드 3개, 라운드마다 +2개, 3면 이상 뚫린 칸에만", r.rocks[1] === "3" && r.rocks[2] === "5" && r.rocks[3] === "7" && r.rocks[5] === "11", r.rocks);
ok("적: 1라운드 2대, 라운드마다 +1대, 최대 6대, 출발점에서 12칸 이상", r.foes[1] === "2" && r.foes[2] === "3" && r.foes[5] === "6" && r.foes[9] === "6", r.foes);
ok("적 속도: 라운드마다 빨라지고 내 차(6)보다는 느림", r.speed[0] === 4.4 && r.speed[1] > r.speed[0] && r.speed[2] > r.speed[1] && r.speed[3] <= 5.6 && r.speed[3] < 6, r.speed);
console.log("      바위 수(라운드별): " + JSON.stringify(r.rocks) + "  적 수: " + JSON.stringify(r.foes) + "  적 속도(1,2,5,9라운드): " + r.speed.join(", "));

// 2) 주행
r = await page.evaluate(() => {
  const t = __t, out = {};
  // 가로 복도(y=5, x=2~12)와 세로 복도(x=7, y=2~9)가 (7,5)에서 만난다
  H.blank(); H.carve([...H.line(2, 5, 12, 5), ...H.line(7, 2, 7, 9)]);
  t.set({ pl: H.at(3, 5, 1), state: "playing" });
  let offLine = 0, early = 0, turnedAt = null, angDone = null, turnT = null, clockT = 0;
  H.run(0.1); t.steerInput(0);                                   // 교차로 전에 '위'를 미리 누름
  out.wantSet = t.s.pl.want;
  H.run(1.2, () => {
    clockT += 1 / 240;
    const p = t.pos(t.s.pl), pl = t.s.pl;
    if (Math.abs(p.x - Math.round(p.x)) > 1e-9 && Math.abs(p.y - Math.round(p.y)) > 1e-9) offLine++;
    if (p.y < 5 - 1e-9 && Math.abs(p.x - 7) > 1e-9) early++;
    if (turnedAt === null && pl.dir === 0) { turnedAt = { x: pl.tx, y: pl.ty }; turnT = clockT; }
    if (turnT !== null && angDone === null && Math.abs(pl.ang - (-Math.PI / 2)) < 1e-6) angDone = clockT - turnT;
  });
  out.buffer = { offLine, early, turnedAt, want: t.s.pl.want, angDone };
  // 앞이 벽: (12,5)에서 아래로만 열려 있음 → 자동 회전
  H.blank(); H.carve([...H.line(2, 5, 12, 5), ...H.line(12, 5, 12, 12)]);
  t.set({ pl: H.at(9, 5, 1), state: "playing" });
  H.run(1); out.auto = { ...t.pos(t.s.pl), dir: t.s.pl.dir, state: t.s.state };
  // 양쪽이 열린 T자: 왼쪽 또는 오른쪽으로 돈다(멈추지 않음)
  const seen = new Set();
  for (let i = 0; i < 40; i++) { H.blank(); H.carve([...H.line(2, 5, 8, 5), ...H.line(8, 2, 8, 9)]); t.set({ pl: H.at(6, 5, 1), state: "playing" }); H.run(0.6); seen.add(t.s.pl.dir); }
  out.tee = [...seen].sort().join();
  // 후진은 즉시
  H.blank(); H.carve(H.line(2, 5, 12, 5)); t.set({ pl: H.at(4, 5, 1), state: "playing" });
  H.run(0.05); const before = t.pos(t.s.pl); t.steerInput(3); const after = t.pos(t.s.pl); H.run(0.05); const later = t.pos(t.s.pl);
  out.rev = { before: before.x, after: after.x, later: later.x, dir: t.s.pl.dir };
  // 속도: 순환 도로에서 1초 이동 거리
  const dist = sec => { let d = 0, prev = t.pos(t.s.pl); H.run(sec, () => { const p = t.pos(t.s.pl); d += Math.abs(p.x - prev.x) + Math.abs(p.y - prev.y); prev = p; }); return d; };
  H.loop(); out.speed = dist(1);
  H.loop(); t.set({ fuel: 0 }); out.slow = dist(1);
  t.set({ state: "paused" });
  return out;
});
ok("코너링 선입력: 미리 누른 방향을 예약해 교차로 중앙에서 회전, 항상 도로 중앙선 위", r.wantSet === 0 && r.buffer.offLine === 0 && r.buffer.early === 0 && r.buffer.turnedAt && r.buffer.turnedAt.x === 7 && r.buffer.turnedAt.y === 5 && r.buffer.want === -1, r.buffer);
ok("회전 시 차체·헤드라이트 각도가 약 0.08초에 걸쳐 따라 돎", r.buffer.angDone > 0.06 && r.buffer.angDone < 0.1, r.buffer);
ok("정면 벽 자동 회피: 멈추지 않고 열린 쪽으로 회전", r.auto.x === 12 && r.auto.y > 5.5 && r.auto.dir === 2 && r.auto.state === "playing" && r.tee === "0,2", r);
ok("후진은 그 자리에서 바로", Math.abs(r.rev.before - r.rev.after) < 1e-9 && r.rev.later < r.rev.after && r.rev.dir === 3, r.rev);
ok("속도 6칸/초, 연료가 없으면 40%(2.4칸/초)", Math.abs(r.speed - 6) < 0.03 && Math.abs(r.slow - 2.4) < 0.03, { speed: r.speed, slow: r.slow });

// 3) 연막과 연료
r = await page.evaluate(() => {
  const t = __t, out = {};
  H.blank(); H.carve(H.line(2, 5, 25, 5)); t.set({ pl: H.at(5, 5, 1), state: "playing" });
  H.run(0.1);
  const f0 = t.s.fuel, p0 = t.pos(t.s.pl); t.smoke();
  out.first = { n: t.s.smokes.length, cost: +(f0 - t.s.fuel).toFixed(6), at: { ...t.s.smokes[0] }, car: Math.round(p0.x) };
  t.smoke(); out.cooldown = t.s.smokes.length;                     // 바로 다시: 쿨타임
  H.run(0.2); t.smoke(); out.at02 = t.s.smokes.length;
  H.run(0.06); t.smoke(); out.at026 = t.s.smokes.length;
  H.loop(); t.smoke(); H.run(2.9); const alive = t.s.smokes.length; H.run(0.15); out.life = { alive, gone: t.s.smokes.length };
  // 연료: 60초 분량
  H.loop(); H.run(30); out.half = t.s.fuel; H.run(29.5); out.near = t.s.fuel; H.run(0.6); out.empty = t.s.fuel;
  t.smoke(); out.noSmoke = t.s.smokes.length; out.stateEmpty = t.s.state;
  // 깜빡임
  t.set({ fuel: 10 }); const low = []; for (let i = 0; i < 200; i++) { t.set({ clock: i * 0.013 }); low.push(t.lightPower()); }
  t.set({ fuel: 0 }); const zero = new Set(); for (let i = 0; i < 400; i++) { t.set({ clock: i * 0.017 }); zero.add(t.lightPower()); }
  t.set({ fuel: 60 }); out.flicker = { lowMin: Math.min(...low), lowMax: Math.max(...low), zero: [...zero].sort(), full: t.lightPower() };
  // 적이 연막에 닿으면 2.5초 스핀
  H.blank(); H.carve(H.line(2, 5, 25, 5)); H.carve(H.line(2, 20, 25, 20));
  const foe = H.at(5, 5, 1);
  t.set({ pl: H.at(3, 20, 1), foes: [foe], foeSpeed: 4.4, smokes: [{ x: 8, y: 5, life: 99 }], state: "playing" });
  let spinStart = null, spinEnd = null, moved = 0, sec = 0, posAt = null, hitDuringSpin = false, immune = null;
  H.run(6, () => {
    sec += 1 / 240;
    if (spinStart === null && foe.spin > 0) { spinStart = sec; posAt = t.pos(foe); }
    if (spinStart !== null && spinEnd === null) {
      if (foe.spin > 0) { const p = t.pos(foe); moved = Math.max(moved, Math.abs(p.x - posAt.x)); }
      else { spinEnd = sec; immune = foe.immune; }
    }
  });
  out.spin = { start: +spinStart.toFixed(3), dur: +(spinEnd - spinStart).toFixed(3), moved, at: posAt.x, immune, after: t.pos(foe).x };
  // 스핀 중에는 부딪혀도 무사, 스핀이 끝나면 충돌
  const f2 = H.at(10, 5, 1); f2.spin = 1;
  t.set({ pl: H.at(9, 5, 1), foes: [f2], smokes: [], lives: 3, state: "playing" });
  H.run(0.3); out.throughSpin = { state: t.s.state, lives: t.s.lives, plX: t.pos(t.s.pl).x };
  const f3 = H.at(12, 5, 3);
  t.set({ pl: H.at(9, 5, 1), foes: [f3], smokes: [], lives: 3, state: "playing" });
  H.run(0.5); out.hit = { state: t.s.state, lives: t.s.lives, particles: t.s.particles.length };
  t.set({ state: "paused" });
  return out;
});
ok("연막: 내 차 바로 뒤 칸에 생기고 연료 5% 소모", r.first.n === 1 && Math.abs(r.first.cost - 5) < 1e-6 && r.first.at.x === r.first.car - 1 && r.first.at.y === 5, r.first);
ok("연막 쿨타임 0.25초", r.cooldown === 1 && r.at02 === 1 && r.at026 === 2, r);
ok("연막은 3초 유지", r.life.alive === 1 && r.life.gone === 0, r.life);
ok("연료: 약 60초 분량(30초에 절반), 0%에서도 죽지 않고 연막만 불가", Math.abs(r.half - 50) < 0.5 && r.near > 0 && r.near < 1.5 && r.empty === 0 && r.noSmoke === 0 && r.stateEmpty === "playing", r);
ok("헤드라이트: 연료 20% 이하에서 떨리고 0%에서 깜빡이되 완전히 꺼지지 않음", r.flicker.lowMin >= 0.7 && r.flicker.lowMax < 1 && r.flicker.lowMax - r.flicker.lowMin > 0.1 && r.flicker.zero.join() === "0.35,0.85" && r.flicker.full === 1, r.flicker);
ok("적이 연막에 닿으면 2.5초 제자리 스핀 후 다시 주행", Math.abs(r.spin.dur - 2.5) < 0.02 && r.spin.moved === 0 && r.spin.after > r.spin.at + 1, r.spin);
ok("스핀 중인 적은 충돌 판정 없음, 정상 주행 중인 적과는 충돌", r.throughSpin.state === "playing" && r.throughSpin.lives === 3 && r.throughSpin.plX > 10 && r.hit.state === "crash" && r.hit.lives === 2 && r.hit.particles > 10, r);

// 4) 깃발 점수, 라운드 클리어
r = await page.evaluate(() => {
  const t = __t, out = {};
  t.start();
  const order = ["N", "N", "S", "N", "L", "N", "N", "N", "N", "N"];
  const flags = order.map((type, i) => ({ x: 2 + i, y: 1, type, got: false }));
  t.set({ flags, fuel: 40, state: "paused" });
  const gains = [], fuels = [];
  flags.forEach((f, i) => { if (i < 9) { const s0 = t.s.score; t.collect(f); gains.push(t.s.score - s0); fuels.push(t.s.fuel); } });
  out.gains = gains; out.fuelAfterL = fuels[4]; out.fuelBeforeL = fuels[3]; out.mult = t.s.mult; out.state9 = t.s.state;
  t.set({ fuel: 37.5, state: "playing" });
  const base = t.s.score; t.collect(flags[9]);
  out.last = t.s.score - base; out.clear = t.s.state; const afterFlags = t.s.score;
  t.update(0.3); out.mid = { fuel: t.s.fuel, score: t.s.score - afterFlags, state: t.s.state };
  for (let i = 0; i < 30; i++) t.update(0.05);                     // 1.5초: 연료를 모두 점수로
  out.bonus = t.s.score - afterFlags; out.stillClear = t.s.state; out.roundBefore = t.s.round;
  for (let i = 0; i < 30 && t.s.round === out.roundBefore; i++) t.update(0.05);   // 다음 라운드로 (넘어간 직후에 확인: 더 달리면 무작위 깃발을 주울 수 있다)
  const s = t.s;
  out.next = { round: s.round, state: s.state, fuel: s.fuel, foes: s.foes.length, rocks: s.rocks.size, flags: s.flags.filter(f => !f.got).length, kept: s.score === afterFlags + out.bonus, hud: document.getElementById("round").textContent, collected: s.collected, mult: s.mult };
  t.set({ state: "paused" });
  return out;
});
ok("깃발 점수: 100→200→(S)300→이후 2배 800→(L)1000…", r.gains.join() === "100,200,300,800,1000,1200,1400,1600,1800" && r.last === 2000 && r.mult === 2, r.gains);
ok("럭키 깃발: 연료 30% 충전", Math.abs(r.fuelAfterL - r.fuelBeforeL - 30) < 1e-9, r);
ok("10개 모두 모으면 클리어: 남은 연료가 점수로 환산(1%당 10점)", r.state9 === "paused" && r.clear === "clear" && r.mid.state === "clear" && r.mid.fuel < 37.5 && r.mid.score > 0 && r.bonus === 375 && r.stillClear === "clear", r);
ok("다음 라운드: 적 3대, 바위 5개, 연료 100%, 깃발 10개, 점수 유지", r.next.round === 2 && r.next.state === "playing" && r.next.fuel > 97 && r.next.fuel <= 100 && r.next.foes === 3 && r.next.rocks === 5 && r.next.flags === 10 && r.next.kept && r.next.hud === "2" && r.next.collected === 0 && r.next.mult === 1, r.next);

// 5) 충돌과 부활, 게임 오버
r = await page.evaluate(() => {
  const t = __t, out = {};
  // 바위에 부딪힘: 복도 앞에 바위
  t.start(); H.blank(); H.carve(H.line(2, 5, 25, 5));
  t.set({ rocks: new Set([5 * t.MW + 12]), pl: H.at(9, 5, 1), state: "playing" });
  H.run(1, () => t.s.state === "playing");
  out.rock = { state: t.s.state, lives: t.s.lives, x: t.pos(t.s.pl).x, hudLives: document.querySelectorAll("#lives svg:not(.off)").length };
  // 부활: 실제 맵에서
  localStorage.removeItem("gr.chase.best"); t.set({ best: 0 });
  t.start();
  const s0 = t.s; t.collect(s0.flags[0]); t.collect(s0.flags[1]); t.collect(s0.flags[2]);
  const score = t.s.score, start = { ...s0.startAt }, homes = s0.foes.map(e => ({ ...e.home }));
  for (let i = 0; i < 30; i++) t.update(1 / 60);                   // 잠깐 달린 뒤 충돌
  t.set({ fuel: 10 }); t.crash();
  for (let i = 0; i < 28; i++) t.update(0.05); out.at14 = t.s.state;              // 1.4초
  for (let i = 0; i < 4; i++) t.update(0.05);                                     // 1.6초
  const s = t.s;
  out.respawn = { state: s.state, pl: [s.pl.tx, s.pl.ty, s.pl.p], start: [start.x, start.y], foesHome: s.foes.every((e, i) => e.tx === homes[i].x && e.ty === homes[i].y && e.p < 0.5), got: s.flags.filter(f => f.got).length, collected: s.collected, score: s.score === score, fuel: s.fuel, lives: s.lives };
  t.set({ state: "paused" }); t.crash(); for (let i = 0; i < 32; i++) t.update(0.05); out.second = { state: t.s.state, lives: t.s.lives };
  t.set({ state: "paused" }); t.crash(); out.third = { state: t.s.state, lives: t.s.lives, pop: document.getElementById("popOver").classList.contains("show") };
  for (let i = 0; i < 32; i++) t.update(0.05);
  out.over = { state: t.s.state, pop: document.getElementById("popOver").classList.contains("show"), score: document.getElementById("overScore").textContent, best: document.getElementById("overBest").textContent, saved: localStorage.getItem("gr.chase.best"), hud: document.getElementById("best").textContent, want: String(score) };
  return out;
});
ok("바위에 부딪히면 목숨 1개 차감", r.rock.state === "crash" && r.rock.lives === 2 && r.rock.hudLives === 2 && r.rock.x > 11.3 && r.rock.x < 11.5, r.rock);
ok("1.5초 뒤 부활: 차량 위치만 리셋, 모은 깃발·점수 유지", r.at14 === "crash" && r.respawn.state === "playing" && r.respawn.pl[0] === r.respawn.start[0] && r.respawn.pl[1] === r.respawn.start[1] && r.respawn.pl[2] < 1 && r.respawn.foesHome && r.respawn.got === 3 && r.respawn.collected === 3 && r.respawn.score, r);
ok("부활 때 연료가 30% 미만이면 30%로", r.respawn.fuel > 29.5 && r.respawn.fuel <= 30, r.respawn);
ok("목숨 0이면 게임 오버 팝업 + 최고 점수 저장", r.second.state === "playing" && r.second.lives === 1 && r.third.lives === 0 && !r.third.pop && r.over.state === "over" && r.over.pop && r.over.score === r.over.want && r.over.best === r.over.want && r.over.saved === r.over.want && r.over.hud === r.over.want, r);

// 6) 추격 AI
r = await page.evaluate(() => {
  const t = __t, out = {};
  const plus = () => { H.blank(); H.carve([...H.line(5, 10, 15, 10), ...H.line(10, 5, 10, 15)]); t.set({ pl: H.at(15, 10, 3), state: "paused" }); };
  const tally = (e, n) => { const c = [0, 0, 0, 0]; for (let i = 0; i < n; i++) c[t.chase(e)]++; return c; };
  plus(); out.cross = tally(H.at(10, 10, 0), 4000);                // 아래에서 올라온 적, 내 차는 동쪽
  plus(); t.set({ rocks: new Set([10 * t.MW + 11]) }); out.rock = tally(H.at(10, 10, 0), 4000);
  plus(); out.deadEnd = t.chase(H.at(10, 5, 0));                   // 막다른 곳에서만 후진
  plus(); out.corridor = tally(H.at(7, 10, 3), 500);               // 복도: 내 차와 멀어져도 후진하지 않는다
  // 실제 추격: 순환 도로에서 6초 뒤 적이 가까워짐
  H.loop(); const foe = H.at(12, 12, 3); t.set({ foes: [foe], foeSpeed: 5.6, pl: H.at(2, 2, 1), fuel: 0, state: "playing" });
  let ok = true; const d0 = 20; H.run(8, () => { const p = t.pos(foe), m = t.s.map; if (m[Math.round(p.y) * t.MW + Math.round(p.x)] !== 1) ok = false; return t.s.state === "playing"; });
  out.pursuit = { state: t.s.state, onRoad: ok };
  t.set({ state: "paused" });
  return out;
});
ok("교차로: 가까워지는 길 약 80%, 차선책 약 20%, 후진 없음", r.cross[1] / 4000 > 0.76 && r.cross[1] / 4000 < 0.84 && r.cross[0] + r.cross[1] === 4000 && r.cross[2] === 0, r.cross);
ok("적은 바위 칸을 피한다", r.rock[1] === 0 && r.rock[2] === 0 && r.rock[0] > r.rock[3] && r.rock[3] > 0, r.rock);
ok("막다른 곳에서만 후진, 복도에서는 직진", r.deadEnd === 2 && r.corridor[3] === 500, r);
ok("느려진 내 차를 적이 쫓아와 충돌", r.pursuit.state === "crash" && r.pursuit.onRoad, r.pursuit);

// 7) 조명과 레이더
await page.evaluate(() => {
  const t = __t; t.start();
  H.blank(); H.carve(H.line(3, 20, 26, 20));
  const foe = H.at(9, 20, 1);
  t.set({ pl: H.at(14, 20, 1), foes: [foe], flags: [{ x: 7, y: 20, type: "N", got: false }, { x: 20, y: 14, type: "S", got: false }], fuel: 80, clock: 0, state: "paused" });
  t.paintRadarMap();
});
await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
r = await page.evaluate(() => {
  const cv = document.getElementById("field"), g = cv.getContext("2d"), k = cv.width / 480;
  const px = (x, y) => [...g.getImageData(Math.round(x * k), Math.round(y * k), 1, 1).data.slice(0, 3)];
  // 카메라: 내 차 (14.5,20.5)*32 = (464,656)이 화면 중앙(240,240) → 화면 = 월드 - (224,416)
  const W = (wx, wy) => px(wx - 224, wy - 416);
  const rc = document.getElementById("radar"), rg = rc.getContext("2d");
  const rp = (tx, ty) => [...rg.getImageData(Math.round((tx + 0.5) * 12), Math.round((ty + 0.5) * 12), 1, 1).data.slice(0, 3)];
  return {
    wallAhead: W(464 + 110, 656 - 24), wallBehind: W(464 - 190, 656 - 24), wallNear: W(464, 656 - 24), wallFar: W(464 + 100, 656 + 200),
    foeBeam: W(9.5 * 32 + 12 + 50, 656 - 2), foeCar: W(9.5 * 32, 656), flag: W(7.5 * 32 + 2, 656 - 5), darkRoad: W(464 - 110, 656 + 7),
    radarRoad: rp(5, 20), radarWall: rp(5, 10), radarMe: rp(14, 20), radarFoe: rp(9, 20), radarFlag: rp(7, 20), dpr: k,
    camera: { lit: px(240 + 60, 240 - 24) },
  };
});
const lum = c => c[0] + c[1] + c[2];
ok("전방 헤드라이트: 앞쪽 벽은 밝고, 뒤쪽·먼 곳은 어둠", lum(r.wallAhead) > 120 && lum(r.wallBehind) < 45 && lum(r.wallFar) < 45 && lum(r.wallAhead) > lum(r.wallBehind) * 3, r);
ok("근거리 보조 시야: 내 차 옆 벽이 보임", lum(r.wallNear) > 90, r.wallNear);
ok("적 차량: 붉은빛 헤드라이트가 어둠 속에서 보임", r.foeBeam[0] > 45 && r.foeBeam[0] > r.foeBeam[2] && lum(r.foeBeam) > lum(r.wallFar) + 30, { beam: r.foeBeam, dark: r.wallFar, car: r.foeCar });
ok("깃발: 어둠 속 희미한 점광원", r.flag[0] > 70 && r.flag[1] > 55 && r.flag[0] < 215 && lum(r.wallFar) < 45, { flag: r.flag, dark: r.wallFar });
ok("레이더는 어둠과 무관하게 밝음: 도로·내 차(파랑)·적(빨강)·깃발(노랑)", r.radarRoad.join() === "18,72,45" && r.radarWall.join() === "4,21,12" && r.radarMe[2] > 200 && r.radarMe[0] < 120 && r.radarFoe[0] > 200 && r.radarFoe[1] < 90 && r.radarFlag[0] > 200 && r.radarFlag[1] > 180, r);
await shot("chase-light.png");
// 카메라 제한: 맵 구석에서도 맵 밖이 보이지 않는다(화면 구석 픽셀이 맵 안의 벽)
r = await page.evaluate(async () => {
  const t = __t; H.blank(); H.carve(H.line(1, 1, 8, 1)); H.carve(H.line(1, 1, 1, 8));
  t.set({ pl: H.at(1, 1, 1), foes: [], flags: [], state: "paused" });
  await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
  const cv = document.getElementById("field"), g = cv.getContext("2d"), k = cv.width / 480;
  const px = (x, y) => [...g.getImageData(Math.round(x * k), Math.round(y * k), 1, 1).data.slice(0, 3)];
  return { carAt: px(48 - 8, 48), center: px(240 - 8, 240) };   // 내 차는 화면 중앙이 아니라 왼쪽 위 구석 (48,48)
});
ok("카메라: 맵 가장자리에서는 화면이 멈추고 차가 구석으로 이동", r.carAt[2] > 150 && r.carAt[2] > r.carAt[0] * 2 && r.center[2] < 60, r);

// 8) 소리와 상태
r = await page.evaluate(async () => {
  const t = __t, out = {}, s = t.sfx, w = ms => new Promise(r => setTimeout(r, ms));
  t.start(); await w(120);
  out.ctx = !!s.ctx; out.playing = !!s.eng;
  t.setPaused(true); await w(80); out.paused = !!s.eng; out.popPause = document.getElementById("popPause").classList.contains("show");
  t.setPaused(false); await w(80); out.resumed = !!s.eng;
  t.setMuted(true); out.mutedNow = !!s.eng; out.muteBtn = document.getElementById("btnMute").textContent; out.muteSaved = localStorage.getItem("gr.chase.mute"); await w(80); out.mutedLater = !!s.eng;
  t.setMuted(false); await w(80); out.unmuted = !!s.eng; out.unmuteBtn = document.getElementById("btnMute").textContent;
  t.crash(); await w(60); out.crash = !!s.eng;
  t.set({ state: "clear", fuel: 0 }); await w(60); out.clear = !!s.eng;
  t.set({ state: "over" }); await w(60); out.over = !!s.eng;
  t.set({ state: "playing", lives: 3 }); await w(60); out.again = !!s.eng;
  try { s.smoke(); s.spin(); s.flag(1); s.flag(9); s.fanfare(); s.warn(); s.crash(); s.clear(); s.over(); out.sounds = "ok"; } catch (e) { out.sounds = String(e); }
  // 연료 경고음: 20% 이하에서 1.2초 간격
  let beeps = 0; const orig = s.warn.bind(s); s.warn = () => { beeps++; };
  H.loop(); t.set({ fuel: 90, state: "playing" }); H.run(3); out.noBeeps = beeps;
  beeps = 0; H.loop(); t.set({ fuel: 19 }); H.run(5); out.beeps = beeps; s.warn = orig;
  t.set({ state: "paused" });
  return out;
});
ok("엔진음: 플레이 중에만 재생, 일시정지·음소거·충돌·클리어·게임 오버에서 정지", r.ctx && r.playing && !r.paused && r.resumed && !r.mutedNow && !r.mutedLater && r.unmuted && !r.crash && !r.clear && !r.over && r.again, r);
ok("음소거 버튼 표시(🔇/🔊)와 저장, 효과음 9종 오류 없음", r.muteBtn === "🔇" && r.unmuteBtn === "🔊" && r.muteSaved === "true" && r.sounds === "ok", r);
ok("연료 부족 경고음: 20% 이하일 때 1.2초 간격", r.beeps === 5 && r.noBeeps === 0, r);

// 9) 키 입력
await load();
r = await page.evaluate(async () => {
  const t = __t, out = {}, w = ms => new Promise(r => setTimeout(r, ms));
  const key = code => { const e = new KeyboardEvent("keydown", { code, key: code, bubbles: true, cancelable: true }); document.dispatchEvent(e); return e.defaultPrevented; };
  out.prevented = ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].map(key).join();
  out.started = t.s.state; out.popStart = document.getElementById("popStart").classList.contains("show");
  const pl = t.s.pl, opp = (pl.dir + 2) % 4, side = (pl.dir + 1) % 4, codes = ["KeyW", "KeyD", "KeyS", "KeyA"], arrows = ["ArrowUp", "ArrowRight", "ArrowDown", "ArrowLeft"];
  key(codes[side]); out.wasd = t.s.pl.want === side; key(arrows[(side + 2) % 4]); out.arrow = t.s.pl.want === (side + 2) % 4;
  const n0 = t.s.smokes.length; key("Space"); out.smoke = t.s.smokes.length - n0;
  key("KeyP"); out.p = t.s.state; key("KeyP"); out.p2 = t.s.state;
  key("KeyM"); out.m = t.sfx.muted; key("KeyM"); out.m2 = t.sfx.muted;
  t.set({ state: "paused" });
  return out;
});
ok("방향키·스페이스 스크롤 방지, 스페이스로 시작", r.prevented === "true,true,true,true,true" && r.started === "playing" && !r.popStart, r);
ok("WASD·방향키 조향 예약, 스페이스 연막, P 일시정지, M 음소거", r.wasd && r.arrow && r.smoke === 1 && r.p === "paused" && r.p2 === "playing" && r.m === true && r.m2 === false, r);

// 10) 무작위 자동 플레이
r = await page.evaluate(() => {
  const t = __t, out = { bad: [], deaths: 0, overs: 0, maxRound: 1, flags: 0, spins: 0, steps: 0 };
  t.sfx.setMuted(true); t.start();
  let lastLives = 3, lastCollected = 0;
  for (let i = 0; i < 60000; i++) {
    const s = t.s;
    if (s.state === "over") { out.overs++; t.start(); lastLives = 3; lastCollected = 0; continue; }
    if (i % 23 === 0) t.steerInput(Math.floor(Math.random() * 4));
    if (i % 97 === 0) t.smoke();
    t.update(1 / 60); out.steps++;
    const a = t.s, p = t.pos(a.pl), MW = t.MW;
    if (!isFinite(p.x) || !isFinite(p.y)) out.bad.push("nan");
    else {
      if (a.map[Math.round(p.y) * MW + Math.round(p.x)] !== 1) out.bad.push("player off road");
      if (Math.abs(p.x - Math.round(p.x)) > 1e-6 && Math.abs(p.y - Math.round(p.y)) > 1e-6) out.bad.push("player off center line");
    }
    for (const e of a.foes) { const q = t.pos(e), c = Math.round(q.y) * MW + Math.round(q.x); if (a.map[c] !== 1 || a.rocks.has(c)) out.bad.push("foe off road"); if (e.spin > 0) out.spins++; }
    if (a.fuel < 0 || a.fuel > 100) out.bad.push("fuel " + a.fuel);
    if (a.lives < 0 || a.lives > 3 || a.collected > 10) out.bad.push("counts");
    if (a.particles.length > 200) out.bad.push("particles");
    if (a.lives < lastLives) out.deaths++; lastLives = a.lives;
    if (a.collected > lastCollected) out.flags += a.collected - lastCollected; lastCollected = a.collected;
    out.maxRound = Math.max(out.maxRound, a.round);
    if (out.bad.length > 20) break;
  }
  t.sfx.setMuted(false); t.set({ state: "paused" });
  out.badN = out.bad.length; out.bad = [...new Set(out.bad)].slice(0, 5); out.spins = out.spins > 0;
  return out;
});
ok("무작위 자동 플레이 60,000틱: 차량이 항상 도로 중앙선 위, 값 이상 없음", r.badN === 0 && r.deaths > 5 && r.flags > 0, r);
console.log("      " + JSON.stringify(r));

// 11) 화면 캡처용 실제 장면
await page.evaluate(() => { const t = __t; t.start(); for (let i = 0; i < 90; i++) t.update(1 / 60); t.smoke(); for (let i = 0; i < 20; i++) t.update(1 / 60); t.set({ state: "paused", fuel: 15 }); });
await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
await shot("chase-play.png");

// 12) 한국어
await page.evaluate(() => localStorage.setItem("gr.lang", JSON.stringify("ko")));
await page.cdp("Network.setBlockedURLs", { urls: [] });
await page.goto(B + "/chase/index.html");
r = await page.evaluate(() => ({ lang: document.documentElement.lang, h1: document.querySelector("h1").textContent, title: document.title, texts: [...document.querySelectorAll(".side span, #popStart p")].map(e => e.textContent), smoke: document.querySelector('[data-key="smoke"]').textContent, label: document.getElementById("btnMute").getAttribute("aria-label") }));
ok("한국어 화면", r.lang === "ko" && r.h1 === "야간 추격전" && r.title === "야간 추격전 - 게임방" && ["라운드", "점수", "최고 점수", "목숨", "연료"].every(s => r.texts.includes(s)) && r.smoke === "연막" && r.label === "소리" && r.texts.some(s => s.includes("깃발 10개")), r);
await page.goto(B + "/index.html");
r = await page.evaluate(() => ({ cards: [...document.querySelectorAll("a.card")].map(a => a.getAttribute("href") + ":" + a.querySelector("h2").textContent), best: document.getElementById("bestChase").textContent }));
ok("로비: 야간 추격전 카드", r.cards.length === __GAMES__ && r.cards[3] === "chase/index.html:야간 추격전", r);
await page.evaluate(() => { document.querySelector('a[href="chase/index.html"]').scrollIntoView({ block: "center" }); });
await shot("chase-lobby.png");
await page.evaluate(() => localStorage.removeItem("gr.lang"));

// 13) 휴대폰 화면
console.log("== 휴대폰 화면");
await mobile(true);
await load();
r = await page.evaluate(() => {
  const R = sel => { const b = document.querySelector(sel).getBoundingClientRect(); return { l: Math.round(b.left), t: Math.round(b.top), r: Math.round(b.right), b: Math.round(b.bottom), w: Math.round(b.width), h: Math.round(b.height) }; };
  const keys = [...document.querySelectorAll(".pad .key")].map(k => { const b = k.getBoundingClientRect(); return { key: k.dataset.key, x: Math.round(b.left), y: Math.round(b.top), h: Math.round(b.height) }; });
  return { touch: document.body.classList.contains("touch"), pad: R(".pad"), padDisplay: getComputedStyle(document.querySelector(".pad")).display, cv: R("#field"), side: R(".side"), radar: R("#radar"), fuel: R(".fuel"), keys, vw: innerWidth, vh: innerHeight, scrollH: document.documentElement.scrollHeight, scrollW: document.documentElement.scrollWidth,
    hint: getComputedStyle(document.querySelector("#popStart .keys-touch")).display };
});
const K = Object.fromEntries(r.keys.map(k => [k.key, k]));
ok("휴대폰: 정보 패널이 위, 주행 화면이 아래, 패드가 맨 아래에 겹치지 않게 배치", r.touch && r.padDisplay === "grid" && r.side.b <= r.cv.t && r.cv.b <= r.pad.t && r.pad.b <= r.vh && r.scrollH <= r.vh && r.scrollW <= r.vw && r.cv.w === r.cv.h && r.cv.w >= 300 && r.hint === "block", r);
ok("휴대폰: 십자 패드 + 연막 버튼", r.keys.length === 5 && K.up.y < K.left.y && K.smoke.y === K.up.y && K.smoke.x > K.up.x && K.left.x < K.down.x && K.down.x < K.right.x && K.left.y === K.right.y, r.keys);
console.log("      배치: " + JSON.stringify({ side: r.side, radar: r.radar, cv: r.cv, pad: r.pad }));
await shot("m-chase-start.png");
await tap("#btnStart");
await page.waitForFunction(() => __t.s.state === "playing", undefined, { timeout: 5000 });
r = await page.evaluate(() => { const pl = __t.s.pl; return { dir: pl.dir, n: __t.s.smokes.length }; });
const sideKey = ["up", "right", "down", "left"][(r.dir + 1) % 4];
await tap(`.key[data-key="${sideKey}"]`);
const want = await page.evaluate(() => __t.s.pl.want);
await tap('.key[data-key="smoke"]');
const n2 = await page.evaluate(() => __t.s.smokes.length);
ok("휴대폰: 패드로 조향 예약, 연막 버튼으로 연막", (want === (r.dir + 1) % 4 || want === -1) && n2 >= 1, { r, want, n2, sideKey });
await sleep(700);
await shot("m-chase.png");
await tap("#btnPause");
ok("휴대폰: 일시정지 버튼", await page.evaluate(() => __t.s.state === "paused") && await shown("popPause"));

await page.evaluate(() => { ["lang", "chase.best", "chase.mute"].forEach(k => localStorage.removeItem("gr." + k)); sessionStorage.clear(); });
await mobile(false);
await page.cdp("Network.setBlockedURLs", { urls: [] });
await page.cdp("Network.setCacheDisabled", { cacheDisabled: false });
console.log(`\nRESULT: ${pass} passed, ${fail} failed`);
await task.finish({ keep: [] });
