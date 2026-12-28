// 물수제비 시험: python3 tests/runner.py skip
const task = await createTaskSpace("game room skip __RUN__");
const page = task.page("p1");
const B = "http://127.0.0.1:__PORT__", SHOT = "__SHOT__/";
let pass = 0, fail = 0;
const ok = (name, cond, info) => { cond ? pass++ : fail++; console.log((cond ? "PASS  " : "FAIL  ") + name + (cond ? "" : "  " + JSON.stringify(info))); };
const sleep = ms => page.evaluate(ms => new Promise(r => setTimeout(r, ms)), ms);
const center = sel => page.evaluate(sel => { const el = document.querySelector(sel); el.scrollIntoView({ block: "center" }); const r = el.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; }, sel);
const mouse = (type, p) => page.cdp("Input.dispatchMouseEvent", { type, x: p.x, y: p.y, button: "left", buttons: type === "mousePressed" ? 1 : 0, clickCount: 1 });
const click = async sel => { const c = await center(sel); await mouse("mousePressed", c); await mouse("mouseReleased", c); };
const touch = (type, p) => page.cdp("Input.dispatchTouchEvent", { type, touchPoints: p ? [{ x: p.x, y: p.y, id: 1 }] : [] });
const shot = async name => { try { await page.screenshot({ path: SHOT + name }); } catch (e) { console.log("shot failed", name); } };
const KEYS = ["lang", "skip.best", "skip.unlocked"];
const HOOK = `
  const sim = sec => { for (let i = 0, n = Math.round(sec / STEP); i < n; i++) step(STEP); };
  const throwIt = p => { down(); power = p; up(); };
  // 아이템·날씨 없이 시작
  const plain = () => { start(); spawnX = 1e9; weatherT = 1e9; };
  const toContact = () => { for (let i = 0; i < 900 && state === 'fly'; i++) { const c = nextContact(); if (c && c.t <= STEP * 1.5) return c.t; step(STEP); } return -1; };
  const before = sec => { for (let i = 0; i < 900 && state === 'fly'; i++) { const c = nextContact(); if (c && c.t <= sec) return; step(STEP); } };
  const gauss = () => Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(6.283 * Math.random());
  // 사람 흉내: 타이밍이 sigma초만큼 흔들리고(안개면 1.6배), 누른 뒤 잠깐 누르고 있는다
  const play = (sigma, p, press, max = 600) => {
    start(); throwIt(p);
    let err = gauss() * sigma, hop0 = 0, held = 0, tapped = false, t = 0;
    for (; t < max && (state === 'fly' || state === 'skim'); t += STEP) {
      if (hops !== hop0) { hop0 = hops; tapped = false; err = gauss() * sigma * (weather && weather.kind === 'fog' ? 1.6 : 1); }
      if (!tapped) {
        if (state === 'fly' && stone.vy > 0) { const c = nextContact(); if (c && err >= 0 && c.t <= err + STEP * 1.5) { down(); tapped = true; held = press; } }
        else if (state === 'skim' && clock - contactAt >= -err) { down(); tapped = true; held = press; }
      }
      if (holding && state === 'fly' && stone.vy < 0 && (held -= STEP) <= 0) up();
      step(STEP);
    }
    up();
    return { d: dist(), hops, why, t: Math.round(t), isles, alive: state !== 'sunk' };
  };
  window.__t = { ev: c => eval(c) };
`;
const load = async () => {
  await page.cdp("Network.setBlockedURLs", { urls: [] });
  await page.goto(B + "/skip/index.html");
  await page.evaluate(async keys => { keys.forEach(k => localStorage.removeItem("gr." + k)); sessionStorage.src = await (await fetch("game.js", { cache: "no-store" })).text(); }, KEYS);
  await page.cdp("Network.setBlockedURLs", { urls: ["*/skip/game.js"] });
  await page.reload();
  await page.evaluate(hook => {
    window.__errs = []; addEventListener("error", e => __errs.push(String(e.message)));
    const src = sessionStorage.src, loop = "rest -= STEP) step(STEP);";
    if (!src.includes(loop)) throw new Error("loop patch failed");
    const patched = src.replace(loop, "rest -= STEP) if (!window.__hold) step(STEP);").replace(/reset\(\);\s*hud\(\);\s*drawGuide\(\);\s*requestAnimationFrame\(frame\);\s*\}\)\(\);\s*$/, m => hook + m);
    if (!patched.includes("window.__t")) throw new Error("patch failed");
    window.__hold = true;                    // 시간은 시험이 직접 흘린다
    (0, eval)(patched);                      // 게임 원본을 그대로 실행하고 시험 도구만 덧붙인다
  }, HOOK);
  await sleep(250);
};
const C = code => page.evaluate(c => __t.ev(c), `(() => { ${code} })()`);
const key = (type, code, repeat = false) => page.evaluate(({ type, code, repeat }) => !dispatchEvent(new KeyboardEvent(type, { code, repeat, bubbles: true, cancelable: true })), { type, code, repeat });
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

console.log("== 물수제비 (거리 기록)");
await load();
let r = await page.evaluate(() => {
  const p = document.querySelector("#popStart .panel").getBoundingClientRect(), b = document.getElementById("btnStart").getBoundingClientRect();
  const drawn = [...document.querySelectorAll("[data-pic]")].filter(c => c.getContext("2d").getImageData(0, 0, c.width, c.height).data.some(v => v)).length;
  return { title: document.title, show: document.getElementById("popStart").classList.contains("show"), state: __t.ev("state"), drawn, top: p.top, bottom: b.bottom, vh: innerHeight, pad: getComputedStyle(document.querySelector(".pad")).display, stage: !!document.querySelector("#levels, #popSelect, #popClear"), errs: __errs };
});
ok("첫 화면: 단계 선택 없음, 도움 7개·방해 4개 그림 안내, 창이 화면 안에 들어감", r.title === "Stone Skip - Game Room" && r.show && r.state === "ready" && r.drawn === 11 && !r.stage && r.top >= 0 && r.bottom <= r.vh && r.pad === "none" && !r.errs.length, r);
await shot("skip-start.png");
await click("#btnStart");
r = await C(`return [state, dist(), hops].join()`);
ok("시작 버튼을 누르면 던지기 준비", r === "aim,0,0" && !(await pop("popStart")), r);

r = await C(`const out = []; plain(); down(); for (let i = 0; i < 3; i++) { sim(0.55); out.push(Math.round(power * 100)); } up(); out.push(state, Math.round(stone.v)); return out.join()`);
ok("누르고 있으면 힘이 찼다가 줄고, 떼면 그 힘으로 던짐", r === "50,100,50,fly,380", r);

const judged = code => C(`plain(); throwIt(1); ${code}; return { state, hops, combo, why: state === 'sunk' ? why : '', k: +(stone.v / V_MAX).toFixed(2) };`);
const j = {
  exact: await judged(`toContact(); down(); sim(0.05)`), early04: await judged(`before(0.045); down(); sim(0.08)`), late04: await judged(`toContact(); sim(0.05); down()`),
  early10: await judged(`before(0.105); down(); sim(0.15)`), late10: await judged(`toContact(); sim(0.12); down()`),
  early30: await judged(`before(0.3); down(); sim(0.35)`), none: await judged(`toContact(); sim(0.3)`),
};
ok("PERFECT(±0.06초) 97%, GOOD(±0.16초) 90%, 너무 일찍은 65%로 느려짐, 안 누르면 빠짐",
  [j.exact, j.early04, j.late04].every(v => v.combo === 1 && v.k === 0.97) && [j.early10, j.late10].every(v => v.hops === 1 && v.combo === 0 && v.k === 0.9) && j.early30.hops === 1 && j.early30.k === 0.65 && j.none.why === "late", j);
r = await C(`const top = hold => { plain(); throwIt(1); toContact(); down(); sim(0.02); if (!hold) up(); let y = 1e9; for (let i = 0; i < 400 && state === 'fly'; i++) { step(STEP); y = Math.min(y, stone.y); } up(); return SEA - y; }; const a = top(false), b = top(true); return { a, b, max: SEA - CEIL }`);
ok("튕긴 뒤 계속 누르고 있으면 더 높이 뜸(천장 있음)", r.b > r.a * 1.4 && r.b <= r.max, r);
r = await C(`plain(); throwIt(1); let n = 0; for (let i = 0; i < 60000 && (state === 'fly' || state === 'skim'); i++) { if (i % 12 === 0) down(); if (i % 12 === 6) up(); step(STEP); } return [state, why, hops, dist()]`);
ok("마구 연타하면 몇 번 못 튕기고 가라앉음", r[0] === "sunk" && r[2] <= 4, r);

// 아이템과 동물
const thing = (kind, extra = "") => C(`plain(); throwIt(1); sim(0.05); const v = stone.v; ${extra} things.push({ kind: '${kind}', x: stone.x + 6, y: stone.y, seed: 0 }); step(STEP); return { dv: Math.round(stone.v - v), vy: Math.round(stone.vy), feather: fx.feather, focus: fx.focus, tube, got: things[0].got, ban: banner && banner.text }`);
const it = {}; for (const k of ["turbo", "feather", "tube", "focus", "gull", "whale"]) it[k] = await thing(k);
ok("도움: 터보 가속(최고 속도까지), 깃털·집중 8초, 구명 튜브, 고래 물기둥", it.turbo.dv === 100 && it.feather.feather === 8 && it.focus.focus === 8 && it.tube.tube === true && it.whale.vy === -430, it);
ok("방해: 갈매기에 부딪히면 느려지고 떨어짐, 일마다 안내 문구", it.gull.dv < 0 && it.gull.vy >= 260 && Object.values(it).every(v => v.ban), it);
r = await C(`const at = kind => { plain(); throwIt(1); before(0.02); const c = nextContact(); things.push({ kind, x: c.x, y: 0, seed: 0 }); const v = stone.v; sim(0.05); return [state, hops, +(stone.v / v).toFixed(2), Math.round(stone.vy) < -300]; }; return { dolphin: at('dolphin'), shark: at('shark') }`);
ok("돌고래 위에서는 누르지 않아도 크게 튀고, 상어 위에서는 물려서 느려짐", r.dolphin[1] === 1 && r.dolphin[2] > 1 && r.dolphin[3] && r.shark[1] === 1 && r.shark[2] === 0.65, r);
r = await C(`plain(); throwIt(1); tube = true; toContact(); sim(0.3); const a = [state, tube, hops].join(); up(); toContact(); sim(0.3); return a + '/' + state`);
ok("구명 튜브: 놓쳐도 한 번 살아나고 두 번째는 빠짐", r === "fly,false,1/sunk", r);
r = await C(`const run = k => { plain(); throwIt(0.5); fx.feather = 0; weather = k && { kind: k, t: 6 }; const v = stone.v; sim(0.3); return Math.round((stone.v - v) * 10) / 10; }; const a = [run(null), run('tail'), run('storm'), run('fog')]; plain(); const calm = amp(); weather = { kind: 'storm', t: 6 }; return { a, calm, big: amp() }`);
ok("순풍은 빨라지고 폭풍은 느려지며 파도가 커짐", r.a[0] === 0 && r.a[1] > 0 && r.a[2] < 0 && r.a[3] === 0 && r.big > r.calm, r);
r = await C(`plain(); throwIt(1); weatherT = 0.1; sim(0.2); const k = weather.kind, t = banner.text; weather.t = 0.1; sim(0.15); return [['tail','storm','fog'].includes(k), !!t, weather, weatherT > 7]`);
ok("날씨가 저절로 바뀌고 6초 뒤 끝남", r[0] && r[1] && r[2] === null && r[3], r);
r = await C(`best = 0; plain(); throwIt(1); stone.x = ISLE_AT + 100; stone.y = SEA - 60; stone.vy = 200; stone.v = 200; sim(0.4); return [state, hops, stone.v, isles, banner.text].join()`);
ok("섬에 닿으면 저절로 튀며 속도가 살아나고 섬 이름을 알려 줌", r === "fly,1,270,1,Reached Jeju!", r);
r = await C(`plain(); throwIt(1); for (let i = 0; i < 5; i++) { toContact(); down(); sim(0.05); up(); } return [combo, hops, banner && banner.text].join()`);
ok("PERFECT 5번 연속이면 보너스", r.startsWith("5,5,5 perfects"), r);
r = await C(`let near = 0, all = 0; const n = {}; for (let g = 0; g < 600; g++) { start(); throwIt(1); stone.x = g * 300; spawnX = stone.x + 900; spawn(); for (const o of things) { all++; n[o.kind] = 1; if (isleAt(o.x) >= 0) near++; } } return { near, all, kinds: Object.keys(n).length }`);
ok("아이템·동물 8가지가 모두 나오고 섬과 겹치지 않음", r.near === 0 && r.all > 50 && r.kinds === 8, r);

// 난이도: 사람 흉내 자동 조작
const stat = async (name, sigma, p, n = 60) => {
  const a = []; for (let k = 0; k < n; k += 10) a.push(...await C(`return Array.from({ length: 10 }, () => play(${sigma}, ${p}, 0.2))`));
  const d = a.map(v => v.d).sort((x, y) => x - y), t = a.map(v => v.t).sort((x, y) => x - y), q = (z, f) => z[Math.min(z.length - 1, Math.floor(z.length * f))];
  const o = { name, min: d[0], p25: q(d, 0.25), mid: q(d, 0.5), p75: q(d, 0.75), max: d[d.length - 1], sec: q(t, 0.5), late: a.filter(v => v.why === "late").length, slow: a.filter(v => v.why === "slow").length, alive: a.filter(v => v.alive).length };
  console.log("      " + JSON.stringify(o)); return o;
};
const lv = [await stat("처음(0.12초 흔들림)", 0.12, 0.6), await stat("보통(0.08초)", 0.08, 0.85), await stat("잘함(0.045초)", 0.045, 0.95), await stat("고수(0.025초)", 0.025, 1), await stat("오차 없음", 0, 1)];
ok("잘할수록 멀리 감", lv.every((v, i) => i === 0 || v.mid > lv[i - 1].mid), lv.map(v => v.mid));
ok("오차 없는 조작 말고는 모두 10분 안에 끝남", lv.slice(0, 4).every(v => v.alive === 0), lv.map(v => v.alive));

// 결과와 기록
await C(`best = 0; GR.store.set('skip.best', 0); plain(); throwIt(1); toContact(); down(); sim(0.1); up(); toContact(); sim(0.3); return 1`);
const o0 = await pop("popOver"); await C(`sim(1); return 1`);
r = await page.evaluate(() => ({ pop: document.getElementById("popOver").classList.contains("show"), d: document.getElementById("overDist").textContent, b: document.getElementById("overBest").textContent, isNew: !document.getElementById("overNew").hidden, why: document.getElementById("overWhy").textContent, hops: document.getElementById("overHops").textContent, saved: localStorage.getItem("gr.skip.best") }));
ok("가라앉으면 잠시 뒤 결과 창: 거리·최고 기록·이유, 새 기록 저장", !o0 && r.pop && r.d === r.b && r.d === r.saved + "m" && +r.saved > 20 && r.isNew && r.why === "No tap on the water" && r.hops === "1", { o0, r });
await shot("skip-over.png");
await click("#popOver [data-restart]");
r = await C(`const a = [state, stone.x, hops].join(); throwIt(0); toContact(); sim(1.4); return [a, document.getElementById('overNew').hidden, best > dist()].join()`);
ok("다시 하기, 기록보다 짧으면 새 기록 표시 없음", r === "aim,0,0,true,true", r);
r = await C(`best = 30; plain(); throwIt(1); const x = passedBest; for (let i = 0; i < 6000 && dist() <= 31 && state !== 'sunk'; i++) { const c = state === 'fly' && nextContact(); if (c && c.t <= STEP * 1.5 && tapAt === null) down(); step(STEP); } return [x, passedBest, banner && banner.text].join()`);
ok("달리는 중 최고 기록을 넘으면 알려 줌", r === "false,true,New record!", r);

// 일시정지·입력
await C(`plain(); throwIt(1); sim(0.2); return 1`);
await click("#btnPause");
r = await C(`const x = stone.x; down(); up(); sim(1); return [state, stone.x === x, tapAt].join()`);
const pp = await pop("popPause"); await click("#btnResume"); const p2 = await C(`return state`);
await key("keydown", "KeyP"); const p3 = await C(`return state`); await key("keydown", "Escape"); const p4 = await C(`return state`);
ok("일시정지 버튼·P·Esc: 멈추고 입력 무시, 다시 누르면 계속", r === "paused,true," && pp && p2 === "fly" && p3 === "paused" && p4 === "fly", { r, pp, p2, p3, p4 });
await page.evaluate(() => { Object.defineProperty(document, "hidden", { configurable: true, get: () => true }); document.dispatchEvent(new Event("visibilitychange")); delete document.hidden; });
ok("다른 탭으로 가면 자동 일시정지", await C(`return state`) === "paused", 0);
await C(`plain(); return 1`);
const k1 = await key("keydown", "Space"); await C(`sim(0.55); return 1`); await key("keydown", "Space", true); await key("keyup", "Space"); const ks = await C(`return [state, Math.round(stone.v)].join()`);
await C(`toContact(); return 1`); await key("keydown", "Space"); const kb = await C(`sim(0.05); return [hops, state].join()`); await key("keyup", "Space");
await C(`plain(); return 1`);
const fc = await center("#field");
await mouse("mousePressed", fc); await C(`sim(0.55); return 1`); await mouse("mouseReleased", fc); const ms = await C(`return [state, Math.round(stone.v)].join()`);
await C(`toContact(); return 1`); await mouse("mousePressed", fc); await mouse("mouseReleased", fc); const mb = await C(`sim(0.05); return [hops, state].join()`);
ok("스페이스·마우스: 누르다 떼면 던지고, 누르면 튕김", k1 && ks === "fly,380" && kb === "1,fly" && ms === "fly,380" && mb === "1,fly", { k1, ks, kb, ms, mb });

// 화면 캡처 (낮·노을·밤·새벽과 여러 상황)
const scene = async (name, code) => { await C(code + `; return 1`); await sleep(200); await shot(name); };
const at = (x, more) => `best = 0; plain(); throwIt(1); stone.x = ${x}; stone.y = SEA - 110; stone.vy = -120; stone.v = 420; isles = Math.max(0, Math.floor((stone.x - ISLE_AT) / ISLE_GAP) + 1); banner = null; ${more}`;
await scene("skip-aim.png", `plain(); down(); sim(0.8)`);
await scene("skip-day.png", at(1500, `things.push({kind:'dolphin',x:1880,y:0,seed:1},{kind:'turbo',x:1690,y:SEA-150,seed:0},{kind:'gull',x:2030,y:SEA-130,seed:2}); sim(0.25); floats.push({text:'PERFECT x3',x:1580,y:SEA-60,t:0.8,color:'#ffe27a'})`));
await scene("skip-isle.png", at(6700, `tube = true; fx.focus = 5; mark = 0; sim(0.15)`));
await scene("skip-night.png", at(15500, `best = mark = 1590; things.push({kind:'whale',x:15760,y:0,seed:1},{kind:'feather',x:15640,y:SEA-140,seed:0}); sim(0.1)`));
await scene("skip-storm.png", at(9000, `weather = {kind:'storm',t:5}; say(GR.t('sm.storm'), HARM); things.push({kind:'shark',x:9330,y:0,seed:1},{kind:'tube',x:9200,y:SEA-150,seed:0}); sim(0.3)`));
await scene("skip-fog.png", at(23000, `weather = {kind:'fog',t:5}; sim(0.3)`));
r = await page.evaluate(() => __errs);
ok("실행 중 페이지 오류 없음", r.length === 0, r);

console.log("== 한국어와 로비");
await page.evaluate(() => { localStorage.setItem("gr.lang", JSON.stringify("ko")); localStorage.setItem("gr.skip.best", "1234"); });
await page.cdp("Network.setBlockedURLs", { urls: [] });
await page.goto(B + "/skip/index.html"); await sleep(300);
r = await page.evaluate(() => ({ title: document.title, goal: document.querySelector("[data-i18n=skipGoal]").textContent, labels: [...document.querySelectorAll(".hud span")].map(s => s.textContent).join(), best: document.getElementById("best").textContent, figs: [...document.querySelectorAll("figcaption")].map(f => f.textContent).join() }));
ok("한국어: 제목·설명·표시·아이템 이름, 저장된 기록", r.title === "물수제비 - 게임방" && r.goal.includes("터치") && r.labels === "거리,최고,튕김" && r.best === "1234m" && r.figs === "터보,깃털,구명 튜브,집중,돌고래,고래,순풍,갈매기,상어,폭풍,안개", r);
await shot("skip-start-ko.png");
await page.goto(B + "/index.html"); await sleep(300);
r = await page.evaluate(() => ({ cards: [...document.querySelectorAll("a.card")].map(a => a.getAttribute("href") + ":" + a.querySelector("h2").textContent), best: document.querySelector('a.card[href="skip/index.html"] .plate').textContent }));
ok("로비: 물수제비 카드(12번째)에 최고 기록", r.cards.length === __GAMES__ && r.cards[11] === "skip/index.html:물수제비" && /1234m/.test(r.best), r);
await page.evaluate(() => document.querySelector('a.card[href="skip/index.html"]').scrollIntoView({ block: "center" })); await sleep(150); await shot("skip-lobby.png");

console.log("== 휴대폰 화면");
await mobile(true);
await page.evaluate(() => localStorage.setItem("gr.lang", JSON.stringify("ko")));
await load();
r = await page.evaluate(() => { const b = document.getElementById("btnStart").getBoundingClientRect(), p = document.querySelector("#popStart .panel").getBoundingClientRect(); return { touch: document.body.classList.contains("touch"), top: p.top, bottom: b.bottom, vh: innerHeight, l: p.left, r: p.right }; });
ok("휴대폰: 안내 창이 화면 안에 들어감", r.touch && r.top >= 0 && r.bottom <= r.vh && r.l >= 0 && r.r <= 390, r);
await shot("m-skip-start.png");
const tap = async p => { await touch("touchStart", p); await touch("touchEnd"); };
await tap(await center("#btnStart")); await sleep(200);
r = await page.evaluate(() => { const q = s => { const b = document.querySelector(s).getBoundingClientRect(); return { l: Math.round(b.left), t: Math.round(b.top), r: Math.round(b.right), b: Math.round(b.bottom), w: Math.round(b.width), h: Math.round(b.height) }; }; return { state: __t.ev("state"), cv: q("#field"), key: q(".pad .key"), sw: document.documentElement.scrollWidth, sh: document.documentElement.scrollHeight, vh: innerHeight }; });
console.log("      배치:", JSON.stringify(r));
ok("휴대폰: 세로로 큰 화면과 큰 버튼이 넘침 없이 들어감", r.state === "aim" && r.cv.l >= 0 && r.cv.r <= 390 && r.cv.w >= 340 && r.cv.h >= 440 && r.cv.b <= r.key.t && r.key.b <= 844 && r.sw <= 390 && r.sh <= r.vh, r);
const touchPlay = async sel => {
  await C(`plain(); return 1`); const c = await center(sel);
  await touch("touchStart", c); await C(`sim(0.55); return 1`); await touch("touchEnd"); const a = await C(`return [state, Math.round(stone.v)].join()`);
  await C(`toContact(); return 1`); await tap(c); return a + "/" + await C(`sim(0.05); return [hops, state].join()`);
};
const t1 = await touchPlay(".pad .key"), t2 = await touchPlay("#field");
ok("터치: 버튼과 화면 둘 다 던지고 튕김", t1 === "fly,380/1,fly" && t2 === t1, { t1, t2 });
await scene("m-skip-aim.png", `plain(); down(); sim(0.8)`);
await scene("m-skip-play.png", at(9000, `things.push({kind:'dolphin',x:9300,y:0,seed:1},{kind:'turbo',x:9170,y:SEA-150,seed:0}); fx.focus = 5; tube = true; sim(0.2); say(GR.t('sm.focus'), HELP)`));
await C(`plain(); throwIt(1); toContact(); sim(1.4); return 1`); await sleep(200); await shot("m-skip-over.png");
r = await page.evaluate(() => __errs); ok("휴대폰: 페이지 오류 없음", r.length === 0, r);
await mobile(false);
await page.evaluate(keys => keys.forEach(k => localStorage.removeItem("gr." + k)), KEYS);

console.log(`\nRESULT: ${pass} passed, ${fail} failed`);
await task.finish({ keep: [] });
