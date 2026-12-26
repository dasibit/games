// 블록 쌓기: 떨어지는 블록을 돌려 맞춰 가로줄을 지우는 퍼즐
(() => {
  const COLS = 10, ROWS = 20, CELL = 30, W = COLS * CELL, H = ROWS * CELL;
  const SHAPES = [
    [[1, 1, 1, 1]],
    [[1, 1], [1, 1]],
    [[0, 1, 0], [1, 1, 1]],
    [[1, 0, 0], [1, 1, 1]],
    [[0, 0, 1], [1, 1, 1]],
    [[0, 1, 1], [1, 1, 0]],
    [[1, 1, 0], [0, 1, 1]],
  ];
  const COLORS = ['#6ec6f5', '#ffd65a', '#b79cf2', '#ff8fa3', '#ffab5e', '#7fd67a', '#5fd9c9'];
  const NEXT_CELL = 14, NEXT_W = 4 * NEXT_CELL, NEXT_H = 2 * NEXT_CELL;

  const $ = id => document.getElementById(id);
  let board = newBoard(), piece = null, next = null;
  let score = 0, lines = 0, level = 1, state = 'ready', acc = 0, last = 0;
  const DANGER_ROWS = 5;   // 위에서 5줄 안에 블록이 쌓이면 위험
  let danger = false;
  // left/right: 다음 자동 반복 시각(0이면 안 누름)
  const held = { left: 0, right: 0, down: false };

  const nextCanvas = $('next'), nctx = nextCanvas.getContext('2d');
  const dpr = window.devicePixelRatio || 1;
  nextCanvas.style.width = NEXT_W + 'px';
  nextCanvas.style.height = NEXT_H + 'px';
  nextCanvas.width = NEXT_W * dpr;
  nextCanvas.height = NEXT_H * dpr;
  nctx.scale(dpr, dpr);

  const ctx = GR.fitCanvas($('board'), W, H, draw);

  function newBoard() { return Array.from({ length: ROWS }, () => Array(COLS).fill(0)); }
  function randPiece() {
    const i = Math.floor(Math.random() * SHAPES.length);
    return { m: SHAPES[i], c: i + 1 };
  }
  // 레벨이 오를수록 한 칸 내려오는 간격(ms)이 짧아진다
  function interval() { return Math.max(70, 800 * Math.pow(0.86, level - 1)); }

  function hits(m, x, y) {
    for (let r = 0; r < m.length; r++) {
      for (let c = 0; c < m[r].length; c++) {
        if (!m[r][c]) continue;
        const bx = x + c, by = y + r;
        if (bx < 0 || bx >= COLS || by >= ROWS || (by >= 0 && board[by][bx])) return true;
      }
    }
    return false;
  }

  function spawn() {
    piece = { m: next.m, c: next.c, x: Math.floor((COLS - next.m[0].length) / 2), y: 0 };
    next = randPiece();
    drawNext();
    if (hits(piece.m, piece.x, piece.y)) gameOver();
  }

  function move(dx) { if (!hits(piece.m, piece.x + dx, piece.y)) piece.x += dx; }

  function rotate() {
    const m = piece.m, R = m.length, C = m[0].length;
    const n = Array.from({ length: C }, (_, r) => Array.from({ length: R }, (_, c) => m[R - 1 - c][r]));
    const x = piece.x + Math.trunc((C - R) / 2), y = piece.y + Math.trunc((R - C) / 2);
    // 벽이나 블록에 막히면 좌우로 조금 밀어서 돌린다
    for (const k of [0, -1, 1, -2, 2]) {
      if (!hits(n, x + k, y)) { piece.m = n; piece.x = x + k; piece.y = y; return; }
    }
  }

  function stepDown() {
    if (!hits(piece.m, piece.x, piece.y + 1)) { piece.y++; return true; }
    lock();
    return false;
  }

  function lock() {
    piece.m.forEach((row, r) => row.forEach((v, c) => {
      if (v && piece.y + r >= 0) board[piece.y + r][piece.x + c] = piece.c;
    }));
    let cleared = 0;
    for (let r = ROWS - 1; r >= 0; r--) {
      if (board[r].every(v => v)) {
        board.splice(r, 1);
        board.unshift(Array(COLS).fill(0));
        cleared++;
        r++;
      }
    }
    if (cleared) {
      lines += cleared;
      score += cleared * cleared * 100 * level;
      level = 1 + Math.floor(lines / 10);
    }
    held.down = false; // 다음 블록까지 빠르게 떨어지지 않게
    const high = board.slice(0, DANGER_ROWS).some(row => row.some(v => v));
    if (high && !danger) GR.buzz();
    danger = high;
    spawn();
    updateHud();
  }

  function updateHud() {
    $('score').textContent = score;
    $('level').textContent = level;
    $('lines').textContent = lines;
  }

  function start() {
    board = newBoard();
    score = 0; lines = 0; level = 1; acc = 0; danger = false;
    held.left = held.right = 0; held.down = false;
    next = randPiece();
    state = 'playing';
    spawn();
    updateHud();
    ['popStart', 'popPause', 'popOver'].forEach(id => GR.show(id, false));
  }

  function setPaused(on) {
    if (state !== (on ? 'playing' : 'paused')) return;
    state = on ? 'paused' : 'playing';
    GR.show('popPause', on);
  }

  function gameOver() {
    state = 'over';
    GR.buzz(true);
    const best = Math.max(score, GR.store.get('blocks.best', 0));
    GR.store.set('blocks.best', best);
    $('overScore').textContent = score;
    $('overBest').textContent = best;
    GR.show('popOver', true);
  }

  function press(k) {
    if (state !== 'playing') return;
    if (k === 'left' || k === 'right') {
      move(k === 'left' ? -1 : 1);
      held[k] = performance.now() + 170;
    } else if (k === 'down') {
      held.down = true;
      acc = 0; // 쌓인 대기 시간이 한꺼번에 여러 칸 낙하로 바뀌지 않게
    } else if (k === 'up') rotate();
  }
  function release(k) {
    if (k === 'down') held.down = false;
    else if (k === 'left' || k === 'right') held[k] = 0;
  }

  function frame(t) {
    const dt = Math.min(100, t - last);
    last = t;
    if (state === 'playing') {
      if (held.left && t >= held.left) { move(-1); held.left = t + 50; }
      if (held.right && t >= held.right) { move(1); held.right = t + 50; }
      acc += dt;
      while (state === 'playing') {
        const iv = held.down ? Math.min(45, interval()) : interval();
        if (acc < iv) break;
        acc -= iv;
        if (stepDown() && held.down) { score++; $('score').textContent = score; }
      }
    }
    draw();
    requestAnimationFrame(frame);
  }

  function drawCell(g, x, y, s, color) {
    g.fillStyle = color;
    GR.rr(g, x + 1, y + 1, s - 2, s - 2, s * 0.24);
    g.fill();
    g.fillStyle = 'rgba(255,255,255,.38)';
    GR.rr(g, x + s * 0.16, y + s * 0.12, s * 0.68, s * 0.26, s * 0.12);
    g.fill();
  }

  function draw() {
    ctx.fillStyle = '#1b2a4d';
    ctx.fillRect(0, 0, W, H);
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        if (board[r][c]) drawCell(ctx, c * CELL, r * CELL, CELL, COLORS[board[r][c] - 1]);
        else {
          ctx.fillStyle = 'rgba(255,255,255,.04)';
          GR.rr(ctx, c * CELL + 2, r * CELL + 2, CELL - 4, CELL - 4, 6);
          ctx.fill();
        }
      }
    }
    if (piece && state !== 'over') {
      piece.m.forEach((row, r) => row.forEach((v, c) => {
        if (v && piece.y + r >= 0) drawCell(ctx, (piece.x + c) * CELL, (piece.y + r) * CELL, CELL, COLORS[piece.c - 1]);
      }));
    }
  }

  function drawNext() {
    nctx.clearRect(0, 0, NEXT_W, NEXT_H);
    const m = next.m;
    const ox = (NEXT_W - m[0].length * NEXT_CELL) / 2, oy = (NEXT_H - m.length * NEXT_CELL) / 2;
    m.forEach((row, r) => row.forEach((v, c) => {
      if (v) drawCell(nctx, ox + c * NEXT_CELL, oy + r * NEXT_CELL, NEXT_CELL, COLORS[next.c - 1]);
    }));
  }

  const KEYS = { ArrowLeft: 'left', ArrowRight: 'right', ArrowDown: 'down', ArrowUp: 'up' };
  addEventListener('keydown', e => {
    if (KEYS[e.key]) {
      e.preventDefault();
      if (!e.repeat) press(KEYS[e.key]);
    } else if (e.code === 'KeyP' || e.key === 'Escape') {   // e.code: 한글 입력 상태에서도 동작
      setPaused(state === 'playing');
    }
  });
  addEventListener('keyup', e => { if (KEYS[e.key]) release(KEYS[e.key]); });
  document.querySelectorAll('.key').forEach(el => {
    GR.hold(el, () => press(el.dataset.key), () => release(el.dataset.key));
  });
  $('btnStart').onclick = start;
  $('btnPause').onclick = () => setPaused(true);
  $('btnResume').onclick = () => setPaused(false);
  document.querySelectorAll('[data-restart]').forEach(el => { el.onclick = start; });
  document.addEventListener('visibilitychange', () => { if (document.hidden) setPaused(true); });

  requestAnimationFrame(frame);
})();
