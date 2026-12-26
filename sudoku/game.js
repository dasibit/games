// 스도쿠: 판 크기(4x4·6x6·9x9)를 고르고 크기마다 50단계를 푼다
(() => {
  const SIZE = 450, STAGE_MAX = 50;
  const BOXES = { 4: [2, 2], 6: [2, 3], 9: [3, 3] };                 // 판 크기별 상자의 [세로 칸 수, 가로 칸 수]
  const CLUES = { 4: [10, 5], 6: [24, 12], 9: [46, 26] };            // 미리 채워 주는 칸 수: [1단계, 50단계]
  const FONT = "'Jua', sans-serif";
  const POPUPS = ['popSelect', 'popPause', 'popClear'];

  const $ = id => document.getElementById(id);
  const ctx = GR.fitCanvas($('field'), SIZE, SIZE, () => draw());

  let n = [4, 6, 9].includes(GR.store.get('sudoku.size', 9)) ? GR.store.get('sudoku.size', 9) : 9;
  let bh, bw, stage = 1, sol, given, val, bad, sel = -1, time = 0, state = 'select';

  // 단계마다 늘 같은 퍼즐이 나오도록 씨앗값으로 만드는 난수
  function rng(seed) {
    return () => {
      seed = seed + 0x6D2B79F5 | 0;
      let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }
  function shuffle(a, rand) {
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  }

  const boxOf = (r, c, bh, bw) => Math.floor(r / bh) * bh + Math.floor(c / bw);

  // 해답 개수를 limit까지만 센다 (후보가 가장 적은 칸부터 채워 보는 방식)
  function countSolutions(g, n, bh, bw, limit) {
    const rows = Array(n).fill(0), cols = Array(n).fill(0), boxes = Array(n).fill(0), full = (1 << n + 1) - 2;
    for (let i = 0; i < n * n; i++) if (g[i]) {
      const r = Math.floor(i / n), c = i % n, bit = 1 << g[i];
      rows[r] |= bit; cols[c] |= bit; boxes[boxOf(r, c, bh, bw)] |= bit;
    }
    let count = 0;
    (function go() {
      let at = -1, mask = 0, fewest = 99;
      for (let i = 0; i < n * n && fewest > 1; i++) if (!g[i]) {
        const r = Math.floor(i / n), c = i % n, m = full & ~(rows[r] | cols[c] | boxes[boxOf(r, c, bh, bw)]);
        let k = 0;
        for (let x = m; x; x &= x - 1) k++;
        if (k < fewest) { at = i; mask = m; fewest = k; }
      }
      if (at < 0) { count++; return; }
      const r = Math.floor(at / n), c = at % n, b = boxOf(r, c, bh, bw);
      for (let v = 1; v <= n && count < limit; v++) if (mask >> v & 1) {
        const bit = 1 << v;
        g[at] = v; rows[r] |= bit; cols[c] |= bit; boxes[b] |= bit;
        go();
        g[at] = 0; rows[r] &= ~bit; cols[c] &= ~bit; boxes[b] &= ~bit;
      }
    })();
    return count;
  }

  // 퍼즐 만들기: 규칙에 맞는 완성판을 섞어서 만들고, 해답이 하나뿐인 동안 칸을 하나씩 비운다
  function makePuzzle(n, stage) {
    const [bh, bw] = BOXES[n], rand = rng(n * 1000 + stage);
    const lines = (size, groups) => shuffle([...Array(groups).keys()], rand).flatMap(g => shuffle([...Array(size).keys()], rand).map(i => g * size + i));
    const rowsAt = lines(bh, n / bh), colsAt = lines(bw, n / bw), digit = shuffle([...Array(n).keys()], rand);
    const sol = [];
    for (const r of rowsAt) for (const c of colsAt) sol.push(digit[(bw * (r % bh) + Math.floor(r / bh) + c) % n] + 1);
    const [easy, hard] = CLUES[n], target = Math.round(easy - (stage - 1) * (easy - hard) / (STAGE_MAX - 1));
    const puzzle = sol.slice();
    let clues = n * n;
    for (const i of shuffle([...Array(n * n).keys()], rand)) {
      if (clues <= target) break;
      puzzle[i] = 0;
      if (countSolutions(puzzle, n, bh, bw, 2) === 1) clues--;
      else puzzle[i] = sol[i];
    }
    return { sol, puzzle };
  }

  // 같은 줄·같은 상자에 같은 숫자가 있는 칸을 찾는다
  function findBad() {
    bad = Array(n * n).fill(false);
    for (let i = 0; i < n * n; i++) if (val[i]) for (let j = i + 1; j < n * n; j++) if (val[j] === val[i] && peers(i, j)) bad[i] = bad[j] = true;
  }
  function peers(i, j) {
    const r1 = Math.floor(i / n), c1 = i % n, r2 = Math.floor(j / n), c2 = j % n;
    return r1 === r2 || c1 === c2 || boxOf(r1, c1, bh, bw) === boxOf(r2, c2, bh, bw);
  }

  const clock = () => { const s = Math.floor(time); return String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0'); };

  function hud() {
    $('stage').textContent = stage;
    $('size').textContent = n + 'x' + n;
    $('time').textContent = clock();
    $('empty').textContent = val ? val.filter(v => !v).length : 0;
  }

  function buildPad() {
    const pad = $('numpad');
    pad.textContent = '';
    pad.style.setProperty('--cols', n + 1);
    pad.classList.toggle('wrap', n === 9);                             // 9x9는 좁은 화면에서 두 줄로
    for (let v = 1; v <= n + 1; v++) {
      const b = document.createElement('button');
      const erase = v > n;
      b.textContent = erase ? '⌫' : v;
      if (erase) b.setAttribute('aria-label', GR.t('erase'));
      b.onclick = () => put(erase ? 0 : v);
      pad.append(b);
    }
  }

  function startStage(s) {
    stage = s;
    [bh, bw] = BOXES[n];
    const made = makePuzzle(n, stage);
    sol = made.sol;
    val = made.puzzle;
    given = val.map(v => v > 0);
    sel = -1; time = 0;
    findBad();
    buildPad();
    state = 'playing';
    POPUPS.forEach(id => GR.show(id, false));
    hud();
  }

  function put(v) {
    if (state !== 'playing' || sel < 0 || given[sel]) return;
    val[sel] = v;
    findBad();
    hud();
    if (val.every((x, i) => x === sol[i])) clear();
  }

  function clear() {
    state = 'clear';
    const key = 'sudoku.unlocked.' + n, last = stage === STAGE_MAX;
    GR.store.set(key, Math.max(GR.store.get(key, 1), Math.min(STAGE_MAX, stage + 1)));
    $('clearTitle').textContent = last ? GR.t('allClear') : GR.t('stageClear', stage);
    $('clearTime').textContent = clock();
    $('btnNext').hidden = last;
    GR.show('popClear', true);
  }

  function showSelect() {
    state = 'select';
    const unlocked = GR.store.get('sudoku.unlocked.' + n, 1), box = $('levels');
    document.querySelectorAll('#sizes button').forEach(b => b.classList.toggle('plain', +b.dataset.size !== n));
    $('goal').textContent = GR.t('sudokuGoal', n);
    box.textContent = '';
    for (let s = 1; s <= STAGE_MAX; s++) {
      const b = document.createElement('button');
      b.textContent = s;
      b.disabled = s > unlocked;
      b.onclick = () => startStage(s);
      box.append(b);
    }
    POPUPS.forEach(id => GR.show(id, id === 'popSelect'));
    box.children[unlocked - 1].scrollIntoView({ block: 'center' });
  }

  function setPaused(on) {
    if (state !== (on ? 'playing' : 'paused')) return;
    state = on ? 'paused' : 'playing';
    GR.show('popPause', on);
  }

  function draw() {
    ctx.fillStyle = '#fffaf0';
    ctx.fillRect(0, 0, SIZE, SIZE);
    if (!val) return;
    const cell = SIZE / n;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = cell * 0.62 + 'px ' + FONT;
    for (let i = 0; i < n * n; i++) {
      const x = (i % n) * cell, y = Math.floor(i / n) * cell;
      // 칸 바탕: 고른 칸은 노랑, 겹치는 숫자는 분홍, 고른 칸과 같은 숫자·같은 줄·같은 상자는 하늘색
      const fill = i === sel ? '#ffe07a' : bad[i] ? '#ffd9de' : sel < 0 ? null : val[i] && val[i] === val[sel] ? '#bcd2ff' : peers(i, sel) ? '#e6eeff' : null;
      if (fill) { ctx.fillStyle = fill; ctx.fillRect(x, y, cell, cell); }
      if (val[i]) {
        ctx.fillStyle = bad[i] ? '#e0364a' : given[i] ? '#2a335c' : '#3f6fd8';
        ctx.fillText(val[i], x + cell / 2, y + cell / 2 + cell * 0.04);
      }
    }
    for (let k = 1; k < n; k++) {
      const p = k * cell;
      ctx.fillStyle = '#b9c3ee';
      if (k % bw) ctx.fillRect(p - 0.75, 0, 1.5, SIZE);
      if (k % bh) ctx.fillRect(0, p - 0.75, SIZE, 1.5);
    }
    ctx.fillStyle = '#6072cc';                                         // 상자 경계는 굵게
    for (let k = bw; k < n; k += bw) ctx.fillRect(k * cell - 2, 0, 4, SIZE);
    for (let k = bh; k < n; k += bh) ctx.fillRect(0, k * cell - 2, SIZE, 4);
  }

  let last = 0;
  function frame(t) {
    if (state === 'playing') { time += Math.min(0.1, (t - last) / 1000); $('time').textContent = clock(); }
    last = t;
    draw();
    requestAnimationFrame(frame);
  }

  $('field').addEventListener('pointerdown', e => {
    if (state !== 'playing') return;
    const box = $('field').getBoundingClientRect();
    const c = Math.floor((e.clientX - box.left) / box.width * n), r = Math.floor((e.clientY - box.top) / box.height * n);
    if (c >= 0 && c < n && r >= 0 && r < n) sel = r * n + c;
  });

  const MOVES = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] };
  addEventListener('keydown', e => {
    const digit = /^(Digit|Numpad)(\d)$/.exec(e.code);
    if (MOVES[e.code]) {
      e.preventDefault();
      if (state !== 'playing') return;
      const [dr, dc] = MOVES[e.code], r = Math.floor(Math.max(sel, 0) / n), c = Math.max(sel, 0) % n;
      sel = sel < 0 ? 0 : Math.max(0, Math.min(n - 1, r + dr)) * n + Math.max(0, Math.min(n - 1, c + dc));
    } else if (digit) {
      if (+digit[2] <= n) put(+digit[2]);
    } else if (e.code === 'Backspace' || e.code === 'Delete') {
      e.preventDefault();
      put(0);
    } else if (e.code === 'Space' || e.code === 'Escape') {
      e.preventDefault();
      if (!e.repeat) setPaused(state === 'playing');
    }
  });

  document.querySelectorAll('#sizes button').forEach(b => {
    b.onclick = () => { n = +b.dataset.size; GR.store.set('sudoku.size', n); showSelect(); };
  });
  $('btnPause').onclick = () => setPaused(true);
  $('btnResume').onclick = () => setPaused(false);
  $('btnNext').onclick = () => startStage(stage + 1);
  document.querySelectorAll('[data-retry]').forEach(el => { el.onclick = () => startStage(stage); });
  document.querySelectorAll('[data-select]').forEach(el => { el.onclick = showSelect; });

  hud();
  showSelect();
  requestAnimationFrame(frame);
})();
