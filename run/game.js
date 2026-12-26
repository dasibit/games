// 끝없는 달리기: 터치 한 번으로 점프해 장애물을 넘고 별을 모은다
(() => {
  const W = 480, H = 360, GROUND = 290;
  const PX = 90, PW = 22, PH = 32;                        // 주인공의 가운데 x, 판정 크기(그림보다 조금 작게)
  const GRAV = 2200, JUMP = 700;                          // 점프 높이 약 111px, 공중에 0.64초
  const AIR = 2 * JUMP / GRAV;
  const SPEED = 220, SPEED_MAX = 460, ACCEL = 4;          // 1초마다 4px/s씩 빨라져 1분 뒤 최고 속도
  const COYOTE = 0.06, BUFFER = 0.1, OVER_DELAY = 0.7, STEP = 1 / 120;
  const STAR = 10, UNIT = 20;                             // 별 점수, 20px 달릴 때마다 1점
  // 장애물: h는 땅에서의 높이, lift는 땅에서 떨어진 높이(새는 뛰지 않으면 지나간다)
  const KINDS = { rock: { w: 26, h: 28 }, crate: { w: 30, h: 58 }, pit: { w: 0, h: 0 }, bird: { w: 34, h: 24, lift: 72 } };
  const BIRD_FROM = 150;                                  // 새는 150점부터 나온다

  const $ = id => document.getElementById(id);
  const ctx = GR.fitCanvas($('field'), W, H, () => draw());

  let state = 'ready', y = GROUND, vy = 0, onGround = true, coyote = 0, buffer = 0;
  let speed = SPEED, dist = 0, stars = 0, score = 0, things = [], coins = [], nextAt = 0, overT = 0, clock = 0;
  let best = GR.store.get('run.best', 0);

  const rand = (lo, hi) => lo + Math.random() * (hi - lo);

  // 다음 장애물과 별을 화면 오른쪽 밖에 놓는다
  function spawn() {
    const kinds = score >= BIRD_FROM ? ['rock', 'crate', 'pit', 'bird'] : ['rock', 'crate', 'pit'];
    const kind = kinds[Math.floor(Math.random() * kinds.length)];
    const x = W + 20;
    const w = kind === 'pit' ? rand(56, Math.min(110, speed * 0.42)) : KINDS[kind].w;
    things.push({ kind, x, w });
    // 착지한 뒤 다시 뛸 수 있는 간격(점프 시간 + 반응 시간)을 늘 남긴다
    const gap = speed * (AIR + 0.3) + rand(0, speed * 0.8);
    nextAt = dist + w + gap;
    if (Math.random() < 0.55) {
      const mid = x + w + gap / 2, high = Math.random() < 0.5;
      for (let i = -1; i <= 1; i++) coins.push({ x: mid + i * 28, y: high ? GROUND - 90 + Math.abs(i) * 14 : GROUND - 18 });
    }
  }

  function jump() {
    if (state === 'playing') buffer = BUFFER;
  }

  const overPit = () => things.some(o => o.kind === 'pit' && PX > o.x && PX < o.x + o.w);

  function hit(o) {
    const k = KINDS[o.kind];
    if (o.kind === 'pit') return false;
    const bottom = GROUND - (k.lift || 0);
    return PX + PW / 2 > o.x + 2 && PX - PW / 2 < o.x + o.w - 2 && y > bottom - k.h + 2 && y - PH < bottom;
  }

  function die(fell) {
    state = fell ? 'falling' : 'dead';
    overT = OVER_DELAY;
    if (score > best) { best = score; GR.store.set('run.best', best); }
    hud();
  }

  function step(dt) {
    clock += dt;
    if (state === 'falling') { vy += GRAV * dt; y = Math.min(H + 60, y + vy * dt); }
    if (state === 'falling' || state === 'dead') {
      if ((overT -= dt) <= 0) {
        state = 'over';
        $('overScore').textContent = score;
        $('overBest').textContent = best;
        $('overStars').textContent = stars;
        GR.show('popOver', true);
      }
      return;
    }
    if (state !== 'playing') return;

    speed = Math.min(SPEED_MAX, speed + ACCEL * dt);
    const dx = speed * dt;
    dist += dx;
    for (const o of things) o.x -= dx;
    for (const c of coins) c.x -= dx;
    things = things.filter(o => o.x + o.w > -10);
    coins = coins.filter(c => c.x > -10 && !c.got);
    if (dist >= nextAt) spawn();

    buffer -= dt;
    coyote = onGround ? COYOTE : coyote - dt;
    if (buffer > 0 && coyote > 0) { vy = -JUMP; onGround = false; coyote = buffer = 0; }
    if (onGround && overPit()) onGround = false;          // 발밑이 비면 떨어진다
    if (!onGround) {
      const before = y;
      vy += GRAV * dt;
      y += vy * dt;
      if (y >= GROUND && before <= GROUND && vy > 0 && !overPit()) { y = GROUND; vy = 0; onGround = true; }
      else if (y > GROUND && (y > GROUND + 14 || !overPit())) { die(true); return; }   // 구멍에 빠졌거나 안쪽 벽에 걸림
    }

    for (const c of coins) if (!c.got && Math.abs(c.x - PX) < 18 && Math.abs(c.y - (y - PH / 2)) < 24) { c.got = true; stars++; }
    score = Math.floor(dist / UNIT) + stars * STAR;
    hud();
    if (things.some(hit)) die(false);
  }

  function hud() {
    $('score').textContent = score;
    $('best').textContent = Math.max(best, score);
    $('stars').textContent = stars;
  }

  function start() {
    state = 'playing';
    y = GROUND; vy = 0; onGround = true; coyote = buffer = 0;
    speed = SPEED; dist = 0; stars = 0; score = 0; things = []; coins = []; overT = 0;
    nextAt = SPEED * 1.2;                                 // 처음 1.2초는 빈 길
    for (const id of ['popStart', 'popPause', 'popOver']) GR.show(id, false);
    hud();
  }

  function setPaused(on) {
    if (state !== (on ? 'playing' : 'paused')) return;
    state = on ? 'paused' : 'playing';
    GR.show('popPause', on);
  }

  function star(x, cy, r) {
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * 0.45 : r;
      ctx.lineTo(x + Math.cos(a) * rr, cy + Math.sin(a) * rr);
    }
    ctx.closePath();
    ctx.fill();
  }

  // 주인공: 긴 귀를 가진 둥근 토끼
  function drawHero() {
    const run = onGround && state === 'playing' ? Math.sin(dist / 14) : 0.6;
    ctx.save();
    ctx.translate(PX, y);
    ctx.fillStyle = '#f4f0ff';
    for (const [ex, tilt] of [[-4, -0.5], [5, -0.15]]) {
      ctx.save(); ctx.translate(ex, -30); ctx.rotate(tilt);
      ctx.beginPath(); ctx.ellipse(0, -11, 4.5, 13, 0, 0, 7); ctx.fill();
      ctx.fillStyle = '#ffb3c7'; ctx.beginPath(); ctx.ellipse(0, -11, 2, 9, 0, 0, 7); ctx.fill();
      ctx.fillStyle = '#f4f0ff';
      ctx.restore();
    }
    ctx.beginPath(); ctx.ellipse(0, -18, 15, 15, 0, 0, 7); ctx.fill();       // 몸
    ctx.beginPath(); ctx.arc(-14, -15, 5, 0, 7); ctx.fill();                 // 꼬리
    ctx.fillRect(-9 + run * 5, -7, 7, 7); ctx.fillRect(3 - run * 5, -7, 7, 7); // 발
    ctx.fillStyle = '#2a335c'; ctx.beginPath(); ctx.arc(7, -21, 2.6, 0, 7); ctx.fill();
    ctx.fillStyle = '#ff8fab'; ctx.beginPath(); ctx.arc(14, -16, 2.2, 0, 7); ctx.fill();
    ctx.restore();
  }

  function drawThing(o) {
    const k = KINDS[o.kind];
    if (o.kind === 'rock') {
      ctx.fillStyle = '#8c93b8';
      ctx.beginPath(); ctx.moveTo(o.x, GROUND); ctx.lineTo(o.x + 4, GROUND - 18); ctx.lineTo(o.x + 12, GROUND - k.h); ctx.lineTo(o.x + 22, GROUND - 20); ctx.lineTo(o.x + o.w, GROUND); ctx.fill();
    } else if (o.kind === 'crate') {
      for (let i = 0; i < 2; i++) {
        const top = GROUND - (i + 1) * 29;
        ctx.fillStyle = '#c98a4b'; ctx.fillRect(o.x, top, o.w, 29);
        ctx.strokeStyle = '#7d4f24'; ctx.lineWidth = 2; ctx.strokeRect(o.x + 1, top + 1, o.w - 2, 27);
        ctx.beginPath(); ctx.moveTo(o.x + 2, top + 2); ctx.lineTo(o.x + o.w - 2, top + 27); ctx.stroke();
      }
    } else if (o.kind === 'bird') {
      const by = GROUND - k.lift - k.h / 2, flap = Math.sin(clock * 14) * 9;
      ctx.fillStyle = '#ff7a59';
      ctx.beginPath(); ctx.ellipse(o.x + 17, by, 13, 9, 0, 0, 7); ctx.fill();
      ctx.beginPath(); ctx.moveTo(o.x + 14, by - 2); ctx.lineTo(o.x + 30, by - 4 - flap); ctx.lineTo(o.x + 25, by + 2); ctx.fill();
      ctx.fillStyle = '#ffd23c'; ctx.beginPath(); ctx.moveTo(o.x + 6, by - 3); ctx.lineTo(o.x - 2, by + 1); ctx.lineTo(o.x + 6, by + 4); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(o.x + 10, by - 2, 3, 0, 7); ctx.fill();
      ctx.fillStyle = '#2a335c'; ctx.beginPath(); ctx.arc(o.x + 9, by - 2, 1.6, 0, 7); ctx.fill();
    }
  }

  function draw() {
    const sky = ctx.createLinearGradient(0, 0, 0, GROUND);
    sky.addColorStop(0, '#141a3a'); sky.addColorStop(1, '#4a4f9a');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#fff6c9';
    ctx.beginPath(); ctx.arc(400, 62, 24, 0, 7); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.55)';
    for (let i = 0; i < 24; i++) ctx.fillRect(((i * 97 - dist * 0.04) % W + W) % W, (i * 53) % 150 + 8, 2, 2);
    for (const [color, rate, r, gap] of [['#353b78', 0.15, 90, 170], ['#2d5a7a', 0.4, 60, 120]]) {   // 먼 언덕, 가까운 언덕
      ctx.fillStyle = color;
      for (let x = -(dist * rate % gap) - gap; x < W + gap; x += gap) { ctx.beginPath(); ctx.arc(x, GROUND + 24, r, Math.PI, 0); ctx.fill(); }
    }
    ctx.fillStyle = '#4fbf7a'; ctx.fillRect(0, GROUND, W, 10);
    ctx.fillStyle = '#6b4a3a'; ctx.fillRect(0, GROUND + 10, W, H - GROUND - 10);
    ctx.fillStyle = '#7d5a48';
    for (let x = -(dist % 40); x < W; x += 40) { ctx.fillRect(x, GROUND + 26, 14, 5); ctx.fillRect(x + 20, GROUND + 50, 10, 4); }
    for (const o of things) if (o.kind === 'pit') {
      ctx.fillStyle = '#0b0e22'; ctx.fillRect(o.x, GROUND, o.w, H - GROUND);
    }
    for (const o of things) drawThing(o);
    ctx.fillStyle = '#ffd23c';
    for (const c of coins) if (!c.got) star(c.x, c.y, 9);
    drawHero();
  }

  let last = 0, rest = 0;
  function frame(t) {
    // 고정 간격으로 나눠 계산해 화면 속도가 달라도 점프 높이가 같다
    rest += Math.min(0.05, (t - last) / 1000);
    last = t;
    for (; rest >= STEP; rest -= STEP) step(STEP);
    draw();
    requestAnimationFrame(frame);
  }

  const JUMP_KEYS = ['Space', 'ArrowUp', 'KeyW'];
  addEventListener('keydown', e => {
    if (JUMP_KEYS.includes(e.code)) {
      e.preventDefault();
      if (e.repeat) return;
      if (state === 'ready' || state === 'over') start();
      else if (state === 'paused') setPaused(false);
      else jump();
    } else if (e.code === 'KeyP' || e.code === 'Escape') {
      e.preventDefault();
      setPaused(state === 'playing');
    }
  });
  document.querySelector('.stage').addEventListener('pointerdown', e => { e.preventDefault(); jump(); });
  GR.hold(document.querySelector('.key'), jump);

  $('btnStart').onclick = start;
  $('btnPause').onclick = () => setPaused(true);
  $('btnResume').onclick = () => setPaused(false);
  document.querySelectorAll('[data-restart]').forEach(el => { el.onclick = start; });
  document.addEventListener('visibilitychange', () => { if (document.hidden) setPaused(true); });

  hud();
  requestAnimationFrame(frame);
})();
