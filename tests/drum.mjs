// 드러머 리듬 시험: python3 tests/runner.py drum
const task = await createTaskSpace("game room drum __RUN__");
const page = task.page("p1");
const B = "http://127.0.0.1:__PORT__", SHOT = "__SHOT__/";
let pass = 0, fail = 0;
const ok = (name, cond, info) => { cond ? pass++ : fail++; console.log((cond ? "PASS  " : "FAIL  ") + name + (cond ? "" : "  " + JSON.stringify(info))); };
const sleep = ms => page.evaluate(ms => new Promise(r => setTimeout(r, ms)), ms);
const center = sel => page.evaluate(sel => { const r = document.querySelector(sel).getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; }, sel);
const touch = (type, p) => page.cdp("Input.dispatchTouchEvent", { type, touchPoints: p ? [{ x: p.x, y: p.y, id: 1 }] : [] });
const tap = async sel => { await touch("touchStart", await center(sel)); await touch("touchEnd"); };
const click = async sel => { const p = await center(sel); for (const type of ["mousePressed", "mouseReleased"]) await page.cdp("Input.dispatchMouseEvent", { type, x: p.x, y: p.y, button: "left", clickCount: 1 }); };
const shot = async name => { try { await page.screenshot({ path: SHOT + name }); } catch (e) { console.log("shot failed", name); } };
const KEYS = ["lang", "drum.best.0", "drum.best.1", "drum.best.2", "drum.speed", "drum.sync"];
const RE = "showOpts\\(\\);\\s*toMenu\\(\\);\\s*requestAnimationFrame\\(frame\\);\\s*\\}\\)\\(\\);\\s*$";
const HOOK = `window.__t = {
  get s() { return { state, sel, song, practice, auto, speed, offset, all, notes, rolls, balloons, feverIntervals, music, t0, endTime, head, mi, gain, gauge, lastBig, stats, particles, flyers, popups, judgeText, bubble, banner, lights, ctx, W }; },
  set(o) { if ("all" in o) { all = o.all; notes = all.filter(n => n.type === "don" || n.type === "ka"); rolls = all.filter(n => n.type === "roll"); balloons = all.filter(n => n.type === "balloon"); head = 0; }
    if ("fever" in o) feverIntervals = o.fever; if ("gauge" in o) gauge = o.gauge; if ("state" in o) state = o.state; if ("gain" in o) gain = o.gain; if ("sel" in o) sel = o.sel;
    if ("endTime" in o) endTime = o.endTime; if ("music" in o) music = o.music; if ("speed" in o) speed = o.speed; if ("particles" in o) particles = o.particles; },
  SONGS, parseChart, buildMusic, press, update, draw, begin, setPaused, toMenu, finish, now, noteX, inFever, burst, HIT_X, TRACK_Y };`;
const load = async () => {
  await page.cdp("Network.setBlockedURLs", { urls: [] });
  await page.goto(B + "/drum/index.html");
  await page.evaluate(async keys => { keys.forEach(k => localStorage.removeItem("gr." + k)); sessionStorage.src = await (await fetch("game.js", { cache: "no-store" })).text(); }, KEYS);
  await page.cdp("Network.setBlockedURLs", { urls: ["*/drum/game.js"] });
  await page.reload();
  await page.evaluate(({ re, hook }) => {
    const src = sessionStorage.src, patched = src.replace(new RegExp(re), m => hook + m);
    if (patched === src) throw new Error("patch failed");
    (0, eval)(patched);
    // 시험용: 원하는 음표만 놓고 연주 상태로 만든다 (시간은 직접 넘겨준다)
    window.H = {
      note: (type, t, big) => ({ type, big: !!big, t, done: false }),
      span: (type, t, end, need) => ({ type, t, end, hits: 0, need: need || 5, state: "idle" }),
      stage(all, fever) { __t.begin(false); __t.set({ all, fever: fever || [], gain: 2, state: "playing", endTime: 1e9, music: [] }); },
      snap() { const s = __t.s; return { ...s.stats, gauge: +s.gauge.toFixed(4) }; },
    };
  }, { re: RE, hook: HOOK });
  await sleep(250);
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

console.log("== 드러머 리듬");
await load();
let r = await page.evaluate(() => {
  const cv = document.getElementById("field").getBoundingClientRect();
  return { title: document.title, state: __t.s.state, menu: document.getElementById("popMenu").classList.contains("show"), W: __t.s.W, ratio: +(cv.width / cv.height).toFixed(2),
    songs: [...document.querySelectorAll(".song b")].map(e => e.textContent), on: [...document.querySelectorAll(".song")].map(e => e.classList.contains("on")),
    speed: document.getElementById("valSpeed").textContent, sync: document.getElementById("valSync").textContent, pad: [...document.querySelectorAll(".drumpad .key")].map(k => k.dataset.hit + k.dataset.hand + ":" + k.textContent.replace(/\s+/g, "")) };
});
ok("첫 화면: 메뉴 상태, 900x380 캔버스, 곡 3개, 북 버튼 [딱·쿵·쿵·딱]", r.title === "Drummer Rhythm - Game Room" && r.state === "menu" && r.menu && r.W === 900 && Math.abs(r.ratio - 900 / 380) < 0.03 && r.songs.length === 3 && r.on.join() === "true,false,false" && r.speed === "1.0x" && r.sync === "0ms" && r.pad.join() === "ka0:TakD,don0:DumF,don1:DumJ,ka1:TakK", r);

// 1) 채보
r = await page.evaluate(() => {
  const t = __t, out = [];
  t.SONGS.forEach((song, i) => {
    const all = t.parseChart(song), beat = 60 / song.bpm, bar = beat * 4, bad = [];
    const notes = all.filter(n => n.type === "don" || n.type === "ka"), spans = all.filter(n => n.type === "roll" || n.type === "balloon");
    for (let k = 1; k < all.length; k++) if (all[k].t < all[k - 1].t) bad.push("unsorted");
    for (const row of song.chart) if (row.length !== 16 && row.length !== 12) bad.push("row length " + row.length);
    for (const s of spans) {
      if (s.end - s.t < beat) bad.push("short span");
      const next = all.find(n => n.t > s.t && n !== s);
      if (next && next.t < s.end + beat - 1e-9) bad.push("gap after " + s.type + " " + ((next.t - s.end) / beat).toFixed(2) + " beats");
    }
    let minGap = 9; for (let k = 1; k < notes.length; k++) minGap = Math.min(minGap, notes[k].t - notes[k - 1].t);
    const balloons = all.filter(n => n.type === "balloon");
    const music = t.buildMusic(song);
    out.push({ bpm: song.bpm, sec: +(song.chart.length * bar).toFixed(1), notes: notes.length, don: notes.filter(n => n.type === "don").length, ka: notes.filter(n => n.type === "ka").length, big: notes.filter(n => n.big).length,
      rolls: all.filter(n => n.type === "roll").length, balloons: balloons.length, need: balloons.map(b => b.need).join(), rate: balloons.map(b => +(b.need / (b.end - b.t)).toFixed(1)).join(), fever: song.fever.length,
      feverSec: song.fever.map(([a, b]) => +((b - a) * bar).toFixed(1)).join(), first: +(notes[0].t / bar).toFixed(2), minGapMs: Math.round(minGap * 1000), bad,
      music: { n: music.length, sorted: music.every((e, k) => !k || e.t >= music[k - 1].t), count: music.filter(e => e.kind === "count").map(e => +(e.t / beat).toFixed(2)).join(), kinds: [...new Set(music.map(e => e.kind))].sort().join(), last: +music[music.length - 1].t.toFixed(1) } });
  });
  return out;
});
ok("3곡: 105/132/156 BPM, 각 50~65초, 쿵·딱·큰 음표·연타·풍선(1~2회)·피버(1~2회) 포함", r.map(s => s.bpm).join() === "105,132,156" && r.every(s => s.sec >= 50 && s.sec <= 65 && s.don > 20 && s.ka > 20 && s.big >= 4 && s.rolls >= 1 && s.balloons >= 1 && s.balloons <= 2 && s.fever >= 1 && s.fever <= 2), r);
ok("풍선 목표 7·10·14회, 피버 1·2·2회", r.map(s => s.need).join("|") === "7|10|14" && r.map(s => s.fever).join() === "1,2,2", r.map(s => [s.need, s.fever, s.rate]));
ok("연타·풍선이 끝난 뒤 다음 음표까지 1박자 이상, 음표는 시간순", r.every(s => s.bad.length === 0), r.map(s => s.bad));
ok("반주: 시작 전 4박 카운트 + 가락·베이스·리듬, 곡 끝까지", r.every(s => s.music.sorted && s.music.count === "-4,-3,-2,-1" && s.music.kinds === "count,hat,kick,snare,tone" && s.music.last > s.sec - 2), r.map(s => s.music));
console.log("      " + r.map(s => `${s.bpm}BPM ${s.sec}초 음표 ${s.notes}개(큰 ${s.big}) 연타 ${s.rolls} 풍선 ${s.balloons}(${s.need}회, 초당 ${s.rate}회) 피버 ${s.feverSec}초 최소간격 ${s.minGapMs}ms`).join("\n      "));

// 2) 판정
r = await page.evaluate(() => {
  const t = __t, out = {}, N = H.note;
  out.x = [t.noteX(2, 1), (t.set({ speed: 1.5 }), t.noteX(2, 1)), t.noteX(1, 1)]; t.set({ speed: 1 });
  H.stage([N("don", 1), N("don", 2), N("ka", 3), N("don", 4), N("ka", 5), N("don", 6), N("don", 7), N("ka", 7.2)]);
  const step = (label, fn) => { fn(); out[label] = H.snap(); };
  step("far", () => t.press("don", 0, 0.5));                    // 판정 범위 밖: 아무 일도 없음
  step("perfect", () => t.press("don", 0, 1.044));
  step("good", () => t.press("don", 1, 2.09));
  step("late", () => t.press("ka", 0, 3.12));                   // 95~135ms: MISS
  step("wrong", () => t.press("ka", 0, 4.02));                  // 쿵에 딱: MISS
  step("early", () => t.press("ka", 1, 4.954));                 // 46ms 빠름: GOOD
  step("passed", () => { t.update(6.13); });                    // 아직 135ms 안 지남
  out.passedDone = t.s.notes[5].done;
  step("passed2", () => { t.update(6.14); });                   // 지나감: MISS
  step("first", () => t.press("don", 0, 7.09));                  // 7.0과 7.2 사이: 더 이른 7.0만 판정
  out.only = [t.s.notes[6].done, t.s.notes[7].done];
  out.flyers = t.s.flyers.length; out.judge = t.s.judgeText.text;
  t.toMenu();
  return out;
});
ok("음표 X = 판정원X + (도착시간 - 현재시간) × 스크롤속도", r.x.join() === "550,730,190", r.x);
ok("PERFECT(45ms 이내) 300점, GOOD(95ms 이내) 150점", r.far.score === 0 && r.far.combo === 0 && r.perfect.score === 300 && r.perfect.perfect === 1 && r.perfect.combo === 1 && r.good.score === 450 && r.good.good === 1 && r.good.combo === 2 && r.early.good === 2 && r.early.score === 600, r);
ok("MISS: 95~135ms 어긋남, 다른 종류 입력, 135ms 넘게 지나감 → 콤보 초기화·게이지 하락", r.late.miss === 1 && r.late.combo === 0 && r.late.gauge < r.good.gauge && r.wrong.miss === 2 && r.passed.miss === 2 && !r.passedDone && r.passed2.miss === 3 && r.passed2.combo === 0, r);
ok("가장 이른 미처리 음표 하나만 판정, 친 음표는 게이지로 날아감", r.only.join() === "true,false" && r.first.good === 3 && r.flyers >= 1 && r.judge === "GOOD", r);

// 3) 큰 음표
r = await page.evaluate(() => {
  const t = __t, out = {}, N = H.note;
  H.stage([N("don", 1, true), N("ka", 3, true), N("don", 5, true), N("don", 7, true), N("don", 7.5)]);
  t.press("don", 0, 1.0); out.single = H.snap().score;
  t.press("don", 1, 1.04); out.paired = H.snap().score; out.pairedFlag = t.s.lastBig.paired;
  t.press("don", 0, 1.045); out.third = H.snap().score;                                  // 이미 2배가 됐으므로 더 오르지 않음
  t.press("ka", 1, 3.0); const a = H.snap().score; t.press("ka", 0, 3.06); out.late = H.snap().score - a;   // 60ms 뒤: 2배 아님
  t.press("don", 0, 5.0); const b = H.snap().score; t.press("don", 0, 5.02); out.sameHand = H.snap().score - b;
  t.press("don", 1, 7.0); const c2 = H.snap().score; t.press("ka", 0, 7.02); out.otherType = H.snap(); out.otherTypeGain = out.otherType.score - c2;
  out.next = t.s.notes[4].done;
  t.toMenu();
  return out;
});
ok("큰 음표: 한 손으로도 판정, 45ms 안에 양손 동시 타격이면 점수 2배", r.single === 300 && r.paired === 600 && r.pairedFlag && r.third === 600 && r.late === 0 && r.sameHand === 0, r);
ok("큰 쿵에 딱을 같이 쳐도 2배가 아니고, 뒤따르는 음표를 가로채지 않음", r.otherTypeGain === 0 && r.otherType.miss === 0 && !r.next, r);

// 4) 노란 연타
r = await page.evaluate(() => {
  const t = __t, out = {}, N = H.note;
  H.stage([N("don", 1), H.span("roll", 2, 3), N("don", 3.1), N("ka", 5)]);
  t.press("don", 0, 1); const base = H.snap();
  t.press("ka", 0, 1.96); out.before = H.snap().rollHits;        // 30ms 여유 밖
  t.press("ka", 0, 1.975); t.press("don", 0, 2.2); t.press("don", 1, 2.4); t.press("ka", 1, 2.6); out.mid = H.snap(); out.bubble = t.s.bubble.n;
  t.press("don", 0, 3.02); out.slack = H.snap().rollHits;        // 끝난 뒤 30ms 여유 안이지만 3.1 음표의 판정 범위(135ms) 안 → 음표가 먼저
  out.noteFirst = [t.s.notes[1].done, H.snap().perfect + H.snap().good];
  t.update(4.5); out.after = H.snap();
  // 치지 않고 지나가도 MISS가 없다
  H.stage([N("don", 1), H.span("roll", 2, 3), N("ka", 5)]);
  t.press("don", 0, 1); const g0 = H.snap(); t.update(4.5); out.skipped = [g0, H.snap()];
  t.toMenu();
  return { ...out, base };
});
ok("연타: 구간 안에서는 어떤 키든 +1, 타격당 100점, 말풍선", r.before === 0 && r.mid.rollHits === 4 && r.mid.score === r.base.score + 400 && r.bubble === 4 && r.mid.combo === r.base.combo && r.mid.miss === 0, r);
ok("연타 직후 이어지는 음표를 연타가 가로채지 않음(음표 우선)", r.slack === 4 && r.noteFirst[0] === true && r.noteFirst[1] === 2, r);
ok("연타를 치지 않고 지나가도 MISS·콤보·게이지 변화 없음", r.skipped[1].miss === 0 && r.skipped[1].combo === r.skipped[0].combo && r.skipped[1].gauge === r.skipped[0].gauge && r.skipped[1].rollHits === 0, r.skipped);

// 5) 풍선
r = await page.evaluate(() => {
  const t = __t, out = {}, N = H.note;
  H.stage([N("don", 1), H.span("balloon", 2, 4, 5), N("ka", 6)]);
  const b = t.s.balloons[0];
  t.press("don", 0, 1); const base = H.snap();
  t.update(1.5); out.idle = b.state; t.press("don", 0, 1.8); out.early = b.hits;
  t.update(2.01); out.active = b.state;
  t.press("ka", 0, 2.1); t.press("ka", 1, 2.15); out.kaIgnored = b.hits;
  t.press("don", 0, 2.2); t.press("don", 1, 2.3); out.two = { hits: b.hits, ...H.snap() };
  t.press("don", 0, 2.4); t.press("don", 1, 2.5); out.four = b.state;
  t.press("don", 0, 2.6); out.pop = { state: b.state, ...H.snap(), particles: t.s.particles.length, popup: t.s.popups.map(p => p.text).join() };
  t.press("don", 1, 2.7); t.press("don", 0, 2.8); out.afterPop = { hits: b.hits, ...H.snap() };
  // 시간 초과
  H.stage([N("don", 1), H.span("balloon", 2, 4, 9), N("ka", 6)]);
  const b2 = t.s.balloons[0];
  t.press("don", 0, 1); t.update(2.5); t.press("don", 0, 2.6); t.press("don", 1, 2.7); const mid = H.snap();
  t.update(4.01); out.timeout = { state: b2.state, before: mid, after: H.snap() };
  t.press("don", 0, 4.05); out.lateHit = b2.hits;
  // 우선순위: 활성 풍선과 판정 범위 안의 음표가 겹치면 음표가 먼저
  H.stage([H.span("balloon", 2, 4, 5), N("don", 3)]);
  const b3 = t.s.balloons[0]; t.update(2.5); t.press("don", 0, 3.0); out.priority = { hits: b3.hits, noteDone: t.s.notes[0].done, perfect: H.snap().perfect };
  t.toMenu();
  return { ...out, base };
});
ok("풍선: 시작 시각에 활성화, 쿵만 인정(딱 무시), 칠 때마다 +200점", r.idle === "idle" && r.early === 0 && r.active === "active" && r.kaIgnored === 0 && r.two.hits === 2 && r.two.score === r.base.score + 400 && r.two.combo === r.base.combo, r);
ok("풍선: 목표 횟수에 터지며 +1000 보너스·게이지 상승·색종이(최대 120개), 터진 뒤 입력을 흡수하지 않음", r.four === "active" && r.pop.state === "popped" && r.pop.pops === 1 && r.pop.score === r.base.score + 5 * 200 + 1000 && r.pop.gauge > r.two.gauge && r.pop.particles > 30 && r.pop.particles <= 120 && r.pop.popup.includes("+1000 BONUS!") && r.afterPop.hits === 5 && r.afterPop.score === r.pop.score, r);
ok("풍선: 시간 안에 못 터뜨려도 MISS 없음, 콤보·게이지 유지", r.timeout.state === "timeout" && r.timeout.after.miss === 0 && r.timeout.after.combo === r.timeout.before.combo && r.timeout.after.gauge === r.timeout.before.gauge && r.lateHit === 2, r.timeout);
ok("입력 우선순위: 음표 → 풍선 → 연타", r.priority.hits === 0 && r.priority.noteDone && r.priority.perfect === 1, r.priority);

// 6) 피버 타임
r = await page.evaluate(() => {
  const t = __t, out = {}, N = H.note;
  H.stage([N("don", 1), N("don", 11), N("don", 11.5), H.span("roll", 12, 13), H.span("balloon", 14, 16, 2), N("don", 21)], [{ start: 10, end: 20 }]);
  t.press("don", 0, 1); out.normal = H.snap().score;
  t.update(9.9); out.bannerBefore = t.s.banner; t.update(10.01); out.banner = t.s.banner;
  let s = H.snap().score; t.press("don", 0, 11); out.perfect = H.snap().score - s;
  s = H.snap().score; t.press("don", 0, 11.55); out.good = H.snap().score - s;
  s = H.snap().score; t.press("ka", 0, 12.5); out.roll = H.snap().score - s;
  t.update(14.1); s = H.snap().score; t.press("don", 0, 14.2); out.balloon = H.snap().score - s;
  s = H.snap().score; t.press("don", 1, 14.3); out.pop = H.snap().score - s; out.popup = t.s.popups.map(p => p.text).join();
  s = H.snap().score; t.press("don", 0, 21); out.after = H.snap().score - s;
  out.fever = [t.inFever(9.99), t.inFever(10), t.inFever(19.99), t.inFever(20)];
  // 실제 곡의 구간: 마디 단위로 지정한 시간 구간
  t.set({ sel: 1 }); t.begin(false); const bar = 240 / 132; out.intervals = t.s.feverIntervals.map(f => [+(f.start / bar).toFixed(3), +(f.end / bar).toFixed(3)]).join("|");
  // 파티클 상한
  t.set({ particles: [] }); for (let i = 0; i < 20; i++) t.burst(40, 100, 100, ["#fff"], 100); out.cap = t.s.particles.length;
  t.set({ sel: 0 }); t.toMenu();
  return out;
});
ok("피버 타임: 명시한 시간 구간에서만, 진입 순간 배너", r.fever.join() === "false,true,true,false" && r.bannerBefore < 0 && r.banner > 10 && r.intervals === "12,18|24,32", r);
ok("피버 타임 점수 1.2배(반올림): 음표 360·180, 연타 120, 풍선 240, 폭발 보너스 1200", r.normal === 300 && r.perfect === 360 && r.good === 180 && r.roll === 120 && r.balloon === 240 && r.pop === 240 + 1200 && r.popup.includes("+1200 BONUS!") && r.after === 300, r);
ok("전체 파티클은 최대 120개", r.cap === 120, r.cap);

// 7) 자동 연주로 3곡 끝까지, 무입력으로 끝까지
r = await page.evaluate(() => {
  const t = __t, out = {};
  for (let i = 0; i < 3; i++) {
    document.getElementById("optAuto").checked = true;
    t.set({ sel: i }); t.begin(false);
    const s0 = t.s, n = s0.notes.length, nb = s0.balloons.length, end = s0.endTime;
    let maxP = 0, pinned = true, pinChecks = 0;
    for (let x = -4; x < end + 0.2 && t.s.state !== "result"; x += 1 / 120) {
      t.update(x); maxP = Math.max(maxP, t.s.particles.length);
      for (const b of t.s.balloons) if (b.state === "active") pinChecks++;
    }
    const s = t.s, st = s.stats;
    out[i] = ({ song: i, notes: n, state: s.state, perfect: st.perfect, good: st.good, miss: st.miss, maxCombo: st.maxCombo, pops: st.pops, balloons: nb, rollHits: st.rollHits, gauge: s.gauge, score: st.score, maxP, pinChecks,
      title: document.getElementById("resTitle").textContent, shown: document.getElementById("popResult").classList.contains("show"), resScore: document.getElementById("resScore").textContent, resJudge: document.getElementById("resJudge").textContent, resPop: document.getElementById("resPop").textContent, resRoll: document.getElementById("resRoll").textContent, resCombo: document.getElementById("resCombo").textContent,
      saved: localStorage.getItem("gr.drum.best." + i) });
    t.toMenu();
  }
  // 무입력
  document.getElementById("optAuto").checked = false;
  t.set({ sel: 0 }); t.begin(false);
  for (let x = -4; x < t.s.endTime + 0.2 && t.s.state !== "result"; x += 1 / 60) t.update(x);
  const st = t.s.stats; out.idle = { state: t.s.state, miss: st.miss, notes: t.s.notes.length, gauge: t.s.gauge, score: st.score, title: document.getElementById("resTitle").textContent, pops: st.pops, balloonStates: t.s.balloons.map(b => b.state).join() };
  t.toMenu();
  // 직접 정확히 친 경우: 최고 점수 저장, 메뉴에 표시
  t.set({ sel: 0 }); t.begin(false);
  const notes = t.s.notes.slice(); let k = 0;
  for (let x = -4; x < t.s.endTime + 0.2 && t.s.state !== "result"; x += 1 / 120) { while (k < notes.length && notes[k].t <= x) { t.press(notes[k].type, k % 2, notes[k].t); k++; } t.update(x); }
  out.manual = { score: t.s.stats.score, perfect: t.s.stats.perfect, title: document.getElementById("resTitle").textContent, saved: localStorage.getItem("gr.drum.best.0"), resBest: document.getElementById("resBest").textContent, gauge: t.s.gauge };
  t.toMenu(); out.manual.menuBest = document.getElementById("best0").textContent;
  return out;
});
ok("자동 연주: 3곡 모두 전부 PERFECT, 연타와 풍선까지 쳐서 풍선을 모두 터뜨리고 클리어", [0, 1, 2].every(i => r[i].state === "result" && r[i].perfect === r[i].notes && r[i].miss === 0 && r[i].good === 0 && r[i].pops === r[i].balloons && r[i].rollHits > 10 && r[i].gauge === 100 && r[i].title === "Stage Clear!" && r[i].shown && r[i].maxCombo === r[i].notes), [r[0], r[1], r[2]]);
ok("결과 화면: 점수·최대 콤보·판정 개수·연타 수·풍선 수 표시, 자동 연주는 최고 점수로 저장하지 않음", [0, 1, 2].every(i => r[i].resScore === String(r[i].score) && r[i].resJudge === `${r[i].perfect} / 0 / 0` && r[i].resPop === String(r[i].pops) && r[i].resRoll === String(r[i].rollHits) && r[i].resCombo === String(r[i].maxCombo) && r[i].saved === null && r[i].maxP <= 120), [r[0], r[1], r[2]]);
ok("아무것도 치지 않으면 전부 MISS, 게이지 0%, 클리어 실패(풍선은 MISS 아님)", r.idle.state === "result" && r.idle.miss === r.idle.notes && r.idle.gauge === 0 && r.idle.score === 0 && r.idle.title === "Not cleared" && r.idle.balloonStates === "timeout", r.idle);
ok("직접 연주한 점수는 곡별 최고 점수로 저장되고 메뉴에 표시", r.manual.title === "Stage Clear!" && r.manual.saved === String(r.manual.score) && r.manual.resBest === String(r.manual.score) && r.manual.menuBest === String(r.manual.score) && r.manual.score > 30000, r.manual);
console.log("      자동 연주: " + [0, 1, 2].map(i => `곡${i + 1} 음표 ${r[i].notes} 점수 ${r[i].score} 연타 ${r[i].rollHits} 풍선 ${r[i].pops} 파티클 최대 ${r[i].maxP}`).join(" / "));

// 8) 그리기: 역순 렌더링, 풍선 고정, 북 점등
r = await page.evaluate(() => {
  const t = __t, out = {}, N = H.note, cv = document.getElementById("field"), g = cv.getContext("2d"), k = cv.width / 900;
  const px = (x, y) => [...g.getImageData(Math.round(x * k), Math.round(y * k), 1, 1).data.slice(0, 3)];
  const isDon = c => c[0] > 220 && c[1] < 150 && c[2] > 100 && c[2] < 180, isKa = c => c[0] < 100 && c[1] > 170 && c[2] > 150;
  // 이른 쿵(1.0)과 늦은 딱(1.08)이 겹침: 겹친 곳에는 이른 음표가 보여야 한다
  H.stage([N("don", 1.0), N("ka", 1.08)]);
  t.draw(0); const x0 = t.noteX(1.0, 0), x1 = t.noteX(1.08, 0);
  out.overlap = { gap: x1 - x0, mid: px(x0 + 15, 170 - 12), early: px(x0 - 10, 170 - 12), late: px(x1 + 12, 170 - 12) };
  out.order = isDon(out.overlap.mid) && isDon(out.overlap.early) && isKa(out.overlap.late);
  // 풍선: 흘러오다가 시작 시각부터 판정원에 고정
  H.stage([H.span("balloon", 2, 4, 5)]);
  const isBalloon = c => c[0] > 230 && c[1] > 110 && c[1] < 170 && c[2] < 100;
  t.update(1); t.draw(1); out.flow = { atX: isBalloon(px(t.noteX(2, 1) - 12, 170 + 10)), atHit: isBalloon(px(190 - 12, 170 + 10)) };
  t.update(3); t.draw(3); out.pin = { atHit: isBalloon(px(190 - 12, 170 + 10)), wouldBe: t.noteX(2, 3) };
  t.press("don", 0, 3.1); t.press("don", 1, 3.2); t.press("don", 0, 3.3); t.draw(3.3); out.grown = isBalloon(px(190 - 30, 170 + 10));   // 부풀어서 더 넓은 곳까지
  // 북 점등
  H.stage([]);
  t.press("don", 0, 5); t.draw(5.01); out.donL = [px(90 - 15, 170), px(90 + 15, 170)];
  t.press("ka", 1, 6); t.draw(6.01); out.kaR = [px(90 + 40, 170), px(90 - 40, 170)];
  t.draw(6.5); out.off = [px(90 - 15, 170), px(90 + 40, 170)];
  out.lit = isDon(out.donL[0]) && !isDon(out.donL[1]) && isKa(out.kaR[0]) && !isKa(out.kaR[1]) && !isDon(out.off[0]) && !isKa(out.off[1]);
  // 게이지: 75% 이상이면 무지갯빛(초록·파랑 계열도 나타남), 미만이면 분홍·주황
  H.stage([]); t.set({ gauge: 50 }); t.draw(1); out.gaugeLow = px(250 + 60, 32);
  t.set({ gauge: 80 }); const hues = new Set(); for (let i = 0; i < 12; i++) { t.draw(1 + i * 0.2); const c = px(250 + 60, 32); hues.add(c.indexOf(Math.max(...c))); } out.gaugeHues = hues.size;
  // 피버 타임: 트랙이 주황·황금빛
  H.stage([], [{ start: 10, end: 20 }]); t.draw(5); out.trackNormal = px(600, 130); t.update(12); t.draw(12); out.trackFever = px(600, 130);
  t.toMenu();
  return out;
});
ok("역순 렌더링: 겹친 음표에서 먼저 칠 음표가 위에 그려짐", r.order && r.overlap.gap < 40, r.overlap);
ok("풍선: 흘러오다가 시작 시각부터 판정원(X=190)에 고정되고 칠수록 부풂", r.flow.atX && !r.flow.atHit && r.pin.atHit && r.pin.wouldBe < 0 && r.grown, r);
ok("북 표시: F는 왼쪽 가운데, K는 오른쪽 테두리 점등 후 꺼짐", r.lit, { donL: r.donL, kaR: r.kaR, off: r.off });
ok("게이지: 75% 미만은 분홍·주황, 75% 이상은 무지갯빛으로 변함", r.gaugeLow[0] > 230 && r.gaugeLow[2] < 170 && r.gaugeHues >= 2, { low: r.gaugeLow, hues: r.gaugeHues });
ok("피버 타임: 트랙 배경이 주황·황금빛으로 바뀜", r.trackNormal[0] < 40 && r.trackFever[0] > 230 && r.trackFever[1] > 120 && r.trackFever[2] < 120, { n: r.trackNormal, f: r.trackFever });

// 9) 실제 시간: 카운트다운, 선행 예약, 일시정지(오디오 시계 정지), 키 입력
await load();
await page.evaluate(() => {
  document.getElementById("optSync").value = 50; document.getElementById("optSync").dispatchEvent(new Event("input"));
  document.getElementById("optSpeed").value = 1.5; document.getElementById("optSpeed").dispatchEvent(new Event("input"));
  window.__labels = [document.getElementById("valSpeed").textContent, document.getElementById("valSync").textContent, localStorage.getItem("gr.drum.speed"), localStorage.getItem("gr.drum.sync")];
});
await click("#btnStart");
r = await page.evaluate(async () => {
  const t = __t, out = { labels: __labels }, w = ms => new Promise(r => setTimeout(r, ms));
  const key = (code, repeat) => { const e = new KeyboardEvent("keydown", { code, key: code, repeat: !!repeat, bubbles: true, cancelable: true }); document.dispatchEvent(e); return e.defaultPrevented; };
  const s = t.s, beat = 60 / s.song.bpm;
  out.begin = { state: s.state, menu: document.getElementById("popMenu").classList.contains("show"), offset: s.offset, speed: s.speed, lead: +(s.t0 - s.ctx.currentTime).toFixed(2), firstNoteIn: +(s.t0 - s.ctx.currentTime + s.notes[0].t).toFixed(2), ctx: s.ctx.state };
  await w(700);
  const a = t.s; out.sched = { mi: a.mi, ahead: +(a.t0 + a.music[a.mi].t - a.ctx.currentTime).toFixed(3), lastScheduled: +(a.t0 + a.music[a.mi - 1].t - a.ctx.currentTime).toFixed(3), now: +t.now().toFixed(2), state: a.state };
  // 키: 반복 입력 무시, 스크롤 방지
  const l0 = [...t.s.lights]; out.prevent = ["KeyD", "KeyF", "KeyJ", "KeyK", "Space", "ArrowDown"].map(c => key(c)).join();
  const l1 = [...t.s.lights]; out.lightsChanged = l1.filter((v, i) => v !== l0[i]).length;
  await w(60); key("KeyF", true); key("KeyK", true); out.repeatIgnored = [...t.s.lights].join() === l1.join();
  // 일시정지
  key("Escape"); await w(250);
  const p1 = t.now(); await w(300); const p2 = t.now();
  out.pause = { state: t.s.state, ctx: t.s.ctx.state, frozen: Math.abs(p2 - p1) < 0.005, pop: document.getElementById("popPause").classList.contains("show"), mi: t.s.mi };
  await w(200); out.pause.miAfter = t.s.mi;
  key("Escape"); await w(300);
  const q1 = t.now(); await w(300); const q2 = t.now();
  out.resume = { state: t.s.state, ctx: t.s.ctx.state, moved: +(q2 - q1).toFixed(2), pop: document.getElementById("popPause").classList.contains("show") };
  // 카운트다운이 끝나면 연주 중으로
  while (t.now() < 0.2) await w(100);
  out.playing = t.s.state;
  t.toMenu(); out.menu = t.s.state;
  // 자유 연습
  document.getElementById("btnPractice").click(); await w(100);
  key("KeyF"); key("KeyD"); await w(50);
  out.practice = { state: t.s.state, practice: t.s.practice, song: t.s.song, score: t.s.stats.score, miss: t.s.stats.miss, notes: t.s.all.length };
  t.toMenu();
  return out;
});
ok("메뉴: 노트 속도·싱크 보정 표시와 저장, 시작하면 설정 적용", r.labels.join() === "1.5x,+50ms,1.5,50" && r.begin.offset === 0.05 && r.begin.speed === 1.5 && !r.begin.menu, r);
ok("카운트다운: 4박 카운트 뒤 곡 시작, 첫 음표까지 2초 이상", r.begin.state === "countdown" && r.begin.lead > 2.5 && r.begin.firstNoteIn >= 2 && r.playing === "playing", r.begin);
ok("선행 예약: 앞으로 100ms 안의 반주만 미리 예약", r.sched.mi > 0 && r.sched.lastScheduled < 0.1 && r.sched.ahead >= 0.07, r.sched);
ok("D·F·J·K·스페이스·방향키 스크롤 방지, 키 반복 입력은 무시", r.prevent === "true,true,true,true,true,true" && r.lightsChanged === 4 && r.repeatIgnored, r);
ok("Esc 일시정지: 오디오 시계 정지(suspend), 다시 누르면 재개", r.pause.state === "paused" && r.pause.ctx === "suspended" && r.pause.frozen && r.pause.pop && r.pause.miAfter === r.pause.mi && r.resume.state !== "paused" && r.resume.ctx === "running" && r.resume.moved > 0.2 && !r.resume.pop, r);
ok("자유 북치기 연습: 음표·점수·MISS 없이 북만 침", r.practice.state === "playing" && r.practice.practice && r.practice.song === null && r.practice.score === 0 && r.practice.miss === 0 && r.practice.notes === 0 && r.menu === "menu", r.practice);

// 10) 화면 캡처: 자동 연주로 피버 구간까지 진행한 장면
await page.evaluate(() => {
  const t = __t; document.getElementById("optAuto").checked = true; document.getElementById("optSpeed").value = 1; t.set({ sel: 1 }); t.begin(false);
  const bar = 240 / 132; for (let x = -4; x < bar * 12.6; x += 1 / 120) t.update(x);
  t.draw(bar * 12.6); t.set({ state: "menu" });
  document.getElementById("popMenu").classList.remove("show");
});
await shot("drum-fever.png");
await page.evaluate(() => {
  const t = __t; t.set({ sel: 1 }); t.begin(false);
  const bar = 240 / 132; for (let x = -4; x < bar * 18.3; x += 1 / 120) t.update(x);
  t.draw(bar * 18.3); t.set({ state: "menu" });
});
await shot("drum-balloon.png");
await page.evaluate(() => { __t.toMenu(); document.getElementById("optAuto").checked = false; });
await shot("drum-menu.png");

// 11) 한국어, 로비
await page.evaluate(() => localStorage.setItem("gr.lang", JSON.stringify("ko")));
await page.cdp("Network.setBlockedURLs", { urls: [] });
await page.goto(B + "/drum/index.html");
r = await page.evaluate(() => ({ lang: document.documentElement.lang, h1: document.querySelector("h1").textContent, songs: [...document.querySelectorAll(".song b")].map(e => e.textContent).join(), opts: [...document.querySelectorAll(".opts span")].map(e => e.textContent).join(), pad: [...document.querySelectorAll(".drumpad .key span")].map(e => e.textContent).join(""), practice: document.getElementById("btnPractice").textContent }));
ok("한국어 화면", r.lang === "ko" && r.h1 === "드러머 리듬" && r.songs === "축제 행진곡,오프닝 대시,질주 축제 록" && r.opts === "노트 속도,싱크 보정,자동 연주" && r.pad === "딱쿵쿵딱" && r.practice === "자유 연습", r);
await page.goto(B + "/index.html");
r = await page.evaluate(() => ({ cards: [...document.querySelectorAll("a.card")].map(a => a.getAttribute("href") + ":" + a.querySelector("h2").textContent), best: document.getElementById("bestDrum").textContent }));
ok("로비: 드러머 리듬 카드", r.cards.length === __GAMES__ && r.cards[4] === "drum/index.html:드러머 리듬" && r.best === "0", r);
await page.evaluate(() => { document.querySelector('a[href="drum/index.html"]').scrollIntoView({ block: "center" }); });
await shot("drum-lobby.png");
await page.evaluate(() => localStorage.removeItem("gr.lang"));

// 12) 휴대폰 화면
console.log("== 휴대폰 화면");
await mobile(true);
await load();
r = await page.evaluate(() => {
  const R = sel => { const b = document.querySelector(sel).getBoundingClientRect(); return { l: Math.round(b.left), t: Math.round(b.top), r: Math.round(b.right), b: Math.round(b.bottom), w: Math.round(b.width), h: Math.round(b.height) }; };
  return { W: __t.s.W, cv: R("#field"), pad: R(".drumpad"), key: R(".drumpad .key"), menu: R("#popMenu .panel"), vw: innerWidth, vh: innerHeight, scrollH: document.documentElement.scrollHeight, scrollW: document.documentElement.scrollWidth, keysPc: getComputedStyle(document.querySelector("#popMenu .keys-pc")).display };
});
ok("휴대폰: 좁은 화면용 무대(560x380), 큼직한 북 버튼이 화면 안에 겹치지 않게", r.W === 560 && r.cv.b <= r.pad.t && r.pad.b <= r.vh && r.scrollH <= r.vh && r.scrollW <= r.vw && r.key.h >= 90 && r.cv.w >= 340 && r.menu.t >= 0 && r.menu.b <= r.vh && r.keysPc === "none", r);
console.log("      배치: " + JSON.stringify(r));
await shot("m-drum-menu.png");
await tap("#btnPractice");
await page.waitForFunction(() => __t.s.state === "playing", undefined, { timeout: 5000 });
const l0 = await page.evaluate(() => [...__t.s.lights]);
await tap('.drumpad [data-hit="don"][data-hand="0"]'); await tap('.drumpad [data-hit="ka"][data-hand="1"]');
const l1 = await page.evaluate(() => [...__t.s.lights]);
ok("휴대폰: 북 버튼을 누르면 해당 북이 쳐짐", l1[0] !== l0[0] && l1[3] !== l0[3] && l1[1] === l0[1] && l1[2] === l0[2], { l0, l1 });
await page.evaluate(() => { const t = __t; t.toMenu(); document.getElementById("optAuto").checked = true; t.set({ sel: 0 }); t.begin(false); const bar = 240 / 105; for (let x = -4; x < bar * 17.4; x += 1 / 120) t.update(x); t.draw(bar * 17.4); t.set({ state: "menu" }); document.getElementById("popMenu").classList.remove("show"); });
await shot("m-drum.png");

await page.evaluate(keys => { keys.forEach(k => localStorage.removeItem("gr." + k)); sessionStorage.clear(); }, KEYS);
await mobile(false);
await page.cdp("Network.setBlockedURLs", { urls: [] });
await page.cdp("Network.setCacheDisabled", { cacheDisabled: false });
console.log(`\nRESULT: ${pass} passed, ${fail} failed`);
await task.finish({ keep: [] });
