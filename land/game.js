// 땅따먹기: 선을 그어 땅을 넓히고 보스를 좁은 곳에 가둔다
(() => {
  const W = 600, H = 450, CELL = 5, GW = 120, GH = 90, N = GW * GH, TOTAL = (GW - 2) * (GH - 2);
  const UNCLAIMED = 0, CLAIMED = 1, BORDER = 2, TRAIL = 3;
  const SPEED = 22, SLOW = 0.55, FUSE_RATE = 0.82, FUSE_IDLE = 0.45;   // 칸/초, 저속 컷은 55%, 도화선은 현재 속도의 82%
  const GOAL = 80, CRUSH = 95, CRUSH_CELLS = 540, CLOSE_CELLS = 10;
  const FREEZE_TIME = 6, SPEED_TIME = 10, SPEED_UP = 1.5, INV_TIME = 2, SPARK_SAFE = 25;
  const CRUSH_HOLD = 1.6, CRUSH_VIEW = 2.5, CLEAR_VIEW = 2.2, MAX_PARTICLES = 150, DT_MAX = 0.05;
  const DIRS = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
  const FONT = 'ui-monospace, Menlo, Consolas, monospace';

  const $ = id => document.getElementById(id);
  const rand = (a, b) => a + Math.random() * (b - a);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const g = GR.fitCanvas($('field'), W, H, () => draw());
  const sheet = () => { const c = document.createElement('canvas'); c.width = W; c.height = H; return c; };
  const bg = sheet(), board = sheet(), dark = sheet();             // 배경 그림, 정적 보드 캐시, 미점령 어둠 무늬
  {
    const c = dark.getContext('2d');
    c.fillStyle = '#0a0f24'; c.fillRect(0, 0, W, H);
    c.strokeStyle = 'rgba(90, 120, 220, .18)'; c.lineWidth = 1; c.beginPath();
    for (let x = 0; x <= W; x += CELL * 4) { c.moveTo(x + 0.5, 0); c.lineTo(x + 0.5, H); }
    for (let y = 0; y <= H; y += CELL * 4) { c.moveTo(0, y + 0.5); c.lineTo(W, y + 0.5); }
    c.stroke();
  }

  // ── 소리 ──
  class Sfx {
    constructor() { this.ctx = null; this.muted = GR.store.get('land.mute', false); this.drawing = null; this.fusing = false; this.dn = null; this.fn = null; }
    unlock() {
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        this.ctx = new AC();
        this.out = this.ctx.createGain();
        this.out.gain.value = this.muted ? 0 : 0.5;
        this.out.connect(this.ctx.destination);
      }
      if (this.ctx.state === 'suspended') this.ctx.resume();
    }
    setMuted(m) { this.muted = m; GR.store.set('land.mute', m); if (this.out) this.out.gain.value = m ? 0 : 0.5; }
    tone(f0, f1, dur, type, vol, delay = 0) {
      if (!this.ctx) return;
      const t = this.ctx.currentTime + delay, o = this.ctx.createOscillator(), v = this.ctx.createGain();
      o.type = type;
      o.frequency.setValueAtTime(f0, t);
      o.frequency.exponentialRampToValueAtTime(f1, t + dur);
      v.gain.setValueAtTime(vol, t);
      v.gain.exponentialRampToValueAtTime(0.001, t + dur);
      o.connect(v).connect(this.out);
      o.start(t); o.stop(t + dur + 0.02);
    }
    noiseBuf() {
      if (!this.buf) {
        this.buf = this.ctx.createBuffer(1, this.ctx.sampleRate, this.ctx.sampleRate);
        const d = this.buf.getChannelData(0);
        for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      }
      return this.buf;
    }
    noise(dur, vol, freq, delay = 0) {
      if (!this.ctx) return;
      const t = this.ctx.currentTime + delay, s = this.ctx.createBufferSource(), f = this.ctx.createBiquadFilter(), v = this.ctx.createGain();
      s.buffer = this.noiseBuf(); f.type = 'lowpass'; f.frequency.value = freq;
      v.gain.setValueAtTime(vol, t);
      v.gain.exponentialRampToValueAtTime(0.001, t + dur);
      s.connect(f).connect(v).connect(this.out);
      s.start(t); s.stop(t + dur + 0.02);
    }
    setDraw(mode) {                                               // 선 긋는 소리: 고속은 경쾌한 중음, 저속은 낮은 펄스
      if (mode === this.drawing) return;
      this.drawing = mode;
      if (this.dn) { this.dn.forEach(n => n.stop()); this.dn = null; }
      if (!mode || !this.ctx) return;
      const o = this.ctx.createOscillator(), lfo = this.ctx.createOscillator(), v = this.ctx.createGain(), depth = this.ctx.createGain();
      o.type = 'square'; o.frequency.value = mode === 'FAST' ? 520 : 130;
      lfo.type = 'square'; lfo.frequency.value = mode === 'FAST' ? 14 : 5;
      v.gain.value = 0.03; depth.gain.value = 0.03;
      lfo.connect(depth).connect(v.gain);
      o.connect(v).connect(this.out);
      o.start(); lfo.start();
      this.dn = [o, lfo];
    }
    setFuse(on) {                                                 // 도화선 타는 소리: 걸러낸 화이트 노이즈
      if (on === this.fusing) return;
      this.fusing = on;
      if (this.fn) { this.fn.stop(); this.fn = null; }
      if (!on || !this.ctx) return;
      const s = this.ctx.createBufferSource(), f = this.ctx.createBiquadFilter(), v = this.ctx.createGain();
      s.buffer = this.noiseBuf(); s.loop = true; f.type = 'bandpass'; f.frequency.value = 3200; v.gain.value = 0.09;
      s.connect(f).connect(v).connect(this.out);
      s.start();
      this.fn = s;
    }
    claim(share, slow, slice) {                                   // 넓게 딸수록 높은 차임
      const f = 440 * Math.pow(2, Math.min(24, share * 0.8) / 12);
      this.tone(f, f, 0.14, 'triangle', 0.16); this.tone(f * 1.5, f * 1.5, 0.2, 'triangle', 0.14, 0.08);
      if (slow) { this.tone(f * 1.25, f * 1.25, 0.3, 'square', 0.07); this.tone(f * 2, f * 2, 0.3, 'square', 0.06, 0.08); }
      if (slice > 1) [523, 659, 784, 1047].slice(0, 1 + Math.log2(slice)).forEach((n, i) => this.tone(n, n, 0.1, 'square', 0.1, 0.25 + i * 0.09));
    }
    trap(n) { for (let i = 0; i < n; i++) { this.noise(0.2, 0.16, 900, i * 0.12); this.tone(300, 80, 0.2, 'square', 0.1, i * 0.12); } }
    freeze() { [2093, 2637, 3136].forEach((f, i) => this.tone(f, f, 0.12, 'sine', 0.12, i * 0.06)); for (let i = 0; i < 6; i++) this.tone(i % 2 ? 900 : 1200, i % 2 ? 900 : 1200, 0.03, 'square', 0.06, 0.4 + i * 0.25); }
    speed() { this.tone(300, 1500, 0.35, 'sawtooth', 0.1); }
    bonus() { [784, 1047, 1319].forEach((f, i) => this.tone(f, f, 0.08, 'square', 0.1, i * 0.06)); }
    zap() { this.tone(900, 80, 0.4, 'sawtooth', 0.14); this.noise(0.4, 0.14, 2500); }
    crush() { for (let i = 0; i < 5; i++) { this.tone(110, 30, 0.3, 'square', 0.2, i * 0.12); this.noise(0.3, 0.2, 400, i * 0.12); } [523, 659, 784, 1047, 1319, 1568].forEach((f, i) => this.tone(f, f, 0.16, 'square', 0.1, 0.8 + i * 0.12)); }
    clear() { [523, 659, 784, 1047].forEach((f, i) => this.tone(f, f, 0.14, 'square', 0.1, i * 0.11)); }
    over() { [523, 440, 349, 262, 196].forEach((f, i) => this.tone(f, f * 0.94, 0.22, 'triangle', 0.16, i * 0.2)); }
  }
  const sfx = new Sfx();

  // ── 상태 ──
  let state = 'menu', lastTs = 0, T = 0;
  let grid = new Uint8Array(N), score = 0, best = GR.store.get('land.best', 0), lives = 3, stage = 1, pct = 0, ready = false;
  let p, trail = [], fuse = null, boss = null, minions = [], sparks = [], bullets = [], items = [], particles = [], popups = [], rings = [];
  let freeze = 0, fast = 0, fin = null, shake = 0, images = [];
  const opts = { auto: GR.store.get('land.auto', matchMedia('(pointer: coarse)').matches), extend: GR.store.get('land.extend', true) };
  const held = [], keys = new Set();                              // 누른 방향(최근 것이 맨 뒤), 컷 키
  const idx = (x, y) => y * GW + x;
  const cellAt = (px, py) => (px < 0 || py < 0 || px >= W || py >= H ? BORDER : grid[idx(px / CELL | 0, py / CELL | 0)]);
  const open = () => { let n = 0; for (let i = 0; i < N; i++) if (grid[i] === UNCLAIMED || grid[i] === TRAIL) n++; return n; };

  // ── 배경 그림: 올린 사진 또는 스테이지마다 다른 네온 아트 ──
  const coverRect = (iw, ih) => { const s = Math.max(W / iw, H / ih), sw = W / s, sh = H / s; return [(iw - sw) / 2, (ih - sh) / 2, sw, sh]; };   // object-fit: cover
  function neonArt(c, n) {
    let seed = n * 7919 + 13;
    const r = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
    const hue = (n * 67) % 360, grad = c.createLinearGradient(0, 0, W, H);
    grad.addColorStop(0, `hsl(${hue}, 70%, 16%)`); grad.addColorStop(0.5, `hsl(${(hue + 50) % 360}, 75%, 30%)`); grad.addColorStop(1, `hsl(${(hue + 120) % 360}, 70%, 20%)`);
    c.fillStyle = grad; c.fillRect(0, 0, W, H);
    for (let i = 0; i < 140; i++) { c.fillStyle = `rgba(255, 255, 255, ${0.3 + r() * 0.7})`; c.fillRect(r() * W, r() * H, 1 + r() * 2, 1 + r() * 2); }
    c.lineWidth = 3; c.shadowBlur = 14;
    for (let i = 0; i < 9; i++) {
      const x = r() * W, y = r() * H, s = 30 + r() * 80, col = `hsl(${(hue + 150 + r() * 160) % 360}, 95%, 65%)`, kind = (i + n) % 4;
      c.strokeStyle = col; c.shadowColor = col; c.fillStyle = col.replace('65%)', '55%, .22)').replace('hsl', 'hsla');
      c.beginPath();
      if (kind === 0) c.arc(x, y, s, 0, Math.PI * 2);
      else if (kind === 3) c.ellipse(x, y, s * 1.5, s * 0.4, r() * 3, 0, Math.PI * 2);
      else { const k = kind === 1 ? 3 : 6, a0 = r() * 6; for (let j = 0; j <= k; j++) { const a = a0 + j * Math.PI * 2 / k; c.lineTo(x + Math.cos(a) * s, y + Math.sin(a) * s); } }
      c.fill(); c.stroke();
    }
    c.shadowBlur = 0;
    c.strokeStyle = `hsla(${(hue + 200) % 360}, 95%, 70%, .5)`; c.lineWidth = 1.5; c.beginPath();   // 원근 격자
    for (let i = -8; i <= 8; i++) { c.moveTo(W / 2 + i * 14, H * 0.72); c.lineTo(W / 2 + i * 90, H); }
    for (let i = 0; i < 6; i++) { const y = H * 0.72 + i * i * 4.6; c.moveTo(0, y); c.lineTo(W, y); }
    c.stroke();
  }
  function makeBg() {
    const c = bg.getContext('2d');
    if (!images.length) { neonArt(c, stage); return; }
    const im = images[(stage - 1) % images.length];               // 여러 장이면 스테이지마다 다음 사진
    c.drawImage(im, ...coverRect(im.width, im.height), 0, 0, W, H);
  }
  function refreshBoard() {                                        // 스테이지 시작·사진 업로드·점령 직후에만 한 번 다시 그린다
    const c = board.getContext('2d');
    c.drawImage(bg, 0, 0);
    for (let y = 0; y < GH; y++) {
      for (let x = 0; x < GW; x++) {
        const v = grid[idx(x, y)];
        if (v === CLAIMED || v === BORDER) continue;
        let x1 = x;                                                // 미점령 칸은 가로로 이어진 만큼 한 번에 덮는다
        while (x1 + 1 < GW && grid[idx(x1 + 1, y)] !== CLAIMED && grid[idx(x1 + 1, y)] !== BORDER) x1++;
        c.drawImage(dark, x * CELL, y * CELL, (x1 - x + 1) * CELL, CELL, x * CELL, y * CELL, (x1 - x + 1) * CELL, CELL);
        x = x1;
      }
    }
    for (const [col, pad] of [['#060a18', 1], ['#6fe9ff', 0]]) {      // 경계선: 어두운 테두리 위에 밝은 하늘색
      c.fillStyle = col;
      for (let i = 0; i < N; i++) if (grid[i] === BORDER) c.fillRect((i % GW) * CELL - pad, (i / GW | 0) * CELL - pad, CELL + pad * 2, CELL + pad * 2);
    }
    board.version = (board.version || 0) + 1;
  }
  function drawThumbs() { document.querySelectorAll('.thumb').forEach(t => t.getContext('2d').drawImage(bg, 0, 0, t.width, t.height)); }
  function applyArt() { makeBg(); refreshBoard(); drawThumbs(); }
  function loadFiles(files) {
    const list = [];
    let left = files.length;
    const done = () => { if (--left === 0) { images = list.filter(Boolean); applyArt(); } };
    [...files].forEach((f, i) => {
      const fr = new FileReader();
      fr.onerror = done;
      fr.onload = () => { const im = new Image(); im.onload = () => { list[i] = im; done(); }; im.onerror = done; im.src = fr.result; };
      fr.readAsDataURL(f);
    });
  }

  // ── 스테이지 ──
  function rebuildBorder() {                                       // 미점령 칸과 8방향으로 맞닿은 점령 칸만 경계선
    for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) {
      const i = idx(x, y);
      if (grid[i] === UNCLAIMED) continue;
      let edge = false;
      for (let dy = -1; dy <= 1 && !edge; dy++) for (let dx = -1; dx <= 1; dx++) {
        const nx = x + dx, ny = y + dy;
        if (nx >= 0 && ny >= 0 && nx < GW && ny < GH && grid[idx(nx, ny)] === UNCLAIMED) { edge = true; break; }
      }
      grid[i] = edge ? BORDER : CLAIMED;
    }
  }
  function nearest(x, y, kind, minDist = 0, from = null) {         // 가장 가까운 kind 칸 (from에서 minDist 이상 떨어진 것)
    let bi = -1, bd = 1e9;
    for (let i = 0; i < N; i++) {
      if (grid[i] !== kind) continue;
      const cx = i % GW, cy = i / GW | 0;
      if (from && Math.max(Math.abs(cx - from.x), Math.abs(cy - from.y)) < minDist) continue;
      const d = (cx - x) * (cx - x) + (cy - y) * (cy - y);
      if (d < bd) { bd = d; bi = i; }
    }
    return bi;
  }
  function freeCell(pad) {                                         // 플레이어에게서 떨어진 미점령 칸
    for (let n = 0; n < 400; n++) {
      const x = pad + (Math.random() * (GW - pad * 2) | 0), y = pad + (Math.random() * (GH - pad * 2) | 0);
      if (grid[idx(x, y)] === UNCLAIMED && Math.hypot(x - p.x, y - p.y) > 24) return { x, y };
    }
    return { x: GW / 2, y: GH / 3 | 0 };
  }
  const ball = (c, speed, r) => { const a = rand(0, Math.PI * 2); return { x: c.x * CELL + 2.5, y: c.y * CELL + 2.5, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed, r }; };
  function newStage() {
    grid.fill(CLAIMED);
    for (let y = 1; y < GH - 1; y++) for (let x = 1; x < GW - 1; x++) grid[idx(x, y)] = UNCLAIMED;
    rebuildBorder();
    p = { x: GW / 2, y: GH - 1, drawing: false, mode: 'FAST', start: null, dir: null, acc: 0, idle: 0, inv: 0, dead: 0 };
    trail = []; fuse = null; bullets = []; particles = []; popups = []; rings = [];
    freeze = 0; fast = 0; fin = null; shake = 0; ready = false; pct = 0;
    boss = { ...ball({ x: GW / 2, y: GH / 3 | 0 }, Math.min(110, 80 + stage * 4), 9), t: 0, burst: 0, shot: 3.5 };
    minions = Array.from({ length: Math.min(5, 2 + stage) }, () => ball(freeCell(6), 60, 4));
    items = Array.from({ length: 3 + stage % 2 }, (_, i) => ({ ...freeCell(10), type: 'TSB'[(i + stage) % 3] }));
    sparks = Array.from({ length: stage >= 3 ? 2 : 1 }, (_, i) => ({ x: i ? GW - 1 : 0, y: 0, px: -1, py: -1, acc: 0 }));
    makeBg(); refreshBoard(); drawThumbs();
  }
  function startGame() {
    sfx.unlock();
    score = 0; lives = 3; stage = 1;
    newStage();
    state = 'playing';
    ['popMenu', 'popPause', 'popOver'].forEach(id => GR.show(id, false));
  }

  // ── 플레이어 이동과 선 긋기 ──
  const cutMode = () => (keys.has('slow') ? 'SLOW' : keys.has('fast') || opts.auto ? 'FAST' : null);
  const speedNow = () => SPEED * (p.drawing && p.mode === 'SLOW' ? SLOW : 1) * (fast > 0 ? SPEED_UP : 1);
  function step(d) {
    const [dx, dy] = DIRS[d], nx = p.x + dx, ny = p.y + dy;
    if (nx < 0 || ny < 0 || nx >= GW || ny >= GH) return false;
    const c = grid[idx(nx, ny)];
    if (!p.drawing) {
      if (c === BORDER) { p.x = nx; p.y = ny; p.dir = d; return true; }   // 방향키만으로는 경계선 위만 다닌다
      const mode = cutMode();
      if (c !== UNCLAIMED || !mode) return false;
      p.drawing = true; p.mode = mode; p.start = { x: p.x, y: p.y }; p.idle = 0; trail = [];   // 출격하는 순간 컷 모드를 고정한다
    } else if (p.dir && DIRS[p.dir][0] === -dx && DIRS[p.dir][1] === -dy) return false;       // 180도 후진은 무시
    if (c === UNCLAIMED) { grid[idx(nx, ny)] = TRAIL; trail.push(idx(nx, ny)); p.x = nx; p.y = ny; p.dir = d; return true; }
    if (c === BORDER && trail.length) { p.x = nx; p.y = ny; p.dir = d; capture(); return true; }
    return false;                                                  // 자기 선을 가로지르는 입력은 무시
  }
  function stopDraw() { p.drawing = false; fuse = null; p.idle = 0; sfx.setDraw(null); sfx.setFuse(false); }
  function updatePlayer(dt) {
    if (p.dead > 0) {
      if ((p.dead -= dt) <= 0) { if (lives > 0) respawn(); else gameOver(); }
      return;
    }
    p.inv = Math.max(0, p.inv - dt);
    const d = held[held.length - 1], sp = speedNow();
    let stuck = !d;                                                // 방향을 안 누르거나 막힌 쪽을 누르면 멈춘 것
    if (d) {
      p.acc += sp * dt;
      while (p.acc >= 1 && state === 'playing') { if (step(d)) p.acc -= 1; else { p.acc = 1; stuck = true; break; } }
    } else p.acc = 0;
    if (!p.drawing || state !== 'playing') return;
    if (!stuck) p.idle = 0;
    else if ((p.idle += dt) >= FUSE_IDLE && !fuse) fuse = { i: 0 };  // 0.45초 멈춰 서면 선의 시작점에서 도화선 점화
    if (fuse && freeze <= 0) {
      fuse.i += speedNow() * FUSE_RATE * dt;                       // 현재 컷 속도의 82%로 따라온다
      if (fuse.i >= trail.length) { die(); return; }
    }
    sfx.setDraw(p.mode);
    sfx.setFuse(!!fuse && freeze <= 0);
  }
  function die() {
    if (p.inv > 0 || p.dead > 0 || state !== 'playing') return;
    lives--;
    boom(p.x * CELL + 2.5, p.y * CELL + 2.5, 40, ['#fff', '#ffd23c', '#ff5a3c', '#6fe9ff'], 220);
    for (const i of trail) grid[i] = UNCLAIMED;                    // 긋던 선은 지운다
    trail = [];
    if (p.drawing) { p.x = p.start.x; p.y = p.start.y; }
    stopDraw();
    p.dead = 1; shake = 0.3;
    sfx.zap();
    GR.buzz(true);
  }
  function respawn() {
    if (grid[idx(p.x, p.y)] !== BORDER) { const i = nearest(p.x, p.y, BORDER); if (i >= 0) { p.x = i % GW; p.y = i / GW | 0; } }
    p.inv = INV_TIME; p.acc = 0; p.dir = null;
    for (const s of sparks) {                                      // 스파크는 25칸 이상 떨어뜨린다
      if (Math.max(Math.abs(s.x - p.x), Math.abs(s.y - p.y)) >= SPARK_SAFE) continue;
      const i = nearest(GW - 1 - p.x, GH - 1 - p.y, BORDER, SPARK_SAFE, p);
      if (i >= 0) { s.x = i % GW; s.y = i / GW | 0; s.px = s.py = -1; }
    }
  }

  // ── 영역 점령: 보스가 있는 쪽만 남기고 나머지를 한꺼번에 차지한다 ──
  function capture() {
    const mode = p.mode, bx = clamp(boss.x / CELL | 0, 0, GW - 1), by = clamp(boss.y / CELL | 0, 0, GH - 1);
    const close = trail.some(i => Math.max(Math.abs(i % GW - bx), Math.abs((i / GW | 0) - by)) <= CLOSE_CELLS);
    let gained = trail.length;
    for (const i of trail) grid[i] = CLAIMED;                      // ① 선을 점령 칸으로
    trail = [];
    stopDraw();
    let s = idx(bx, by);                                           // ② 보스 위치에서 미점령 칸만 따라 탐색
    if (grid[s] !== UNCLAIMED) s = nearest(bx, by, UNCLAIMED);
    const keep = new Uint8Array(N), queue = new Int32Array(N);
    let kept = 0;
    if (s >= 0) {
      let head = 0, tail = 0;
      queue[tail++] = s; keep[s] = 1;
      while (head < tail) {
        const i = queue[head++], x = i % GW;
        kept++;
        for (const j of [i - GW, i + GW, x > 0 ? i - 1 : -1, x < GW - 1 ? i + 1 : -1]) if (j >= 0 && j < N && !keep[j] && grid[j] === UNCLAIMED) { keep[j] = 1; queue[tail++] = j; }
      }
    }
    for (let i = 0; i < N; i++) if (grid[i] === UNCLAIMED && !keep[i]) { grid[i] = CLAIMED; gained++; }   // ③ 나머지는 전부 점령
    rebuildBorder();                                               // ④ 경계선 다시 계산
    if (grid[idx(p.x, p.y)] !== BORDER) { const i = nearest(p.x, p.y, BORDER); if (i >= 0) { p.x = i % GW; p.y = i / GW | 0; } }
    for (const k of sparks) if (grid[idx(k.x, k.y)] !== BORDER) { const i = nearest(k.x, k.y, BORDER); if (i >= 0) { k.x = i % GW; k.y = i / GW | 0; k.px = k.py = -1; } }
    refreshBoard();                                                // ⑤ 보드 캐시 갱신

    const share = gained / TOTAL * 100, slice = share >= 30 ? 8 : share >= 20 ? 4 : share >= 10 ? 2 : 1, mult = slice * (mode === 'SLOW' ? 2 : 1);
    const px = p.x * CELL, py = p.y * CELL;
    score += Math.round(share * 100) * mult;
    if (slice > 1 || mode === 'SLOW') {
      const name = slice === 8 ? 'ULTRA SLICE!' : slice === 4 ? 'MEGA SLICE!' : slice === 2 ? 'BIG SLICE!' : 'CUT';
      say(W / 2, H / 2 - 30, `${mode === 'SLOW' ? 'SLOW ' : ''}${name} x${mult}`, mode === 'SLOW' ? '#ff7a4d' : '#ffe14d', slice > 1 ? 26 : 16);
    }
    if (close) { score += 500; say(px, py - 14, 'CLOSE CALL! +500', '#ff9de1', 14); }
    sfx.claim(share, mode === 'SLOW', slice);
    const caught = minions.filter(m => cellAt(m.x, m.y) !== UNCLAIMED);   // 새 땅에 갇힌 부하는 연쇄 폭발
    if (caught.length) {
      minions = minions.filter(m => !caught.includes(m));
      for (const m of caught) boom(m.x, m.y, 16, ['#ff5ad0', '#ffd23c', '#fff'], 170);
      const bonus = [0, 1000, 3000, 6000][Math.min(3, caught.length)];
      score += bonus;
      say(caught[0].x, caught[0].y, `TRAP${caught.length > 1 ? ' x' + caught.length : ''}! +${bonus}`, '#ff5ad0', 18);
      sfx.trap(caught.length);
    }
    for (const it of items.filter(it => grid[idx(it.x, it.y)] !== UNCLAIMED)) useItem(it);
    items = items.filter(it => grid[idx(it.x, it.y)] === UNCLAIMED);
    bullets = bullets.filter(b => cellAt(b.x, b.y) === UNCLAIMED);
    pct = (1 - open() / TOTAL) * 100;
    if (pct >= CRUSH || kept <= CRUSH_CELLS) finale('crush');      // 95% 이상이거나 보스 공간이 540칸 이하: 보스 폭파
    else if (pct >= GOAL) { if (opts.extend) ready = true; else finale('clear'); }
  }
  function useItem(it) {
    const x = it.x * CELL, y = it.y * CELL;
    if (it.type === 'T') { freeze = FREEZE_TIME; say(x, y, 'TIME FREEZE', '#9fe8ff', 16); sfx.freeze(); }
    else if (it.type === 'S') { fast = SPEED_TIME; say(x, y, 'SPEED UP', '#5ff0c0', 16); sfx.speed(); }
    else {
      score += 1500;
      say(x, y, 'BONUS +1500', '#ffe14d', 16);
      if (minions.length) {                                        // 가장 가까운 부하 1마리 제거
        const m = minions.reduce((a, b) => (Math.hypot(a.x - x, a.y - y) < Math.hypot(b.x - x, b.y - y) ? a : b));
        minions = minions.filter(q => q !== m);
        boom(m.x, m.y, 16, ['#ffe14d', '#fff'], 170);
      }
      sfx.bonus();
    }
  }
  function finale(kind) {                                          // 보스 폭파 또는 일반 클리어 감상
    state = 'finale';
    fin = { kind, t: 0, booms: 0, bonus: kind === 'crush' ? 10000 : 1000 + Math.round((pct - GOAL) * 200) };
    ready = false; bullets = [];
    stopDraw();
    if (kind === 'clear') { score += fin.bonus; say(W / 2, H / 2, `STAGE CLEAR! +${fin.bonus}`, '#ffe14d', 26); sfx.clear(); }
  }
  function updateFinale(dt) {
    const f = fin;
    f.t += dt;
    if (f.kind === 'crush') {
      while (f.booms < 5 && f.t >= CRUSH_HOLD + f.booms * 0.12) {  // 1.6초 뒤 5연속 대폭발
        if (!f.booms) sfx.crush();
        const x = boss.x + rand(-14, 14), y = boss.y + rand(-14, 14);
        boom(x, y, 28, ['#fff', '#ffd23c', '#ff5a3c', '#ff5ad0'], 300);
        rings.push({ x, y, r: 6, t: 0.6 });
        shake = 0.4;
        if (++f.booms === 5) {                                     // 보스 소멸, 100% 전부 개방
          say(W / 2, H / 2, 'BOSS CRUSH! +10,000', '#ffe14d', 34);
          score += f.bonus;
          grid.fill(CLAIMED); pct = 100;
          boss = null; minions = []; sparks = []; items = [];
          refreshBoard();
          GR.buzz(true);
        }
      }
      if (f.t < CRUSH_HOLD + 0.48 + CRUSH_VIEW) return;
    } else if (f.t < CLEAR_VIEW) return;
    stage++;
    newStage();
    state = 'playing';
  }
  function gameOver() {
    state = 'over';
    stopDraw();
    if (score > best) { best = score; GR.store.set('land.best', best); }
    $('overScore').textContent = score; $('overBest').textContent = best;
    GR.show('popOver', true);
    sfx.over();
  }

  // ── 적 ──
  function moveBall(e, dt) {                                       // 미점령 공간 안에서 튕긴다. 긋는 선에 닿으면 true
    const solid = (x, y) => { const c = cellAt(x, y); return c === CLAIMED || c === BORDER; };
    const nx = e.x + e.vx * dt, sx = Math.sign(e.vx) * e.r;
    if (solid(nx + sx, e.y) || solid(nx + sx, e.y - e.r * 0.7) || solid(nx + sx, e.y + e.r * 0.7)) e.vx = -e.vx; else e.x = nx;
    const ny = e.y + e.vy * dt, sy = Math.sign(e.vy) * e.r;
    if (solid(e.x, ny + sy) || solid(e.x - e.r * 0.7, ny + sy) || solid(e.x + e.r * 0.7, ny + sy)) e.vy = -e.vy; else e.y = ny;
    if (cellAt(e.x, e.y) !== UNCLAIMED && cellAt(e.x, e.y) !== TRAIL) { const i = nearest(e.x / CELL | 0, e.y / CELL | 0, UNCLAIMED); if (i >= 0) { e.x = (i % GW) * CELL + 2.5; e.y = (i / GW | 0) * CELL + 2.5; } }
    for (const [ox, oy] of [[0, 0], [e.r, 0], [-e.r, 0], [0, e.r], [0, -e.r]]) if (cellAt(e.x + ox, e.y + oy) === TRAIL) return true;
    return false;
  }
  function updateEnemies(dt) {
    let hit = false;
    const b = boss, base = Math.min(110, 80 + stage * 4);
    b.t += dt;
    if (stage >= 2) {                                              // 2스테이지부터: 주기적으로 선(또는 기체)을 향해 가속
      if (b.burst > 0) b.burst -= dt;
      else if (b.t % 5 < dt) {
        const tx = p.x * CELL, ty = p.y * CELL, a = Math.atan2(ty - b.y, tx - b.x);
        b.vx = Math.cos(a) * base; b.vy = Math.sin(a) * base; b.burst = 1.5;
      }
    }
    const k = b.burst > 0 ? 1.9 : 1;
    b.vx *= k; b.vy *= k;
    hit = moveBall(b, dt) || hit;
    b.vx /= k; b.vy /= k;
    if (stage >= 3 && (b.shot -= dt) <= 0) {                       // 3스테이지부터: 느린 에너지탄 2~3발
      b.shot = 3.5;
      const n = 2 + (stage % 2), a = Math.atan2(p.y * CELL - b.y, p.x * CELL - b.x);
      for (let i = 0; i < n; i++) bullets.push({ x: b.x, y: b.y, vx: Math.cos(a + (i - (n - 1) / 2) * 0.4) * 45, vy: Math.sin(a + (i - (n - 1) / 2) * 0.4) * 45, t: 7 });
    }
    for (const m of minions) hit = moveBall(m, dt) || hit;
    for (const q of bullets) {
      q.x += q.vx * dt; q.y += q.vy * dt; q.t -= dt;
      const c = cellAt(q.x, q.y);
      if (c === TRAIL) hit = true;
      if (c !== UNCLAIMED || q.t <= 0) q.dead = true;
    }
    bullets = bullets.filter(q => !q.dead);
    for (const s of sparks) {                                      // 경계선을 따라 순찰
      s.acc += (7 + stage) * dt;
      while (s.acc >= 1) {
        s.acc -= 1;
        const dirs = [[s.x - s.px, s.y - s.py], [1, 0], [0, 1], [-1, 0], [0, -1]].filter(([dx, dy]) => Math.abs(dx) + Math.abs(dy) === 1);
        const next = dirs.map(([dx, dy]) => [s.x + dx, s.y + dy]).find(([x, y]) => x >= 0 && y >= 0 && x < GW && y < GH && grid[idx(x, y)] === BORDER && !(x === s.px && y === s.py));
        const [nx, ny] = next || [s.px, s.py];
        if (nx < 0 || grid[idx(nx, ny)] !== BORDER) { s.px = s.py = -1; break; }
        s.px = s.x; s.py = s.y; s.x = nx; s.y = ny;
      }
      if (!p.drawing && Math.max(Math.abs(s.x - p.x), Math.abs(s.y - p.y)) <= 1) hit = true;
    }
    if (hit) die();
  }

  function boom(x, y, n, colors, power) {
    n = Math.min(n, MAX_PARTICLES - particles.length);            // 파티클은 최대 150개
    for (let i = 0; i < n; i++) {
      const a = rand(0, Math.PI * 2), v = power * rand(0.3, 1);
      particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: rand(0.3, 0.8), c: colors[i % colors.length] });
    }
  }
  function say(x, y, text, color, size) { popups.push({ x: clamp(x, 90, W - 90), y: clamp(y, 30, H - 20), text, color, size, t: 1.6 }); }

  function update(dt) {
    T += dt;
    if (state === 'finale') updateFinale(dt);
    else {
      fast = Math.max(0, fast - dt);
      updatePlayer(dt);
      if (state === 'playing') { if (freeze > 0) freeze = Math.max(0, freeze - dt); else updateEnemies(dt); }   // 시간 정지 중에는 적·탄환·스파크가 멈춘다
    }
    shake = Math.max(0, shake - dt);
    for (const q of particles) { q.x += q.vx * dt; q.y += q.vy * dt; q.life -= dt; }
    for (const q of popups) { q.y -= 14 * dt; q.t -= dt; }
    for (const q of rings) { q.r += 260 * dt; q.t -= dt; }
    particles = particles.filter(q => q.life > 0); popups = popups.filter(q => q.t > 0); rings = rings.filter(q => q.t > 0);
  }

  // ── 그리기 ──
  function draw() {
    if (!p) return;
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.save();
    if (shake > 0) g.translate(rand(-4, 4), rand(-4, 4));
    g.drawImage(board, 0, 0);                                      // 정적 보드는 한 번에 찍는다
    if (trail.length) {                                            // 긋는 선: 검은 외곽 + 고속 황금 / 저속 진홍·주황
      const blink = fuse && Math.floor(T * 12) % 2;
      g.fillStyle = '#000';
      for (const i of trail) g.fillRect((i % GW) * CELL - 1, (i / GW | 0) * CELL - 1, CELL + 2, CELL + 2);
      g.fillStyle = blink ? '#fff' : p.mode === 'SLOW' ? '#ff4d3c' : '#ffd23c';
      for (const i of trail) g.fillRect((i % GW) * CELL, (i / GW | 0) * CELL, CELL, CELL);
      if (p.mode === 'SLOW') { g.fillStyle = '#ffb347'; for (const i of trail) g.fillRect((i % GW) * CELL + 1.5, (i / GW | 0) * CELL + 1.5, 2, 2); }
    }
    if (fuse) {                                                    // 도화선 불꽃
      const i = trail[Math.min(trail.length - 1, fuse.i | 0)], x = (i % GW) * CELL + 2.5, y = (i / GW | 0) * CELL + 2.5;
      g.fillStyle = '#ff5a3c'; g.beginPath(); g.arc(x, y, 6 + Math.random() * 2, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#fff3b0'; g.beginPath(); g.arc(x, y, 3, 0, Math.PI * 2); g.fill();
    }
    for (const it of items) {                                      // 아이템 큐브
      const x = it.x * CELL + 2.5, y = it.y * CELL + 2.5, col = it.type === 'T' ? '#9fe8ff' : it.type === 'S' ? '#5ff0c0' : '#ffe14d';
      g.fillStyle = '#000'; g.fillRect(x - 9, y - 9, 18, 18);
      g.fillStyle = col; g.fillRect(x - 7, y - 7, 14, 14);
      g.fillStyle = '#10142a'; g.font = `bold 11px ${FONT}`; g.fillText(it.type, x, y + 1);
    }
    for (const m of minions) { g.fillStyle = '#000'; g.beginPath(); g.arc(m.x, m.y, 6, 0, Math.PI * 2); g.fill(); g.fillStyle = '#ff5ad0'; g.beginPath(); g.arc(m.x, m.y, 4.5, 0, Math.PI * 2); g.fill(); g.fillStyle = '#fff'; g.fillRect(m.x - 2, m.y - 2, 2, 2); }
    for (const q of bullets) { g.fillStyle = '#000'; g.beginPath(); g.arc(q.x, q.y, 5, 0, Math.PI * 2); g.fill(); g.fillStyle = '#ff9a2e'; g.beginPath(); g.arc(q.x, q.y, 3.5, 0, Math.PI * 2); g.fill(); }
    if (boss) {                                                    // 보스: 빙글 도는 가시 별
      const wild = fin && fin.kind === 'crush', bx = boss.x + (wild ? rand(-3, 3) : 0), by = boss.y + (wild ? rand(-3, 3) : 0);
      const body = wild ? (Math.floor(fin.t * 16) % 2 ? '#fff' : '#ff3c3c') : boss.burst > 0 ? '#ff5a3c' : '#b56bff';
      for (const [r0, r1, col] of [[15, 8, '#000'], [13, 6.5, body]]) {
        g.fillStyle = col; g.beginPath();
        for (let i = 0; i < 16; i++) { const a = T * 2 + i * Math.PI / 8, r = i % 2 ? r1 : r0; g.lineTo(bx + Math.cos(a) * r, by + Math.sin(a) * r); }
        g.fill();
      }
      g.fillStyle = '#fff'; g.beginPath(); g.arc(bx, by, 4, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#10142a'; g.beginPath(); g.arc(bx + clamp((p.x * CELL - bx) / 60, -1.5, 1.5), by + clamp((p.y * CELL - by) / 60, -1.5, 1.5), 2, 0, Math.PI * 2); g.fill();
    }
    for (const s of sparks) {
      const x = s.x * CELL + 2.5, y = s.y * CELL + 2.5;
      g.fillStyle = '#000'; g.beginPath(); g.arc(x, y, 6, 0, Math.PI * 2); g.fill();
      g.strokeStyle = '#fff36b'; g.lineWidth = 2; g.beginPath();
      for (let i = 0; i < 4; i++) { const a = T * 9 + i * Math.PI / 2; g.moveTo(x, y); g.lineTo(x + Math.cos(a) * 6, y + Math.sin(a) * 6); }
      g.stroke();
    }
    if (p.dead <= 0 && state !== 'menu' && (p.inv <= 0 || Math.floor(T * 14) % 2)) {   // 플레이어: 검은 외곽선으로 밝은 사진 위에서도 보이게
      const x = p.x * CELL + 2.5, y = p.y * CELL + 2.5;
      if (fast > 0) { g.fillStyle = 'rgba(95, 240, 192, .45)'; g.beginPath(); g.arc(x, y, 10, 0, Math.PI * 2); g.fill(); }
      g.fillStyle = '#000'; g.beginPath(); g.moveTo(x, y - 9); g.lineTo(x + 9, y); g.lineTo(x, y + 9); g.lineTo(x - 9, y); g.fill();
      g.fillStyle = p.drawing ? (p.mode === 'SLOW' ? '#ff7a4d' : '#ffe14d') : '#fff'; g.beginPath(); g.moveTo(x, y - 6.5); g.lineTo(x + 6.5, y); g.lineTo(x, y + 6.5); g.lineTo(x - 6.5, y); g.fill();
      g.fillStyle = '#2f6bff'; g.fillRect(x - 2, y - 2, 4, 4);
    }
    for (const q of rings) { g.strokeStyle = `rgba(255, 255, 255, ${q.t / 0.6})`; g.lineWidth = 4; g.beginPath(); g.arc(q.x, q.y, q.r, 0, Math.PI * 2); g.stroke(); }
    for (const q of particles) { g.fillStyle = q.c; g.fillRect(q.x - 2, q.y - 2, 4, 4); }
    if (freeze > 0) { g.fillStyle = 'rgba(120, 200, 255, .16)'; g.fillRect(0, 0, W, H); }   // 시간 정지: 아이스 블루
    g.restore();
    for (const q of popups) {
      g.font = `bold ${q.size}px ${FONT}`; g.lineWidth = 4; g.strokeStyle = '#000';
      g.strokeText(q.text, q.x, q.y); g.fillStyle = q.color; g.fillText(q.text, q.x, q.y);
    }
    if (ready && state === 'playing') {                            // 연장 도전 안내
      g.fillStyle = 'rgba(6, 10, 24, .8)'; g.fillRect(60, 8, W - 120, 22);
      g.font = `bold 12px ${FONT}`; g.fillStyle = Math.floor(T * 3) % 2 ? '#ffe14d' : '#fff'; g.fillText(GR.t('clearReady'), W / 2, 20);
    }
    hud();
  }
  const put = (id, v) => { const el = $(id); if (el.textContent !== String(v)) el.textContent = v; };
  function hud() {
    put('stage', stage); put('score', score); put('best', Math.max(best, score));
    put('area', `${pct.toFixed(1)}% / ${(ready ? CRUSH : GOAL).toFixed(1)}%`);
    $('area').parentElement.classList.toggle('crush', ready);   // 연장 도전 중: 목표가 95% BOSS CRUSH로 바뀐다
    put('lives', '♥'.repeat(Math.max(0, lives)));
    const mode = p.drawing ? p.mode : cutMode() || 'FAST';
    put('cutMode', mode === 'SLOW' ? 'SLOW x2' : 'FAST x1');
    $('cutMode').classList.toggle('slow', mode === 'SLOW');
    $('fxT').style.width = freeze / FREEZE_TIME * 100 + '%';
    $('fxS').style.width = fast / SPEED_TIME * 100 + '%';
    $('btnClear').hidden = !(ready && state === 'playing');
  }
  function frame(ts) {
    const dt = Math.min(DT_MAX, (ts - lastTs) / 1000 || 0);        // 프레임 시간 기준 이동, 최대 0.05초
    lastTs = ts;
    if (state === 'playing' || state === 'finale') update(dt);
    draw();
    requestAnimationFrame(frame);
  }

  // ── 화면 전환과 입력 ──
  function setPaused(on) {
    if (on ? state !== 'playing' : state !== 'paused') return;
    state = on ? 'paused' : 'playing';
    if (on) { sfx.setDraw(null); sfx.setFuse(false); held.length = 0; keys.clear(); }
    GR.show('popPause', on);
  }
  function setMuted(m) { sfx.setMuted(m); $('btnMute').textContent = m ? '🔇' : '🔊'; }
  function safeClear() { if (ready && state === 'playing') finale('clear'); }
  function toMenu() {
    state = 'menu';
    sfx.setDraw(null); sfx.setFuse(false);
    $('menuBest').textContent = best;
    ['popPause', 'popOver'].forEach(id => GR.show(id, false));
    GR.show('popMenu', true);
  }
  const press = d => { const i = held.indexOf(d); if (i >= 0) held.splice(i, 1); held.push(d); };
  const release = d => { const i = held.indexOf(d); if (i >= 0) held.splice(i, 1); };
  const MOVE = { ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right' };
  const CUT = { Space: 'fast', KeyZ: 'fast', ShiftLeft: 'slow', ShiftRight: 'slow', KeyX: 'slow' };
  addEventListener('keydown', e => {
    const k = e.code;
    if (k.startsWith('Arrow') || k === 'Space') e.preventDefault(); // 페이지 스크롤 방지
    if (e.repeat) return;
    sfx.unlock();
    if (MOVE[k]) press(MOVE[k]);
    else if (CUT[k]) { if (state === 'menu' && k === 'Space') startGame(); else keys.add(CUT[k]); }
    else if (k === 'KeyM') setMuted(!sfx.muted);
    else if (k === 'KeyP' || k === 'Escape') setPaused(state !== 'paused');
    else if (k === 'KeyE') safeClear();
    else if (k === 'Enter' && state === 'menu') startGame();
  });
  addEventListener('keyup', e => { if (MOVE[e.code]) release(MOVE[e.code]); else if (CUT[e.code]) keys.delete(CUT[e.code]); });
  addEventListener('blur', () => { held.length = 0; keys.clear(); });
  document.querySelectorAll('[data-key]').forEach(el => {
    const k = el.dataset.key;
    GR.hold(el, () => { sfx.unlock(); if (DIRS[k]) press(k); else keys.add(k); }, () => { if (DIRS[k]) release(k); else keys.delete(k); });
  });

  for (const [id, key] of [['optAuto', 'auto'], ['optExtend', 'extend']]) {
    $(id).checked = opts[key];
    $(id).onchange = () => { opts[key] = $(id).checked; GR.store.set('land.' + key, opts[key]); };
  }
  document.querySelectorAll('.upload').forEach(el => { el.onchange = () => { if (el.files.length) loadFiles(el.files); el.value = ''; }; });
  document.querySelectorAll('[data-restore]').forEach(el => { el.onclick = () => { images = []; applyArt(); }; });
  $('btnStart').onclick = startGame;
  $('btnPause').onclick = () => setPaused(true);
  $('btnResume').onclick = () => setPaused(false);
  $('btnMute').onclick = () => setMuted(!sfx.muted);
  $('btnClear').onclick = safeClear;
  document.querySelectorAll('[data-restart]').forEach(el => { el.onclick = startGame; });
  document.querySelectorAll('[data-menu]').forEach(el => { el.onclick = toMenu; });

  newStage();
  setMuted(sfx.muted);
  toMenu();
  requestAnimationFrame(frame);
})();
