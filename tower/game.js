// 탑 쌓기: 좌우로 움직이는 층을 눌러서 멈춘다. 어긋난 만큼 잘리고, 완전히 빗나가면 끝난다
(() => {
  const W = 360, H = 480, FH = 28, BASE_Y = 420;          // 한 층 높이, 맨 아래층의 윗면 y
  const BASE_W = 180, MIN_W = 6;                          // 겹친 폭이 6px보다 좁으면 빗나간 것으로 본다
  const LEFT = 50, RIGHT = 310;                           // 움직이는 층의 가운데가 오가는 범위
  const SPEED = 150, SPEED_UP = 4, SPEED_MAX = 340;       // px/s, 한 층마다 4씩 빨라짐
  const PERFECT = 4;                                      // 이만큼(px)까지 어긋나면 자르지 않고 딱 맞춰 준다
  const LOCK = 0.15;                                      // 새 층이 나온 직후의 실수 연타를 무시하는 시간(초)
  const VIEW = 6, GRAV = 1400, FLASH = 0.6, OVER_DELAY = 0.8, STEP = 1 / 120;   // VIEW층부터 화면이 따라 올라간다
  const SKIES = [['#5fb8f0', '#d6f1ff'], ['#6a5acd', '#ffb27a'], ['#0d1236', '#3b3f86'], ['#05060f', '#1a1440']];   // 낮, 노을, 밤, 우주
  const SKY_FLOORS = 15;                                  // 15층마다 다음 하늘로 바뀐다

  const $ = id => document.getElementById(id);
  const ctx = GR.fitCanvas($('field'), W, H, () => draw());

  let state = 'ready', floors = [{ x: (W - BASE_W) / 2, w: BASE_W }], mover = null, scraps = [];
  let count = 0, perfects = 0, age = 0, flash = 0, cam = 0, overT = 0;
  let best = GR.store.get('tower.best', 0);

  const speed = () => Math.min(SPEED_MAX, SPEED + count * SPEED_UP);
  const topY = i => BASE_Y - i * FH;                      // i번째 층의 윗면 y(화면 이동 전)

  // 다음 층은 왼쪽과 오른쪽에서 번갈아 나온다
  function spawn() {
    const w = floors[count].w, dir = count % 2 ? -1 : 1;
    mover = { x: (dir > 0 ? LEFT : RIGHT) - w / 2, w, dir };
    age = 0;
  }

  function drop() {
    if (state !== 'playing' || age < LOCK) return;
    const top = floors[count], off = mover.x - top.x, w = top.w - Math.abs(off);
    const scrap = (x, w) => scraps.push({ x, w, y: topY(count + 1), vy: 0, vx: off > 0 ? 40 : -40, i: count + 1 });
    if (Math.abs(off) <= PERFECT) {
      floors.push({ x: top.x, w: top.w });
      perfects++;
      flash = FLASH;
    } else if (w < MIN_W) {
      scrap(mover.x, mover.w);
      mover = null;
      state = 'dead';
      overT = OVER_DELAY;
      if (count > best) { best = count; GR.store.set('tower.best', best); }
      return;
    } else {
      floors.push({ x: Math.max(top.x, mover.x), w });
      scrap(off > 0 ? top.x + top.w : mover.x, Math.abs(off));
      flash = 0;
    }
    count++;
    hud();
    spawn();
  }

  function step(dt) {
    if (state === 'paused') return;
    flash = Math.max(0, flash - dt);
    cam += (Math.max(0, count - VIEW) * FH - cam) * Math.min(1, 8 * dt);
    for (const s of scraps) { s.vy += GRAV * dt; s.y += s.vy * dt; s.x += s.vx * dt; }
    scraps = scraps.filter(s => s.y + cam < H + FH);
    if (state === 'dead' && (overT -= dt) <= 0) {
      state = 'over';
      $('overScore').textContent = count;
      $('overBest').textContent = best;
      $('overPerfects').textContent = perfects;
      GR.show('popOver', true);
    }
    if (state !== 'playing') return;
    age += dt;
    mover.x += mover.dir * speed() * dt;
    const mid = mover.x + mover.w / 2;
    if (mid >= RIGHT) mover.dir = -1;
    else if (mid <= LEFT) mover.dir = 1;
  }

  function hud() {
    $('score').textContent = count;
    $('best').textContent = Math.max(best, count);
    $('perfects').textContent = perfects;
  }

  function start() {
    state = 'playing';
    floors = [{ x: (W - BASE_W) / 2, w: BASE_W }]; scraps = [];
    count = perfects = flash = cam = overT = 0;
    spawn();
    for (const id of ['popStart', 'popPause', 'popOver']) GR.show(id, false);
    hud();
  }

  function setPaused(on) {
    if (state !== (on ? 'playing' : 'paused')) return;
    state = on ? 'paused' : 'playing';
    GR.show('popPause', on);
  }

  // ---- 그리기 ----
  function drawFloor(x, w, y, i) {
    const hue = (200 + i * 11) % 360;
    ctx.fillStyle = `hsl(${hue} 62% 60%)`; ctx.fillRect(x, y, w, FH);
    ctx.fillStyle = `hsl(${hue} 70% 78%)`; ctx.fillRect(x, y, w, 5);
    ctx.fillStyle = `hsl(${hue} 50% 44%)`; ctx.fillRect(x, y + FH - 2, w, 2);
    ctx.fillStyle = '#fff3b8';                            // 창문은 화면 기준 20px 간격이라 층끼리 줄이 맞는다
    for (let wx = Math.ceil((x + 5) / 20) * 20; wx + 9 <= x + w - 5; wx += 20) ctx.fillRect(wx, y + 10, 9, 11);
  }

  function drawSky() {
    const at = Math.min(SKIES.length - 1, cam / FH / SKY_FLOORS), i = Math.floor(at);
    const paint = ([a, b]) => {
      const g = ctx.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, a); g.addColorStop(1, b);
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    };
    paint(SKIES[i]);
    if (at > i) { ctx.globalAlpha = at - i; paint(SKIES[i + 1]); ctx.globalAlpha = 1; }
    ctx.fillStyle = '#fff';
    ctx.globalAlpha = Math.max(0, Math.min(1, at - 1));   // 별은 노을이 지나면서 나타난다
    for (let n = 0; n < 40; n++) ctx.fillRect((n * 97) % W, ((n * 61) % H + cam * 0.1) % H, 2, 2);
    ctx.globalAlpha = 0.75 * Math.max(0, 1 - at / 2);     // 구름은 밤이 되면 사라진다
    for (let n = 0; n < 4; n++) {
      const x = (n * 131 + 30) % W, y = (n * 143 + 40 + cam * 0.5) % (H + 60) - 30;
      GR.rr(ctx, x - 34, y, 68, 16, 8); ctx.fill();
      GR.rr(ctx, x - 18, y - 10, 36, 20, 10); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function draw() {
    drawSky();
    ctx.save();
    ctx.translate(0, cam);
    ctx.fillStyle = '#5cbf6a'; ctx.fillRect(0, BASE_Y + FH, W, H);
    ctx.fillStyle = '#3f9a52'; ctx.fillRect(0, BASE_Y + FH, W, 5);
    floors.forEach((f, i) => { if (topY(i) + cam < H) drawFloor(f.x, f.w, topY(i), i); });
    for (const s of scraps) drawFloor(s.x, s.w, s.y, s.i);
    if (mover) drawFloor(mover.x, mover.w, topY(count + 1), count + 1);
    if (flash > 0) {
      const f = floors[count], grow = (1 - flash / FLASH) * 14;
      ctx.globalAlpha = flash / FLASH;
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 4;
      ctx.strokeRect(f.x - grow, topY(count) - grow, f.w + grow * 2, FH + grow * 2);
      ctx.font = "26px Jua, sans-serif"; ctx.textAlign = 'center';
      ctx.strokeStyle = '#2a335c'; ctx.lineWidth = 5; ctx.fillStyle = '#ffe07a';
      ctx.strokeText(GR.t('towerPerfect'), W / 2, topY(count) - 70 - grow);
      ctx.fillText(GR.t('towerPerfect'), W / 2, topY(count) - 70 - grow);
      ctx.globalAlpha = 1;
    }
    ctx.restore();
  }

  let last = 0, rest = 0;
  function frame(t) {
    // 고정 간격으로 나눠 계산해 화면 속도가 달라도 층이 같은 빠르기로 움직인다
    rest += Math.min(0.05, (t - last) / 1000);
    last = t;
    for (; rest >= STEP; rest -= STEP) step(STEP);
    draw();
    requestAnimationFrame(frame);
  }

  addEventListener('keydown', e => {
    if (e.code === 'Space' || e.code === 'ArrowDown') {
      e.preventDefault();
      if (e.repeat) return;
      if (state === 'ready' || state === 'over') start();
      else if (state === 'paused') setPaused(false);
      else drop();
    } else if (e.code === 'KeyP' || e.code === 'Escape') {
      e.preventDefault();
      setPaused(state === 'playing');
    }
  });
  document.querySelector('.stage').addEventListener('pointerdown', e => { e.preventDefault(); drop(); });
  GR.hold(document.querySelector('.key'), drop);

  $('btnStart').onclick = start;
  $('btnPause').onclick = () => setPaused(true);
  $('btnResume').onclick = () => setPaused(false);
  document.querySelectorAll('[data-restart]').forEach(el => { el.onclick = start; });
  document.addEventListener('visibilitychange', () => { if (document.hidden) setPaused(true); });

  hud();
  requestAnimationFrame(frame);
})();
