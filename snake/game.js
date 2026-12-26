// 하드코어 스네이크: 안개 속에서 쫓아오는 나쁜 뱀을 피해 먹이를 먹는 생존 게임
(() => {
  const TILE = 20, VIEW = 21, SIZE = TILE * VIEW;          // 한 칸 20px, 시야는 항상 21x21칸(420px)
  const SIGHT = 6.5, FOG_INNER = 5;                        // 시야 반경(칸): 5칸까지 투명, 6.5칸부터 암흑
  const MAP_MAX = 85, TICK = 0.12, FOOD_GOAL = 5, START_LEN = 4;
  const ENEMY_LEN = 6, ENEMY_MAX = 8, ENEMY_REST = 4;      // 나쁜 뱀은 4틱마다 한 번 쉰다(내 뱀의 75% 속도)
  const SPAWN_DIST = 9, CHASE_ON = 7, CHASE_OFF = 11;      // 맨해튼 거리: 생성 금지 / 추격 시작 / 추격 해제
  const INV_TIME = 7, INV_WARN = 2, STAR_FIRST = 10, STAR_AGAIN = 15, STAGE_PAUSE = 1.5;
  const DIRS = { up: { x: 0, y: -1 }, down: { x: 0, y: 1 }, left: { x: -1, y: 0 }, right: { x: 1, y: 0 } };
  const FONT = "'Jua', sans-serif";

  const $ = id => document.getElementById(id);
  const rand = n => Math.floor(Math.random() * n);
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const same = (a, b) => a.x === b.x && a.y === b.y;
  const dist1 = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
  const POPUPS = ['popStart', 'popPause', 'popOver'];

  // 상태: ready(시작 대기) / playing / paused / transition(단계 전환) / over
  let state = 'ready', stage = 1, N = 25, score = 0, best = GR.store.get('snake.best', 0);
  let snake = [], dir = DIRS.right, nextDir = DIRS.right, turned = false;
  let enemies = [], food = null, star = null, particles = [];
  let eaten = 0, invLeft = 0, starTimer = 0, tickAcc = 0, tickNo = 0;
  let bannerLeft = 0, overDelay = 0, clock = 0, last = 0;

  const mapSize = s => Math.min(MAP_MAX, 25 + 10 * (s - 1));
  const inMap = p => p.x >= 0 && p.y >= 0 && p.x < N && p.y < N;
  const snakeAt = p => snake.some(s => same(s, p));
  const enemyAt = p => enemies.some(e => e.body.some(s => same(s, p)));
  // 나쁜 뱀은 마디마다 따로, 내 머리와의 직선 거리가 시야 안일 때만 그린다
  const visible = p => Math.hypot(p.x - snake[0].x, p.y - snake[0].y) <= SIGHT;
  // 카메라: 머리를 가운데 두되 맵 밖이 보이지 않게 제한
  const cam = () => ({ x: clamp(snake[0].x - 10, 0, N - VIEW), y: clamp(snake[0].y - 10, 0, N - VIEW) });

  const ctx = GR.fitCanvas($('field'), SIZE, SIZE, draw);

  function emptyCell() {
    for (;;) {
      const p = { x: rand(N), y: rand(N) };
      if (!snakeAt(p) && !enemyAt(p) && !(food && same(p, food)) && !(star && same(p, star))) return p;
    }
  }

  function spawnEnemy() {
    const dirs = Object.values(DIRS);
    for (;;) {
      const d = dirs[rand(4)], hx = rand(N), hy = rand(N);
      const body = Array.from({ length: ENEMY_LEN }, (_, i) => ({ x: hx - d.x * i, y: hy - d.y * i }));
      if (body.every(p => inMap(p) && dist1(p, snake[0]) > SPAWN_DIST && !enemyAt(p))) return { body, dir: d, chase: false };
    }
  }

  function setupStage() {
    N = mapSize(stage);
    const c = Math.floor(N / 2);
    snake = Array.from({ length: START_LEN }, (_, i) => ({ x: c - i, y: c }));
    dir = nextDir = DIRS.right;
    turned = false;
    eaten = 0; invLeft = 0; starTimer = STAR_FIRST; tickAcc = 0; tickNo = 0;
    food = null; star = null; enemies = [];
    for (let i = 0; i < Math.min(ENEMY_MAX, stage); i++) enemies.push(spawnEnemy());
    food = emptyCell();
    updateHud();
  }

  function start() {
    stage = 1; score = 0; particles = [];
    setupStage();
    state = 'playing';
    POPUPS.forEach(id => GR.show(id, false));
  }

  function setPaused(on) {
    if (state !== (on ? 'playing' : 'paused')) return;
    state = on ? 'paused' : 'playing';
    GR.show('popPause', on);
  }

  function updateHud() {
    if (score > best) { best = score; GR.store.set('snake.best', best); }
    $('stage').textContent = stage;
    $('map').textContent = N + 'x' + N;
    $('food').textContent = eaten + '/' + FOOD_GOAL;
    $('score').textContent = score;
    $('best').textContent = best;
  }

  // 한 틱에 방향 전환은 한 번만, 정반대 방향은 무시
  function turn(name) {
    const d = DIRS[name];
    if (state !== 'playing' || turned || d === dir || (d.x === -dir.x && d.y === -dir.y)) return;
    nextDir = d;
    turned = true;
  }

  function die() {
    state = 'over';
    overDelay = 0.8;
    GR.buzz(true);
    for (const s of snake) {
      for (let i = 0; i < 3; i++) {
        const a = Math.random() * Math.PI * 2, v = 40 + Math.random() * 120;
        particles.push({ x: (s.x + 0.5) * TILE, y: (s.y + 0.5) * TILE, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0.5 + Math.random() * 0.4 });
      }
    }
  }

  function stageUp() {
    stage++;
    setupStage();
    state = 'transition';
    bannerLeft = STAGE_PAUSE;
  }

  function moveEnemies() {
    const head = snake[0];
    for (const e of enemies) {
      const h = e.body[0], far = dist1(h, head);
      if (!e.chase && far <= CHASE_ON) { e.chase = true; GR.buzz(); }
      else if (e.chase && far > CHASE_OFF) e.chase = false;

      // 앞·왼쪽·오른쪽 중 벽, 자기 몸통, 다른 나쁜 뱀이 없는 칸만 후보 (자기 꼬리 끝은 비게 되므로 허용)
      const opts = [e.dir, { x: e.dir.y, y: -e.dir.x }, { x: -e.dir.y, y: e.dir.x }]
        .map(d => ({ d, p: { x: h.x + d.x, y: h.y + d.y } }))
        .filter(o => inMap(o.p) && !enemies.some(o2 => o2.body.some((s, i) => same(s, o.p) && !(o2 === e && i === ENEMY_LEN - 1))));
      if (!opts.length) {            // 막다른 곳: 몸을 뒤집어 반대로 나간다
        e.body.reverse();
        e.dir = { x: e.body[0].x - e.body[1].x, y: e.body[0].y - e.body[1].y };
        continue;
      }
      let pick;
      if (e.chase) pick = opts.reduce((a, b) => (dist1(b.p, head) < dist1(a.p, head) ? b : a));
      else pick = opts[0].d === e.dir && Math.random() < 0.85 ? opts[0] : opts[rand(opts.length)];
      e.body.unshift(pick.p);
      e.body.pop();
      e.dir = pick.d;
    }
  }

  function tick() {
    dir = nextDir;
    turned = false;
    const nh = { x: snake[0].x + dir.x, y: snake[0].y + dir.y };
    if (!inMap(nh)) return die();                  // 외벽은 무적 중에도 게임 오버
    const grow = same(nh, food);
    // 꼬리 끝은 이번 틱에 비므로(먹이를 먹을 때 제외) 충돌로 치지 않는다
    if (!invLeft && snake.some((s, i) => same(s, nh) && (grow || i < snake.length - 1))) return die();
    snake.unshift(nh);
    if (grow) {
      eaten++;
      score += 10 * stage;
      if (eaten >= FOOD_GOAL) return stageUp();
      food = emptyCell();
    } else snake.pop();
    if (star && same(nh, star)) { star = null; invLeft = INV_TIME; }
    if (!invLeft && enemyAt(nh)) return die();
    if (++tickNo % ENEMY_REST) moveEnemies();
    if (!invLeft && enemies.some(e => snakeAt(e.body[0]))) return die();
    updateHud();
  }

  function update(dt) {
    clock += dt;
    particles = particles.filter(p => { p.x += p.vx * dt; p.y += p.vy * dt; return (p.life -= dt) > 0; });
    if (state === 'over') {
      if (overDelay > 0 && (overDelay -= dt) <= 0) {
        updateHud();
        $('overScore').textContent = score;
        $('overBest').textContent = best;
        GR.show('popOver', true);
      }
      return;
    }
    if (state === 'transition') { if ((bannerLeft -= dt) <= 0) state = 'playing'; return; }
    if (state !== 'playing') return;

    if (invLeft > 0) {
      const was = invLeft;
      invLeft = Math.max(0, invLeft - dt);
      if (was > INV_WARN && invLeft <= INV_WARN) GR.buzz();
      if (!invLeft) starTimer = STAR_AGAIN;
    } else if (!star && (starTimer -= dt) <= 0) star = emptyCell();
    tickAcc += dt;
    while (tickAcc >= TICK && state === 'playing') { tickAcc -= TICK; tick(); }
  }

  function seg(p, color, inset) {
    ctx.fillStyle = color;
    GR.rr(ctx, p.x * TILE + inset, p.y * TILE + inset, TILE - inset * 2, TILE - inset * 2, 5);
    ctx.fill();
  }

  function draw() {
    const c = cam(), head = snake[0];
    ctx.fillStyle = '#0a0f1c';
    ctx.fillRect(0, 0, SIZE, SIZE);
    ctx.save();
    ctx.translate(-c.x * TILE, -c.y * TILE);

    // 바닥 격자
    ctx.strokeStyle = 'rgba(130,160,230,.1)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let i = 0; i <= VIEW; i++) {
      ctx.moveTo((c.x + i) * TILE, c.y * TILE); ctx.lineTo((c.x + i) * TILE, (c.y + VIEW) * TILE);
      ctx.moveTo(c.x * TILE, (c.y + i) * TILE); ctx.lineTo((c.x + VIEW) * TILE, (c.y + i) * TILE);
    }
    ctx.stroke();

    // 맵 바깥 경계: 붉은 네온 벽
    ctx.strokeStyle = '#ff2e4d';
    ctx.lineWidth = 5;
    ctx.shadowColor = '#ff2e4d';
    ctx.shadowBlur = 14;
    ctx.strokeRect(2.5, 2.5, N * TILE - 5, N * TILE - 5);

    ctx.shadowColor = '#7dff8a';
    ctx.shadowBlur = 12;
    ctx.fillStyle = '#7dff8a';
    ctx.beginPath();
    ctx.arc((food.x + 0.5) * TILE, (food.y + 0.5) * TILE, 6, 0, 7);
    ctx.fill();

    if (star) {                       // 실드 스타: 반짝이며 도는 별
      const cx = (star.x + 0.5) * TILE, cy = (star.y + 0.5) * TILE, r = 8 + Math.sin(clock * 6) * 1.5;
      ctx.shadowColor = '#6ec6f5';
      ctx.shadowBlur = 16;
      ctx.fillStyle = '#ffd65a';
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const a = clock * 1.5 + i * Math.PI / 5, rr = i % 2 ? r * 0.45 : r;
        ctx.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr);
      }
      ctx.closePath();
      ctx.fill();
    }
    ctx.shadowBlur = 0;

    for (const e of enemies) {
      for (let i = ENEMY_LEN - 1; i >= 0; i--) {
        const s = e.body[i];
        if (!visible(s)) continue;
        if (i === 0 && e.chase) { ctx.shadowColor = '#ff1744'; ctx.shadowBlur = 18; }
        seg(s, i === 0 ? (e.chase ? '#ff1744' : '#e0336e') : (i % 2 ? '#8e24aa' : '#c2185b'), 1.5);
        ctx.shadowBlur = 0;
      }
      if (e.chase && visible(e.body[0])) {
        ctx.font = '20px ' + FONT;
        ctx.textAlign = 'center';
        ctx.fillStyle = '#ff4d5e';
        ctx.fillText('!', (e.body[0].x + 0.5) * TILE, e.body[0].y * TILE - 3);
      }
    }

    if (state !== 'over') {
      const inv = invLeft > 0;
      // 무적이 2초 이하로 남으면 빠르게 깜빡여 해제를 예고
      if (inv && invLeft <= INV_WARN && Math.floor(clock * 10) % 2) ctx.globalAlpha = 0.3;
      for (let i = snake.length - 1; i >= 0; i--) {
        seg(snake[i], i === 0 ? '#c9ffe0' : '#4fe394', 1.5);
        if (inv) {
          ctx.strokeStyle = i % 2 ? '#6ec6f5' : '#ffd65a';
          ctx.lineWidth = 2;
          ctx.shadowColor = '#6ec6f5';
          ctx.shadowBlur = 10;
          ctx.stroke();
          ctx.shadowBlur = 0;
        }
      }
      ctx.fillStyle = '#12303a';
      for (const k of [-1, 1]) {      // 눈
        ctx.beginPath();
        ctx.arc((head.x + 0.5) * TILE + dir.x * 4 + dir.y * k * 4, (head.y + 0.5) * TILE + dir.y * 4 + dir.x * k * 4, 2, 0, 7);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }

    ctx.fillStyle = '#9dffc4';
    for (const p of particles) {
      ctx.globalAlpha = Math.min(1, p.life * 2);
      ctx.fillRect(p.x - 3, p.y - 3, 6, 6);
    }
    ctx.globalAlpha = 1;
    ctx.restore();

    // 안개: 머리 중심 5칸까지 투명, 6.5칸부터 완전한 암흑
    const hx = (head.x - c.x + 0.5) * TILE, hy = (head.y - c.y + 0.5) * TILE;
    const fog = ctx.createRadialGradient(hx, hy, FOG_INNER * TILE, hx, hy, SIGHT * TILE);
    fog.addColorStop(0, 'rgba(4,6,14,0)');
    fog.addColorStop(1, 'rgba(4,6,14,1)');
    ctx.fillStyle = fog;
    ctx.fillRect(0, 0, SIZE, SIZE);

    // 미니맵: 맵 테두리, 내 뱀, 먹이, 실드 스타만 표시 (나쁜 뱀은 표시하지 않음)
    const M = 86, mx = SIZE - M - 8, my = 8, k = M / N, dot = Math.max(2, k);
    ctx.fillStyle = 'rgba(18,28,52,.72)';
    ctx.fillRect(mx, my, M, M);
    ctx.strokeStyle = 'rgba(160,185,240,.8)';
    ctx.lineWidth = 1;
    ctx.strokeRect(mx + 0.5, my + 0.5, M - 1, M - 1);
    ctx.fillStyle = '#4fe394';
    for (const s of snake) ctx.fillRect(mx + s.x * k, my + s.y * k, dot, dot);
    ctx.fillStyle = '#fff';
    ctx.fillRect(mx + head.x * k - 0.5, my + head.y * k - 0.5, dot + 1, dot + 1);
    ctx.fillStyle = '#7dff8a';
    ctx.beginPath();
    ctx.arc(mx + (food.x + 0.5) * k, my + (food.y + 0.5) * k, 2.5, 0, 7);
    ctx.fill();
    if (star) {
      ctx.fillStyle = '#ffd65a';
      ctx.beginPath();
      ctx.arc(mx + (star.x + 0.5) * k, my + (star.y + 0.5) * k, 2.5, 0, 7);
      ctx.fill();
    }

    if (state === 'transition') {
      ctx.fillStyle = 'rgba(4,6,14,.7)';
      ctx.fillRect(0, SIZE / 2 - 34, SIZE, 68);
      ctx.font = '26px ' + FONT;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#fff';
      ctx.fillText(GR.t('stageUp', stage), SIZE / 2, SIZE / 2);
      ctx.textBaseline = 'alphabetic';
    }
  }

  function frame(t) {
    update(Math.min(0.1, (t - last) / 1000));
    last = t;
    $('gauge').style.width = (invLeft / INV_TIME * 100) + '%';
    draw();
    requestAnimationFrame(frame);
  }

  // e.code로 받아 한글 입력 상태에서도 WASD가 동작한다
  const KEYS = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right', KeyW: 'up', KeyS: 'down', KeyA: 'left', KeyD: 'right' };
  addEventListener('keydown', e => {
    if (KEYS[e.code]) {
      e.preventDefault();
      turn(KEYS[e.code]);
    } else if (e.code === 'Space') {
      e.preventDefault();
      if (e.repeat) return;
      if (state === 'ready' || (state === 'over' && overDelay <= 0)) start();
      else if (state === 'playing' || state === 'paused') setPaused(state === 'playing');
    }
  });
  document.querySelectorAll('.key').forEach(el => { GR.hold(el, () => turn(el.dataset.key)); });
  $('btnStart').onclick = start;
  $('btnPause').onclick = () => setPaused(true);
  $('btnResume').onclick = () => setPaused(false);
  document.querySelectorAll('[data-restart]').forEach(el => { el.onclick = start; });
  document.addEventListener('visibilitychange', () => { if (document.hidden) setPaused(true); });

  setupStage();
  requestAnimationFrame(frame);
})();
