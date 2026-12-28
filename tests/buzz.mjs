// 블록 쌓기, 벽돌깨기, 스네이크의 진동 시험: python3 tests/runner.py buzz
const task = await createTaskSpace("game room buzz __RUN__");
const page = task.page("p1");
const B = "http://127.0.0.1:__PORT__";
let pass = 0, fail = 0;
const ok = (name, cond, info) => { cond ? pass++ : fail++; console.log((cond ? "PASS  " : "FAIL  ") + name + "  " + JSON.stringify(info)); };
await page.cdp("Network.enable");
await page.cdp("Network.setCacheDisabled", { cacheDisabled: true });
const load = async (dir, re, hook) => {
  await page.cdp("Network.setBlockedURLs", { urls: [] });
  await page.goto(B + dir);
  await page.evaluate(async () => { sessionStorage.src = await (await fetch("game.js", { cache: "no-store" })).text(); });
  await page.cdp("Network.setBlockedURLs", { urls: ["*" + dir.replace("index.html", "game.js")] });
  await page.reload();
  await page.evaluate(({ re, hook }) => {
    window.__v = []; Object.defineProperty(navigator, "vibrate", { value: p => { __v.push(p); return true; }, configurable: true });
    const src = sessionStorage.src, p = src.replace(new RegExp(re), m => hook + m); if (p === src) throw new Error("patch failed"); (0, eval)(p);
  }, { re, hook });
};
const END = "requestAnimationFrame\\(frame\\);\\s*\\}\\)\\(\\);\\s*$";

await load("/snake/index.html", END, `window.__t = { set(o) { if ("snake" in o) snake = o.snake; if ("enemies" in o) enemies = o.enemies; if ("state" in o) state = o.state; if ("invLeft" in o) invLeft = o.invLeft; if ("stage" in o) stage = o.stage; }, setupStage, moveEnemies, update, die };`);
let r = await page.evaluate(() => {
  const line = (x, y, dx, dy, n) => Array.from({ length: n }, (_, i) => ({ x: x - dx * i, y: y - dy * i }));
  const out = {};
  __t.set({ stage: 3, state: "paused" }); __t.setupStage();
  const foe = { body: line(22, 15, 0, 1, 6), dir: { x: 0, y: 1 }, chase: false };       // 머리에서 맨해튼 7칸
  __t.set({ snake: line(22, 22, 1, 0, 4), enemies: [foe, { body: line(40, 40, 1, 0, 6), dir: { x: 1, y: 0 }, chase: false }] });
  __t.moveEnemies(); out.chaseStart = __v.slice(); __t.moveEnemies(); out.chaseAgain = __v.slice();
  __v.length = 0; __t.set({ enemies: [], state: "playing", invLeft: 2.05 });
  __t.update(0.03); out.before = __v.slice(); __t.update(0.03); out.cross = __v.slice(); __t.update(0.03); out.after = __v.slice();
  __v.length = 0; __t.die(); out.die = __v.slice();
  return out;
});
ok("스네이크: 추격 시작 때 짧은 진동 1번(계속 추격 중엔 반복 없음)", r.chaseStart.join() === "80" && r.chaseAgain.join() === "80", r);
ok("스네이크: 무적 2초 남는 순간 짧은 진동 1번", r.before.length === 0 && r.cross.join() === "80" && r.after.join() === "80", r);
ok("스네이크: 게임 오버 긴 진동", r.die.join() === "400", r);

await load("/bricks/index.html", "showSelect\\(\\);\\s*" + END, `window.__t = { get s() { return { lives, state }; }, startLevel, explode, loseLife };`);
r = await page.evaluate(() => {
  const out = {}; __t.startLevel(1, true);
  __t.explode(2, 2); out.bomb = __v.slice(); __v.length = 0;
  __t.loseLife(); out.life = __v.slice(); out.lives = __t.s.lives; __v.length = 0;
  __t.loseLife(); __t.loseLife(); out.over = __v.slice(); out.state = __t.s.state;
  return out;
});
ok("벽돌깨기: 폭탄 폭발 짧은 진동", r.bomb.join() === "80", r);
ok("벽돌깨기: 목숨 잃을 때·게임 오버 때 긴 진동", r.life.join() === "400" && r.lives === 2 && r.over.join() === "400,400" && r.state === "over", r);

await load("/blocks/index.html", END, `window.__t = { get s() { return { board, piece, state, danger }; }, start, lock, hits, gameOver };`);
r = await page.evaluate(() => {
  const out = {}, t = __t;
  const drop = () => { const p = t.s.piece; while (!t.hits(p.m, p.x, p.y + 1)) p.y++; };
  t.start(); drop(); t.lock(); out.low = __v.slice(); out.dangerLow = t.s.danger;         // 바닥에 한 개: 위험 아님
  t.s.board[4][0] = "#fff"; drop(); t.lock(); out.enter = __v.slice(); out.dangerOn = t.s.danger;   // 위에서 5번째 줄에 블록
  drop(); t.lock(); out.stay = __v.slice();                                              // 계속 위험: 반복 없음
  t.s.board[4][0] = 0; drop(); t.lock(); out.dangerOff = t.s.danger; __v.length = 0;
  t.s.board[3][9] = "#fff"; drop(); t.lock(); out.again = __v.slice();                    // 벗어났다가 다시 위험
  __v.length = 0; t.gameOver(); out.over = __v.slice();
  t.start(); out.reset = t.s.danger;
  return out;
});
ok("블록 쌓기: 위 5줄에 쌓이는 순간 짧은 진동 1번, 벗어났다 다시 들어가면 또 1번", r.low.length === 0 && !r.dangerLow && r.enter.join() === "80" && r.dangerOn && r.stay.join() === "80" && !r.dangerOff && r.again.join() === "80", r);
ok("블록 쌓기: 게임 오버 긴 진동, 새 게임에서 위험 상태 초기화", r.over.join() === "400" && r.reset === false, r);

// 진동을 지원하지 않는 브라우저(아이폰 사파리)에서도 오류 없이 동작
await page.cdp("Network.setBlockedURLs", { urls: [] });
await page.goto(B + "/snake/index.html");
r = await page.evaluate(() => { Object.defineProperty(navigator, "vibrate", { value: undefined, configurable: true }); try { GR.buzz(); GR.buzz(true); return "ok"; } catch (e) { return String(e); } });
ok("진동 미지원 브라우저: 오류 없음", r === "ok", r);
console.log(`RESULT: ${pass} passed, ${fail} failed`);
await page.cdp("Network.setCacheDisabled", { cacheDisabled: false });
await task.finish({ keep: [] });
