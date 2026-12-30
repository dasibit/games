// 성 지키기 시험: python3 tests/runner.py castle
const task = await createTaskSpace("game room castle __RUN__");
const page = await task.newPage();
const B = "http://127.0.0.1:__PORT__", SHOT = "__SHOT__/";
let pass = 0, fail = 0;
const ok = (name, cond, info) => { cond ? pass++ : fail++; console.log((cond ? "PASS  " : "FAIL  ") + name + (cond ? "" : "  " + JSON.stringify(info))); };
const sleep = ms => page.evaluate(ms => new Promise(r => setTimeout(r, ms)), ms);
const mouse = (type, x, y) => page.cdp("Input.dispatchMouseEvent", { type, x, y, button: "left", buttons: type === "mousePressed" ? 1 : 0, clickCount: 1 });
const clickAt = async p => { await mouse("mousePressed", p.x, p.y); await mouse("mouseReleased", p.x, p.y); };
const center = sel => page.evaluate(sel => { const el = document.querySelector(sel); el.scrollIntoView({ block: "center" }); const r = el.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; }, sel);
const click = async sel => clickAt(await center(sel));
const cellAt = (c, r) => page.evaluate(([c, r]) => { const b = document.getElementById("field").getBoundingClientRect(); return { x: b.left + (c + 0.5) * b.width / 9, y: b.top + (r + 0.5) * b.height / 11 }; }, [c, r]);
const touch = (type, p) => page.cdp("Input.dispatchTouchEvent", { type, touchPoints: p ? [{ x: p.x, y: p.y, id: 1 }] : [] });
const tap = async p => { await touch("touchStart", p); await touch("touchEnd"); };
const shot = async name => { try { await page.screenshot({ path: SHOT + name }); } catch (e) { console.log("shot failed", name); } };
const KEYS = ["lang", "castle.unlocked"];
const HOOK = `
  const sim = sec => { for (let i = 0, n = Math.round(sec * 60); i < n; i++) step(STEP); };
  const put = (kind, c, r, lv = 1) => { gold += 9999; choose(c, r); build(kind); for (let i = 1; i < lv; i++) { choose(c, r); upgrade(); } gold -= 9999; sel = null; refresh(); return towerAt(c, r); };
  const foe = (kind, d, hp = 100) => { const road = roads[0], e = { kind, road, d, hp, max: hp, slowT: 0, slow: 1, face: 1, born: clock, ...at(road, d) }; foes.push(e); return e; };
  const field = s => { startStage(s); wave = 1; running = true; queue = ['slime']; spawnT = 999; };       // 새 적이 나오지 않는 웨이브
  // 화면 갱신 속도를 바꿔 가며 프레임을 직접 돌린다
  const frames = (sec, hz) => { const raf = window.requestAnimationFrame, hold = window.__hold; window.requestAnimationFrame = () => {}; window.__hold = false; rest = 0; let t = last; for (let i = 0; i < sec * hz; i++) frame(t += 1000 / hz); window.requestAnimationFrame = raf; window.__hold = hold; };
  // 자동 조작 셋. 난수를 정해 두어 늘 같은 결과가 나온다
  let dots = [], luck = 1;
  const rnd = n => Math.floor((luck = luck * 16807 % 2147483647) / 2147483647 * n);
  const sees = (x, y, R) => dots.flatMap((p, i) => Math.hypot(p.x - x, p.y - y) <= R ? [i] : []), slowOf = lv => TOWERS.frost.slow - (lv - 1) * 0.1;
  const free = () => { const out = []; for (let c = 0; c < COLS; c++) for (let r = 0; r < ROWS; r++) if (canBuild(c, r)) out.push([c, r]); return out; };
  const raise = t => { sel = [t.c, t.r]; upgrade(); sel = null; };
  // 잘함: 길이 보이는 정도, 앞으로 올 적, 값을 견주어 가장 쓸모 있는 것을 짓거나 강화한다
  const good = only => () => {
    for (let guard = 0; guard < 30; guard++) {
      const mix = {}; let sum = 0;
      for (let w = Math.max(1, wave + (running ? 0 : 1)); w <= Math.min(WAVE_MAX, wave + 2); w++) for (const k of makeWave(stage, w)) { mix[k] = (mix[k] || 0) + FOES[k].hp; sum += FOES[k].hp; }
      const power = (kind, lv) => { const k = TOWERS[kind]; let f = 0; for (const e in mix) if (!(k.ground && FOES[e].fly)) f += mix[e] / sum * (FOES[e].fly && k.air || 1) * (FOES[e].armor && !k.pierce ? 1 - FOES[e].armor : 1); return k.rate * k.dmg * POWER ** (lv - 1) * f * (kind === 'cannon' ? 2 : kind === 'bolt' ? 1.97 : 1); };
      const heat = dots.map(() => 0), cold = dots.map(() => 1);
      for (const t of towers) for (const i of sees(t.x, t.y, reach(t))) if (t.kind === 'frost') cold[i] = Math.min(cold[i], slowOf(t.lv)); else heat[i] += power(t.kind, t.lv);
      const worth = (kind, lv, x, y, R) => kind === 'frost' ? sees(x, y, R).reduce((a, i) => a + heat[i] * Math.max(0, 1 / slowOf(lv) - 1 / cold[i]) * 0.6, 0) : sees(x, y, R).length * power(kind, lv);
      const acts = [];
      for (const kind of only) for (const [c, r] of free()) acts.push({ v: worth(kind, 1, (c + 0.5) * CELL, (r + 0.5) * CELL, TOWERS[kind].range * CELL) / TOWERS[kind].cost, cost: TOWERS[kind].cost, go() { sel = [c, r]; build(kind); } });
      for (const t of towers) if (t.lv < LV_MAX) acts.push({ v: (worth(t.kind, t.lv + 1, t.x, t.y, reach(t) + REACH * CELL) - (t.kind === 'frost' ? 0 : worth(t.kind, t.lv, t.x, t.y, reach(t)))) / upCost(t), cost: upCost(t), go() { raise(t); } });
      acts.sort((a, b) => b.v - a.v);
      const can = acts.find(a => a.cost <= gold);
      if (!can || acts[0].v > can.v * 1.35) return;          // 조금 더 모아 살 것이 훨씬 나으면 기다린다
      can.go();
    }
  };
  // 보통: 길이 제법 보이는 자리에 이것저것 짓고 가끔 강화한다. 서투름(poor): 길 옆 아무 데나 짓고 거의 강화하지 않는다
  const plain = poor => () => {
    for (let guard = 0; guard < 30; guard++) {
      const ups = towers.filter(t => t.lv < LV_MAX && upCost(t) <= gold);
      if (ups.length && rnd(100) < (poor ? 15 : towers.length < 4 ? 0 : 50)) { raise(ups[rnd(ups.length)]); continue; }
      const kinds = KINDS.filter(k => TOWERS[k].cost <= gold && (poor || towers.length >= 2 || k !== 'frost'));
      if (!kinds.length) return;
      const kind = kinds[rnd(kinds.length)], R = TOWERS[kind].range * CELL;
      const spots = poor ? free().filter(([c, r]) => [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([x, y]) => blocked.has((c + x) + ',' + (r + y))))
        : free().map(q => [sees((q[0] + 0.5) * CELL, (q[1] + 0.5) * CELL, R).length, q]).sort((a, b) => b[0] - a[0]).map(q => q[1]);
      if (!spots.length) return;
      sel = spots[rnd(poor ? spots.length : Math.ceil(spots.length * 0.3))]; build(kind);
    }
  };
  const bot = (s, think = good(KINDS)) => {
    startStage(s);
    dots = roads.flatMap(r => { const out = []; for (let d = 0; d < r.len - GATE; d += 20) out.push(at(r, d)); return out; });
    for (let i = 0; state === 'playing' && i < 60 * 1500; i++) { if (!running) { think(); startWave(); } else if (i % 120 === 0) think(); step(STEP); }
    return { win: state === 'clear', wave, lives, kinds: new Set(towers.map(t => t.kind)).size };
  };
  const wins = (think, n) => STAGES.map((_, i) => { let w = 0; for (let k = 0; k < n; k++) w += bot(i + 1, think).win; return w; });
  window.__t = { ev: c => eval(c) };
`;
const load = async (clear = true) => {
  await page.cdp("Network.setBlockedURLs", { urls: [] });
  await page.goto(B + "/castle/index.html");
  await page.evaluate(async ({ keys, clear }) => { if (clear) keys.forEach(k => localStorage.removeItem("gr." + k)); sessionStorage.src = await (await fetch("game.js", { cache: "no-store" })).text(); }, { keys: KEYS, clear });
  await page.cdp("Network.setBlockedURLs", { urls: ["*/castle/game.js"] });
  await page.reload();
  await page.evaluate(hook => {
    window.__errs = []; addEventListener("error", e => __errs.push(String(e.message)));
    window.__v = []; Object.defineProperty(navigator, "vibrate", { value: p => { __v.push(p); return true; }, configurable: true });
    const loop = "rest -= STEP) step(STEP);", src = sessionStorage.src;
    if (!src.includes(loop)) throw new Error("loop patch failed");
    const patched = src.replace(loop, "rest -= STEP) if (!window.__hold) step(STEP);").replace(/refresh\(\);\s*showSelect\(\);\s*requestAnimationFrame\(frame\);\s*\}\)\(\);\s*$/, m => hook + m);
    if (!patched.includes("window.__t")) throw new Error("patch failed");
    window.__hold = true;                    // 시간은 시험이 직접 흘린다
    (0, eval)(patched);                      // 게임 원본을 그대로 실행하고 시험 도구만 덧붙인다
  }, HOOK);
  await sleep(250);
};
const C = code => page.evaluate(c => __t.ev(c), `(() => { ${code} })()`);
const key = (code, repeat = false) => page.evaluate(({ code, repeat }) => !dispatchEvent(new KeyboardEvent("keydown", { code, repeat, bubbles: true, cancelable: true })), { code, repeat });
const pop = id => page.evaluate(id => document.getElementById(id).classList.contains("show"), id);
const text = (...ids) => page.evaluate(ids => ids.map(id => document.getElementById(id).textContent).join("|"), ids);
const screen = async (width, height, touchOn) => {
  await page.cdp("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: touchOn ? 2 : 1, mobile: false });
  await page.cdp("Emulation.setTouchEmulationEnabled", touchOn ? { enabled: true, maxTouchPoints: 5 } : { enabled: false });
};
await page.cdp("Network.enable");
await page.cdp("Network.setCacheDisabled", { cacheDisabled: true });
await screen(1280, 800, false);

console.log("== 성 지키기");
await load();
let r = await page.evaluate(() => {
  const b = [...document.querySelectorAll("#levels button")], box = document.querySelector("#popSelect .pop").getBoundingClientRect(), shop = [...document.querySelectorAll("#shop .key")];
  return { title: document.title, show: document.getElementById("popSelect").classList.contains("show"), n: b.length, open: b.filter(x => !x.disabled).length, fit: box.top >= 0 && box.bottom <= innerHeight, guide: document.querySelectorAll("#guide figure").length, shop: shop.map(k => k.textContent).join(), low: Math.max(...shop.map(k => k.getBoundingClientRect().bottom)) <= innerHeight, errs: __errs };
});
ok("첫 화면: 단계 10개 가운데 1단계만 열림, 탑 네 종류 안내, 창과 버튼이 화면 안에 있음", r.title === "Hold the Castle - Game Room" && r.show && r.n === 10 && r.open === 1 && r.fit && r.guide === 4 && r.shop === "Archer50,Cannon90,Frost60,Thunder110" && r.low && !r.errs.length, r);
await shot("castle-menu.png");

// 길과 웨이브
r = await C(`
  const bad = [], free = [];
  for (let s = 1; s <= STAGES.length; s++) {
    startStage(s);
    for (const text of STAGES[s - 1].roads) {
      const p = text.split(' ').map(q => q.split(',').map(Number)), end = p[p.length - 1];
      if (end.join() !== '4,10' || p.some(([c, r], i) => i && (c !== p[i - 1][0]) === (r !== p[i - 1][1])) || p.slice(1).some(([c, r]) => c < 0 || c >= COLS || r < 0 || r >= ROWS) || !(p[0][0] < 0 || p[0][0] >= COLS || p[0][1] < 0)) bad.push(s);
    }
    let n = 0; for (let c = 0; c < COLS; c++) for (let r = 0; r < ROWS; r++) n += canBuild(c, r);
    free.push(n);
  }
  return { bad, free };`);
ok("길 10개: 판 밖에서 들어와 가로세로로만 꺾이고 성에서 끝나며, 탑 지을 칸이 40칸 넘게 남음", !r.bad.length && r.free.length === 10 && Math.min(...r.free) >= 40, r);
r = await C(`
  const all = STAGES.map((_, i) => Array.from({ length: WAVE_MAX }, (_, w) => makeWave(i + 1, w + 1))), has = (s, k) => all[s - 1].some(w => w.includes(k));
  const bulk = w => w.filter(k => k !== 'golem').reduce((a, k) => a + FOES[k].bulk, 0);
  return { boss: all.every(st => st.every((w, i) => w.filter(k => k === 'golem').length === (i === 9 ? 1 : 0))), first: [has(1, 'beetle'), has(1, 'bat'), has(2, 'beetle'), has(2, 'bat'), has(3, 'bat')].join(), grow: all.every(st => st.every((w, i) => Math.abs(bulk(w) - (CROWD + CROWD_UP * i)) < 1.8)), sizes: all[0].map(w => w.length).join(' ') };`);
ok("웨이브: 마지막에만 대장, 딱정벌레는 2단계·박쥐는 3단계부터, 양은 웨이브마다 늘어남", r.boss && r.first === "false,false,true,false,true" && r.grow, r);

// 짓기, 강화, 팔기
r = await C(`
  startStage(1); const out = [];
  build('bow'); out.push(towers.length, note === GR.t('pickCell'));                    // 고른 칸이 없으면 짓지 않는다
  choose(1, 1); out.push(sel); choose(4, 10); out.push(sel); choose(3, 3); out.push(sel.join('.')); // 길과 성은 고를 수 없다
  build('bow'); out.push(towers.length, gold, sel);
  choose(5, 3); build('bolt'); out.push(towers.length, note === GR.t('needGold'), gold); // 금이 모자라면 짓지 않는다
  build('cannon'); out.push(towers.length, gold);
  choose(3, 3); build('frost'); out.push(towers.length);                                // 이미 탑이 있는 칸
  return out.map(String).join();`);
ok("풀밭에만 짓고, 길·성·탑 위에는 못 지으며, 금이 모자라면 알림만 뜸", r === "0,true,null,null,3.3,1,100,null,1,true,100,2,10,2", r);
r = await C(`
  startStage(1); const t = put('bow', 3, 3), out = []; gold = 200; choose(3, 3);
  const r1 = reach(t); out.push(document.getElementById('shop').hidden, document.getElementById('upCost').textContent, document.getElementById('sellGold').textContent);
  upgrade(); out.push(t.lv, gold, Math.round(reach(t) - r1)); gold = 80; upgrade(); out.push(t.lv, note === GR.t('needGold')); gold = 85; upgrade(); out.push(t.lv, gold, document.getElementById('upCost').textContent); gold = 999; upgrade(); out.push(t.lv, gold);
  sell(); out.push(towers.length, gold - 999, document.getElementById('shop').hidden, canBuild(3, 3));
  return out.join();`);
ok("강화는 3단계까지(값 50·85), 팔면 들인 금 185의 70%를 돌려받음", r === "true,-50,+35,2,150,8,2,true,3,0,MAX,3,999,0,130,false,true", r);

// 싸움 규칙
r = await C(`
  field(3);
  const one = (tower, kind) => { towers = []; foes = []; shots = []; const e = foe(kind, 300, 1000); fire({ kind: tower, x: e.x, y: e.y + 20, lv: 1 }, TOWERS[tower], e); for (const s of shots) { s.tx = e.x; s.ty = e.y; land(s); } return Math.round(1000 - e.hp); };
  return ['bow', 'cannon', 'bolt'].map(t => ['slime', 'beetle', 'bat'].map(k => one(t, k)).join('/')).join(' ');`);
ok("화살은 하늘에 2배·갑옷에 막힘, 대포는 하늘을 못 맞힘, 번개는 갑옷을 무시", r === "10/3/20 40/12/0 22/22/22", r);
r = await C(`
  field(1); const t = put('cannon', 6, 2), a = foe('bat', 400), b = foe('slime', 380), c = foe('slime', 340);
  const p1 = pick(t, TOWERS.cannon) === b; const q = put('bow', 5, 2), p2 = pick(q, TOWERS.bow) === a;
  t.cd = 0; q.cd = 99; const far = foe('slime', 100); sim(0.6);
  return [p1, p2, a.hp === 100, b.hp < 100, c.hp < 100, far.hp === 100].join();`);
ok("사거리 안에서 성에 가장 가까운 적을 노리고, 대포는 둘레의 적까지 함께 맞힘", r === "true,true,true,true,true,true", r);
r = await C(`
  field(1); const e = foe('slime', 200, 1000), out = [];
  hit(e, 0, TOWERS.frost, 1); let d = e.d; sim(1); out.push(((e.d - d) / 42).toFixed(2)); hit(e, 0, TOWERS.frost, 3); d = e.d; sim(1); out.push(((e.d - d) / 42).toFixed(2));
  sim(SLOW_T); d = e.d; sim(1); out.push(((e.d - d) / 42).toFixed(2)); hit(e, 0, TOWERS.frost, 1); d = e.d; sim(1); out.push(((e.d - d) / 42).toFixed(2));
  return out.join();`);
ok("얼음은 걸음을 절반으로(3단계는 0.3배로) 늦추고, 1.6초 뒤 풀림", r === "0.50,0.30,1.00,0.50", r);
r = await C(`
  field(1); const l = [300, 270, 240, 210, 100].map(d => foe('slime', d, 100));
  fire(put('bolt', 5, 2), TOWERS.bolt, l[0]); return l.map(e => Math.round(100 - e.hp)).join();`);
ok("번개는 가까운 적 둘에게만 차례로 약해지며 옮겨붙음", r === "22,15,11,0,0", r);
r = await C(`
  startStage(1); startWave(); queue = []; const g = gold; hit(foe('slime', 100, 5), 10, TOWERS.bow, 1); const g2 = gold; __v.length = 0;
  foe('slime', roads[0].len - GATE - 1); sim(0.1); const a = [lives, __v.join('.')]; const over = running; const b = gold - g2;
  return [g2 - g, ...a, over, b].join();`);
ok("적을 잡으면 금 5, 성에 닿으면 목숨 1과 짧은 진동, 웨이브가 끝나면 보너스 금", r === "5,9,80,false,24", r);
r = await C(`
  startStage(1); wave = 9; startWave(); queue = []; __v.length = 0; foe('golem', roads[0].len - GATE - 1); sim(0.1); const a = lives; state = 'playing'; running = true; queue = ['slime']; spawnT = 999;
  foe('golem', roads[0].len - GATE - 1); sim(0.1); const b = [lives, state, __v.join('.'), document.getElementById('popOver').classList.contains('show')]; sim(1.2);
  return [a, ...b, state, document.getElementById('popOver').classList.contains('show'), document.getElementById('overWave').textContent].join();`);
ok("대장은 목숨 5를 깎고, 목숨이 다하면 긴 진동 뒤 결과 창", r === "5,0,fallen,80.400,false,over,true,10", r);
await sleep(120); await shot("castle-over.png");

// 단계 끝내기
r = await C(`
  GR.store.set('castle.unlocked', 1); startStage(1); const seen = [];
  for (let w = 1; w <= 10; w++) { startWave(); seen.push(wave); sim(0.1); queue = []; foes = []; sim(0.1); if (w < 10) seen.push(state + running); }
  return { seen: seen.join(' '), state, pop: document.getElementById('popClear').classList.contains('show'), title: document.getElementById('clearTitle').textContent, lives: document.getElementById('clearLives').textContent, next: document.getElementById('btnNext').hidden, saved: GR.store.get('castle.unlocked') };`);
ok("웨이브 10개를 막으면 단계 클리어, 남은 목숨을 보여 주고 다음 단계가 열림", r.seen === [1, 2, 3, 4, 5, 6, 7, 8, 9].map(w => w + " playingfalse").join(" ") + " 10" && r.state === "clear" && r.pop && r.title === "Stage 1 Clear" && r.lives === "10" && !r.next && r.saved === 2, r);
await sleep(120); await shot("castle-clear.png");
await click("#btnNext");
ok("다음 단계 버튼(실제 클릭)", await C(`return [state, stage, wave, gold, lives, towers.length].join()`) === "playing,2,0,150,10,0" && !(await pop("popClear")), 0);
r = await C(`startStage(10); wave = 9; startWave(); queue = []; sim(0.1); const a = [document.getElementById('clearTitle').textContent, document.getElementById('btnNext').hidden, GR.store.get('castle.unlocked')]; startStage(1); wave = 9; startWave(); queue = []; sim(0.1); return [...a, GR.store.get('castle.unlocked')].join()`);
ok("마지막 단계는 모든 단계 클리어, 앞 단계를 다시 깨도 기록이 줄지 않음", r === "All Stages Clear,true,10,10", r);

// 화면 갱신 속도와 두 배 속도
r = await C(`
  const run = (hz, f) => { startStage(1); fast = f; for (const [k, c, r] of [['bow', 2, 2], ['cannon', 5, 2]]) put(k, c, r); clock = 0; startWave(); frames(8, hz); return [clock.toFixed(1), foes.length, foes.reduce((a, e) => a + e.d, 0).toFixed(0), gold].join('/'); };
  const out = [run(60, false), run(30, false), run(144, false), run(60, true)]; fast = false; return out;`);
ok("화면이 30·60·144번 갱신돼도 같은 결과, 빠르게는 시간이 두 배", r[0].split("/")[0] === "8.0" && Math.abs(r[1].split("/")[2] - r[0].split("/")[2]) < 12 && Math.abs(r[2].split("/")[2] - r[0].split("/")[2]) < 12 && r[1].split("/")[1] === r[0].split("/")[1] && r[3].startsWith("16.0/"), r);

// 균형: 자동 조작
r = await C(`return { best: STAGES.map((_, i) => bot(i + 1)), none: bot(1, () => {}), bow: bot(10, good(['bow'])), bolt: bot(10, good(['bolt'])), cannon: bot(5, good(['cannon'])) }`);
console.log("      잘하는 자동 조작의 남은 목숨:", r.best.map(b => b.win ? b.lives : "x" + b.wave).join(" "));
ok("균형: 여러 탑을 섞으면 10단계를 모두 막고, 아무것도 안 짓거나 한 종류만 지으면 막지 못함", r.best.every(b => b.win && b.kinds >= 2) && !r.none.win && r.none.wave <= 2 && !r.bow.win && r.bow.wave >= 6 && !r.bolt.win && !r.cannon.win, r);
r = await C(`return { normal: wins(plain(false), 6), poor: wins(plain(true), 6) }`);
console.log("      6판 가운데 이긴 판(1→10단계): 보통", r.normal.join(" "), "/ 서투름", r.poor.join(" "));
const sum = a => a.reduce((x, y) => x + y, 0);
ok("균형: 서투른 사람도 첫 단계는 거의 이기고, 뒤로 갈수록 어려워짐", r.poor[0] >= 5 && r.normal[0] === 6 && sum(r.normal) >= 36 && sum(r.normal) <= 57 && sum(r.poor) >= 13 && sum(r.poor) < sum(r.normal) - 8 && sum(r.poor.slice(5)) < sum(r.poor.slice(0, 5)) && sum(r.normal.slice(5)) < sum(r.normal.slice(0, 5)), r);

// 실제 클릭으로 하기
await C(`GR.store.set('castle.unlocked', 3); showSelect(); return 1`);
await click("#levels button:nth-child(1)");
const s0 = [await C(`return [state, stage].join()`), await text("gold", "wave", "lives", "tip", "btnWave", "btnSpeed")];
await clickAt(await cellAt(2, 2)); const s1 = [await C(`return sel.join()`), await text("tip")];
await sleep(100); await shot("castle-pick.png");
await click('#shop [data-kind="bow"]'); const s2 = [await C(`return towers.map(t => [t.kind, t.c, t.r].join('.')).join()`), await text("gold"), await page.evaluate(() => [document.getElementById("tip").hidden, document.getElementById("next").hidden].join())];
ok("실제 클릭: 단계 → 풀밭 칸 → 탑 버튼으로 짓기, 그 뒤에는 다음에 올 적을 보여 줌", s0.join() === "playing,1,150|0/10|10|Pick a grass cell to build on|▶ Wave 1|x1" && s1.join() === "2,2,Choose a tower" && s2.join() === "bow.2.2,100,true,false", { s0, s1, s2 });
await clickAt(await cellAt(2, 2)); const c1 = [await text("tip", "upCost", "sellGold"), await page.evaluate(() => [document.getElementById("shop").hidden, document.getElementById("care").hidden].join())];
await click("#btnUp"); const c2 = await C(`return [towers[0].lv, gold].join()`);
await clickAt(await cellAt(2, 2)); const c3 = await C(`return String(sel)`);
await clickAt(await cellAt(2, 2)); await click("#btnSell"); const c4 = await C(`return [towers.length, gold, document.getElementById('shop').hidden].join()`);
ok("실제 클릭: 탑을 누르면 강화·팔기, 한 번 더 누르면 닫힘", c1.join() === "Archer Lv 1\nFast, strong on flyers|-50|+35,true,false" && c2 === "2,50" && c3 === "null" && c4 === "0,120,false", { c1, c2, c3, c4 });
await click("#btnSpeed"); await click("#btnWave"); r = [await C(`return [fast, running, wave].join()`), await text("btnSpeed", "wave"), await page.evaluate(() => document.getElementById("btnWave").classList.contains("off"))];
await click("#btnWave"); r.push(await C(`return wave`)); await click("#btnSpeed"); r.push(await C(`return fast`));
ok("웨이브 시작·빠르게 버튼, 웨이브 중에 다시 눌러도 그대로", r.join() === "true,true,1,x2|1/10,true,1,false", r);

// 키보드
await C(`startStage(1); cursor = [4, 5]; return 1`);
const k = [];
k.push(await key("ArrowRight"), await C(`return sel.join('.')`));                        // 처음에는 기억한 칸부터
await key("ArrowRight"); k.push(await C(`return sel.join('.')`)); await key("ArrowUp"); k.push(await C(`return sel.join('.')`));   // (5,4)는 길이라 건너뛴다
await key("Digit1"); k.push(await C(`return towers.length + '.' + gold`)); await key("ArrowUp"); await key("ArrowUp"); await key("ArrowDown"); k.push(await C(`return sel.join('.')`));
await C(`gold = 500; choose(5, 3); return 1`); await key("KeyU"); k.push(await C(`return towers[0].lv`)); await key("KeyX"); k.push(await C(`return towers.length`));
await key("KeyF"); k.push(await C(`return fast`)); await key("KeyF"); k.push(await key("Space"), await C(`return running + '.' + wave`)); await key("Space", true);
ok("키보드: 방향키로 길을 건너뛰며 고르기, 1 짓기, U 강화, X 팔기, F 빠르게, 스페이스 웨이브", k.join() === "true,4.5,5.5,5.3,1.100,5.3,2,0,true,true,true.1", k);

// 일시정지
await C(`startStage(1); put('bow', 2, 2); startWave(); sim(2); return 1`);
await click("#btnPause");
r = [await C(`const d = foes[0].d; sim(1); choose(3, 3); build('bow'); startWave(); return [state, foes[0].d === d, towers.length, wave].join()`), await pop("popPause")];
await sleep(100); await shot("castle-pause.png");
await click("#btnResume"); r.push(await C(`return state`));
for (const c of ["KeyP", "Space", "Escape", "KeyP"]) { await key(c); r.push(await C(`return state`)); }
await page.evaluate(() => { Object.defineProperty(document, "hidden", { value: true, configurable: true }); document.dispatchEvent(new Event("visibilitychange")); delete document.hidden; });
r.push(await C(`return state`), await pop("popPause"));
ok("일시정지 버튼·P·Esc·스페이스, 다른 탭으로 가면 저절로 멈춤", r.join() === "paused,true,1,1,true,playing,paused,playing,paused,playing,paused,true", r);
await click("#popPause [data-retry]"); r = [await C(`return [state, wave, towers.length, gold].join()`)]; await C(`setPaused(true); return 1`); await click("#popPause [data-select]"); r.push(await C(`return state`), await pop("popSelect"));
ok("일시정지 창의 다시 하기·단계 선택 버튼", r.join() === "playing,0,0,150,select,true", r);
r = await page.evaluate(() => __errs);
ok("실행 중 페이지 오류 없음", r.length === 0, r);

// 화면 캡처
await C(`startStage(1); put('bow', 2, 2, 2); put('cannon', 5, 2); put('frost', 4, 3, 2); put('bolt', 6, 5, 3); put('bow', 3, 6); wave = 5; startWave(); sim(8.6); return 1`); await sleep(120); await shot("castle-play.png");
await C(`startStage(9); put('bolt', 5, 3, 3); put('cannon', 6, 6, 2); put('frost', 5, 6, 2); put('bow', 3, 3, 3); put('bow', 2, 8, 2); lives = 3; wave = 9; startWave(); sim(17); choose(5, 3); return 1`); await sleep(120); await shot("castle-boss.png");

console.log("== 한국어와 로비");
await page.evaluate(() => { localStorage.setItem("gr.lang", JSON.stringify("ko")); localStorage.setItem("gr.castle.unlocked", "7"); });
await page.cdp("Network.setBlockedURLs", { urls: [] });
await page.goto(B + "/castle/index.html");
await sleep(300);
r = await page.evaluate(() => ({ title: document.title, goal: document.querySelector("[data-i18n=castleGoal]").textContent, shop: document.querySelector("#shop .key").textContent, guide: document.getElementById("guide").textContent, wave: document.getElementById("btnWave").textContent, open: [...document.querySelectorAll("#levels button")].filter(b => !b.disabled).length }));
ok("한국어: 제목·설명·탑 이름, 저장된 단계까지 열림", r.title === "성 지키기 - 게임방" && r.goal.includes("탑을 세워") && r.shop === "활 탑50" && r.guide.includes("갑옷을 뚫고") && r.wave === "▶ 웨이브 1" && r.open === 7, r);
await page.goto(B + "/index.html");
await sleep(300);
r = await page.evaluate(() => ({ cards: [...document.querySelectorAll("a.card")].map(a => a.getAttribute("href") + ":" + a.querySelector("h2").textContent), reach: document.getElementById("reachCastle").textContent }));
ok("로비: 성 지키기 카드(15번째)와 도달 단계", r.cards.length === __GAMES__ && r.cards[14] === "castle/index.html:성 지키기" && r.reach === "7", r);

console.log("== 휴대폰 화면");
await screen(390, 844, true);
await load(false);
await shot("m-castle-menu.png");
const layout = () => page.evaluate(() => {
  const q = s => { const b = document.querySelector(s).getBoundingClientRect(); return { l: b.left, t: b.top, r: b.right, b: b.bottom, w: b.width, h: b.height }; };
  return { cv: q("#field"), cmd: q(".cmd"), wave: q("#btnWave"), shop: q("#shop"), keys: [...document.querySelectorAll("#shop .key")].map(k => k.getBoundingClientRect().width), scrollW: document.documentElement.scrollWidth, scrollH: document.documentElement.scrollHeight, vw: innerWidth, vh: innerHeight };
});
const fits = q => q.cv.l >= 0 && q.cv.r <= q.vw && q.cv.b <= q.cmd.t + 1 && q.cmd.b <= q.shop.t + 1 && q.wave.r <= q.vw && q.shop.b <= q.vh && Math.min(...q.keys) >= 70 && q.scrollW <= q.vw && q.scrollH <= q.vh;
await C(`startStage(5); return 1`);
r = await layout();
ok("휴대폰: 판·웨이브 줄·탑 버튼이 넘침 없이 들어가고, 칸 하나가 38px 이상", fits(r) && r.cv.w / 9 >= 38, r);
await tap(await cellAt(2, 2)); const t1 = await C(`return String(sel)`); await tap(await center('#shop [data-kind="cannon"]')); const t2 = await C(`return towers.map(t => t.kind).join() + gold`);
await tap(await cellAt(2, 2)); const t3 = await text("tip"); await tap(await center("#btnWave")); const t4 = await C(`return [running, wave].join()`);
ok("터치: 칸을 고르고 대포를 짓고, 탑을 고르고, 웨이브 시작", t1 === "2,2" && t2 === "cannon60" && t3.startsWith("대포 Lv 1") && t4 === "true,1", { t1, t2, t3, t4 });
await C(`put('bow', 4, 5, 2); put('frost', 2, 5, 2); put('bolt', 7, 5, 3); wave = 7; running = false; startWave(); sim(13); return 1`); await sleep(150); await shot("m-castle-play.png");
await screen(375, 667, true); await sleep(200);
r = await layout(); await C(`showSelect(); return 1`);
const box = await page.evaluate(() => { const b = document.querySelector("#popSelect .pop").getBoundingClientRect(), a = document.querySelector("#popSelect .pop-btns a").getBoundingClientRect(); return { t: b.top - 24, b: a.bottom, vh: innerHeight }; });
ok("작은 휴대폰(375×667)에서도 판과 버튼, 단계 선택 창이 다 보임", fits(r) && r.cv.w / 9 >= 32 && box.t >= 0 && box.b <= box.vh, { r, box });
await page.cdp("Emulation.setTouchEmulationEnabled", { enabled: false });
await page.cdp("Emulation.clearDeviceMetricsOverride");
await page.evaluate(keys => keys.forEach(k => localStorage.removeItem("gr." + k)), KEYS);

console.log(`\nRESULT: ${pass} passed, ${fail} failed`);
await task.finish({ keep: [] });
