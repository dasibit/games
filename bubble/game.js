// 방울 대작전: 방울로 적을 가두고 터뜨리는 플랫폼 게임
(() => {
  const W = 640, H = 480, TS = 32, COLS = 20, ROWS = 15, HOLE = [9, 10];
  const GRAV = 1500, JUMP = 575, FALL_MAX = 480, RUN = 150, SHOE = 1.35, COYOTE = 0.08, JUMP_BUF = 0.1, INV_TIME = 2.5;
  const SHOT_CD = 0.22, SHOT_CD_FAST = 0.11, RANGE = 135, RANGE_FAR = 220, SHOT_SPEED = 420, FAR_SPEED = 1.4;
  const BUB_R = 14, BUB_LIFE = 7, BUB_MAX = 24, TRAP_TIME = 6.5, TRAP_WARN = 2, ANGRY = 1.45, LOOP_SPEED = 1.25;
  const CHAIN_R = 46, CHAIN_GAP = 0.045, KILL_BONUS = [1000, 2000, 4000, 8000, 16000];
  const SPECIAL_EVERY = 9, SPECIAL_MAX = 2, SPECIAL_LIFE = 14, BOLT_SPEED = 560, STREAM_TIME = 3.8, STREAM_TAIL = 12, FLAME_TIME = 4, FLAME_W = TS * 5;
  const POWER_AT = 6, POWER_SHOTS = 12, GRACE = 5, GRACE_DONE = 1, HURRY = 45, HURRY_BOSS = 90, GHOST_AFTER = 15;
  const BOSS_HP = 12, BOSS_HALF = 48, BOSS_INV = 0.35, BOSS_P2 = 5, VENT_EVERY = 2.2, VENTS = [144, 496], BOSS_BOOM = 1.5;
  const MAX_PARTICLES = 140, DT_MAX = 0.05, INTRO = 1.6;
  const FONT = 'ui-monospace, Menlo, Consolas, monospace';
  const EDGE = '#########..#########', OPEN = '#..................#';   // # 단단한 벽, = 아래에서 통과하는 발판
  const LEVELS = [
    { hue: 265, rows: { 5: '#..=====....=====..#', 8: '#......======......#', 11: '#.======....======.#' }, foes: [['walk', 5, 5], ['walk', 14, 5], ['walk', 10, 8]] },
    { hue: 175, rows: { 2: '#......======......#', 5: '#.====........====.#', 8: '#....===....===....#', 11: '#.===....##....===.#' }, foes: [['walk', 9, 2], ['shoot', 3, 5], ['shoot', 16, 5], ['walk', 13, 8]] },
    { hue: 25, rows: { 2: '#.=====......=====.#', 5: '#......======......#', 8: '#.=====......=====.#', 11: '#......======......#' }, foes: [['walk', 4, 2], ['walk', 15, 2], ['shoot', 10, 5], ['fly', 5, 6.5], ['fly', 15, 9.5]] },
    { hue: 320, rows: { 2: '#..==..........==..#', 5: '#.====..====..====.#', 8: '#....#..====..#....#', 11: '#.=======..=======.#' }, foes: [['walk', 3, 5], ['walk', 16, 5], ['shoot', 9, 5], ['shoot', 10, 8], ['fly', 6, 3.5], ['fly', 13, 10]] },
    { hue: 215, boss: true, rows: { 5: '#.===....==....===.#', 8: '#.===....==....===.#', 11: '#.===....==....===.#' }, foes: [] },
  ];
  const FOE_SPEED = { walk: 70, shoot: 48, fly: 88 };
  const FRUITS = [500, 1000, 2000, 4000];                          // 체리 → 바나나 → 수박 → 다이아
  const POWERS = { shoe: 'SPEED UP!', rapid: 'RAPID FIRE!', far: 'LONG SHOT!' };

  const $ = id => document.getElementById(id);
  const rand = (a, b) => a + Math.random() * (b - a);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const g = GR.fitCanvas($('field'), W, H, () => draw());
  const levelCv = document.createElement('canvas');
  levelCv.width = W; levelCv.height = H;

  // ── 소리 ──
  const TUNES = {                                                  // 미디 음높이, 0은 쉼표
    normal: { step: 0.15,
      lead: [72, 0, 76, 79, 84, 0, 79, 76, 74, 0, 77, 81, 86, 0, 81, 77, 76, 0, 79, 84, 88, 0, 84, 79, 77, 81, 79, 77, 76, 74, 72, 0],
      bass: [48, 0, 0, 55, 0, 0, 52, 0, 50, 0, 0, 57, 0, 0, 53, 0, 48, 0, 0, 55, 0, 0, 52, 0, 53, 0, 55, 0, 48, 0, 43, 0] },
    boss: { step: 0.13,
      lead: [69, 0, 69, 72, 71, 0, 69, 0, 76, 0, 75, 76, 72, 0, 69, 0, 65, 0, 65, 69, 68, 0, 65, 0, 64, 0, 68, 71, 76, 0, 74, 72],
      bass: [45, 45, 0, 45, 45, 0, 45, 0, 45, 45, 0, 45, 45, 0, 45, 0, 41, 41, 0, 41, 41, 0, 41, 0, 40, 40, 0, 40, 40, 0, 44, 0] },
  };
  class Sfx {
    constructor() { this.ctx = null; this.muted = GR.store.get('bubble.mute', false); this.theme = null; this.rate = 1; this.step = 0; this.next = 0; this.water = null; }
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
    setMuted(m) { this.muted = m; GR.store.set('bubble.mute', m); if (this.out) this.out.gain.value = m ? 0 : 0.5; }
    tone(f0, f1, dur, type, vol, delay = 0, at = 0) {
      if (!this.ctx) return;
      const t = (at || this.ctx.currentTime) + delay, o = this.ctx.createOscillator(), v = this.ctx.createGain();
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
    music(theme, rate = 1) {                                       // 반복 배경음: 게임이 움직이는 동안에만 0.12초 앞까지 예약하므로 멈추면 곧 끊긴다
      if (theme !== this.theme) { this.theme = theme; this.step = 0; this.next = 0; }
      this.rate = rate;
      if (!this.ctx || !theme) return;
      const now = this.ctx.currentTime, T = TUNES[theme], hz = m => 440 * Math.pow(2, (m - 69) / 12);
      if (this.next < now) this.next = now + 0.03;
      while (this.next < now + 0.12) {
        const i = this.step++ % T.lead.length;
        if (T.lead[i]) this.tone(hz(T.lead[i]), hz(T.lead[i]), T.step * 0.9 / rate, 'square', 0.045, 0, this.next);
        if (T.bass[i]) this.tone(hz(T.bass[i]), hz(T.bass[i]), T.step * 1.6 / rate, 'triangle', 0.1, 0, this.next);
        this.next += T.step / rate;                                // HURRY UP이면 1.25배 빠르게
      }
    }
    setWater(on) {                                                 // 물줄기가 흐르는 동안만 나는 소리
      if (on === !!this.water) return;
      if (this.water) { if (this.water !== true) this.water.stop(); this.water = null; return; }
      this.water = true;
      if (!this.ctx) return;
      const s = this.ctx.createBufferSource(), f = this.ctx.createBiquadFilter(), v = this.ctx.createGain();
      s.buffer = this.noiseBuf(); s.loop = true; f.type = 'bandpass'; f.frequency.value = 900; v.gain.value = 0.12;
      s.connect(f).connect(v).connect(this.out);
      s.start();
      this.water = s;
    }
    shoot() { this.tone(520, 900, 0.08, 'sine', 0.12); }
    jump() { this.tone(300, 620, 0.12, 'square', 0.06); }
    bounce() { this.tone(220, 760, 0.14, 'sine', 0.14); }
    pop(n) { const f = 600 * Math.pow(2, Math.min(n, 12) / 6); this.tone(f, f * 1.5, 0.06, 'triangle', 0.14); this.noise(0.04, 0.08, 3000); }   // 연쇄일수록 높은 소리
    trap() { this.tone(760, 380, 0.12, 'sine', 0.12); }
    escape() { this.tone(200, 520, 0.2, 'sawtooth', 0.08); }
    spit() { this.tone(400, 150, 0.12, 'square', 0.07); }
    bolt() { this.tone(1500, 200, 0.3, 'sawtooth', 0.12); this.noise(0.25, 0.1, 6000); }
    fire() { this.noise(0.5, 0.14, 1200); this.tone(180, 90, 0.4, 'sawtooth', 0.06); }
    splash() { this.noise(0.25, 0.12, 1800); }
    appear() { this.tone(1000, 1500, 0.1, 'sine', 0.08); }
    power() { [523, 659, 784, 1047].forEach((f, i) => this.tone(f, f, 0.1, 'square', 0.09, i * 0.08)); }
    fruit() { this.tone(880, 1320, 0.08, 'square', 0.07); }
    bossHit() { this.tone(160, 60, 0.25, 'square', 0.18); this.noise(0.2, 0.14, 800); }
    bossBoom() { for (let i = 0; i < 10; i++) { this.tone(140, 40, 0.2, 'square', 0.16, i * 0.15); this.noise(0.2, 0.16, 500, i * 0.15); } }
    hurry() { for (let i = 0; i < 4; i++) this.tone(900, 900, 0.1, 'square', 0.1, i * 0.2); }
    die() { this.tone(500, 100, 0.5, 'triangle', 0.16); }
    clear() { [523, 659, 784, 1047, 784, 1047, 1319].forEach((f, i) => this.tone(f, f, 0.14, 'square', 0.1, i * 0.12)); }
    over() { [523, 440, 349, 262, 196].forEach((f, i) => this.tone(f, f * 0.94, 0.22, 'triangle', 0.16, i * 0.2)); }
  }
  const sfx = new Sfx();

  // ── 상태 ──
  let state = 'menu', lastTs = 0, clock = 0;
  let score = 0, best = GR.store.get('bubble.best', 0), lives = 3, stage = 1, loop = 1;
  let tiles = [], p = null, power = {}, bubbles = [], foes = [], shots = [], fruits = [], bolts = [], streams = [], embers = [], flames = [], particles = [], popups = [];
  let boss = null, ghost = null, item = null, banner = null;
  let stageTime = 0, hurry = false, specialT = 0, ventT = 0, ventSide = 0, shotCount = 0, powerDone = false, graceT = 0, introT = 0, shake = 0;
  const input = { left: false, right: false, jump: false };

  const tile = (c, r) => (c < 0 || c >= COLS ? '#' : r < 0 || r >= ROWS ? (HOLE.includes(c) ? '.' : '#') : tiles[r][c]);
  const solidAt = (x, y) => tile(Math.floor(x / TS), Math.floor(y / TS)) === '#';
  const floorAt = (x, y) => { const t = tile(Math.floor(x / TS), Math.floor(y / TS)); return t === '#' || t === '='; };

  // 몸통 이동: 벽 충돌, 발판 착지, 위아래 구멍 순환. x는 가운데, y는 발끝
  function moveBody(e, dt, hw, h) {
    e.hitWall = false;
    if (e.vx) {
      e.x += e.vx * dt;
      const side = e.x + Math.sign(e.vx) * hw;
      for (const y of [e.y - 1, e.y - h / 2, e.y - h + 1]) {
        if (!solidAt(side, y)) continue;
        e.x = e.vx > 0 ? Math.floor(side / TS) * TS - hw - 0.01 : (Math.floor(side / TS) + 1) * TS + hw + 0.01;
        e.hitWall = true;
        break;
      }
    }
    const prev = e.y;
    e.vy = Math.min(FALL_MAX, e.vy + GRAV * dt);
    e.y += e.vy * dt;
    e.ground = false;
    if (e.vy > 0) {
      const top = Math.floor(e.y / TS) * TS;
      // 떨어지는 중이고, 이전 프레임 발끝이 발판 윗면보다 위였고, 지금 발끝이 윗면에 닿았을 때만 착지
      if (prev <= top + 0.01 && [e.x - hw + 1, e.x, e.x + hw - 1].some(x => floorAt(x, e.y))) { e.y = top; e.vy = 0; e.ground = true; }
    } else if ([e.x - hw + 1, e.x + hw - 1].some(x => solidAt(x, e.y - h))) {
      e.y = (Math.floor((e.y - h) / TS) + 1) * TS + h;
      e.vy = 0;
    }
    if (e.y - h > H) e.y -= H + h;                                 // 바닥 구멍으로 떨어지면 천장 구멍에서 나온다
    else if (e.y < 0) e.y += H + h;
  }

  // ── 스테이지 ──
  function paintLevel() {
    const c = levelCv.getContext('2d'), L = LEVELS[stage - 1], hue = L.hue, bg = c.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, `hsl(${hue}, 45%, 9%)`); bg.addColorStop(1, `hsl(${(hue + 40) % 360}, 50%, 16%)`);
    c.fillStyle = bg; c.fillRect(0, 0, W, H);
    c.fillStyle = `hsla(${hue}, 60%, 60%, .07)`;
    for (let i = 0; i < 40; i++) { c.beginPath(); c.arc((i * 97) % W, (i * 61) % H, 6 + (i * 13) % 22, 0, 7); c.fill(); }
    for (let r = 0; r < ROWS; r++) for (let col = 0; col < COLS; col++) {
      const t = tiles[r][col], x = col * TS, y = r * TS;
      if (t === '#') {
        c.fillStyle = `hsl(${hue}, 55%, 42%)`; c.fillRect(x, y, TS, TS);
        c.fillStyle = `hsl(${hue}, 60%, 58%)`; c.fillRect(x + 2, y + 2, TS - 4, 5);
        c.fillStyle = `hsl(${hue}, 55%, 30%)`; c.fillRect(x + 2, y + TS - 6, TS - 4, 4); c.fillRect(x + TS / 2 - 1, y + 9, 2, TS - 17);
      } else if (t === '=') {
        c.fillStyle = `hsl(${(hue + 150) % 360}, 70%, 62%)`; c.fillRect(x, y, TS, 7);
        c.fillStyle = `hsl(${(hue + 150) % 360}, 60%, 40%)`; c.fillRect(x, y + 7, TS, 5); c.fillRect(x + 6, y + 12, 4, 4); c.fillRect(x + 22, y + 12, 4, 4);
      }
    }
    if (L.boss) for (const vx of VENTS) {                           // 번개 방울이 올라오는 환풍구
      c.fillStyle = '#10142a'; c.fillRect(vx - 22, H - TS, 44, 10);
      c.fillStyle = '#ffe14d'; for (let i = 0; i < 4; i++) c.fillRect(vx - 18 + i * 10, H - TS + 2, 6, 6);
    }
  }
  function makeFoe(type, x, y) {
    return { type, x, y, vx: 0, vy: 0, dir: x < W / 2 ? 1 : -1, dx: x < W / 2 ? 0.707 : -0.707, dy: 0.707, ground: false, angry: false, jumpT: rand(1.4, 2.8), cd: rand(1, 2), t: rand(0, 3) };
  }
  function beginStage() {
    const L = LEVELS[stage - 1];
    tiles = Array.from({ length: ROWS }, (_, r) => (r === 0 || r === ROWS - 1 ? EDGE : L.rows[r] || OPEN));
    paintLevel();
    p = { x: 64, y: H - TS, vx: 0, vy: 0, dir: 1, ground: true, coyote: 0, buf: 0, cd: 0, shotBuf: 0, pose: 0, inv: 0, dead: 0, walk: 0, prevY: H - TS };
    bubbles = []; shots = []; fruits = []; bolts = []; streams = []; embers = []; flames = []; particles = []; popups = [];
    foes = L.foes.map(([type, c, r]) => makeFoe(type, c * TS + TS / 2, r * TS));
    boss = L.boss ? { x: W / 2, y: 140, dx: 0.707, dy: 0.707, hp: BOSS_HP, inv: 0, shotT: 2.2, state: 'active', t: 0, booms: 0 } : null;
    ghost = null; item = null; banner = null;
    stageTime = 0; hurry = false; specialT = SPECIAL_EVERY; ventT = 0.5; shotCount = 0; powerDone = !!L.boss; shake = 0;
    state = 'transition'; introT = INTRO;
    sfx.setWater(false);
  }
  function startGame() {
    sfx.unlock();
    score = 0; lives = 3; stage = 1; loop = 1; power = {};
    ['popMenu', 'popPause', 'popOver', 'popClear'].forEach(id => GR.show(id, false));
    beginStage();
  }
  function nextLoop() {                                            // 올 클리어 뒤: 적이 더 빠른 2회차
    loop++; stage = 1;
    GR.show('popClear', false);
    beginStage();
  }
  function saveBest() { const fresh = score > best; if (fresh) { best = score; GR.store.set('bubble.best', best); } return fresh; }
  function gameOver() {
    state = 'over';
    sfx.music(null); sfx.setWater(false);
    saveBest();
    $('overScore').textContent = score; $('overBest').textContent = best;
    GR.show('popOver', true);
    sfx.over();
  }
  function allClear() {
    state = 'allclear';
    sfx.music(null); sfx.setWater(false);
    $('clearNew').hidden = !saveBest();
    $('clearScore').textContent = score; $('clearBest').textContent = best;
    GR.show('popClear', true);
    sfx.clear();
  }
  function startGrace() {                                          // 마지막 적을 잡은 뒤: 과일을 주울 시간
    state = 'grace'; graceT = GRACE;
    shots = []; ghost = null; hurry = false; banner = null;
  }

  // ── 플레이어 ──
  function shoot() {
    p.cd = power.rapid ? SHOT_CD_FAST : SHOT_CD; p.shotBuf = 0; p.pose = 0.18;
    shotCount++;
    const plain = bubbles.filter(b => !b.special && b.state !== 'TRAPPED' && !b.dead);
    if (plain.length >= BUB_MAX) { plain[0].dead = true; puff(plain[0].x, plain[0].y, '#bfe9ff', 4); }   // 방울은 최대 24개
    bubbles.push({ x: clamp(p.x + p.dir * 14, TS + BUB_R, W - TS - BUB_R), y: p.y - 14, r: BUB_R, state: 'SHOOTING', kind: 'plain', dir: p.dir, dist: 0,
      range: power.far ? RANGE_FAR : RANGE, speed: SHOT_SPEED * (power.far ? FAR_SPEED : 1), t: 0, life: BUB_LIFE, seed: rand(0, 6), ty: 50 + rand(0, 14), off: rand(-70, 70) });
    sfx.shoot();
  }
  function updatePlayer(dt) {
    if (p.dead > 0) {
      p.vy += GRAV * 0.6 * dt; p.y += p.vy * dt;
      if ((p.dead -= dt) <= 0) { if (lives > 0) respawn(); else gameOver(); }
      return;
    }
    p.inv = Math.max(0, p.inv - dt); p.cd -= dt; p.pose -= dt; p.buf -= dt; p.shotBuf -= dt;
    const ax = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    p.vx = ax * RUN * (power.shoe ? SHOE : 1);
    if (ax) { p.dir = ax; p.walk += dt * 14; }
    p.coyote = p.ground ? COYOTE : p.coyote - dt;                  // 발판을 벗어난 직후 0.08초까지 점프 허용
    if (p.buf > 0 && p.coyote > 0) { p.vy = -JUMP; p.buf = 0; p.coyote = 0; sfx.jump(); }   // 착지 0.10초 전에 누른 점프도 인정
    p.prevY = p.y;
    moveBody(p, dt, 10, 26);
    if (p.shotBuf > 0 && p.cd <= 0) shoot();
  }
  function hurt() {
    if (p.inv > 0 || p.dead > 0 || state !== 'playing') return;
    lives--;
    power = {};                                                    // 파워업 초기화
    p.dead = 1.1; p.vy = -360;
    puff(p.x, p.y - 13, '#35c9b5', 16);
    sfx.die();
    GR.buzz(true);
  }
  function respawn() {
    Object.assign(p, { x: 64, y: H - TS, vx: 0, vy: 0, dir: 1, ground: true, inv: INV_TIME, dead: 0, buf: 0, shotBuf: 0, prevY: H - TS });
    stageTime = 0; hurry = false; ghost = null; banner = null;     // 시간 재촉도 처음부터
    if (LEVELS[stage - 1].boss) powerDone = false;                 // 보스전: 부활할 때마다 파워업 1개
  }
  function spawnPower() {
    powerDone = true;
    const missing = Object.keys(POWERS).filter(k => !power[k]), spots = [];
    for (let r = 2; r < ROWS - 1; r++) for (let c = 1; c < COLS - 1; c++) if (tiles[r][c] === '=' && tiles[r - 1][c] === '.' && Math.abs(c * TS + 16 - p.x) > 90) spots.push([c, r]);
    if (!missing.length || !spots.length) return;
    const [c, r] = spots[Math.random() * spots.length | 0];
    item = { x: c * TS + TS / 2, y: r * TS, type: missing[Math.random() * missing.length | 0] };
    sfx.appear();
  }

  // ── 방울 ──
  function spawnSpecial(kind, x, y, tx, ty) {
    bubbles.push({ x, y, r: BUB_R + 2, state: 'FLOATING', kind, special: true, t: 0, life: SPECIAL_LIFE, seed: rand(0, 6), tx, ty });
    sfx.appear();
  }
  function drift(b, dt) {                                          // 떠오르기: 보통 방울은 천장 가운데로 모이고, 특수 방울은 정해진 자리로 간다
    const dy = b.ty - b.y, inside = b.y > 48 && b.y < H - 48;
    if (Math.abs(dy) > 1) b.y += Math.sign(dy) * Math.min(Math.abs(dy), (b.special ? 38 : 80) * dt);   // 보통 방울은 수명 7초 안에 천장까지 닿는다
    if (b.special ? inside : Math.abs(dy) < 30) {
      const dx = (b.special ? b.tx : W / 2 + b.off) - b.x;
      if (Math.abs(dx) > 1) b.x += Math.sign(dx) * Math.min(Math.abs(dx), (b.special ? 22 : 40) * dt);
    }
    if (inside) b.x = clamp(b.x + Math.sin(b.t * 2.2 + b.seed) * 8 * dt, TS + b.r, W - TS - b.r);
  }
  function pop(b, chain) { if (b.popAt == null) { b.popAt = clock; b.chain = chain; } }
  function burst(b) {                                              // 방울 하나가 터진다: 46px 안의 이웃은 0.045초 뒤에 이어서 터진다
    b.dead = true;
    for (const o of bubbles) if (!o.dead && o.popAt == null && o.state !== 'SHOOTING' && Math.hypot(o.x - b.x, o.y - b.y) <= CHAIN_R) { o.popAt = b.popAt + CHAIN_GAP; o.chain = b.chain; }
    score += 10;
    puff(b.x, b.y, '#bfe9ff', 5);
    sfx.pop(b.chain.pops = (b.chain.pops || 0) + 1);
    if (b.state === 'TRAPPED') kill(b.foe, b.chain, b.x, b.y + 12);
    else if (b.kind === 'bolt') { bolts.push({ x: b.x, y: b.y, dir: p.x <= b.x ? 1 : -1, chain: { kills: 0 } }); sfx.bolt(); }   // 번개는 플레이어 반대쪽으로
    else if (b.kind === 'water') { streams.push({ x: b.x, y: b.y, dir: p.dir, mode: 'fall', t: 0, tail: [], tick: 0 }); sfx.splash(); }   // 물은 플레이어가 보는 쪽으로
    else if (b.kind === 'fire') embers.push({ x: b.x, y: b.y });
  }
  function kill(e, chain, x = e.x, y = e.y, gem = 0) {             // 적 처치: 포물선을 그리며 날아가 과일이 된다
    foes = foes.filter(q => q !== e);
    const n = chain.kills++, kind = gem ? 3 : Math.min(3, n);
    if (chain.bonus) {                                             // 방울 연쇄로 잡으면 1000 → 2000 → 4000 → 8000 → 16000
      const bonus = KILL_BONUS[Math.min(4, n)];
      score += bonus;
      say(x, y - 30, n >= 4 ? `MEGA POP! +${bonus}` : `+${bonus}`, n >= 4 ? '#ff7ad9' : '#fff', n >= 4 ? 18 : 13);
    }
    fruits.push({ x, y, vx: rand(-120, 120), vy: -340, kind, value: gem || FRUITS[kind], foe: e.type, t: 0, ground: false, rest: false });
  }
  function updateBubbles(dt) {
    for (const b of bubbles) {
      b.t += dt;
      if (b.state === 'SHOOTING') {
        const step = b.speed * dt;
        b.x += b.dir * step; b.dist += step;
        if (boss && boss.state === 'active' && Math.abs(b.x - boss.x) < BOSS_HALF + b.r && Math.abs(b.y - boss.y) < BOSS_HALF + b.r) {   // 보스에게는 튕겨 터진다
          b.dead = true; puff(b.x, b.y, '#bfe9ff', 5); sfx.pop(0);
          continue;
        }
        const e = foes.find(q => Math.abs(q.x - b.x) < 22 && Math.abs(q.y - 12 - b.y) < 22);
        if (e) { foes = foes.filter(q => q !== e); b.state = 'TRAPPED'; b.foe = e; b.t = 0; sfx.trap(); continue; }   // 적을 가둔다
        const wall = solidAt(b.x + b.dir * b.r, b.y);
        if (wall) b.x = clamp(b.x - b.dir * step, TS + b.r, W - TS - b.r);
        if (wall || b.dist >= b.range) { b.state = 'FLOATING'; b.t = 0; }
      } else {
        drift(b, dt);
        if (b.state === 'TRAPPED') {
          if (b.t >= TRAP_TIME && b.popAt == null) {               // 6.5초가 지나면 화난 채로 탈출
            const e = b.foe;
            Object.assign(e, { x: b.x, y: b.y + 12, vy: 0, angry: true });
            foes.push(e);
            b.dead = true; puff(b.x, b.y, '#ff6b6b', 8); sfx.escape();
          }
        } else if (b.t >= b.life && b.popAt == null) { b.dead = true; puff(b.x, b.y, '#bfe9ff', 4); }
      }
    }
    for (let again = true; again;) {                               // 예약된 연쇄 폭발
      again = false;
      for (const b of bubbles) if (!b.dead && b.popAt != null && clock >= b.popAt) { burst(b); again = true; }
    }
    bubbles = bubbles.filter(b => !b.dead);
    for (let i = 0; i < bubbles.length; i++) for (let j = i + 1; j < bubbles.length; j++) {   // 겹친 방울은 살짝 밀어낸다
      const a = bubbles[i], b = bubbles[j];
      if (a.state === 'SHOOTING' || b.state === 'SHOOTING') continue;
      const dx = b.x - a.x || 0.01, dy = b.y - a.y, d = Math.hypot(dx, dy), min = (a.r + b.r) * 0.85;
      if (d < min) { const k = (min - d) / d * 0.25; a.x -= dx * k; b.x += dx * k; a.y -= dy * k; b.y += dy * k; }
    }
  }
  function touchBubbles() {
    if (p.dead > 0) return;
    const hit = (cx, cy, r) => (cx - clamp(cx, p.x - 10, p.x + 10)) ** 2 + (cy - clamp(cy, p.y - 26, p.y)) ** 2 < r * r;
    for (const b of bubbles) {
      if (b.state === 'SHOOTING' || b.popAt != null || !hit(b.x, b.y, b.r)) continue;
      const above = p.vy > 0 && p.prevY <= b.y - b.r * 0.3;          // 떨어지면서 방울 윗부분을 밟았는가
      if (b.state !== 'TRAPPED' && above && input.jump) {          // 점프를 누른 채 밟으면 터뜨리지 않고 튀어 오른다
        p.vy = -JUMP * 0.92; p.y = b.y - b.r; b.y += 5;
        sfx.bounce();
      } else pop(b, { kills: 0, bonus: true });
    }
    if (boss && boss.state === 'giant' && hit(boss.x, boss.y, 62)) { boss.state = 'exploding'; boss.t = 0; sfx.bossBoom(); }
  }

  // ── 적 ──
  function updateFoes(dt) {
    for (const e of foes) {
      const sp = FOE_SPEED[e.type] * (e.angry ? ANGRY : 1) * (loop > 1 ? LOOP_SPEED : 1);
      e.t += dt;
      if (e.type === 'fly') {                                      // 대각선으로 날며 벽·바닥·천장에서 튕긴다 (발판은 통과)
        const nx = e.x + e.dx * sp * dt, ny = e.y + e.dy * sp * dt;
        if (nx < TS + 12 || nx > W - TS - 12 || solidAt(nx + Math.sign(e.dx) * 12, e.y - 12)) e.dx = -e.dx; else e.x = nx;
        if (ny < TS + 26 || ny > H - TS - 2 || solidAt(e.x, ny - 12 + Math.sign(e.dy) * 12)) e.dy = -e.dy; else e.y = ny;
        e.dir = Math.sign(e.dx);
      } else {
        if (e.ground) {
          const edge = !floorAt(e.x + e.dir * 13, e.y + 1);
          if (edge && !(e.type === 'walk' && p.y > e.y + 40)) e.dir = -e.dir;   // 발판 끝에서 돌아선다 (걷는 적은 플레이어가 아래에 있으면 뛰어내린다)
          if (e.type === 'walk' && (e.jumpT -= dt) <= 0) { e.jumpT = rand(1.4, 2.8); if (p.y < e.y - 40) e.vy = -JUMP; }   // 플레이어가 위에 있으면 점프
          if (e.type === 'shoot' && (e.cd -= dt) <= 0 && Math.abs(p.y - e.y) < 20) {   // 같은 높이면 가로로 불씨를 쏜다
            e.dir = Math.sign(p.x - e.x) || 1; e.cd = 1.8;
            shots.push({ x: e.x + e.dir * 14, y: e.y - 13, vx: e.dir * 200 * (loop > 1 ? LOOP_SPEED : 1), vy: 0, r: 6 });
            sfx.spit();
          }
        }
        e.vx = e.dir * sp;
        moveBody(e, dt, 11, 24);
        if (e.hitWall) e.dir = -e.dir;
      }
      if (Math.abs(e.x - p.x) < 19 && Math.abs(e.y - p.y) < 22) hurt();
    }
    if (ghost) {                                                   // 시간 초과 추격자: 벽을 통과하고 무적
      const a = Math.atan2(p.y - 13 - ghost.y, p.x - ghost.x), sp = 78 * (loop > 1 ? LOOP_SPEED : 1);
      ghost.x += Math.cos(a) * sp * dt; ghost.y += Math.sin(a) * sp * dt;
      if (Math.hypot(p.x - ghost.x, p.y - 13 - ghost.y) < 22) hurt();
    }
  }
  function hitBoss() {                                             // 번개 한 발에 정확히 1 대미지, 0.35초 무적
    boss.hp--; boss.inv = BOSS_INV; shake = 0.2;
    sfx.bossHit();
    if (boss.hp > 0) return;
    shots = [];
    boss.state = 'giant';
    banner = { text: 'POP THE BOSS!', t: 3 };
  }
  function updateBoss(dt) {
    const b = boss, fire = (a, sp = 150) => shots.push({ x: b.x, y: b.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, r: 7 });
    b.inv = Math.max(0, b.inv - dt);
    if (b.state === 'active') {
      const p2 = b.hp <= BOSS_P2, sp = 95 * (p2 ? 1.35 : 1) * (loop > 1 ? LOOP_SPEED : 1), aim = Math.atan2(p.y - 13 - b.y, p.x - b.x);
      b.x += b.dx * sp * dt; b.y += b.dy * sp * dt;                // 대각선 바운스
      if (b.x < TS + BOSS_HALF || b.x > W - TS - BOSS_HALF) { b.dx = -b.dx; b.x = clamp(b.x, TS + BOSS_HALF, W - TS - BOSS_HALF); }
      if (b.y < TS + BOSS_HALF || b.y > H - TS - BOSS_HALF) { b.dy = -b.dy; b.y = clamp(b.y, TS + BOSS_HALF, H - TS - BOSS_HALF); }
      if ((b.shotT -= dt) <= 0) {
        if (p2) { for (let i = 0; i < 4; i++) fire(Math.PI / 4 + i * Math.PI / 2); fire(aim, 190); b.shotT = 1.6; }   // 2페이즈: 4방향 + 조준탄
        else { for (const d of [-0.35, 0, 0.35]) fire(aim + d); b.shotT = 2.2; }                                       // 1페이즈: 3방향
        sfx.spit();
      }
      if (Math.abs(p.x - b.x) < BOSS_HALF + 6 && Math.abs(p.y - 13 - b.y) < BOSS_HALF + 9) hurt();
    } else if (b.state === 'giant') {                              // 거대 황금 방울에 갇혀 가운데로 떠오른다
      b.x += clamp(W / 2 - b.x, -40 * dt, 40 * dt); b.y += clamp(200 - b.y, -40 * dt, 40 * dt);
    } else {
      b.t += dt;
      while (b.booms < b.t / 0.15) { b.booms++; puff(b.x + rand(-50, 50), b.y + rand(-50, 50), ['#fff', '#ffd23c', '#ff5a3c'][b.booms % 3], 14); shake = 0.2; }
      if (b.t < BOSS_BOOM) return;
      fruits.push({ x: b.x, y: b.y, vx: 0, vy: -300, kind: 4, value: 10000, t: 0, ground: false, rest: false });           // 왕관 다이아
      for (let i = 0; i < 6; i++) fruits.push({ x: b.x, y: b.y, vx: (i - 2.5) * 55, vy: rand(-420, -280), kind: i % 4, value: FRUITS[i % 4], t: 0, ground: false, rest: false });
      boss = null;
      GR.buzz(true);
      startGrace();
    }
  }

  // ── 탄환·특수 효과·아이템 ──
  function updateThings(dt) {
    for (const s of shots) {
      s.x += s.vx * dt; s.y += s.vy * dt;
      if (s.x < TS || s.x > W - TS || s.y < TS || s.y > H - TS || solidAt(s.x, s.y)) s.dead = true;
      else if (Math.hypot(s.x - p.x, s.y - (p.y - 13)) < s.r + 10) hurt();
    }
    for (const b of bolts) {                                       // 번개: 가로로 날며 일반 적을 모두 관통
      const x0 = b.x;
      b.x += b.dir * BOLT_SPEED * dt;
      const lo = Math.min(x0, b.x) - 12, hi = Math.max(x0, b.x) + 12;
      for (const e of foes.slice()) if (e.x > lo && e.x < hi && Math.abs(e.y - 12 - b.y) < 24) kill(e, b.chain);
      for (const o of bubbles) if (o.state === 'TRAPPED' && o.popAt == null && o.x > lo && o.x < hi && Math.abs(o.y - b.y) < 24) pop(o, b.chain);
      if (boss && boss.state === 'active' && boss.inv <= 0 && hi > boss.x - BOSS_HALF && lo < boss.x + BOSS_HALF && Math.abs(b.y - boss.y) < BOSS_HALF + 8) hitBoss();
      if (b.x < TS || b.x > W - TS) b.dead = true;                 // 옆벽에서 소멸
    }
    for (const s of streams) {                                     // 물줄기: 떨어지고, 발판을 따라 흐르고, 끝에서 다시 떨어진다
      s.t += dt;
      if (s.mode === 'fall') {
        const prev = s.y;
        s.y += 300 * dt;
        const top = Math.floor(s.y / TS) * TS;
        if (prev <= top && floorAt(s.x, s.y)) { s.y = top; s.mode = 'flow'; }
      } else {
        s.x += s.dir * 240 * dt;
        if (solidAt(s.x + s.dir * 8, s.y - 4)) { s.x -= s.dir * 240 * dt; s.dir = -s.dir; }   // 벽에서 방향 전환
        else if (!floorAt(s.x, s.y + 1)) s.mode = 'fall';
      }
      if ((s.tick -= dt) <= 0) { s.tick = 0.022; s.tail.unshift({ x: s.x, y: s.y }); s.tail.length = Math.min(s.tail.length, STREAM_TAIL); }
      for (const e of foes.slice()) if ([s, ...s.tail].some(q => Math.abs(e.x - q.x) < 18 && Math.abs(e.y - 10 - q.y) < 20)) kill(e, { kills: 0 }, e.x, e.y, 6000);   // 휩쓸린 적은 6000점 다이아
      if (s.t >= STREAM_TIME || s.y > H + 20) s.dead = true;       // 바닥 구멍으로 빠지거나 3.8초가 지나면 끝
    }
    for (const m of embers) {                                      // 불씨: 바닥에 닿으면 5칸 너비 불꽃 지대
      const prev = m.y;
      m.y += 280 * dt;
      const top = Math.floor(m.y / TS) * TS;
      if (prev <= top && floorAt(m.x, m.y)) { m.dead = true; flames.push({ x: m.x, y: top, t: FLAME_TIME, chain: { kills: 0 } }); sfx.fire(); }
      else if (m.y > H + 20) m.dead = true;
    }
    for (const f of flames) {
      f.t -= dt;
      for (const e of foes.slice()) if (Math.abs(e.x - f.x) < FLAME_W / 2 && e.y > f.y - 30 && e.y < f.y + 6) kill(e, f.chain);   // 적만 탄다
    }
    for (const f of fruits) {
      f.t += dt;
      if (!f.rest) { moveBody(f, dt, 8, 16); if (f.ground) { f.rest = true; f.vx = 0; } }
      else if (p.dead <= 0 && Math.abs(f.x - p.x) < 20 && Math.abs(f.y - p.y) < 26) {
        f.dead = true; score += f.value;
        say(f.x, f.y - 22, '+' + f.value, '#ffe14d', 13);
        sfx.fruit();
      }
    }
    if (item && p.dead <= 0 && Math.abs(item.x - p.x) < 20 && Math.abs(item.y - p.y) < 28) {
      power[item.type] = true; score += 1000;
      say(item.x, item.y - 26, POWERS[item.type] + ' +1000', '#5ff0c0', 15);
      item = null;
      sfx.power();
    }
    shots = shots.filter(q => !q.dead); bolts = bolts.filter(q => !q.dead); streams = streams.filter(q => !q.dead);
    embers = embers.filter(q => !q.dead); flames = flames.filter(q => q.t > 0); fruits = fruits.filter(q => !q.dead);
    sfx.setWater(streams.length > 0);
  }
  function stageRules(dt) {
    const L = LEVELS[stage - 1], limit = L.boss ? HURRY_BOSS : HURRY;
    stageTime += dt;
    if (!powerDone && (L.boss || stageTime >= POWER_AT || shotCount >= POWER_SHOTS)) spawnPower();   // 6초 뒤 또는 방울 12발 뒤 파워업 1개
    if (!hurry && stageTime >= limit) {                            // 시간 재촉: 음악이 빨라지고 모든 적이 화낸다
      hurry = true; banner = { text: 'HURRY UP!', t: 2 };
      for (const e of foes) e.angry = true;
      sfx.hurry();
    }
    if (hurry && !ghost && stageTime >= limit + GHOST_AFTER) ghost = { x: W / 2, y: 70 };
    if (L.boss) {                                                  // 보스전: 환풍구에서 번개 방울이 2.2초마다 (화면에 3~5개 유지)
      if (!boss || boss.state !== 'active') return;
      const n = bubbles.filter(b => b.kind === 'bolt').length;
      ventT -= dt;
      if (n < 3) ventT = Math.min(ventT, 0.5);
      if (ventT <= 0 && n < 5) { ventT = VENT_EVERY; const vx = VENTS[ventSide ^= 1]; spawnSpecial('bolt', vx, H - TS - 6, vx + rand(-50, 50), rand(70, 330)); }
    } else if ((specialT -= dt) <= 0) {                            // 9초마다 바닥이나 천장 구멍에서 특수 방울 (최대 2개)
      specialT = SPECIAL_EVERY;
      if (bubbles.filter(b => b.special).length < SPECIAL_MAX) spawnSpecial(['bolt', 'water', 'fire'][Math.random() * 3 | 0], W / 2, Math.random() < 0.5 ? -18 : H + 18, rand(80, W - 80), rand(90, 340));
    }
  }
  function puff(x, y, color, n) {
    n = Math.min(n, MAX_PARTICLES - particles.length);            // 파티클은 최대 140개
    for (let i = 0; i < n; i++) { const a = rand(0, 7), v = rand(40, 170); particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: rand(0.25, 0.6), c: color }); }
  }
  function say(x, y, text, color, size) { popups.push({ x: clamp(x, 70, W - 70), y: clamp(y, 44, H - 40), text, color, size, t: 1.2 }); }

  function update(dt) {
    clock += dt;
    shake = Math.max(0, shake - dt);
    for (const q of particles) { q.x += q.vx * dt; q.y += q.vy * dt; q.life -= dt; }
    for (const q of popups) { q.y -= 22 * dt; q.t -= dt; }
    particles = particles.filter(q => q.life > 0); popups = popups.filter(q => q.t > 0);
    if (banner && (banner.t -= dt) <= 0) banner = null;
    if (state === 'transition') { sfx.music(null); if ((introT -= dt) <= 0) state = 'playing'; return; }
    if (state === 'playing') stageRules(dt);
    updatePlayer(dt);
    if (state === 'over') return;
    updateBubbles(dt);
    touchBubbles();
    if (state === 'playing') { updateFoes(dt); if (boss) updateBoss(dt); }
    updateThings(dt);
    if (state === 'playing') {
      if (!LEVELS[stage - 1].boss && !foes.length && !bubbles.some(b => b.state === 'TRAPPED')) startGrace();
    } else if (state === 'grace') {
      if (!fruits.length) graceT = Math.min(graceT, GRACE_DONE);   // 다 주웠으면 1초 뒤 바로 넘어간다
      if ((graceT -= dt) <= 0) { if (LEVELS[stage - 1].boss) allClear(); else { stage++; beginStage(); } }
    }
    sfx.music(state === 'playing' || state === 'grace' ? (LEVELS[stage - 1].boss ? 'boss' : 'normal') : null, hurry ? 1.25 : 1);
  }

  // ── 그리기 ──
  const dot = (x, y, r, c) => { g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
  function drawHero() {                                            // 주인공: 청록색 고양이 방울이
    if (p.dead <= 0 && p.inv > 0 && Math.floor(clock * 14) % 2) return;
    g.save();
    g.translate(p.x, p.y);
    if (p.dead > 0) { g.translate(0, -13); g.rotate(clock * 12); g.translate(0, 13); }
    g.scale(p.dir, 1);
    const step = p.ground && p.vx ? Math.sin(p.walk) * 3 : 0;
    g.fillStyle = '#16314a'; g.fillRect(-8 + step, -4, 7, 4); g.fillRect(2 - step, -4, 7, 4);
    g.fillStyle = '#35c9b5';
    g.beginPath(); g.ellipse(0, -15, 11, 12, 0, 0, 7); g.fill();
    g.beginPath(); g.moveTo(-10, -21); g.lineTo(-8, -31); g.lineTo(-2, -25); g.fill();
    g.beginPath(); g.moveTo(10, -21); g.lineTo(8, -31); g.lineTo(2, -25); g.fill();
    g.fillStyle = '#d9fff6'; g.beginPath(); g.ellipse(2, -10, 6, 6, 0, 0, 7); g.fill();
    dot(4, -18, 4, '#fff'); dot(5.5, -18, 2, '#10142a');
    if (p.pose > 0) { dot(11, -12, 3.5, '#10142a'); g.strokeStyle = '#bfe9ff'; g.lineWidth = 2; g.beginPath(); g.arc(17, -12, 4, 0, 7); g.stroke(); }   // 방울 부는 포즈
    else { g.fillStyle = '#10142a'; g.fillRect(7, -12, 4, 1.5); }
    g.restore();
  }
  function drawFoe(e, x, y, s = 1) {
    g.save();
    g.translate(x, y); g.scale((e.dir || 1) * s, s);
    const body = e.angry ? '#ff5148' : { walk: '#9a6bff', shoot: '#ff9a3c', fly: '#58d46a' }[e.type], step = Math.sin(e.t * 10) * 2;
    if (e.type === 'walk') {                                       // 태엽 상자 로봇
      g.fillStyle = '#2b2f55'; g.fillRect(-8 + step, -4, 6, 4); g.fillRect(2 - step, -4, 6, 4);
      g.fillStyle = body; GR.rr(g, -11, -22, 22, 19, 4); g.fill();
      g.fillStyle = '#2b2f55'; g.fillRect(-1, -27, 2, 5); dot(0, -28, 2.5, '#ffd23c');
      g.fillStyle = '#fff'; g.fillRect(-1, -17, 5, 6); g.fillRect(5, -17, 5, 6);
      g.fillStyle = '#10142a'; g.fillRect(2, -15, 2, 3); g.fillRect(8, -15, 2, 3);
    } else if (e.type === 'shoot') {                               // 불씨를 뱉는 주전자
      g.fillStyle = '#5a3a1a'; g.fillRect(-7 + step, -3, 5, 3); g.fillRect(2 - step, -3, 5, 3);
      g.fillStyle = body; g.beginPath(); g.ellipse(-1, -13, 11, 11, 0, 0, 7); g.fill();
      g.fillRect(7, -15, 8, 5);
      g.fillStyle = '#5a3a1a'; g.fillRect(-5, -26, 8, 3);
      dot(2, -16, 3.5, '#fff'); dot(3, -16, 1.8, '#10142a');
    } else {                                                       // 날개 달린 공
      const flap = Math.sin(e.t * 16) * 6;
      g.fillStyle = '#bff5c8';
      g.beginPath(); g.moveTo(-6, -14); g.lineTo(-17, -20 - flap); g.lineTo(-12, -9); g.fill();
      g.beginPath(); g.moveTo(6, -14); g.lineTo(17, -20 - flap); g.lineTo(12, -9); g.fill();
      dot(0, -12, 10, body);
      dot(3, -14, 3.5, '#fff'); dot(4, -14, 1.8, '#10142a');
      g.fillStyle = '#10142a'; g.fillRect(1, -8, 6, 1.5);
    }
    g.restore();
  }
  function drawFruit(f) {
    const x = f.x, y = f.y - 8;
    if (!f.rest && f.foe && f.t < 0.7) { g.save(); g.translate(x, y); g.rotate(f.t * 14); drawFoe({ type: f.foe, t: 0, dir: 1 }, 0, 12); g.restore(); return; }   // 날아가는 동안은 빙글 도는 적
    if (f.kind === 0) { dot(x - 4, y + 2, 5, '#f0384f'); dot(x + 4, y + 3, 5, '#f0384f'); g.strokeStyle = '#3fbb45'; g.lineWidth = 2; g.beginPath(); g.moveTo(x - 4, y - 3); g.lineTo(x + 1, y - 9); g.lineTo(x + 4, y - 2); g.stroke(); }
    else if (f.kind === 1) { g.strokeStyle = '#ffd23c'; g.lineWidth = 6; g.lineCap = 'round'; g.beginPath(); g.arc(x, y - 4, 9, 0.4, 2.7); g.stroke(); g.lineCap = 'butt'; }
    else if (f.kind === 2) { g.fillStyle = '#3fbb45'; g.beginPath(); g.arc(x, y - 2, 11, 0, Math.PI); g.fill(); g.fillStyle = '#f0384f'; g.beginPath(); g.arc(x, y - 2, 8, 0, Math.PI); g.fill(); g.fillStyle = '#10142a'; g.fillRect(x - 4, y + 1, 2, 2); g.fillRect(x + 2, y + 1, 2, 2); }
    else {
      g.fillStyle = f.kind === 4 ? '#ff7ad9' : '#6fe9ff'; g.beginPath(); g.moveTo(x, y + 8); g.lineTo(x - 10, y - 2); g.lineTo(x - 5, y - 8); g.lineTo(x + 5, y - 8); g.lineTo(x + 10, y - 2); g.fill();
      g.fillStyle = '#fff'; g.fillRect(x - 3, y - 6, 4, 3);
      if (f.kind === 4) { g.fillStyle = '#ffd23c'; g.beginPath(); g.moveTo(x - 9, y - 9); g.lineTo(x - 9, y - 17); g.lineTo(x - 4, y - 12); g.lineTo(x, y - 18); g.lineTo(x + 4, y - 12); g.lineTo(x + 9, y - 17); g.lineTo(x + 9, y - 9); g.fill(); }
    }
  }
  function drawBubble(b) {
    const warn = b.state === 'TRAPPED' && b.t > TRAP_TIME - TRAP_WARN, x = b.x + (warn ? rand(-1.5, 1.5) : 0), y = b.y;   // 탈출 2초 전부터 빨갛게 떨린다
    const col = warn ? '#ff5148' : { plain: '#9fe0ff', bolt: '#ffe14d', water: '#4f9dff', fire: '#ff7a3c' }[b.kind];
    if (b.state === 'TRAPPED') drawFoe(b.foe, x, y + 9, 0.75);
    g.fillStyle = col + '44'; g.beginPath(); g.arc(x, y, b.r, 0, 7); g.fill();
    g.strokeStyle = col; g.lineWidth = 2; g.stroke();
    g.fillStyle = 'rgba(255, 255, 255, .8)'; g.beginPath(); g.ellipse(x - b.r * 0.4, y - b.r * 0.45, 3.5, 2, -0.6, 0, 7); g.fill();
    g.fillStyle = col;
    if (b.kind === 'bolt') { g.beginPath(); g.moveTo(x + 2, y - 9); g.lineTo(x - 5, y + 1); g.lineTo(x, y + 1); g.lineTo(x - 2, y + 9); g.lineTo(x + 5, y - 2); g.lineTo(x, y - 2); g.fill(); }
    else if (b.kind === 'water') { g.beginPath(); g.moveTo(x, y - 8); g.quadraticCurveTo(x + 8, y + 2, x, y + 7); g.quadraticCurveTo(x - 8, y + 2, x, y - 8); g.fill(); }
    else if (b.kind === 'fire') { g.beginPath(); g.moveTo(x, y - 9); g.quadraticCurveTo(x + 9, y, x + 3, y + 7); g.lineTo(x - 3, y + 7); g.quadraticCurveTo(x - 8, y + 1, x - 2, y - 3); g.fill(); }
  }
  function drawBoss() {                                            // 보스: 왕관을 쓴 거대 기계 머리
    const b = boss, giant = b.state !== 'active', s = giant ? 0.8 : 1, p2 = b.hp <= BOSS_P2, flash = b.inv > 0 && b.state === 'active';
    g.save();
    g.translate(b.x + (flash || b.state === 'exploding' ? rand(-3, 3) : 0), b.y); g.scale(s, s);
    g.fillStyle = flash ? '#fff' : p2 ? '#e0483f' : '#5d7fb8'; GR.rr(g, -46, -40, 92, 86, 14); g.fill();
    g.fillStyle = '#ffd23c'; for (let i = -1; i <= 1; i++) { g.beginPath(); g.moveTo(i * 28 - 12, -40); g.lineTo(i * 28, -56); g.lineTo(i * 28 + 12, -40); g.fill(); }
    g.fillStyle = '#10142a'; g.fillRect(-32, -18, 24, 16); g.fillRect(8, -18, 24, 16); g.fillRect(-28, 16, 56, 16);
    const ex = clamp((p.x - b.x) / 40, -4, 4), ey = clamp((p.y - b.y) / 40, -3, 3);
    g.fillStyle = p2 ? '#ffe14d' : '#7dfcff'; g.fillRect(-24 + ex, -13 + ey, 8, 7); g.fillRect(16 + ex, -13 + ey, 8, 7);
    g.fillStyle = '#cfd8ea'; for (let i = 0; i < 5; i++) g.fillRect(-24 + i * 10, 19, 6, 10);
    g.fillStyle = '#2b3a66'; g.fillRect(-52, -8, 6, 22); g.fillRect(46, -8, 6, 22);
    g.restore();
    if (giant) { g.fillStyle = 'rgba(255, 210, 60, .28)'; g.beginPath(); g.arc(b.x, b.y, 62, 0, 7); g.fill(); g.strokeStyle = '#ffd23c'; g.lineWidth = 4; g.stroke(); dot(b.x - 26, b.y - 30, 7, 'rgba(255, 255, 255, .8)'); }
  }
  function drawItem() {
    const x = item.x, y = item.y - 12 + Math.sin(clock * 5) * 2;
    if (item.type === 'shoe') { g.fillStyle = '#f0384f'; GR.rr(g, x - 10, y - 2, 20, 9, 4); g.fill(); g.fillRect(x - 10, y - 9, 9, 9); g.fillStyle = '#fff'; g.fillRect(x - 10, y + 5, 20, 2); }
    else {
      g.fillStyle = item.type === 'rapid' ? '#ffd23c' : '#4f8dff';
      g.beginPath(); g.moveTo(x - 7, y); g.lineTo(x - 14, y - 6); g.lineTo(x - 14, y + 6); g.fill();
      g.beginPath(); g.moveTo(x + 7, y); g.lineTo(x + 14, y - 6); g.lineTo(x + 14, y + 6); g.fill();
      dot(x, y, 8, g.fillStyle); g.fillStyle = '#fff'; g.fillRect(x - 3, y - 4, 3, 3);
    }
  }
  function draw() {
    if (!p) return;
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.save();
    if (shake > 0) g.translate(rand(-3, 3), rand(-3, 3));
    g.drawImage(levelCv, 0, 0);
    for (const f of flames) for (let x = -FLAME_W / 2 + 8; x < FLAME_W / 2; x += 14) {
      const h = 14 + Math.sin(clock * 20 + x) * 6;
      g.fillStyle = '#ff5a3c'; g.beginPath(); g.moveTo(f.x + x - 7, f.y); g.lineTo(f.x + x, f.y - h); g.lineTo(f.x + x + 7, f.y); g.fill();
      g.fillStyle = '#ffd23c'; g.beginPath(); g.moveTo(f.x + x - 3, f.y); g.lineTo(f.x + x, f.y - h * 0.5); g.lineTo(f.x + x + 3, f.y); g.fill();
    }
    if (item) drawItem();
    for (const f of fruits) drawFruit(f);
    for (const e of foes) drawFoe(e, e.x, e.y);
    if (boss) drawBoss();
    for (const b of bubbles) drawBubble(b);
    for (const s of streams) [s, ...s.tail].forEach((q, i) => dot(q.x, q.y - 5, i ? 6 - i * 0.3 : 8, i ? '#4f9dff' : '#a9d4ff'));   // 선두 물방울 + 꼬리 12마디
    for (const m of embers) { dot(m.x, m.y, 6, '#ff5a3c'); dot(m.x, m.y, 3, '#ffd23c'); }
    for (const b of bolts) { g.strokeStyle = '#fff36b'; g.lineWidth = 4; g.beginPath(); for (let i = 0; i <= 5; i++) g.lineTo(b.x - b.dir * i * 9, b.y + (i % 2 ? 6 : -6)); g.stroke(); }
    for (const s of shots) { dot(s.x, s.y, s.r, '#ff5a3c'); dot(s.x, s.y, s.r * 0.5, '#ffe14d'); }
    if (ghost) {                                                   // 먹구름 추격자
      const x = ghost.x, y = ghost.y;
      for (const [ox, oy, r] of [[-12, 2, 11], [0, -5, 14], [13, 2, 11], [0, 6, 12]]) dot(x + ox, y + oy, r, '#3a4060');
      g.fillStyle = '#fff'; g.fillRect(x - 8, y - 4, 6, 5); g.fillRect(x + 3, y - 4, 6, 5);
      g.fillStyle = '#ffe14d'; g.beginPath(); g.moveTo(x + 2, y + 14); g.lineTo(x - 4, y + 22); g.lineTo(x, y + 22); g.lineTo(x - 2, y + 30); g.lineTo(x + 5, y + 20); g.lineTo(x + 1, y + 20); g.fill();
    }
    drawHero();
    for (const q of particles) { g.fillStyle = q.c; g.fillRect(q.x - 2, q.y - 2, 4, 4); }
    g.restore();
    g.lineWidth = 4; g.strokeStyle = '#000';
    const text = (s, x, y, size, color) => { g.font = `bold ${size}px ${FONT}`; g.strokeText(s, x, y); g.fillStyle = color; g.fillText(s, x, y); };
    for (const q of popups) text(q.text, q.x, q.y, q.size, q.color);
    if (boss && boss.state === 'active') {                         // 보스 HP 바
      g.font = `bold 12px ${FONT}`; g.fillStyle = '#fff'; g.fillText('KING CLANK', 110, 16);
      for (let i = 0; i < BOSS_HP; i++) { g.fillStyle = i < boss.hp ? (boss.hp <= BOSS_P2 ? '#ff5148' : '#ffd23c') : '#10142a'; g.fillRect(160 + i * 11, 10, 9, 12); }
    }
    if (banner && Math.floor(clock * 6) % 2) text(banner.text, W / 2, 110, 30, banner.text === 'HURRY UP!' ? '#ff5148' : '#ffd23c');
    if (state === 'transition') { text((loop > 1 ? `LOOP ${loop}  ` : '') + (LEVELS[stage - 1].boss ? 'BOSS ROUND' : 'ROUND ' + stage), W / 2, H / 2 - 20, 34, '#ffd23c'); text('READY!', W / 2, H / 2 + 20, 22, '#fff'); }
    hud();
  }
  const put = (id, v) => { const el = $(id); if (el.textContent !== String(v)) el.textContent = v; };
  function hud() {
    put('round', (loop > 1 ? loop + '-' : '') + stage); put('score', score); put('best', Math.max(best, score));
    put('lives', '♥'.repeat(Math.max(0, lives)));
    for (const k of Object.keys(POWERS)) $('pw-' + k).classList.toggle('on', !!power[k]);
  }
  function frame(ts) {
    const dt = Math.min(DT_MAX, (ts - lastTs) / 1000 || 0);        // 프레임 시간 기준 이동, 최대 0.05초
    lastTs = ts;
    if (state === 'playing' || state === 'grace' || state === 'transition') update(dt);
    draw();
    requestAnimationFrame(frame);
  }

  // ── 화면 전환과 입력 ──
  let resumeTo = 'playing';
  function setPaused(on) {
    if (on ? !['playing', 'grace', 'transition'].includes(state) : state !== 'paused') return;
    if (on) { resumeTo = state; state = 'paused'; sfx.music(null); sfx.setWater(false); input.left = input.right = input.jump = false; }
    else state = resumeTo;
    GR.show('popPause', on);
  }
  function setMuted(m) { sfx.setMuted(m); $('btnMute').textContent = m ? '🔇' : '🔊'; }
  function toMenu() {
    state = 'menu';
    sfx.music(null); sfx.setWater(false);
    $('menuBest').textContent = best;
    ['popPause', 'popOver', 'popClear'].forEach(id => GR.show(id, false));
    GR.show('popMenu', true);
  }
  const press = k => {
    if (k === 'jump') { input.jump = true; if (p) p.buf = JUMP_BUF; }
    else if (k === 'bubble') { if (p) p.shotBuf = 0.12; }
    else input[k] = true;
  };
  const release = k => { if (k !== 'bubble') input[k] = false; };
  const KEYMAP = { ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', ArrowUp: 'jump', KeyW: 'jump', KeyX: 'jump', Space: 'bubble', KeyZ: 'bubble' };
  addEventListener('keydown', e => {
    const k = e.code;
    if (k.startsWith('Arrow') || k === 'Space') e.preventDefault(); // 페이지 스크롤 방지
    if (e.repeat) return;                                          // 꾹 눌러도 한 번만
    sfx.unlock();
    if (state === 'menu') { if (k === 'Enter' || k === 'Space') startGame(); }
    else if (KEYMAP[k]) press(KEYMAP[k]);
    else if (k === 'KeyP' || k === 'Escape') setPaused(state !== 'paused');
    if (k === 'KeyM') setMuted(!sfx.muted);
  });
  addEventListener('keyup', e => { if (KEYMAP[e.code]) release(KEYMAP[e.code]); });
  addEventListener('blur', () => { input.left = input.right = input.jump = false; });
  document.querySelectorAll('[data-key]').forEach(el => GR.hold(el, () => { sfx.unlock(); press(el.dataset.key); }, () => release(el.dataset.key)));
  $('btnStart').onclick = startGame;
  $('btnPause').onclick = () => setPaused(true);
  $('btnResume').onclick = () => setPaused(false);
  $('btnMute').onclick = () => setMuted(!sfx.muted);
  $('btnLoop').onclick = nextLoop;
  document.querySelectorAll('[data-restart]').forEach(el => { el.onclick = startGame; });
  document.querySelectorAll('[data-menu]').forEach(el => { el.onclick = toMenu; });

  beginStage();
  setMuted(sfx.muted);
  toMenu();
  requestAnimationFrame(frame);
})();
