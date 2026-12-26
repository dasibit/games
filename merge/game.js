// 숫자 합치기: 타일을 한 방향으로 밀어 같은 숫자끼리 합치는 퍼즐
(() => {
  const N = 4, SIZE = 440, PAD = 12, GAP = 8, CELL = (SIZE - PAD * 2 - GAP * (N - 1)) / N;
  const SLIDE = 0.1, POP = 0.12, OVER_DELAY = 0.7, SWIPE = 28;   // 밀기·합쳐짐 연출(초), 끝난 판을 보여 주는 시간, 밀기로 인정하는 거리(px)
  const FOUR_RATE = 0.1;                                         // 새 타일이 4로 나올 확률 (나머지는 2)
  const FONT = "'Jua', sans-serif";
  // 숫자가 커질수록 하늘색 → 보라 → 분홍 → 주황 → 금색 → 청록 (2, 4, 8, … 순서)
  const COLORS = ['#e8f1ff', '#cfe0ff', '#a9c4ff', '#8f9be8', '#7a7fe0', '#9a6bff', '#c45bd6', '#e0458a', '#ee5563', '#ff8a3c', '#ffb347', '#ffd23c', '#35c9b5'];
  // 미는 방향의 벽 쪽 칸부터 차례로 훑는다: [시작 칸 계산, 한 칸씩 물러나는 방향]
  const DIRS = {
    left: i => [i, 0, 0, 1], right: i => [i, N - 1, 0, -1],
    up: i => [0, i, 1, 0], down: i => [N - 1, i, -1, 0],
  };

  const $ = id => document.getElementById(id);
  const ctx = GR.fitCanvas($('field'), SIZE, SIZE, () => draw());

  let cells, ghosts, state = 'ready', score = 0, top = 2, animT = 1, overT = 0;
  let best = GR.store.get('merge.best', 0);

  const tilesOf = () => cells.flat().filter(Boolean);

  function spawn() {
    const free = [];
    for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) if (!cells[r][c]) free.push([r, c]);
    const [r, c] = free[Math.floor(Math.random() * free.length)];
    cells[r][c] = { v: Math.random() < FOUR_RATE ? 4 : 2, r, c, fr: r, fc: c, fresh: true, merged: false };
  }

  function canMove() {
    for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
      const t = cells[r][c];
      if (!t) return true;
      if (c + 1 < N && cells[r][c + 1] && cells[r][c + 1].v === t.v) return true;
      if (r + 1 < N && cells[r + 1][c] && cells[r + 1][c].v === t.v) return true;
    }
    return false;
  }

  // 진행 중인 연출을 끝낸 상태로 만든다 (빠르게 연달아 밀어도 판이 어긋나지 않게)
  function settle() {
    ghosts = [];
    for (const t of tilesOf()) { t.fr = t.r; t.fc = t.c; t.fresh = t.merged = false; }
  }

  function move(dir) {
    if (state !== 'playing') return;
    settle();
    let moved = false, gained = 0;
    for (let i = 0; i < N; i++) {
      const [r0, c0, dr, dc] = DIRS[dir](i);
      const line = [];
      for (let k = 0; k < N; k++) {
        const t = cells[r0 + dr * k][c0 + dc * k];
        if (t) line.push(t);
        cells[r0 + dr * k][c0 + dc * k] = null;
      }
      let k = 0, last = null;
      for (const t of line) {
        if (last && last.v === t.v && !last.merged) {             // 같은 숫자면 앞 타일에 합친다 (한 번 밀 때 한 번만)
          ghosts.push({ v: t.v, fr: t.r, fc: t.c, r: last.r, c: last.c });
          last.v *= 2; last.merged = true; gained += last.v;
          moved = true;
        } else {
          const r = r0 + dr * k, c = c0 + dc * k;
          k++;
          if (t.r !== r || t.c !== c) moved = true;
          t.r = r; t.c = c;
          cells[r][c] = last = t;
        }
      }
    }
    if (!moved) return;
    animT = 0;
    score += gained;
    if (score > best) { best = score; GR.store.set('merge.best', best); }
    spawn();
    top = Math.max(top, ...tilesOf().map(t => t.v));
    if (!canMove()) { state = 'over'; overT = OVER_DELAY; }
    hud();
  }

  function hud() {
    $('score').textContent = score;
    $('best').textContent = best;
    $('top').textContent = top;
  }

  function start() {
    cells = Array.from({ length: N }, () => Array(N).fill(null));
    ghosts = [];
    score = 0; top = 2; animT = SLIDE; overT = 0;
    spawn(); spawn();
    top = Math.max(...tilesOf().map(t => t.v));
    state = 'playing';
    for (const id of ['popStart', 'popPause', 'popOver']) GR.show(id, false);
    hud();
  }

  function setPaused(on) {
    if (state !== (on ? 'playing' : 'paused')) return;
    state = on ? 'paused' : 'playing';
    GR.show('popPause', on);
  }

  function update(dt) {
    animT += dt;
    if (overT > 0 && (overT -= dt) <= 0) {
      $('overScore').textContent = score;
      $('overBest').textContent = best;
      $('overTop').textContent = top;
      GR.show('popOver', true);
    }
  }

  const pos = i => PAD + i * (CELL + GAP);

  function drawTile(v, x, y, scale) {
    const n = Math.log2(v) - 1, s = CELL * scale, o = (CELL - s) / 2;
    ctx.fillStyle = COLORS[Math.min(n, COLORS.length - 1)];
    GR.rr(ctx, x + o, y + o, s, s, 14 * scale);
    ctx.fill();
    const digits = String(v).length;
    ctx.font = (digits < 3 ? 42 : digits === 3 ? 36 : digits === 4 ? 29 : 23) * scale + 'px ' + FONT;
    ctx.fillStyle = n < 3 || n === 10 || n === 11 ? '#2f4a7a' : '#fff';       // 밝은 타일에는 어두운 글자
    ctx.fillText(v, x + CELL / 2, y + CELL / 2 + 2);
  }

  function draw() {
    ctx.clearRect(0, 0, SIZE, SIZE);
    ctx.fillStyle = 'rgba(160, 180, 255, .14)';
    for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) { GR.rr(ctx, pos(c), pos(r), CELL, CELL, 14); ctx.fill(); }
    if (!cells) return;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const p = Math.min(1, animT / SLIDE), e = 1 - (1 - p) * (1 - p);        // 밀기: 끝에서 느려진다
    const q = Math.max(0, Math.min(1, (animT - SLIDE) / POP));              // 밀기가 끝난 뒤의 연출
    const at = (from, to) => pos(from + (to - from) * e);
    if (p < 1) for (const g of ghosts) drawTile(g.v, at(g.fc, g.c), at(g.fr, g.r), 1);
    for (const t of tilesOf()) {
      if (t.fresh) { if (p >= 1) drawTile(t.v, pos(t.c), pos(t.r), q); }
      else if (t.merged && p < 1) drawTile(t.v / 2, at(t.fc, t.c), at(t.fr, t.r), 1);   // 합쳐지기 전 숫자로 미끄러진다
      else drawTile(t.v, at(t.fc, t.c), at(t.fr, t.r), t.merged ? 1 + 0.14 * Math.sin(Math.PI * q) : 1);
    }
  }

  let last = 0;
  function frame(t) {
    update(Math.min(0.1, (t - last) / 1000));
    last = t;
    draw();
    requestAnimationFrame(frame);
  }

  // e.code로 받아 한글 입력 상태에서도 WASD가 동작한다
  const KEYS = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right', KeyW: 'up', KeyS: 'down', KeyA: 'left', KeyD: 'right' };
  addEventListener('keydown', e => {
    if (KEYS[e.code]) {
      e.preventDefault();
      move(KEYS[e.code]);
    } else if (e.code === 'Space') {
      e.preventDefault();
      if (e.repeat) return;
      if (state === 'ready' || (state === 'over' && overT <= 0)) start();
      else setPaused(state === 'playing');
    }
  });

  // 밀기: 판 주변 어디서든 손가락(또는 마우스)을 끌면 그 방향으로 한 번 민다
  const area = document.querySelector('.stage');
  let from = null;
  area.addEventListener('pointerdown', e => { from = { x: e.clientX, y: e.clientY }; area.setPointerCapture(e.pointerId); });
  area.addEventListener('pointermove', e => {
    if (!from) return;
    const dx = e.clientX - from.x, dy = e.clientY - from.y;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < SWIPE) return;
    from = null;
    move(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up'));
  });
  area.addEventListener('pointerup', () => { from = null; });
  area.addEventListener('pointercancel', () => { from = null; });

  $('btnStart').onclick = start;
  $('btnPause').onclick = () => setPaused(true);
  $('btnResume').onclick = () => setPaused(false);
  document.querySelectorAll('[data-restart]').forEach(el => { el.onclick = start; });

  hud();
  requestAnimationFrame(frame);
})();
