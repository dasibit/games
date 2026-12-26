// 벽돌깨기: 100단계, 벽돌에서 떨어지는 아이템을 패들로 받으면 효과가 생긴다
(() => {
  const W = 480, H = 640, COLS = LEVEL_COLS, ROWS = 13;
  const BW = 44, BH = 18, GAP = 4, LEFT = 2, TOP = 50;
  const PAD_Y = 596, PAD_H = 14, BALL_R = 7, MAX_BALLS = 30;
  const ROW_COLORS = ['#ff8fa3', '#ffab5e', '#ffd65a', '#7fd67a', '#5fd9c9', '#6ec6f5', '#b79cf2'];
  // w: 나올 확률 가중치. 캡슐 글자와 받았을 때 문구는 GR.t('item.id'), GR.t('got.id')
  const ITEMS = [
    { id: 'multi', color: '#3fbb45', w: 3 },    // 공이 3배로
    { id: 'bomb', color: '#3c4a6b', w: 2 },     // 다음에 맞는 벽돌 주변 폭발
    { id: 'spawn', color: '#ee5563', w: 2 },    // 벽돌이 새로 생김(나쁜 아이템)
    { id: 'wide', color: '#3f9fd8', w: 2 },     // 패들 확대
    { id: 'slow', color: '#8f6fe0', w: 1.5 },   // 느린 공
    { id: 'pierce', color: '#f08a2c', w: 1 },   // 관통 공
    { id: 'life', color: '#ff6f95', w: 0.6 },   // 목숨 +1
  ];
  const ITEM_W = 46;
  const ITEM_TOTAL = ITEMS.reduce((s, it) => s + it.w, 0);
  const FONT = "'Jua', sans-serif";

  const $ = id => document.getElementById(id);
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const POPUPS = ['popSelect', 'popPause', 'popClear', 'popOver'];

  let level = 1, score = 0, lives = 3, grid = [], remaining = 0;
  let balls = [], items = [], pops = [], msg = null;
  let fx = { wide: 0, slow: 0, pierce: 0 }, time = 0, padX = W / 2;
  let state = 'select', resumeTo = 'ready', last = 0;
  const held = { left: false, right: false };

  const ctx = GR.fitCanvas($('field'), W, H, draw);

  const padW = () => (fx.wide > time ? 132 : 84);
  const speed = () => (285 + level * 2.6) * (fx.slow > time ? 0.62 : 1);
  const brickX = c => LEFT + c * (BW + GAP);
  const brickY = r => TOP + r * (BH + GAP);

  function startLevel(n, fresh) {
    level = n;
    if (fresh) { score = 0; lives = 3; }
    grid = makeLevel(n);
    while (grid.length < ROWS) grid.push(Array(COLS).fill(0));
    remaining = grid.flat().filter(v => v && v !== STEEL).length;
    items = []; pops = []; msg = null;
    fx = { wide: 0, slow: 0, pierce: 0 };
    resetBall();
    updateHud();
    POPUPS.forEach(id => GR.show(id, false));
  }

  function resetBall() {
    balls = [{ x: padX, y: PAD_Y - BALL_R, dx: 0, dy: -1, bomb: false }];
    state = 'ready';
  }

  function launch() {
    if (state !== 'ready') return;
    const a = Math.random() * 0.8 - 0.4;
    balls[0].dx = Math.sin(a);
    balls[0].dy = -Math.cos(a);
    state = 'playing';
  }

  function updateHud() {
    $('level').textContent = level;
    $('score').textContent = score;
    $('lives').textContent = lives;
  }

  // 공이 너무 수평으로 튀어 끝없이 왕복하지 않게 한다
  function fixAngle(b, jitter) {
    if (jitter) {
      const a = Math.atan2(b.dx, -b.dy) + (Math.random() - 0.5) * 0.1;
      b.dx = Math.sin(a); b.dy = -Math.cos(a);
    }
    if (Math.abs(b.dy) < 0.25) {
      b.dy = b.dy < 0 ? -0.25 : 0.25;
      b.dx = (b.dx < 0 ? -1 : 1) * Math.sqrt(1 - 0.25 * 0.25);
    }
  }

  function moveBall(b, dist, pw) {
    let n = Math.ceil(dist / 4);
    const d = dist / n;
    while (n--) {
      b.x += b.dx * d;
      b.y += b.dy * d;
      if (b.x < BALL_R) { b.x = BALL_R; b.dx = Math.abs(b.dx); }
      else if (b.x > W - BALL_R) { b.x = W - BALL_R; b.dx = -Math.abs(b.dx); }
      if (b.y < BALL_R) { b.y = BALL_R; b.dy = Math.abs(b.dy); }
      if (b.dy > 0 && b.y + BALL_R >= PAD_Y && b.y - BALL_R <= PAD_Y + PAD_H && Math.abs(b.x - padX) <= pw / 2 + BALL_R) {
        // 패들의 어디에 맞았는지에 따라 튀는 각도가 달라진다
        const a = clamp((b.x - padX) / (pw / 2), -1, 1) * 1.05;
        b.dx = Math.sin(a);
        b.dy = -Math.cos(a);
        b.y = PAD_Y - BALL_R;
      }
      hitBricks(b);
    }
  }

  function hitBricks(b) {
    const c0 = Math.max(0, Math.floor((b.x - BALL_R - LEFT) / (BW + GAP)));
    const c1 = Math.min(COLS - 1, Math.floor((b.x + BALL_R - LEFT) / (BW + GAP)));
    const r0 = Math.max(0, Math.floor((b.y - BALL_R - TOP) / (BH + GAP)));
    const r1 = Math.min(ROWS - 1, Math.floor((b.y + BALL_R - TOP) / (BH + GAP)));
    for (let r = r0; r <= r1; r++) {
      for (let c = c0; c <= c1; c++) {
        const v = grid[r][c];
        if (!v) continue;
        const x = brickX(c), y = brickY(r);
        const nx = clamp(b.x, x, x + BW), ny = clamp(b.y, y, y + BH);
        const ex = b.x - nx, ey = b.y - ny;
        if (ex * ex + ey * ey >= BALL_R * BALL_R) continue;

        const pierce = fx.pierce > time && v !== STEEL;
        if (!pierce) {
          if (ex === 0 && ey === 0) {          // 공 중심이 벽돌 안
            b.dy = -b.dy;
            b.y = b.dy < 0 ? y - BALL_R : y + BH + BALL_R;
          } else if (Math.abs(ex) > Math.abs(ey)) {
            b.dx = Math.sign(ex) * Math.abs(b.dx);
            b.x = nx + Math.sign(ex) * BALL_R;
          } else {
            b.dy = Math.sign(ey) * Math.abs(b.dy);
            b.y = ny + Math.sign(ey) * BALL_R;
          }
          fixAngle(b, v === STEEL);
        }
        if (b.bomb) { b.bomb = false; explode(r, c); }
        else if (v !== STEEL) {
          if (pierce || v === 1) destroy(r, c);
          else grid[r][c] = v - 1;
        }
        return;
      }
    }
  }

  function destroy(r, c) {
    const v = grid[r][c];
    if (!v) return;
    grid[r][c] = 0;
    if (v !== STEEL) remaining--;
    score += 10;
    const x = brickX(c) + BW / 2, y = brickY(r) + BH / 2;
    pops.push({ x, y, t: 0.25, size: 22 });
    if (Math.random() < 0.17) {
      let pick = Math.random() * ITEM_TOTAL;
      items.push({ x, y, def: ITEMS.find(it => (pick -= it.w) < 0) || ITEMS[0] });
    }
  }

  // 폭탄: 맞은 벽돌 주변 3x3을 강철까지 모두 부순다
  function explode(r, c) {
    GR.buzz();
    for (let rr = r - 1; rr <= r + 1; rr++) {
      for (let cc = c - 1; cc <= c + 1; cc++) {
        if (rr >= 0 && rr < ROWS && cc >= 0 && cc < COLS) destroy(rr, cc);
      }
    }
    pops.push({ x: brickX(c) + BW / 2, y: brickY(r) + BH / 2, t: 0.35, size: 80 });
  }

  function applyItem(def) {
    msg = { text: GR.t('got.' + def.id), t: 1.2 };
    if (def.id === 'multi') {
      const add = [];
      for (const b of balls) {
        if (balls.length + add.length >= MAX_BALLS) break;
        for (const s of [-0.4, 0.4]) {
          const a = Math.atan2(b.dx, -b.dy) + s;
          const nb = { ...b, dx: Math.sin(a), dy: -Math.cos(a) };
          fixAngle(nb);
          add.push(nb);
        }
      }
      balls.push(...add);
    } else if (def.id === 'bomb') {
      balls.forEach(b => { b.bomb = true; });
    } else if (def.id === 'spawn') {
      // 공이 없는 빈칸 중 무작위 8곳에 벽돌이 생긴다
      const free = [];
      for (let r = 0; r < 10; r++) {
        for (let c = 0; c < COLS; c++) {
          const x = brickX(c), y = brickY(r), m = BALL_R + 3;
          if (!grid[r][c] && !balls.some(b => b.x > x - m && b.x < x + BW + m && b.y > y - m && b.y < y + BH + m)) free.push([r, c]);
        }
      }
      for (let i = 0; i < 8 && free.length; i++) {
        const [r, c] = free.splice(Math.floor(Math.random() * free.length), 1)[0];
        grid[r][c] = 1;
        remaining++;
        pops.push({ x: brickX(c) + BW / 2, y: brickY(r) + BH / 2, t: 0.25, size: 22 });
      }
    } else if (def.id === 'wide') fx.wide = time + 15;
    else if (def.id === 'slow') fx.slow = time + 10;
    else if (def.id === 'pierce') fx.pierce = time + 6;
    else if (def.id === 'life') { lives = Math.min(9, lives + 1); }
    updateHud();
  }

  function saveBest() {
    const best = Math.max(score, GR.store.get('bricks.best', 0));
    GR.store.set('bricks.best', best);
    return best;
  }

  function loseLife() {
    lives--;
    GR.buzz(true);
    items = [];
    fx = { wide: 0, slow: 0, pierce: 0 };
    updateHud();
    if (lives > 0) return resetBall();
    state = 'over';
    $('overScore').textContent = score;
    $('overBest').textContent = saveBest();
    GR.show('popOver', true);
  }

  function levelClear() {
    state = 'clear';
    const isLast = level === LEVEL_MAX;
    GR.store.set('bricks.unlocked', Math.max(GR.store.get('bricks.unlocked', 1), Math.min(LEVEL_MAX, level + 1)));
    $('clearTitle').textContent = isLast ? GR.t('allClear') : GR.t('stageClear', level);
    $('clearScore').textContent = score;
    $('clearBest').textContent = saveBest();
    $('btnNext').hidden = isLast;
    GR.show('popClear', true);
  }

  function showSelect() {
    state = 'select';
    const unlocked = GR.store.get('bricks.unlocked', 1);
    const box = $('levels');
    box.textContent = '';
    for (let n = 1; n <= LEVEL_MAX; n++) {
      const b = document.createElement('button');
      b.textContent = n;
      b.disabled = n > unlocked;
      b.onclick = () => startLevel(n, true);
      box.append(b);
    }
    POPUPS.forEach(id => GR.show(id, id === 'popSelect'));
    box.children[unlocked - 1].scrollIntoView({ block: 'center' });
  }

  function setPaused(on) {
    if (on && (state === 'ready' || state === 'playing')) {
      resumeTo = state;
      state = 'paused';
      GR.show('popPause', true);
    } else if (!on && state === 'paused') {
      state = resumeTo;
      GR.show('popPause', false);
    }
  }

  function update(dt) {
    time += dt;
    const pw = padW();
    padX = clamp(padX + ((held.right ? 1 : 0) - (held.left ? 1 : 0)) * 560 * dt, pw / 2, W - pw / 2);
    if (msg && (msg.t -= dt) <= 0) msg = null;
    pops = pops.filter(p => (p.t -= dt) > 0);
    if (state === 'ready') { balls[0].x = padX; return; }

    const dist = speed() * dt;
    for (const b of balls) moveBall(b, dist, pw);
    balls = balls.filter(b => b.y < H + BALL_R);
    for (const it of items) {
      it.y += 150 * dt;
      if (it.y + 9 >= PAD_Y && it.y - 9 <= PAD_Y + PAD_H && Math.abs(it.x - padX) <= (pw + ITEM_W) / 2) {
        it.done = true;
        applyItem(it.def);
      }
    }
    items = items.filter(it => !it.done && it.y < H + 20);
    if (!remaining) levelClear();
    else if (!balls.length) loseLife();
  }

  function draw() {
    ctx.fillStyle = '#1b2a4d';
    ctx.fillRect(0, 0, W, H);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    for (let r = 0; r < grid.length; r++) {
      for (let c = 0; c < COLS; c++) {
        const v = grid[r][c];
        if (!v) continue;
        const x = brickX(c), y = brickY(r);
        ctx.fillStyle = v === STEEL ? '#93a1b8' : ROW_COLORS[r % ROW_COLORS.length];
        GR.rr(ctx, x, y, BW, BH, 5);
        ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,.38)';
        GR.rr(ctx, x + 4, y + 2.5, BW - 8, 4.5, 2);
        ctx.fill();
        if (v === STEEL) {
          ctx.fillStyle = '#5d6b82';
          for (const px of [x + 6, x + BW - 6]) { ctx.beginPath(); ctx.arc(px, y + BH / 2 + 2, 2, 0, 7); ctx.fill(); }
        } else if (v >= 2) {
          // 내구도 2 이상은 흰 테두리, 3은 가운데 띠까지
          ctx.strokeStyle = '#fff';
          ctx.lineWidth = 2;
          GR.rr(ctx, x + 2, y + 2, BW - 4, BH - 4, 4);
          ctx.stroke();
          if (v === 3) { ctx.fillStyle = 'rgba(0,0,0,.28)'; GR.rr(ctx, x + 10, y + 7, BW - 20, 5, 2.5); ctx.fill(); }
        }
      }
    }

    ctx.font = '12px ' + FONT;
    for (const it of items) {
      ctx.fillStyle = it.def.color;
      GR.rr(ctx, it.x - ITEM_W / 2, it.y - 9, ITEM_W, 18, 9);
      ctx.fill();
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = '#fff';
      ctx.fillText(GR.t('item.' + it.def.id), it.x, it.y + 1);
    }

    for (const p of pops) {
      const k = 1 - p.t / 0.35;
      ctx.strokeStyle = `rgba(255,236,170,${1 - k})`;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * (0.3 + k * 0.7), 0, 7);
      ctx.stroke();
    }

    const pw = padW();
    ctx.fillStyle = '#8d9dea';
    GR.rr(ctx, padX - pw / 2, PAD_Y, pw, PAD_H, 7);
    ctx.fill();
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 2;
    ctx.stroke();

    const pierce = fx.pierce > time;
    for (const b of balls) {
      ctx.fillStyle = b.bomb ? '#2b3550' : pierce ? '#ffab5e' : '#fff';
      ctx.beginPath();
      ctx.arc(b.x, b.y, BALL_R, 0, 7);
      ctx.fill();
      if (b.bomb) { ctx.strokeStyle = '#ffab5e'; ctx.lineWidth = 2; ctx.stroke(); }
    }

    // 남은 효과 시간
    const left = ['wide', 'slow', 'pierce']
      .filter(k => fx[k] > time).map(k => GR.t('fx.' + k) + ' ' + Math.ceil(fx[k] - time)).join('   ');
    if (left) {
      ctx.font = '13px ' + FONT;
      ctx.fillStyle = 'rgba(255,255,255,.75)';
      ctx.fillText(left, W / 2, H - 14);
    }

    ctx.font = '20px ' + FONT;
    ctx.fillStyle = '#fff';
    if (msg) ctx.fillText(msg.text, W / 2, 440);
    else if (state === 'ready') {
      ctx.fillText(GR.t(document.body.classList.contains('touch') ? 'launchTouch' : 'launchPc'), W / 2, 440);
    }
  }

  function frame(t) {
    const dt = Math.min(0.033, (t - last) / 1000);
    last = t;
    if (state === 'ready' || state === 'playing') update(dt);
    draw();
    requestAnimationFrame(frame);
  }

  const KEYS = { ArrowLeft: 'left', ArrowRight: 'right' };
  addEventListener('keydown', e => {
    if (KEYS[e.key]) { e.preventDefault(); held[KEYS[e.key]] = true; }
    else if (e.key === ' ' || e.key === 'ArrowUp') { e.preventDefault(); launch(); }
    else if (e.code === 'KeyP' || e.key === 'Escape') setPaused(state !== 'paused');   // e.code: 한글 입력 상태에서도 동작
  });
  addEventListener('keyup', e => { if (KEYS[e.key]) held[KEYS[e.key]] = false; });
  document.querySelectorAll('.key').forEach(el => {
    const k = el.dataset.key;
    if (k === 'launch') GR.hold(el, launch);
    else GR.hold(el, () => { held[k] = true; }, () => { held[k] = false; });
  });
  $('btnPause').onclick = () => setPaused(true);
  $('btnResume').onclick = () => setPaused(false);
  $('btnNext').onclick = () => startLevel(level + 1, false);
  document.querySelectorAll('[data-retry]').forEach(el => { el.onclick = () => startLevel(level, true); });
  document.querySelectorAll('[data-select]').forEach(el => { el.onclick = showSelect; });
  document.addEventListener('visibilitychange', () => { if (document.hidden) setPaused(true); });

  showSelect();
  requestAnimationFrame(frame);
})();
