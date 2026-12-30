// 내 사진 퍼즐 시험: python3 tests/runner.py jigsaw
const task = await createTaskSpace("game room jigsaw __RUN__");
const page = await task.newPage();
const B = "http://127.0.0.1:__PORT__", SHOT = "__SHOT__/";
let pass = 0, fail = 0;
const ok = (name, cond, info) => { cond ? pass++ : fail++; console.log((cond ? "PASS  " : "FAIL  ") + name + (cond ? "" : "  " + JSON.stringify(info))); };
const sleep = ms => page.evaluate(ms => new Promise(r => setTimeout(r, ms)), ms);
const mouse = (type, x, y, down = type !== "mouseReleased") => page.cdp("Input.dispatchMouseEvent", { type, x, y, button: "left", buttons: down ? 1 : 0, clickCount: 1 });
const clickAt = async p => { await mouse("mousePressed", p.x, p.y); await mouse("mouseReleased", p.x, p.y); };
const center = sel => page.evaluate(sel => { const el = document.querySelector(sel); el.scrollIntoView({ block: "center" }); const r = el.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; }, sel);
const click = async sel => clickAt(await center(sel));
const shot = async name => { try { await page.screenshot({ path: SHOT + name }); } catch (e) { console.log("shot failed", name); } };
const screen = async (width, height, touchOn) => {
  await page.cdp("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: touchOn ? 2 : 1, mobile: false });
  await page.cdp("Emulation.setTouchEmulationEnabled", touchOn ? { enabled: true, maxTouchPoints: 5 } : { enabled: false });
};
const wipe = () => page.evaluate(async () => { localStorage.clear(); const d = await db.open(); d.close(); await new Promise(r => { const q = indexedDB.deleteDatabase("photo-jigsaw"); q.onsuccess = q.onerror = q.onblocked = r; }); });
const open = async () => {
  await page.goto(B + "/jigsaw/index.html");
  await page.evaluate(() => { window.__errs = []; addEventListener("error", e => __errs.push(String(e.message))); window.__v = []; Object.defineProperty(navigator, "vibrate", { value: p => { __v.push(p); return true; }, configurable: true }); });
  for (let i = 0; i < 40 && !(await page.evaluate(() => !!pick.image)); i++) await sleep(100);
};
// i번 조각을 아직 붙지 않은 이웃 옆으로 끌어다 놓을 때의 화면 좌표
const move = () => page.evaluate(() => {
  const c = game.cam, S = (x, y) => ({ x: (x - c.x) * c.k + c.sx, y: (y - c.y) * c.k + c.sy });
  for (const o of game.Q) for (const k of game.P[o.i].near) { const q = game.Q[k]; if (q.g === o.g || game.group(q.g).length > 1) continue; const [x, y] = game.beside(o, q); return { from: S(q.x, q.y), to: S(x, y) }; }
});
const drag = async ({ from, to }) => { await mouse("mousePressed", from.x, from.y); for (const s of [0.3, 0.7, 1]) await mouse("mouseMoved", from.x + (to.x - from.x) * s, from.y + (to.y - from.y) * s); await mouse("mouseReleased", to.x, to.y); };
const set = o => page.evaluate(o => { for (const k in o) { const i = [...document.getElementsByName(k)].find(i => i.value === o[k]); i.click(); } }, o);
await page.cdp("Network.enable");
await page.cdp("Network.setCacheDisabled", { cacheDisabled: true });
await screen(1280, 800, false);

console.log("== 내 사진 퍼즐");
await open(); await wipe(); await open();
let r = await page.evaluate(() => ({ title: document.title, lang: document.documentElement.lang, h1: document.querySelector("h1").textContent, room: document.getElementById("room").getAttribute("aria-label"), photos: document.querySelectorAll(".photo").length, errs: __errs, out: performance.getEntriesByType("resource").map(e => e.name).filter(n => !n.startsWith("data:") && !n.startsWith("blob:")) }));
ok("첫 화면: 영어가 기본, 기본 이미지 4장, 바깥에서 받는 파일 없음", r.title === "My Photo Puzzle - Game Room" && r.lang === "en" && r.h1 === "My Photo Puzzle" && r.room === "Back to game room" && r.photos === 4 && !r.errs.length && !r.out.length, r);
r = await page.evaluate(() => fetch("/index.html").then(() => "열림", () => "막힘"));
ok("사진이 나갈 수 없도록 페이지의 네트워크 연결이 막혀 있음", r === "막힘", r);
await shot("jigsaw-menu.png");
await click("#room"); await sleep(400);
ok("로비로 가는 버튼(실제 클릭)", await page.evaluate(() => location.pathname) === "/index.html", 0);

// 한 판: 조각을 실제로 끌어 맞춘다
await open(); await set({ want: "12", turn: "off", rival: "off" });
await click("#start"); await sleep(1300);
r = await page.evaluate(() => [document.body.className, game.n, game.joined, game.Q.every(q => q.r === 0)].join());
ok("12조각, 똑바로, 경주 없이 시작", r === "playing solo,12,0,true", r);
await drag(await move()); await sleep(250);
r = await page.evaluate(() => [game.joined, document.getElementById("me-n").textContent, game.begun, __v.length].join());
ok("조각을 이웃 옆에 끌어다 놓으면 붙고, 진동은 없음", r === "2,2/12,true,0", r);
await shot("jigsaw-play.png");
await click("#save"); await sleep(100);
await click("#back"); await sleep(200);
r = await page.evaluate(() => [document.body.className, document.getElementById("start").textContent, store.get("slots", []).length, document.querySelector("#start-row [data-slots]").textContent].join("|"));
ok("저장하고 나가면 이어서 하기와 저장한 게임이 보임", r === "|Continue (2/12)|1|Saved games (1)", r);
await open(); await click("#start"); await sleep(400);
ok("새로 열어도 하던 퍼즐을 이어서 함", await page.evaluate(() => game.joined) === 2, 0);
for (let i = 0; i < 14; i++) { const m = await move(); if (!m) break; await drag(m); await sleep(200); }
await sleep(1200);
r = await page.evaluate(() => ({ over: game.over, title: document.getElementById("end-title").textContent, shown: !document.getElementById("end").hidden, best: Object.keys(store.get("bests", {})).length, errs: __errs }));
ok("끌기만으로 다 맞추면 완성, 최고 기록이 남음", r.over && r.shown && r.title === "Puzzle complete" && r.best === 1 && !r.errs.length, r);
await shot("jigsaw-done.png");

// 돌리기, 힌트, 경주
await click("#end-menu"); await set({ turn: "on", rival: "fast", shape: "tile" }); await click("#start"); await sleep(1300);
r = await page.evaluate(async () => {
  const q = game.Q[0], a = q.r; game.turn(q, false); const b = (q.r - a + 4) % 4; game.rival.countAt(1e6) === game.n || __errs.push("rival");
  for (let i = 0; i < 14 && !game.over; i++) { game.hint(); await new Promise(r => setTimeout(r, 900)); }
  return { b, over: game.over, hints: game.hints, title: document.getElementById("end-title").textContent, best: Object.keys(store.get("bests", {})).length, it: document.getElementById("end-it-row").hidden, errs: __errs };
});
ok("누르면 90도 돌고, 힌트로 다 맞추면 기록에는 안 남으며, 경주 결과가 나옴", r.b === 1 && r.over && r.hints > 0 && r.best === 1 && !r.it && !r.errs.length, r);

// 내 사진 올리기
await click("#end-menu");
r = await page.evaluate(async () => {
  const c = document.createElement("canvas"); c.width = 900; c.height = 600; const g = c.getContext("2d"); g.fillStyle = "#48a"; g.fillRect(0, 0, 900, 600); g.fillStyle = "#fc4"; g.fillRect(300, 200, 300, 200);
  const blob = await new Promise(r => c.toBlob(r, "image/png")), dt = new DataTransfer(); dt.items.add(new File([blob], "바다 여행.png", { type: "image/png" }));
  const f = document.getElementById("file"); f.files = dt.files; f.dispatchEvent(new Event("change", { bubbles: true }));
  for (let i = 0; i < 50 && document.querySelectorAll(".photo").length < 5; i++) await new Promise(r => setTimeout(r, 100));
  return [document.querySelectorAll(".photo").length, document.getElementById("photo-name").textContent].join();
});
await open();
const kept = await page.evaluate(() => [document.querySelectorAll(".photo").length, document.getElementById("photo-name").textContent].join());
ok("올린 사진이 목록에 들어가고, 새로 열어도 남아 있음", r === "5,바다 여행" && kept === r, { r, kept });
await click(".photo .remove"); await click("#ask-yes"); await sleep(300);
ok("올린 사진 지우기", await page.evaluate(() => document.querySelectorAll(".photo").length) === 4, 0);

console.log("== 한국어와 로비");
await page.evaluate(() => localStorage.setItem("gr.lang", JSON.stringify("ko")));
await open();
r = await page.evaluate(() => ({ title: document.title, lead: document.querySelector("[data-t=lead]").textContent, room: document.getElementById("room").getAttribute("aria-label"), credit: document.querySelector(".credit").textContent }));
ok("한국어: 로비에서 고른 언어를 따르고, 기본 이미지의 출처가 보임", r.title === "내 사진 퍼즐 - 게임방" && r.lead.includes("이 기기에만 저장") && r.room === "게임방으로" && r.credit.includes("Ashim D’Silva (CC0)") && r.credit.includes("저장소 주인 제공"), r);
await page.goto(B + "/index.html"); await sleep(300);
r = await page.evaluate(() => ({ cards: [...document.querySelectorAll("a.card")].map(a => a.getAttribute("href") + ":" + a.querySelector("h2").textContent), size: document.querySelector('a.card[href^="jigsaw"] .plate').textContent }));
ok("로비: 내 사진 퍼즐 카드(16번째)", r.cards.length === __GAMES__ && r.cards[15] === "jigsaw/index.html:내 사진 퍼즐" && r.size === "12~150조각", r);

console.log("== 휴대폰 화면");
for (const [w, h] of [[390, 844], [375, 667]]) for (const lang of ["en", "ko"]) {
  await screen(w, h, true);
  await page.evaluate(lang => localStorage.setItem("gr.lang", JSON.stringify(lang)), lang);
  await open();
  r = await page.evaluate(() => { const q = s => { const b = document.querySelector(s).getBoundingClientRect(); return { l: b.left, t: b.top, r: b.right, b: b.bottom, w: b.width, h: b.height }; }; return { room: q("#room"), h1: q("h1"), start: q("#start"), scrollW: document.documentElement.scrollWidth, vw: innerWidth, vh: innerHeight }; });
  ok(`휴대폰 ${w}×${h} ${lang}: 로비 버튼과 제목이 한 줄에, 시작 버튼이 화면 안에 있음`, r.room.w >= 44 && r.room.h >= 44 && r.h1.l > r.room.r && Math.abs((r.h1.t + r.h1.b) - (r.room.t + r.room.b)) < 8 && r.h1.r <= r.vw && r.start.b <= r.vh && r.scrollW <= r.vw, r);
  if (w === 390) await shot(`m-jigsaw-${lang}.png`);
}
await screen(390, 844, true); await open(); await set({ want: "12", turn: "off", rival: "off" });
await page.evaluate(() => document.getElementById("start").click()); await sleep(1300);
const m = await move(), touch = (type, x, y) => page.cdp("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x, y, id: 1 }] });
await touch("touchStart", m.from.x, m.from.y); for (const s of [0.4, 0.8, 1]) await touch("touchMove", m.from.x + (m.to.x - m.from.x) * s, m.from.y + (m.to.y - m.from.y) * s); await touch("touchEnd"); await sleep(250);
r = await page.evaluate(() => [game.joined, __v.length, __errs.length].join());
ok("터치로 끌어 붙이기", r === "2,0,0", r);
await shot("m-jigsaw-play.png");
await wipe();
await page.cdp("Emulation.setTouchEmulationEnabled", { enabled: false });
await page.cdp("Emulation.clearDeviceMetricsOverride");

console.log(`\nRESULT: ${pass} passed, ${fail} failed`);
await task.finish({ keep: [] });
