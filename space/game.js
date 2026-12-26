// 스타 레이드: 떼었다 붙이는 방어 포드와 3색 무기로 싸우는 가로 슈팅
(() => {
  const W = 800, H = 480, COL = 16, NCOL = W / COL + 2;          // 지형은 16px 기둥 52개
  const SCROLL = 80, MIN_GAP = 190, MAX_STEP = 14, MORPH = 1.2;   // 동굴: 통로 190px 이상, 이웃 기둥 높이 차 14px 이하
  const MAX_PARTICLES = 150, DT_MAX = 0.05;
  const CORE_R = 4, WALL_PAD = 3, SHIP_HW = 19, SHIP_HH = 10;     // 탄환 판정은 중앙 반지름 4px, 지형은 3px 여유
  const HUD_TOP = 34, HUD_BOT = 438;
  const SPEED_BASE = 175, SPEED_STEP = 40, SPEED_MAX = 4;
  const POD_R = [14, 17, 20], POD_GAP = 30, POD_LAUNCH = 760, POD_RECALL = 820, DOCK_COOL = 0.35, POD_STOP = 0.75, POD_BACK = 0.15;
  const TOUCH_CD = 0.12, WAVE_CD = 0.15, WEAK = 1.75;
  const CHARGE_START = 0.25, CHARGE_FULL = 1.25, CHARGE_LV1 = 0.4;
  const CRYSTAL_CYCLE = 2.2, SWITCH_CD = 0.4, CRAWL_TIME = 1.2, CRAWL_SPEED = 420;
  const INV_TIME = 2.5, SUPPLY_EVERY = 12, OPEN_TOP = 14, OPEN_BOT = 466;
  const EXPLODE = 1.8, INTER = 3.5, CAVE_AT = 10, BOSS_AT = 40;
  const BAR = ['SPEED', 'POD', 'MISSILE', 'LASER', 'DRONE'];
  const ORDER = ['R', 'B', 'Y'];
  const COLOR = { R: '#ff4d5e', B: '#4da3ff', Y: '#ffd23c' };
  const CNAME = { R: 'RED', B: 'BLUE', Y: 'YELLOW' };
  const FONT = 'ui-monospace, Menlo, Consolas, monospace';
  const BOSSES = [
    { name: 'IRON BULWARK', weak: 'R', tip: 'RED TWIN BEAM', top: 0, bot: H, style: 'rock', hp: 420 },
    { name: 'AEGIS REFLECTOR', weak: 'B', tip: 'BLUE REBOUND', top: 52, bot: 428, style: 'metal', hp: 440 },
    { name: 'SUBTERRANEAN CONDUIT', weak: 'Y', tip: 'YELLOW GROUND', top: 58, bot: 422, style: 'rail', hp: 380 },
  ];
  const ENEMY = {
    wave: { hw: 14, hh: 10, hp: 1, score: 100 },                  // 물결 편대기
    carrier: { hw: 20, hh: 13, hp: 3, score: 200 },               // 붉은 수송기: 파워 캡슐을 떨어뜨린다
    turret: { hw: 13, hh: 11, hp: 3, score: 150 },                // 동굴 포대
    cruiser: { hw: 40, hh: 24, hp: 26, score: 800, medium: true },// 중형 장갑함: 크리스탈을 떨어뜨린다
    supply: { hw: 15, hh: 10, hp: 3, score: 300 },                // 보급 드론 (보스 러시)
    guard: { hw: 12, hh: 12, hp: 4, score: 150 },                 // 방패 앞 방어 드론
  };

  const $ = id => document.getElementById(id);
  const rand = (a, b) => a + Math.random() * (b - a);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, k) => a + (b - a) * k;
  const g = GR.fitCanvas($('field'), W, H, () => draw());

  // ── 소리: Web Audio 합성 ──
  class Sfx {
    constructor() { this.ctx = null; this.muted = GR.store.get('space.mute', false); this.last = {}; this.node = null; this.charging = false; }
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
    setMuted(m) { this.muted = m; GR.store.set('space.mute', m); if (this.out) this.out.gain.value = m ? 0 : 0.5; }
    ok(name, gap) {                                               // 같은 소리가 너무 촘촘히 겹치지 않게
      if (!this.ctx) return false;
      const t = this.ctx.currentTime;
      if (t - (this.last[name] === undefined ? -9 : this.last[name]) < gap) return false;
      this.last[name] = t;
      return true;
    }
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
    noise(dur, vol, freq, type = 'lowpass', delay = 0) {
      if (!this.ctx) return;
      if (!this.buf) {
        this.buf = this.ctx.createBuffer(1, this.ctx.sampleRate, this.ctx.sampleRate);
        const d = this.buf.getChannelData(0);
        for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      }
      const t = this.ctx.currentTime + delay, s = this.ctx.createBufferSource(), f = this.ctx.createBiquadFilter(), v = this.ctx.createGain();
      s.buffer = this.buf; f.type = type; f.frequency.value = freq;
      v.gain.setValueAtTime(vol, t);
      v.gain.exponentialRampToValueAtTime(0.001, t + dur);
      s.connect(f).connect(v).connect(this.out);
      s.start(t); s.stop(t + dur + 0.02);
    }
    shot() { if (this.ok('shot', 0.05)) this.tone(880, 440, 0.05, 'square', 0.05); }
    red() { this.tone(1400, 300, 0.16, 'sawtooth', 0.09); }                               // 즈응-!
    blue() { this.tone(900, 1900, 0.09, 'square', 0.08); }                                // 피융!
    bounce() { if (this.ok('bounce', 0.05)) this.tone(2300, 1700, 0.05, 'triangle', 0.1); } // 팅!
    yellow() { this.noise(0.18, 0.1, 2400, 'bandpass'); this.tone(220, 170, 0.18, 'sawtooth', 0.05); } // 지지직-!
    hit() { if (this.ok('hit', 0.05)) this.noise(0.04, 0.06, 1800, 'highpass'); }
    weak() { if (this.ok('weak', 0.08)) { this.tone(2093, 2093, 0.07, 'triangle', 0.16); this.tone(3136, 3136, 0.12, 'triangle', 0.12, 0.04); } } // 찡!
    clank() { if (this.ok('clank', 0.08)) { this.tone(160, 90, 0.09, 'square', 0.12); this.noise(0.05, 0.06, 500); } }                              // 텅!
    chargeStart() {
      this.chargeStop();
      this.charging = true;
      if (!this.ctx) return;
      const t = this.ctx.currentTime, o = this.ctx.createOscillator(), v = this.ctx.createGain();
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(110, t);
      o.frequency.exponentialRampToValueAtTime(660, t + CHARGE_FULL);
      v.gain.value = 0.06;
      o.connect(v).connect(this.out);
      o.start(t);
      this.node = o;
    }
    chargeStop() { this.charging = false; if (this.node) { this.node.stop(); this.node.disconnect(); this.node = null; } }
    wave1() { this.tone(300, 900, 0.2, 'sawtooth', 0.12); }
    wave2() { this.tone(120, 1200, 0.45, 'sawtooth', 0.16); this.noise(0.4, 0.14, 900); }
    launch() { this.tone(300, 1100, 0.14, 'square', 0.1); }
    recall() { this.tone(1100, 300, 0.16, 'square', 0.1); }
    dock() { this.tone(180, 120, 0.05, 'square', 0.16); this.noise(0.04, 0.1, 3000, 'highpass', 0.03); } // 철컥!
    block() { if (this.ok('block', 0.06)) this.tone(1500, 1000, 0.04, 'triangle', 0.1); }
    crystal() { [660, 880, 1320].forEach((f, i) => this.tone(f, f, 0.07, 'triangle', 0.12, i * 0.05)); }
    pickup() { this.tone(700, 1000, 0.08, 'square', 0.08); }
    power() { [523, 659, 784, 1047].forEach((f, i) => this.tone(f, f, 0.07, 'square', 0.1, i * 0.05)); }
    deny() { this.tone(160, 120, 0.1, 'square', 0.08); }
    siren() { for (let i = 0; i < 2; i++) { this.tone(440, 880, 0.35, 'sawtooth', 0.12, i * 0.5); this.tone(880, 440, 0.15, 'sawtooth', 0.12, i * 0.5 + 0.35); } }
    boom() { if (this.ok('boom', 0.05)) { this.noise(0.25, 0.16, 700); this.tone(140, 40, 0.25, 'sine', 0.2); } }
    chain() { for (let i = 0; i < 9; i++) { this.noise(0.22, 0.16, 500 + i * 60, 'lowpass', i * 0.2); this.tone(160, 40, 0.2, 'sine', 0.16, i * 0.2); } }
    die() { this.noise(0.5, 0.2, 900); this.tone(500, 60, 0.5, 'sawtooth', 0.14); }
    fanfare() { [523, 659, 784, 1047, 784, 1047, 1319].forEach((f, i) => this.tone(f, f, 0.16, 'square', 0.12, i * 0.14)); }
    over() { [523, 440, 349, 262, 196].forEach((f, i) => this.tone(f, f * 0.94, 0.22, 'triangle', 0.16, i * 0.2)); }
  }
  const sfx = new Sfx();

  // ── 상태 ──
  let state = 'menu', mode = 'arcade', resumeTo = 'playing', T = 0, lastTs = 0;
  let score = 0, lives = 3, stage = 1, deaths = 0, rushTime = 0, rushIdx = 0, cursor = -1, drones = 0, stageT = 0, weakAt = -9;
  let best = GR.store.get('space.best', 0), bestRush = GR.store.get('space.rush', 0);
  let player, pod, trail, shots, ebul, enemies, hazards, pickups, particles, popups, boss, inter, banner, script, targets;
  const keys = new Set();
  let stick = { x: 0, y: 0 };
  const stars = Array.from({ length: 90 }, (_, i) => ({ x: rand(0, W), y: rand(0, H), l: i % 3 }));
  const STAR = [{ v: 18, c: '#3d4a7a' }, { v: 46, c: '#7f8fc9' }, { v: 105, c: '#e8eeff' }];   // 3층 별빛
  const diff = () => (mode === 'arcade' ? Math.min(1.6, 1 + 0.12 * (stage - 1)) : 1);
  const bossScale = () => (mode === 'arcade' ? 1 + 0.3 * Math.floor((stage - 1) / 3) : 1);
  const live = () => state === 'playing' || state === 'inter';

  // ── 지형 ──
  const terrain = { top: new Array(NCOL).fill(0), bot: new Array(NCOL).fill(H), off: 0, mode: 'open', style: 'rock', morph: null, c: 240, g: 130, gap: 0 };
  const colAt = x => clamp((x + terrain.off) / COL, 0, NCOL - 1.001);
  const topAt = x => { const f = colAt(x), i = f | 0; return lerp(terrain.top[i], terrain.top[i + 1], f - i); };
  const botAt = x => { const f = colAt(x), i = f | 0; return lerp(terrain.bot[i], terrain.bot[i + 1], f - i); };
  const surfTop = x => Math.max(topAt(x), OPEN_TOP - 6) + 6;     // 대지 레이저가 붙는 면 (열린 우주에서는 y=14 / y=466)
  const surfBot = x => Math.min(botAt(x), OPEN_BOT + 6) - 6;

  function resetTerrain() {
    terrain.top.fill(0); terrain.bot.fill(H);
    terrain.off = 0; terrain.mode = 'open'; terrain.style = 'rock'; terrain.morph = null;
  }
  function nextColumn() {
    const pt = terrain.top[NCOL - 1], pb = terrain.bot[NCOL - 1];
    if (terrain.mode !== 'cave') return [pt + clamp(-pt, -MAX_STEP, MAX_STEP), pb + clamp(H - pb, -MAX_STEP, MAX_STEP)];
    if (Math.random() < 0.08) { terrain.c = rand(195, 285); terrain.g = rand(108, 150); }
    let top = pt + clamp(terrain.c - terrain.g - pt + rand(-6, 6), -MAX_STEP, MAX_STEP);
    let bot = pb + clamp(terrain.c + terrain.g - pb + rand(-6, 6), -MAX_STEP, MAX_STEP);
    if (bot - top < MIN_GAP) { top = pt; bot = pb; }              // 통로가 좁아지면 이전 높이를 그대로 쓴다
    return [top, bot];
  }
  function morphTo(top, bot, style) {                             // 천장·바닥을 1.2초에 걸쳐 평평한 아레나로 바꾼다
    terrain.mode = 'arena'; terrain.style = style;
    terrain.morph = { t: 0, top: terrain.top.slice(), bot: terrain.bot.slice(), toTop: top, toBot: bot };
  }
  function updateTerrain(dt) {
    const m = terrain.morph;
    if (m) {
      m.t += dt;
      const k = Math.min(1, m.t / MORPH), e = k * k * (3 - 2 * k);
      for (let i = 0; i < NCOL; i++) { terrain.top[i] = lerp(m.top[i], m.toTop, e); terrain.bot[i] = lerp(m.bot[i], m.toBot, e); }
      if (k >= 1) terrain.morph = null;
      return;
    }
    if (terrain.mode === 'arena') return;
    terrain.off += SCROLL * dt;
    while (terrain.off >= COL) {
      terrain.off -= COL;
      const [top, bot] = nextColumn();
      terrain.top.shift(); terrain.bot.shift();
      terrain.top.push(top); terrain.bot.push(bot);
      if (terrain.mode === 'cave' && state === 'playing' && stageT < BOSS_AT - 3 && --terrain.gap <= 0 && Math.random() < 0.16) {
        terrain.gap = 6;
        addEnemy('turret', W + COL - 2, 0, { side: Math.random() < 0.5 ? -1 : 1 });
      }
    }
  }

  // ── 만들기 ──
  function newPlayer() { return { x: 110, y: H / 2, speedLv: 0, missile: false, inv: 0, dead: 0, fireCd: 0, laserCd: 0, missileCd: 0, switchCd: 0, hold: -1, charging: false }; }
  function resetTrail() { trail = Array.from({ length: 40 }, (_, k) => ({ x: player.x - (39 - k) * 4, y: player.y })); }
  const dronePos = i => trail[Math.max(0, trail.length - 1 - 9 * (i + 1))];   // 지나온 길 위에 줄지어 따라온다
  function summonPod(color, lv = 1) { pod = { x: player.x + POD_GAP, y: player.y, lv, color, state: 'DOCKED_FRONT', cool: 0, vx: 0, spin: 0, seen: new Map() }; }
  function addEnemy(type, x, y, extra) {
    const e = { type, x, y, t: 0, fire: rand(0.8, 2), dead: false, flash: 0, ...ENEMY[type], ...extra };
    enemies.push(e);
    return e;
  }
  function fire(x, y, speed, angle, o) { ebul.push({ x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, r: 4, bounce: 0, beam: false, ...o }); }
  const aim = (x, y) => Math.atan2(player.y - y, player.x - x);
  function boom(x, y, n, colors, power) {
    n = Math.min(n, MAX_PARTICLES - particles.length);            // 파티클은 최대 150개
    for (let i = 0; i < n; i++) {
      const a = rand(0, Math.PI * 2), v = power * rand(0.3, 1);
      particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: rand(0.25, 0.7), c: colors[i % colors.length] });
    }
  }
  function drop(kind, x, y) { pickups.push({ kind, x, y, t: Math.floor(rand(0, 3)) * CRYSTAL_CYCLE }); }
  function addShot(kind, x, y, o) {
    const s = { kind, x, y, px: x, py: y, vx: 0, vy: 0, r: 3, dmg: 1, pierce: 0, cd: Infinity, color: null, dead: false, seen: new Map(), ...o };
    shots.push(s);
    return s;
  }

  function reset() {
    T = 0; score = 0; lives = 3; stage = 1; deaths = 0; rushTime = 0; rushIdx = 0; cursor = -1; drones = 0; stageT = 0; weakAt = -9;
    player = newPlayer(); pod = null;
    shots = []; ebul = []; enemies = []; hazards = []; pickups = []; particles = []; popups = []; script = []; targets = [];
    boss = null; inter = null; banner = null;
    resetTerrain(); resetTrail();
  }
  function startGame(m) {
    mode = m;
    sfx.unlock();
    reset();
    if (mode === 'rush') {                                         // 보스 러시: 바로 싸울 수 있는 장비를 준다
      player.speedLv = 2; summonPod('R', 2); drones = 1;
      state = 'inter';
      inter = { t: EXPLODE - 1e-6, kind: 'boss', idx: 0 };
    } else {
      state = 'playing';
      beginStage();
    }
    ['popMenu', 'popPause', 'popOver', 'popClear'].forEach(id => GR.show(id, false));
  }

  // ── 아케이드 진행: 우주 10초 → 동굴 30초 → 보스 ──
  function beginStage() {
    stageT = 0; terrain.mode = 'open'; terrain.morph = null; terrain.style = 'rock';
    banner = { text: 'STAGE ' + stage, t: 2 };
    const mid = () => (topAt(W) + botAt(W)) / 2;
    const formation = amp => () => { const y = terrain.mode === 'cave' ? mid() : rand(120, 360); for (let k = 0; k < 5; k++) addEnemy('wave', W + 30 + k * 38, y, { y0: y, amp, ph: k * 0.5 }); };
    const one = type => () => addEnemy(type, W + 50, terrain.mode === 'cave' ? mid() : rand(120, 360));
    script = [];
    for (const t of [1, 4.2, 7.4]) script.push({ t, fn: formation(60) });
    for (const t of [2.6, 8.2, 15, 24, 33]) script.push({ t, fn: one('carrier') });
    for (let t = 12; t < BOSS_AT - 2; t += 3.4) script.push({ t, fn: formation(26) });
    for (const t of [20, 31]) script.push({ t, fn: one('cruiser') });
    script.sort((a, b) => a.t - b.t);
  }
  function updateStage(dt) {
    stageT += dt;
    while (script.length && script[0].t <= stageT) script.shift().fn();
    if (stageT >= CAVE_AT && terrain.mode === 'open') terrain.mode = 'cave';
    if (stageT >= BOSS_AT) beginInter('boss', (stage - 1) % 3, false);
  }

  // ── 전환 인터미션: 폭발 1.8초 → 탄환 소거 → 아레나 변형 1.2초 → 다음 ──
  function beginInter(kind, idx, explode) {
    state = 'inter';
    inter = { t: explode ? 0 : EXPLODE - 1e-6, kind, idx };
    for (const e of enemies) boom(e.x, e.y, 8, ['#ffd23c', '#ff7a3c'], 140);
    enemies = []; ebul = []; hazards = [];
    cancelCharge();
  }
  function updateInter(dt) {
    const it = inter, before = it.t;
    it.t += dt;
    if (boss && before < EXPLODE) {
      boss.dying -= dt;
      if (Math.floor(it.t / 0.15) !== Math.floor(before / 0.15)) boom(boss.x + rand(-70, 70), boss.y + rand(-70, 70), 12, ['#ffd23c', '#ff7a3c', '#fff'], 200);
    }
    if (before < EXPLODE && it.t >= EXPLODE) {
      const bx = boss ? boss.x : W - 110, by = boss ? boss.y : H / 2;
      if (boss) { boom(bx, by, 60, ['#fff', '#ffd23c', '#ff7a3c'], 320); boss = null; }
      ebul = []; hazards = [];
      if (it.kind === 'clear') { rushClear(); return; }
      const d = it.kind === 'boss' ? BOSSES[it.idx] : { top: 0, bot: H, style: 'rock' };
      morphTo(d.top, d.bot, d.style);
      if (it.kind === 'boss') {
        sfx.siren();
        if (mode === 'rush') drop('crystal', bx, by);              // 보급 크리스탈 1개 확정
      }
    }
    if (it.t >= INTER) {
      inter = null; state = 'playing';
      if (it.kind === 'boss') { rushIdx = it.idx; boss = makeBoss(it.idx); }
      else { stage++; beginStage(); }
    }
  }
  function rushClear() {
    state = 'clear';
    inter = null;
    cancelCharge();
    const ms = Math.round(rushTime * 1000), bonus = deaths === 0 ? 10000 : 0, record = !bestRush || ms < bestRush;
    score += bonus;
    if (record) { bestRush = ms; GR.store.set('space.rush', ms); }
    $('clearTime').textContent = fmtTime(ms);
    $('clearScore').textContent = score;
    $('clearBonus').textContent = '+' + bonus;
    $('clearBest').textContent = fmtTime(bestRush);
    $('clearNew').hidden = !record;
    GR.show('popClear', true);
    sfx.fanfare();
  }
  function gameOver() {
    state = 'over';
    cancelCharge();
    if (mode === 'arcade' && score > best) { best = score; GR.store.set('space.best', best); }
    $('overScore').textContent = score;
    $('overBest').textContent = mode === 'arcade' ? best : (bestRush ? fmtTime(bestRush) : '--:--.---');
    $('overBestLabel').textContent = GR.t(mode === 'arcade' ? 'best' : 'bestTime');
    GR.show('popOver', true);
    sfx.over();
  }
  function fmtTime(ms) {
    const p = (n, w) => String(n).padStart(w, '0');
    return `${p(Math.floor(ms / 60000), 2)}:${p(Math.floor(ms / 1000) % 60, 2)}.${p(ms % 1000, 3)}`;
  }

  // ── 보스 ──
  function makeBoss(i) {
    const def = BOSSES[i], k = bossScale();
    const b = { i, def, x: W + 150, y: H / 2, tx: 650, t: 0, my: 0, phase: 1, parts: [], hp: def.hp * k, tm: {}, hold: 0, open: 0, dying: 0, sup: SUPPLY_EVERY, supSide: 1, wave: 1 };
    const P = (kind, ox, oy, hw, hh, o) => b.parts.push({ part: true, boss: b, kind, ox, oy, hw, hh, x: b.x + ox, y: b.y + oy, dead: false, flash: 0, ...o });
    if (i === 0) {                                                 // 3겹 방어벽 뒤에 코어, 위아래 포대
      for (let n = 0; n < 3; n++) P('barrier', -86 + n * 16, 0, 5, 34, { hp: 60 * k, max: 60 * k, weakTo: 'R', thin: true });
      P('hull', 10, -46, 62, 16, { armor: 0 }); P('hull', 10, 46, 62, 16, { armor: 0 });
      P('turret', 14, -78, 20, 14, { hp: 60 * k }); P('turret', 14, 78, 20, 14, { hp: 60 * k });
      P('core', -22, 0, 20, 30, { weakTo: 'R', pool: true });
    } else if (i === 1) {                                          // 정면 방패 뒤에 숨은 위아래 코어
      P('shield', -72, 0, 8, 96, { armor: 0.25, pool: true });
      P('core', 14, -66, 18, 16, { weakTo: 'B', pool: true }); P('core', 14, 66, 18, 16, { weakTo: 'B', pool: true });
      P('hull', 0, 0, 48, 40, { armor: 0.5, pool: true });
    } else {                                                       // 레일 위 발전기 4개가 중앙 코어를 지킨다
      for (const [ox, side] of [[-150, -1], [-40, -1], [-150, 1], [-40, 1]]) {
        P('lip', ox - 22, side * 161, 5, 21, { armor: 0, lip: true });
        P('gen', ox, side * 168, 14, 14, { hp: 34 * k, max: 34 * k, weakTo: 'Y', side });
      }
      P('core', 0, 0, 40, 40, { pool: true, armor: 0 });
    }
    b.max = bossHp(b);
    return b;
  }
  const alive = (b, kind) => b.parts.filter(q => q.kind === kind && !q.dead);
  const bossHp = b => Math.max(0, b.hp) + (b.i === 0 ? alive(b, 'barrier').reduce((n, q) => n + q.hp, 0) : 0);
  function every(b, key, period, dt) {
    b.tm[key] = (b.tm[key] === undefined ? period : b.tm[key]) - dt;
    if (b.tm[key] > 0) return false;
    b.tm[key] += period;
    return true;
  }
  function updateBoss(dt) {
    const b = boss, d = diff();
    b.t += dt;
    if (b.x > b.tx) b.x = Math.max(b.tx, b.x - 300 * dt);          // 오른쪽에서 들어온다
    if (b.i === 0) { if (b.hold > 0) b.hold -= dt; else { b.my += dt; b.y = H / 2 + 105 * Math.sin(b.my * 0.7); } }
    else if (b.i === 1) b.y = H / 2 + 88 * Math.sin(b.t * 0.8);
    for (const q of b.parts) { q.x = b.x + q.ox; q.y = b.y + q.oy; q.flash -= dt; }
    if (b.hp <= 0) { killBoss(); return; }
    if (b.x > b.tx) return;
    if (b.phase === 1 && bossHp(b) <= b.max * 0.5) b.phase = 2;    // 체력 50% 이하: 2페이즈

    if (b.i === 0) {
      const tur = alive(b, 'turret');
      if (tur.length && every(b, 'fan', 1.8 / d, dt)) for (const q of tur) for (let k = -2; k <= 2; k++) fire(q.x - 22, q.y, 170 * d, Math.PI + k * 0.2);
      if (every(b, 'bolt', 3.2, dt)) for (const dy of [-56, -20, 20, 56]) fire(b.x - 92, b.y + dy, 460, Math.PI, { beam: true, r: 3 });   // 4연장 직선 레이저
      if (b.phase === 2 && every(b, 'mega', 5.5, dt)) {            // 0.9초 조준 예고선 뒤 초거대 빔
        const hw = (b.x - 96) / 2;
        hazards.push({ kind: 'mega', x: hw, y: b.y, hw, hh: 30, warn: 0.9, life: 0.8, t: 0, vx: 0 });
        b.hold = 1.7;
      }
    } else if (b.i === 1) {
      if (every(b, 'three', 1.7 / d, dt)) { const a = aim(b.x - 84, b.y); for (let k = -1; k <= 1; k++) fire(b.x - 84, b.y, 200 * d, a + k * 0.22); }
      if (every(b, 'guard', 7, dt) && enemies.filter(e => e.type === 'guard').length < 3) addEnemy('guard', b.x - 90, b.y, { hx: rand(430, 520), hy: rand(110, 370) });
      if (b.phase === 2) {
        if (every(b, 'plasma', 2.4, dt)) for (const s of [-1, 1]) fire(b.x - 80, b.y + s * 90, 250 * d, Math.PI + s * 0.7, { r: 8, bounce: 1, plasma: true });   // 벽에 한 번 튕기는 플라즈마
        if (every(b, 'shock', 6, dt)) {                            // 0.8초 예고 뒤 전방 충격파
          const hw = (b.x - 80) / 2;
          hazards.push({ kind: 'shock', x: b.x - 90, y: b.y, hw: 14, hh: 58, warn: 0.8, life: 1.3, t: 0, vx: -720, tele: { x: hw, y: b.y, hw, hh: 58 } });
        }
      }
    } else {
      const gens = alive(b, 'gen'), core = b.parts[b.parts.length - 1];
      if (b.open > 0) {
        b.open -= dt;
        if (b.open <= 0) {                                         // 8초 뒤 발전기 절반이 다시 켜진다
          b.open = 0;
          const all = b.parts.filter(q => q.kind === 'gen');
          for (const q of [all[1], all[2]]) { q.dead = false; q.hp = q.max; }
        }
      } else if (!gens.length) b.open = 8;                         // 발전기 4개가 모두 부서지면 방어막 해제
      core.armor = b.open > 0 ? 1 : 0;
      if (gens.length && every(b, 'zap', 2.3 / d, dt)) hazards.push({ kind: 'bolt', x: clamp(player.x, 40, 440), y: H / 2, hw: 11, hh: 182, warn: 0.7, life: 0.25, t: 0, vx: 0 });
      if (b.phase === 1) {
        if (every(b, 'ring', 3.2, dt)) for (let k = 0; k < 10; k++) fire(b.x, b.y, 105 * d, k * Math.PI / 5 + b.t);
      } else {
        if (every(b, 'gwave', 2.6, dt)) {                          // 레일을 따라 밀려오는 지면 플라즈마 파동
          b.wave = -b.wave;
          hazards.push({ kind: 'gwave', x: 720, y: b.wave < 0 ? b.def.top + 26 : b.def.bot - 26, hw: 26, hh: 26, warn: 0, life: 4, t: 0, vx: -330 });
        }
        if (every(b, 'five', 2.1 / d, dt)) { const a = aim(b.x - 44, b.y); for (let k = -2; k <= 2; k++) fire(b.x - 44, b.y, 190 * d, a + k * 0.2); }
      }
    }
    if (mode === 'rush' && (b.sup -= dt) <= 0) {                   // 12초마다 보급 드론
      b.sup = SUPPLY_EVERY; b.supSide = -b.supSide;
      addEnemy('supply', W + 20, b.supSide < 0 ? Math.max(topAt(W), HUD_TOP) + 34 : Math.min(botAt(W), HUD_BOT) - 34);
    }
  }
  function killBoss() {
    const b = boss;
    b.dying = EXPLODE;
    score += 5000;
    sfx.chain();
    if (mode === 'rush') beginInter(b.i < 2 ? 'boss' : 'clear', b.i + 1, true);
    else beginInter('stage', 0, true);
  }

  // ── 피해 ──
  const overlap = (x, y, r, t) => Math.abs(x - t.x) < t.hw + r && Math.abs(y - t.y) < t.hh + r;
  function strike(t, dmg, color, x, y) {                            // 대상이 부서지면 true
    let m = t.armor === undefined ? 1 : t.armor;
    if (t.weakTo && t.weakTo === color) {                          // 상성 무기: 1.75배, WEAK! 표시, 크리티컬 소리
      m *= WEAK;
      if (T - weakAt > 0.1) { weakAt = T; popups.push({ x, y: y - 12, text: 'WEAK!', color: color === 'B' ? '#5ff0e0' : '#ffe14d', t: 0.6 }); }
      sfx.weak();
    } else if (m < 1) { sfx.clank(); boom(x, y, 2, ['#9aa3b5', '#d5dbe8'], 90); }   // 장갑: 회색 튕김 스파크
    else sfx.hit();
    const real = dmg * m;
    if (real <= 0) return false;
    t.flash = 0.08;
    if (t.pool) { t.boss.hp -= real; return false; }
    t.hp -= real;
    if (t.hp > 0) return false;
    t.dead = true;
    score += t.part ? 500 : t.score;
    boom(t.x, t.y, t.part || t.medium ? 22 : 10, ['#ffd23c', '#ff7a3c', '#fff'], t.medium ? 220 : 150);
    sfx.boom();
    if (t.type === 'carrier') drop('capsule', t.x, t.y);
    else if (t.type === 'cruiser') drop('crystal', t.x, t.y);
    else if (t.type === 'supply') drop(Math.random() < 0.25 ? 'capsule' : 'crystal', t.x, t.y);
    return true;
  }

  // ── 플레이어 ──
  function moveVec() {
    const x = (keys.has('right') ? 1 : 0) - (keys.has('left') ? 1 : 0), y = (keys.has('down') ? 1 : 0) - (keys.has('up') ? 1 : 0);
    if (!x && !y) return stick;
    const n = Math.hypot(x, y);                                    // 대각선도 같은 속도
    return { x: x / n, y: y / n };
  }
  const charge = () => (player.hold < CHARGE_START ? 0 : clamp((player.hold - CHARGE_START) / CHARGE_FULL, 0, 1));
  function updatePlayer(dt) {
    const p = player;
    if (p.dead > 0) {
      p.dead -= dt;
      if (p.dead <= 0) { if (lives > 0) respawn(); else gameOver(); }
      return;
    }
    p.inv = Math.max(0, p.inv - dt);
    p.fireCd -= dt; p.laserCd -= dt; p.missileCd -= dt; p.switchCd -= dt;
    const v = moveVec(), sp = SPEED_BASE + SPEED_STEP * p.speedLv;
    p.x = clamp(p.x + v.x * sp * dt, SHIP_HW + 4, W - SHIP_HW - 4);
    p.y = clamp(p.y + v.y * sp * dt, HUD_TOP, HUD_BOT);
    const top = topAt(p.x), bot = botAt(p.x);
    if (terrain.mode === 'arena' || p.inv > 0) p.y = clamp(p.y, Math.max(top + SHIP_HH + 2, HUD_TOP), Math.min(bot - SHIP_HH - 2, HUD_BOT));   // 아레나 변형 중에도 벽에 끼지 않게
    else if (p.y - SHIP_HH + WALL_PAD < top || p.y + SHIP_HH - WALL_PAD > bot) { die(); return; }
    const last = trail[trail.length - 1];
    if (Math.hypot(p.x - last.x, p.y - last.y) >= 4) { trail.push({ x: p.x, y: p.y }); if (trail.length > 40) trail.shift(); }   // 실제로 움직일 때만 기록
    if (p.hold >= 0) {
      p.hold += dt;
      if (!p.charging && p.hold >= CHARGE_START) { p.charging = true; sfx.chargeStart(); }
    }
  }
  function die() {
    const p = player;
    if (p.dead > 0 || p.inv > 0) return;
    lives--; deaths++;
    p.dead = 1.2;
    cancelCharge();
    boom(p.x, p.y, 40, ['#fff', '#ffd23c', '#ff7a3c', '#7ad1ff'], 260);
    sfx.die();
    GR.buzz(true);
  }
  function respawn() {
    const p = player;
    p.x = 110; p.y = (topAt(110) + botAt(110)) / 2; p.inv = INV_TIME;
    ebul = []; hazards = [];                                       // 화면의 적 탄환을 지운다
    if (mode === 'rush') {                                         // 보스 러시: 포드는 최소 LV1로 남는다
      if (pod) { pod.lv = Math.max(1, pod.lv - 1); pod.state = 'DOCKED_FRONT'; } else summonPod('R');
    } else { p.speedLv = 0; p.missile = false; drones = 0; pod = null; cursor = -1; }
    resetTrail();
  }

  // ── 사격 ──
  function shoot() {
    const p = player;
    if (p.fireCd <= 0) {
      p.fireCd = 0.1;
      addShot('basic', p.x + 20, p.y, { vx: 640 });
      for (let i = 0; i < drones; i++) { const d = dronePos(i); addShot('basic', d.x + 8, d.y, { vx: 640 }); }
      sfx.shot();
    }
    if (p.missile && p.missileCd <= 0) {
      p.missileCd = 0.7;
      addShot('missile', p.x, p.y + 8, { vx: 150, vy: 230, r: 4, dmg: 4 });
      for (let i = 0; i < drones; i++) { const d = dronePos(i); addShot('missile', d.x, d.y + 6, { vx: 150, vy: 230, r: 4, dmg: 4 }); }
    }
    if (!pod || p.laserCd > 0) return;
    const q = pod, lv = q.lv, dir = q.state === 'DOCKED_FRONT' ? 1 : -1;
    if (q.state === 'FLOATING') {                                  // 떨어져 있을 때: LV만큼의 방향으로 지원탄
      p.laserCd = 0.18;
      for (const a of [[0], [-0.35, 0.35], [-0.35, 0, 0.35]][lv - 1]) addShot('podshot', q.x + 10, q.y, { vx: Math.cos(a) * 560, vy: Math.sin(a) * 560 });
    } else if (q.state !== 'DOCKED_FRONT' && q.state !== 'DOCKED_REAR') return;
    else if (q.color === 'R') {                                    // 빨강: 이중 나선 트윈 빔
      p.laserCd = 0.2;
      for (const s of [-1, 1]) addShot('helix', q.x, q.y, { vx: dir * 900, y0: q.y, x0: q.x, phase: s, r: 4, dmg: 1 + 0.5 * lv, color: 'R' });
      sfx.red();
    } else if (q.color === 'B') {                                  // 파랑: 위아래 45도 반사 레이저 (LV3은 정면 추가)
      p.laserCd = 0.28;
      const o = { r: 4, dmg: 2 + 0.5 * lv, color: 'B', bounces: lv === 3 ? 4 : 3, tick: 0 };
      for (const s of [-1, 1]) addShot('rebound', q.x, q.y, { ...o, vx: dir * 370, vy: s * 370, pts: [{ x: q.x, y: q.y }] });
      if (lv === 3) addShot('rebound', q.x, q.y, { ...o, vx: dir * 520, vy: 0, pts: [{ x: q.x, y: q.y }] });
      sfx.blue();
    } else {                                                       // 노랑: 위아래로 쏜 뒤 벽을 타고 기어간다
      p.laserCd = 0.32;
      for (const s of [-1, 1]) addShot('ground', q.x, q.y, { vy: s * 700, r: 6, dmg: 2 + lv, color: 'Y', mode: 'SEEKING', dir, side: s, life: CRAWL_TIME, pierce: Infinity, cd: TOUCH_CD, pts: [] });
      sfx.yellow();
    }
  }
  function fireDown() {
    if (!live() || player.dead > 0 || player.hold >= 0) return;
    shoot();
    player.hold = 0;
  }
  function fireUp() {
    const p = player;
    if (p.hold < 0) return;
    const c = charge(), was = p.charging;
    cancelCharge();                                                // 키를 떼면 충전음은 바로 멈춘다
    if (!was || !live() || p.dead > 0) return;
    if (c >= 1) { addShot('wave', p.x + 30, p.y, { vx: 640, r: 26, dmg: 14, pierce: Infinity, cd: WAVE_CD, lv: 2 }); sfx.wave2(); }
    else if (c >= CHARGE_LV1) { addShot('wave', p.x + 24, p.y, { vx: 700, r: 11, dmg: 8, pierce: 3, cd: WAVE_CD, lv: 1 }); sfx.wave1(); }
  }
  function cancelCharge() { if (player) { player.hold = -1; player.charging = false; } sfx.chargeStop(); }

  // ── 파워업 바와 포드 조작 ──
  const barMax = i => [player.speedLv >= SPEED_MAX, !!pod && pod.lv >= 3, player.missile, false, drones >= 2][i];
  function activate() {
    if (!live() || player.dead > 0) return;
    if (cursor < 0 || barMax(cursor) || (cursor === 3 && !pod)) { sfx.deny(); return; }
    if (cursor === 0) player.speedLv++;
    else if (cursor === 1) { if (pod) pod.lv++; else summonPod('R'); }
    else if (cursor === 2) player.missile = true;
    else if (cursor === 3) pod.color = ORDER[(ORDER.indexOf(pod.color) + 1) % 3];
    else drones++;
    cursor = -1;
    sfx.power();
  }
  function setColor(c) {                                           // 전술 전환: 0.4초 쿨타임
    if (!live() || !pod || player.dead > 0 || player.switchCd > 0 || pod.color === c) return;
    pod.color = c; player.switchCd = SWITCH_CD;
    sfx.crystal();
  }
  function togglePod() {
    const q = pod;
    if (!live() || !q || player.dead > 0) return;
    if (q.state === 'DOCKED_FRONT' || q.state === 'DOCKED_REAR') {
      q.vx = q.state === 'DOCKED_FRONT' ? POD_LAUNCH : -POD_LAUNCH;
      q.end = q.vx > 0 ? Math.max(W * POD_STOP, q.x) : Math.min(W * POD_BACK, q.x);   // 앞은 화면 75% 지점, 뒤는 15% 지점에서 멈춘다
      q.state = 'LAUNCHING'; q.cool = DOCK_COOL;                   // 발사 직후 0.35초는 다시 붙지 않는다
      sfx.launch();
    } else if (q.state !== 'RECALLING') { q.state = 'RECALLING'; sfx.recall(); }
  }
  function updatePod(dt) {
    const q = pod, p = player;
    if (!q) return;
    const r = POD_R[q.lv - 1];
    q.spin += dt * 4; q.cool = Math.max(0, q.cool - dt);
    if (q.state === 'DOCKED_FRONT' || q.state === 'DOCKED_REAR') { q.x = p.x + (q.state === 'DOCKED_FRONT' ? POD_GAP : -POD_GAP); q.y = p.y; }
    else {
      if (q.state === 'LAUNCHING') {
        q.x += q.vx * dt;
        if (q.vx > 0 ? q.x >= q.end : q.x <= q.end) { q.x = q.end; q.state = 'FLOATING'; }
        else if (targets.some(t => (t.part || t.medium) && !t.lip && overlap(q.x, q.y, r, t))) q.state = 'FLOATING';
      } else if (q.state === 'FLOATING') q.y += clamp((p.y - q.y) * 1.6, -140, 140) * dt;   // 기체의 높이를 느슨하게 따라간다
      else {
        const dx = p.x - q.x, dy = p.y - q.y, d = Math.hypot(dx, dy) || 1, step = Math.min(d, POD_RECALL * dt);
        q.x += dx / d * step; q.y += dy / d * step;
      }
      q.y = clamp(q.y, topAt(q.x) + r, botAt(q.x) - r);            // 벽을 따라 미끄러진다
      if (q.cool <= 0 && p.dead <= 0 && Math.abs(p.x - q.x) < r + SHIP_HW && Math.abs(p.y - q.y) < r + SHIP_HH) {
        q.state = p.x < q.x ? 'DOCKED_FRONT' : 'DOCKED_REAR';      // 다가온 방향에 따라 앞 또는 뒤에 붙는다
        sfx.dock();
      }
    }
    for (const t of targets) {                                     // 몸통 접촉: 대상마다 0.12초 간격으로 피해
      if (t.dead || t.lip || !overlap(q.x, q.y, r, t)) continue;
      const last = q.seen.get(t);
      if (last !== undefined && T - last < TOUCH_CD) continue;
      q.seen.set(t, T);
      strike(t, 2 + q.lv, null, q.x, q.y);
    }
    if (q.seen.size > 200) q.seen.clear();
  }

  // ── 탄환 ──
  function updateShots(dt) {
    for (const s of shots) {
      s.px = s.x; s.py = s.y;
      if (s.kind === 'helix') { s.x += s.vx * dt; s.y = s.y0 + s.phase * 11 * Math.sin((s.x - s.x0) * 0.045); }
      else if (s.kind === 'rebound') {
        s.x += s.vx * dt; s.y += s.vy * dt;
        const top = Math.max(topAt(s.x), 0), bot = Math.min(botAt(s.x), H);
        if (s.y <= top || s.y >= bot) {
          if (s.bounces-- <= 0) s.dead = true;
          else {                                                   // 통로 안쪽으로 밀어낸 뒤 반사 (벽 끼임 방지)
            s.y = s.y <= top ? top + 4 : bot - 4;
            s.vy = -s.vy;
            s.pts.push({ x: s.x, y: s.y });
            sfx.bounce();
          }
        }
        if ((s.tick -= dt) <= 0) { s.tick = 0.03; s.pts.push({ x: s.x, y: s.y }); }
        while (s.pts.length > 8) s.pts.shift();
      } else if (s.kind === 'ground') {
        if (s.mode === 'SEEKING') {                                // ① 천장 또는 바닥을 찾는다
          s.y += s.vy * dt;
          const surf = s.side < 0 ? surfTop(s.x) : surfBot(s.x);
          if (s.side < 0 ? s.y <= surf : s.y >= surf) { s.y = surf; s.mode = 'CRAWLING'; }
        } else {                                                   // ② 표면에 붙어 굴곡을 타고 1.2초 동안 나아간다
          s.x += s.dir * CRAWL_SPEED * dt;
          s.y = s.side < 0 ? surfTop(s.x) : surfBot(s.x);
          if ((s.life -= dt) <= 0) s.dead = true;
        }
        s.pts.push({ x: s.x, y: s.y });
        if (s.pts.length > 8) s.pts.shift();
      } else if (s.kind === 'missile') {
        if (s.crawl) { s.x += 280 * dt; s.y = Math.min(botAt(s.x), H) - 5; }
        else { s.x += s.vx * dt; s.y += s.vy * dt; if (s.y >= Math.min(botAt(s.x), H) - 5) s.crawl = true; }
      } else { s.x += s.vx * dt; s.y += s.vy * dt; }
      if (s.x < -40 || s.x > W + 40 || s.y < -40 || s.y > H + 40) { s.dead = true; continue; }
      if (s.kind !== 'rebound' && s.kind !== 'ground' && s.kind !== 'missile' && (s.y < topAt(s.x) || s.y > botAt(s.x))) { s.dead = true; continue; }
      // 지나온 구간 전체로 검사해서 빠른 탄이 얇은 대상을 건너뛰지 않게 한다
      const x0 = Math.min(s.px, s.x) - s.r, x1 = Math.max(s.px, s.x) + s.r, y0 = Math.min(s.py, s.y) - s.r, y1 = Math.max(s.py, s.y) + s.r;
      const free = s.kind === 'ground' || s.kind === 'wave';      // 장갑 턱을 넘어가는 탄
      const hit = targets.filter(t => !t.dead && !(t.lip && free) && x1 > t.x - t.hw && x0 < t.x + t.hw && y1 > t.y - t.hh && y0 < t.y + t.hh)
        .sort((a, b) => Math.abs(a.x - s.px) - Math.abs(b.x - s.px));
      for (const t of hit) {
        const last = s.seen.get(t);
        if (last !== undefined && T - last < s.cd) continue;       // 같은 대상은 정해진 간격으로만 맞는다
        s.seen.set(t, T);
        const killed = strike(t, s.dmg, s.color, clamp(s.x, t.x - t.hw, t.x + t.hw), clamp(s.y, t.y - t.hh, t.y + t.hh));
        if (s.kind === 'helix' ? !(killed || t.thin) : --s.pierce < 0) { s.dead = true; break; }   // 빨강은 약한 적과 방어벽을 꿰뚫는다
      }
    }
  }
  function updateBullets(dt) {
    const p = player, q = pod, pr = q ? POD_R[q.lv - 1] : 0;
    for (const b of ebul) {
      b.x += b.vx * dt; b.y += b.vy * dt;
      const top = Math.max(topAt(b.x), 0), bot = Math.min(botAt(b.x), H);
      if (b.y < top || b.y > bot) {
        if (b.bounce > 0 && terrain.mode === 'arena') { b.bounce--; b.y = b.y < top ? top + 4 : bot - 4; b.vy = -b.vy; }
        else { b.dead = true; continue; }
      }
      if (b.x < -20 || b.x > W + 20) { b.dead = true; continue; }
      if (q && !b.beam && Math.hypot(b.x - q.x, b.y - q.y) < pr + b.r) {   // 포드를 먼저 검사: 일반 탄환은 포드가 막는다
        b.dead = true;
        boom(b.x, b.y, 3, ['#fff', COLOR[q.color]], 110);
        sfx.block();
        continue;
      }
      if (p.dead <= 0 && Math.hypot(b.x - p.x, b.y - p.y) < CORE_R + b.r) { b.dead = true; die(); }
    }
  }
  function updateHazards(dt) {
    const p = player;
    for (const h of hazards) {
      h.t += dt;
      if (h.t < h.warn) continue;                                  // 예고 중에는 피해가 없다
      h.x += h.vx * dt;
      if (h.t > h.warn + h.life || h.x + h.hw < -20) { h.dead = true; continue; }
      if (p.dead <= 0 && overlap(p.x, p.y, CORE_R + 2, h)) die();
    }
  }
  function updateEnemies(dt) {
    const d = diff(), p = player;
    for (const e of enemies) {
      e.t += dt; e.flash -= dt; e.fire -= dt;
      const shootAt = (speed, gap) => { if (e.fire <= 0 && e.x < W - 10 && e.x > 40) { e.fire = gap / d; return true; } return false; };
      if (e.type === 'wave') {
        e.x -= 150 * dt; e.y = e.y0 + e.amp * Math.sin(e.t * 3 + e.ph);
        if (shootAt(0, rand(3, 6))) fire(e.x, e.y, 170 * d, aim(e.x, e.y));
      } else if (e.type === 'carrier') e.x -= 90 * dt;
      else if (e.type === 'turret') {
        if (terrain.mode !== 'arena') e.x -= SCROLL * dt;
        e.y = e.side < 0 ? topAt(e.x) + 9 : botAt(e.x) - 9;       // 지형 표면에 붙어 있다
        if (shootAt(0, 2.4)) fire(e.x, e.y - e.side * 8, 160 * d, aim(e.x, e.y));
      } else if (e.type === 'cruiser') {
        if (e.t < 9) { e.x += (W - 150 - e.x) * 2 * dt; e.y += clamp(p.y - e.y, -40, 40) * dt; } else e.x -= 80 * dt;
        e.y = clamp(e.y, topAt(e.x) + 34, botAt(e.x) - 34);
        if (shootAt(0, 1.8)) { const a = aim(e.x - 30, e.y); for (let k = -1; k <= 1; k++) fire(e.x - 30, e.y, 180 * d, a + k * 0.25); }
      } else if (e.type === 'supply') e.x -= 150 * dt;
      else {                                                       // guard
        e.x += (e.hx - e.x) * 2 * dt; e.y += (e.hy + 20 * Math.sin(e.t * 2) - e.y) * 2 * dt;
        if (shootAt(0, 2.6)) fire(e.x - 10, e.y, 170, aim(e.x, e.y));
      }
      if (e.x < -70) e.dead = true;
    }
  }
  function updatePickups(dt) {
    const p = player;
    for (const k of pickups) {
      k.t += dt;
      k.x -= 60 * dt;
      if (terrain.mode === 'arena') k.x = Math.max(k.x, 70);       // 보스전에서는 화면 밖으로 흘러가지 않는다
      k.y = clamp(k.y, Math.max(topAt(k.x), HUD_TOP - 16) + 16, Math.min(botAt(k.x), HUD_BOT + 16) - 16);
      if (k.x < -20) { k.dead = true; continue; }
      if (p.dead > 0 || Math.abs(k.x - p.x) > 28 || Math.abs(k.y - p.y) > 22) continue;
      k.dead = true;
      score += 50;
      if (k.kind === 'capsule') { cursor = (cursor + 1) % BAR.length; sfx.pickup(); }   // 캡슐: 커서가 오른쪽으로 한 칸
      else {
        const c = crystalColor(k);
        if (!pod) summonPod(c);                                    // 크리스탈: 포드 소환, 색 전환, 같은 색이면 LV +1
        else if (pod.color === c) pod.lv = Math.min(3, pod.lv + 1);
        else pod.color = c;
        sfx.crystal();
      }
    }
  }
  const crystalColor = k => ORDER[Math.floor(k.t / CRYSTAL_CYCLE) % 3];   // 2.2초마다 빨강 → 파랑 → 노랑

  function update(dt) {
    T += dt;
    if (mode === 'rush') rushTime += dt;
    for (const s of stars) { s.x -= STAR[s.l].v * dt; if (s.x < 0) { s.x += W; s.y = rand(0, H); } }
    updateTerrain(dt);
    targets = enemies.concat(boss && boss.dying <= 0 ? boss.parts : []).filter(t => !t.dead);
    updatePlayer(dt);
    updatePod(dt);
    if (state === 'inter') updateInter(dt);
    else if (boss) updateBoss(dt);
    else if (mode === 'arcade') updateStage(dt);
    updateEnemies(dt);
    updateShots(dt);
    updateBullets(dt);
    updateHazards(dt);
    updatePickups(dt);
    const p = player;
    if (p.dead <= 0 && p.inv <= 0) for (const t of targets) if (!t.dead && overlap(p.x, p.y, CORE_R + 3, t)) { die(); break; }
    for (const q of particles) { q.x += q.vx * dt; q.y += q.vy * dt; q.life -= dt; }
    for (const q of popups) { q.y -= 30 * dt; q.t -= dt; }
    if (banner && (banner.t -= dt) <= 0) banner = null;
    shots = shots.filter(s => !s.dead); ebul = ebul.filter(b => !b.dead); enemies = enemies.filter(e => !e.dead);
    hazards = hazards.filter(h => !h.dead); pickups = pickups.filter(k => !k.dead);
    particles = particles.filter(q => q.life > 0); popups = popups.filter(q => q.t > 0);
  }

  // ── 그리기 ──
  function poly(a) {
    g.beginPath();
    g.moveTo(a[0], a[1]);
    for (let i = 2; i < a.length; i += 2) g.lineTo(a[i], a[i + 1]);
    g.closePath();
    g.fill();
  }
  function line(pts, color, width) {
    g.beginPath();
    pts.forEach((q, i) => (i ? g.lineTo(q.x, q.y) : g.moveTo(q.x, q.y)));
    g.strokeStyle = color; g.lineWidth = width; g.lineJoin = 'round'; g.lineCap = 'round';
    g.stroke();
  }
  function drawTerrain() {
    const st = terrain.style, fill = st === 'metal' ? '#1c2740' : st === 'rail' ? '#2a2420' : '#3b2f2a', edge = st === 'metal' ? '#4da3ff' : st === 'rail' ? '#ffb347' : '#7a6456';
    for (const [arr, base, s] of [[terrain.top, 0, 1], [terrain.bot, H, -1]]) {
      if (arr.every(v => v === base)) continue;
      const pts = arr.map((v, i) => ({ x: i * COL - terrain.off, y: v }));
      g.beginPath();
      g.moveTo(-COL, base);
      for (const q of pts) g.lineTo(q.x, q.y);
      g.lineTo(W + COL, base);
      g.closePath();
      g.fillStyle = fill; g.fill();
      line(pts, edge, st === 'rock' ? 2 : 3);
      if (st !== 'rock') line(pts.map(q => ({ x: q.x, y: q.y - s * 7 })), st === 'metal' ? '#2e4a80' : '#5a4636', 2);
    }
  }
  function drawShip(x, y) {
    g.save();
    g.translate(x, y);
    g.fillStyle = '#ffb347'; poly([-17, -3, -23 - Math.random() * 7, 0, -17, 3]);
    g.fillStyle = '#5b6ee0'; poly([-2, -5, -13, -11, -18, -6, -18, 6, -13, 11, -2, 5]);
    g.fillStyle = '#e4eaff'; poly([19, 0, 4, -6, -15, -5, -15, 5, 4, 6]);
    g.fillStyle = '#38e0d0'; g.beginPath(); g.ellipse(4, -1, 6, 3, 0, 0, Math.PI * 2); g.fill();
    g.restore();
  }
  function drawPod(q) {
    const r = POD_R[q.lv - 1];
    if (q.state === 'RECALLING') line([{ x: q.x, y: q.y }, { x: player.x, y: player.y }], 'rgba(120, 220, 255, .5)', 2);   // 견인 궤적
    g.fillStyle = '#2b3350'; g.beginPath(); g.arc(q.x, q.y, r, 0, Math.PI * 2); g.fill();
    g.strokeStyle = '#aab6e8'; g.lineWidth = 2; g.stroke();
    g.fillStyle = COLOR[q.color]; g.beginPath(); g.arc(q.x, q.y, r * 0.5, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#fff'; g.beginPath(); g.arc(q.x - r * 0.15, q.y - r * 0.15, r * 0.16, 0, Math.PI * 2); g.fill();
    g.strokeStyle = COLOR[q.color]; g.lineWidth = 3;
    for (const a of [0, Math.PI]) { g.beginPath(); g.arc(q.x, q.y, r + 3, q.spin + a, q.spin + a + 1.3); g.stroke(); }
  }
  function drawShot(s) {
    if (s.kind === 'helix') {
      const pts = [];
      for (let k = 0; k < 10; k++) { const x = s.x - Math.sign(s.vx) * k * 6; pts.push({ x, y: s.y0 + s.phase * 11 * Math.sin((x - s.x0) * 0.045) }); }
      line(pts, s.phase > 0 ? '#ff4d5e' : '#38e0d0', 3);
    } else if (s.kind === 'rebound') {
      const pts = s.pts.concat({ x: s.x, y: s.y });
      line(pts, '#4da3ff', 5); line(pts, '#e8f4ff', 1.5);
    } else if (s.kind === 'ground') {
      for (let i = 1; i < s.pts.length; i++) line([s.pts[i - 1], s.pts[i]], i % 2 ? '#ffd23c' : '#ff9a2e', 1 + i);
      g.fillStyle = '#fff6c2'; g.beginPath(); g.arc(s.x, s.y, 4, 0, Math.PI * 2); g.fill();
    } else if (s.kind === 'wave') {
      g.fillStyle = s.lv === 2 ? 'rgba(255, 200, 60, .55)' : 'rgba(90, 170, 255, .6)';
      g.beginPath(); g.ellipse(s.x - s.r * 0.4, s.y, s.r * 1.5, s.r, 0, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#fff'; g.beginPath(); g.ellipse(s.x, s.y, s.r * 0.8, s.r * 0.6, 0, 0, Math.PI * 2); g.fill();
    } else if (s.kind === 'missile') {
      g.fillStyle = '#ffb347'; g.fillRect(s.x - 9, s.y - 1, 4, 2);
      g.fillStyle = '#cfd6ee'; g.fillRect(s.x - 5, s.y - 2, 10, 4);
    } else { g.fillStyle = s.kind === 'podshot' ? '#9fe8ff' : '#fff2a8'; g.fillRect(s.x - 7, s.y - 1.5, 12, 3); }
  }
  function drawEnemy(e) {
    const f = e.flash > 0;
    g.save();
    g.translate(e.x, e.y);
    if (e.type === 'wave') { g.fillStyle = f ? '#fff' : '#ff6ad5'; poly([-14, 0, 0, -10, 14, -5, 7, 0, 14, 5, 0, 10]); g.fillStyle = '#3a1140'; g.fillRect(-6, -2, 6, 4); }
    else if (e.type === 'carrier') { g.fillStyle = f ? '#fff' : '#e0453a'; GR.rr(g, -20, -13, 40, 26, 7); g.fill(); g.fillStyle = '#ffd23c'; g.fillRect(-8, -5, 16, 10); g.fillStyle = '#7a1f1a'; g.fillRect(-20, -3, 6, 6); }
    else if (e.type === 'turret') { g.fillStyle = f ? '#fff' : '#8b93a8'; g.beginPath(); g.arc(0, e.side * 6, 12, 0, Math.PI * 2); g.fill(); const a = aim(e.x, e.y); g.strokeStyle = '#d5dbe8'; g.lineWidth = 4; g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.cos(a) * 14, Math.sin(a) * 14); g.stroke(); }
    else if (e.type === 'cruiser') { g.fillStyle = f ? '#fff' : '#6d58c7'; poly([-40, 0, -24, -22, 30, -24, 40, -10, 40, 10, 30, 24, -24, 22]); g.fillStyle = '#2a2158'; g.fillRect(-14, -12, 36, 24); g.fillStyle = '#ff7a3c'; g.fillRect(-34, -4, 10, 8); }
    else if (e.type === 'supply') { g.fillStyle = f ? '#fff' : '#3fbf78'; GR.rr(g, -15, -10, 30, 20, 6); g.fill(); g.fillStyle = '#eafff2'; g.fillRect(-3, -7, 6, 14); g.fillRect(-9, -2, 18, 4); }
    else { g.fillStyle = f ? '#fff' : '#4da3ff'; poly([-12, 0, 0, -12, 12, 0, 0, 12]); g.fillStyle = '#0c1a3a'; g.fillRect(-4, -4, 8, 8); }
    g.restore();
  }
  function drawBoss(b) {
    const blink = b.dying > 0 && Math.floor(b.dying * 12) % 2;
    g.save();
    g.translate(b.x, b.y);
    g.fillStyle = blink ? '#fff' : '#39415e';
    if (b.i === 0) poly([-48, -64, 72, -64, 100, -28, 100, 28, 72, 64, -48, 64, -48, 30, 6, 30, 6, -30, -48, -30]);   // 왼쪽이 뚫린 선체
    else if (b.i === 1) { poly([-48, -40, 30, -40, 70, -14, 70, 14, 30, 40, -48, 40]); g.fillStyle = '#2a3150'; poly([-6, -40, 34, -84, 44, -74, 30, -40]); poly([-6, 40, 34, 84, 44, 74, 30, 40]); }
    else { g.fillStyle = b.open > 0 ? '#5a3030' : '#39415e'; g.beginPath(); g.arc(0, 0, 56, 0, Math.PI * 2); g.fill(); }
    g.restore();
    for (const q of b.parts) {
      if (q.dead || q.kind === 'hull') continue;
      const f = q.flash > 0 || blink, x = q.x - q.hw, y = q.y - q.hh, w = q.hw * 2, h = q.hh * 2;
      if (q.kind === 'barrier') { g.fillStyle = f ? '#fff' : `rgba(90, 230, 255, ${0.35 + 0.5 * q.hp / q.max})`; g.fillRect(x, y, w, h); }
      else if (q.kind === 'shield') { g.fillStyle = f ? '#fff' : '#8b93a8'; GR.rr(g, x, y, w, h, 5); g.fill(); g.fillStyle = '#4da3ff'; g.fillRect(x + 2, y + 10, 3, h - 20); }
      else if (q.kind === 'turret') { g.fillStyle = f ? '#fff' : '#6b7391'; GR.rr(g, x, y, w, h, 6); g.fill(); g.fillStyle = '#d5dbe8'; g.fillRect(x - 10, q.y - 3, 14, 6); }
      else if (q.kind === 'lip') { g.fillStyle = '#8b93a8'; g.fillRect(x, y, w, h); }
      else if (q.kind === 'gen') { g.fillStyle = f ? '#fff' : '#5a4636'; GR.rr(g, x, y, w, h, 4); g.fill(); g.fillStyle = '#ffd23c'; poly([q.x + 2, y + 4, q.x - 6, q.y + 2, q.x, q.y + 2, q.x - 2, y + h - 4, q.x + 6, q.y - 2, q.x, q.y - 2]); }
      else {                                                       // core: 약점 색으로 빛난다
        const pulse = 0.75 + 0.25 * Math.sin(T * 8), shut = b.i === 2 && b.open <= 0;
        g.fillStyle = f ? '#fff' : shut ? '#59607a' : COLOR[b.def.weak];
        g.globalAlpha = f ? 1 : pulse;
        g.beginPath(); g.ellipse(q.x, q.y, q.hw, q.hh, 0, 0, Math.PI * 2); g.fill();
        g.globalAlpha = 1;
        g.fillStyle = '#fff'; g.beginPath(); g.arc(q.x, q.y, Math.min(q.hw, q.hh) * 0.3, 0, Math.PI * 2); g.fill();
        if (shut) { g.strokeStyle = 'rgba(120, 220, 255, .8)'; g.lineWidth = 3; g.beginPath(); g.arc(q.x, q.y, 50, 0, Math.PI * 2); g.stroke(); }   // 방어막
      }
    }
  }
  function drawHazard(h) {
    const warn = h.t < h.warn, t = warn && h.tele ? h.tele : h, x = t.x - t.hw, y = t.y - t.hh, w = t.hw * 2, hh = t.hh * 2;
    if (warn) {                                                    // 예고: 깜빡이는 조준선·영역
      g.fillStyle = h.kind === 'mega' ? 'rgba(255, 60, 60, .16)' : h.kind === 'bolt' ? 'rgba(255, 210, 60, .16)' : 'rgba(110, 190, 255, .16)';
      if (Math.floor(h.t * 10) % 2) g.fillRect(x, y, w, hh);
      g.fillStyle = h.kind === 'mega' ? '#ff4d5e' : h.kind === 'bolt' ? '#ffd23c' : '#7ad1ff';
      if (h.kind === 'bolt') g.fillRect(t.x - 1, y, 2, hh); else g.fillRect(x, t.y - 1, w, 2);
    } else if (h.kind === 'mega') { g.fillStyle = '#ff4d5e'; g.fillRect(x, y, w, hh); g.fillStyle = '#fff'; g.fillRect(x, y + 12, w, hh - 24); }
    else if (h.kind === 'shock') { g.fillStyle = 'rgba(110, 190, 255, .6)'; g.fillRect(x, y, w, hh); g.fillStyle = '#fff'; g.fillRect(h.x - 4, y, 8, hh); }
    else if (h.kind === 'bolt') {
      const pts = [];
      for (let k = 0; k <= 12; k++) pts.push({ x: h.x + (k % 2 ? 8 : -8) * Math.random(), y: y + hh * k / 12 });
      line(pts, '#ffd23c', 6); line(pts, '#fff', 2);
    } else { g.fillStyle = '#d04dff'; g.beginPath(); g.ellipse(h.x, h.y, h.hw, h.hh, 0, 0, Math.PI * 2); g.fill(); g.fillStyle = '#ffd6ff'; g.beginPath(); g.ellipse(h.x - 6, h.y, h.hw * 0.5, h.hh * 0.5, 0, 0, Math.PI * 2); g.fill(); }
  }
  function badge(x, y, text, color) {                              // 색상 배지
    g.font = `bold 11px ${FONT}`;
    const w = g.measureText(text).width + 10;
    g.fillStyle = color; GR.rr(g, x, y - 7, w, 14, 4); g.fill();
    g.fillStyle = '#10142a'; g.textAlign = 'left'; g.fillText(text, x + 5, y + 1);
    return w;
  }
  function drawHud() {
    g.textBaseline = 'middle';
    g.fillStyle = 'rgba(6, 8, 20, .72)';
    g.fillRect(0, 0, W, 22); g.fillRect(0, 450, W, 30);
    g.font = `bold 12px ${FONT}`; g.textAlign = 'left'; g.fillStyle = '#e8eeff';
    g.fillText('SCORE ' + String(score).padStart(7, '0'), 12, 11);
    for (let i = 0; i < lives; i++) { g.fillStyle = '#e4eaff'; poly([128 + i * 18, 11, 118 + i * 18, 6, 116 + i * 18, 16]); }   // 남은 목숨
    g.fillStyle = '#9fb4e8'; g.font = `bold 12px ${FONT}`;
    const pt = !pod ? 'NO POD' : `POD${pod.lv} ${pod.state === 'DOCKED_FRONT' ? 'FRONT' : pod.state === 'DOCKED_REAR' ? 'REAR' : 'DETACHED'}`;
    g.fillText(pt, 186, 11);
    let x = 186 + g.measureText(pt).width + 6;
    if (pod) x += badge(x, 11, `[${CNAME[pod.color]}]`, COLOR[pod.color]) + 8;
    g.font = `bold 12px ${FONT}`; g.fillStyle = sfx.muted ? '#ff7a7a' : '#7f8fc9'; g.textAlign = 'left';
    g.fillText(sfx.muted ? 'M:OFF' : 'M:ON', Math.max(x, 372), 11);
    g.textAlign = 'right'; g.fillStyle = '#e8eeff';
    if (mode === 'arcade') g.fillText(`STAGE ${stage}   HIGH ${String(Math.max(best, score)).padStart(7, '0')}`, W - 12, 11);
    else g.fillText(`BOSS ${Math.min(3, (inter && inter.kind === 'boss' ? inter.idx : rushIdx) + 1)}/3  ${fmtTime(Math.round(rushTime * 1000))}  BEST ${bestRush ? fmtTime(bestRush) : '--:--.---'}`, W - 12, 11);

    if (boss) {                                                    // 보스 이름, 체력, 약점 색
      const k = clamp(bossHp(boss) / boss.max, 0, 1);
      g.fillStyle = 'rgba(6, 8, 20, .72)'; g.fillRect(150, 24, 500, 20);
      g.font = `bold 11px ${FONT}`; g.textAlign = 'right'; g.fillStyle = '#e8eeff'; g.fillText(boss.def.name, 316, 34);
      g.fillStyle = '#1a2040'; g.fillRect(324, 29, 230, 10);
      g.fillStyle = k > 0.5 ? '#5fe07a' : '#ff8a3c'; g.fillRect(324, 29, 230 * k, 10);
      g.strokeStyle = '#8fa0e0'; g.lineWidth = 1; g.strokeRect(324, 29, 230, 10);
      badge(562, 34, 'WEAK ' + CNAME[boss.def.weak], COLOR[boss.def.weak]);
    }

    const c = charge();                                            // 차지 게이지: 1단계 파랑 → MAX 황금 깜빡임
    g.font = `bold 12px ${FONT}`; g.textAlign = 'left'; g.fillStyle = '#9fb4e8'; g.fillText('BEAM', 12, 465);
    g.fillStyle = '#1a2040'; g.fillRect(52, 459, 190, 12);
    g.fillStyle = c >= 1 ? (Math.floor(T * 10) % 2 ? '#ffd23c' : '#fff3b0') : c >= CHARGE_LV1 ? '#4da3ff' : '#2c5c9c';
    g.fillRect(52, 459, 190 * c, 12);
    g.strokeStyle = '#8fa0e0'; g.lineWidth = 1; g.strokeRect(52, 459, 190, 12);
    g.fillStyle = '#8fa0e0'; g.fillRect(52 + 190 * CHARGE_LV1, 456, 1, 18);
    for (let i = 0; i < BAR.length; i++) {                         // 파워업 선택 바
      const bx = 300 + i * 98, on = i === cursor, max = barMax(i);
      g.fillStyle = on ? '#ff9a2e' : '#1a2040'; g.fillRect(bx, 455, 96, 20);
      g.strokeStyle = on ? '#ffe2a8' : '#5a6ab0'; g.lineWidth = 1; g.strokeRect(bx + 0.5, 455.5, 95, 19);
      g.fillStyle = on ? '#10142a' : max ? '#5a6ab0' : '#c9d4ff'; g.textAlign = 'center';
      g.fillText(max ? 'MAX' : BAR[i], bx + 48, 465);
    }
  }
  function drawCenter() {
    g.textAlign = 'center'; g.textBaseline = 'middle';
    if (inter && inter.t >= EXPLODE && inter.kind === 'boss') {
      const d = BOSSES[inter.idx];
      if (Math.floor(inter.t * 6) % 2) { g.font = `bold 34px ${FONT}`; g.fillStyle = '#ff4d5e'; g.fillText(mode === 'rush' ? `BOSS ${inter.idx + 1}/3 WARNING!` : 'WARNING!', W / 2, 190); }
      g.font = `bold 22px ${FONT}`; g.fillStyle = '#fff'; g.fillText(d.name, W / 2, 236);
      g.font = `bold 16px ${FONT}`; g.fillStyle = COLOR[d.weak]; g.fillText('TIP: ' + d.tip, W / 2, 268);
    } else if (inter && inter.kind === 'stage') { g.font = `bold 30px ${FONT}`; g.fillStyle = '#ffd23c'; g.fillText(`STAGE ${stage} CLEAR`, W / 2, 220); }
    else if (banner) { g.font = `bold 30px ${FONT}`; g.fillStyle = '#e8eeff'; g.fillText(banner.text, W / 2, 220); }
  }
  function draw() {
    if (!player) return;
    g.fillStyle = '#060814'; g.fillRect(0, 0, W, H);
    for (const s of stars) { g.fillStyle = STAR[s.l].c; g.fillRect(s.x, s.y, s.l + 1, s.l + 1); }
    drawTerrain();
    for (const h of hazards) drawHazard(h);
    for (const k of pickups) {
      if (k.kind === 'capsule') { g.fillStyle = '#ff9a2e'; GR.rr(g, k.x - 12, k.y - 8, 24, 16, 8); g.fill(); g.fillStyle = '#fff'; g.font = `bold 11px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('P', k.x, k.y + 1); }
      else { g.fillStyle = COLOR[crystalColor(k)]; poly([k.x, k.y - 13, k.x + 10, k.y, k.x, k.y + 13, k.x - 10, k.y]); g.fillStyle = 'rgba(255, 255, 255, .7)'; poly([k.x, k.y - 7, k.x + 4, k.y, k.x, k.y + 3, k.x - 4, k.y]); }
    }
    for (const e of enemies) drawEnemy(e);
    if (boss) drawBoss(boss);
    for (const s of shots) drawShot(s);
    const p = player;
    if (p.dead <= 0) {
      for (let i = 0; i < drones; i++) { const d = dronePos(i); g.fillStyle = '#ff9a2e'; g.beginPath(); g.ellipse(d.x, d.y, 9, 6, 0, 0, Math.PI * 2); g.fill(); g.fillStyle = '#fff3b0'; g.beginPath(); g.ellipse(d.x + 2, d.y - 1, 4, 2.5, 0, 0, Math.PI * 2); g.fill(); }
      if (p.inv <= 0 || Math.floor(T * 14) % 2) drawShip(p.x, p.y);
      if (p.charging) { g.fillStyle = charge() >= 1 ? '#ffd23c' : '#7ad1ff'; g.beginPath(); g.arc(p.x + 24, p.y, 3 + charge() * 8, 0, Math.PI * 2); g.fill(); }
    }
    if (pod) drawPod(pod);
    for (const b of ebul) {
      if (b.beam) { g.fillStyle = '#ff7a7a'; g.fillRect(b.x - 4, b.y - 2, 26, 4); g.fillStyle = '#fff'; g.fillRect(b.x - 2, b.y - 1, 20, 2); continue; }
      g.fillStyle = b.plasma ? '#4da3ff' : '#ff9a5c'; g.beginPath(); g.arc(b.x, b.y, b.r, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#fff'; g.beginPath(); g.arc(b.x, b.y, b.r * 0.45, 0, Math.PI * 2); g.fill();
    }
    for (const q of particles) { g.fillStyle = q.c; g.fillRect(q.x - 2, q.y - 2, 4, 4); }
    g.font = `bold 13px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle';
    for (const q of popups) { g.fillStyle = q.color; g.fillText(q.text, q.x, q.y); }
    drawHud();
    drawCenter();
  }
  function frame(ts) {
    const dt = Math.min(DT_MAX, (ts - lastTs) / 1000 || 0);        // 프레임 시간 기준 이동, 최대 0.05초
    lastTs = ts;
    if (live()) update(dt);
    draw();
    requestAnimationFrame(frame);
  }

  // ── 화면 전환 ──
  function setPaused(on) {
    if (on ? !live() : state !== 'paused') return;
    if (on) { resumeTo = state; state = 'paused'; cancelCharge(); keys.clear(); }
    else state = resumeTo;
    GR.show('popPause', on);
  }
  function setMuted(m) { sfx.setMuted(m); $('btnMute').textContent = m ? '🔇' : '🔊'; }
  function toMenu() {
    state = 'menu';
    cancelCharge();
    $('bestArcade').textContent = best;
    $('bestRush').textContent = bestRush ? fmtTime(bestRush) : '--:--.---';
    ['popPause', 'popOver', 'popClear'].forEach(id => GR.show(id, false));
    GR.show('popMenu', true);
  }

  // ── 입력 ──
  const MOVE = { ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right' };
  const nextColor = () => { if (pod) setColor(ORDER[(ORDER.indexOf(pod.color) + 1) % 3]); };
  addEventListener('keydown', e => {
    const k = e.code;
    if (k.startsWith('Arrow') || k === 'Space') e.preventDefault(); // 페이지 스크롤 방지
    if (e.repeat) return;
    sfx.unlock();
    if (MOVE[k]) keys.add(MOVE[k]);
    else if (k === 'KeyM') setMuted(!sfx.muted);
    else if (k === 'KeyP' || k === 'Escape') setPaused(state !== 'paused');
    else if (state === 'menu') { if (k === 'Enter' || k === 'Space') startGame(mode); }
    else if (k === 'KeyZ' || k === 'Space') fireDown();
    else if (k === 'KeyX' || k === 'ShiftLeft' || k === 'ShiftRight') activate();
    else if (k === 'KeyC') togglePod();
    else if (k === 'KeyV') nextColor();
    else if (k === 'Digit1' || k === 'Digit2' || k === 'Digit3') setColor(ORDER[k[5] - 1]);
  });
  addEventListener('keyup', e => {
    if (MOVE[e.code]) keys.delete(MOVE[e.code]);
    else if (e.code === 'KeyZ' || e.code === 'Space') fireUp();
  });
  addEventListener('blur', () => { keys.clear(); cancelCharge(); });

  const ACT = { fire: [fireDown, fireUp], power: [activate], pod: [togglePod], color: [nextColor] };
  document.querySelectorAll('[data-act]').forEach(el => GR.hold(el, () => { sfx.unlock(); ACT[el.dataset.act][0](); }, ACT[el.dataset.act][1]));
  const pad = $('stick'), knob = pad.firstElementChild;
  const setStick = e => {                                          // 터치 스틱: 누른 방향과 거리만큼 움직인다
    const r = pad.getBoundingClientRect(), dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2), d = Math.hypot(dx, dy), k = Math.min(1, d / 36);
    stick = d < 8 ? { x: 0, y: 0 } : { x: dx / d * k, y: dy / d * k };
    knob.style.transform = `translate(${clamp(dx, -34, 34)}px, ${clamp(dy, -34, 34)}px)`;
  };
  const endStick = () => { stick = { x: 0, y: 0 }; knob.style.transform = ''; };
  pad.addEventListener('pointerdown', e => { e.preventDefault(); pad.setPointerCapture(e.pointerId); sfx.unlock(); setStick(e); });
  pad.addEventListener('pointermove', e => { if (pad.hasPointerCapture(e.pointerId)) setStick(e); });
  pad.addEventListener('pointerup', endStick);
  pad.addEventListener('pointercancel', endStick);

  document.querySelectorAll('[data-mode]').forEach(el => {
    el.onclick = () => {
      mode = el.dataset.mode;
      document.querySelectorAll('[data-mode]').forEach(b => b.classList.toggle('on', b === el));
    };
  });
  $('btnStart').onclick = () => startGame(mode);
  $('btnPause').onclick = () => setPaused(true);
  $('btnResume').onclick = () => setPaused(false);
  $('btnMute').onclick = () => setMuted(!sfx.muted);
  document.querySelectorAll('[data-restart]').forEach(el => { el.onclick = () => startGame(mode); });
  document.querySelectorAll('[data-menu]').forEach(el => { el.onclick = toMenu; });

  reset();
  setMuted(sfx.muted);
  toMenu();
  requestAnimationFrame(frame);
})();
