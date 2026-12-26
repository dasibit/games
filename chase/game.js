// 야간 추격전: 어두운 미로에서 깃발 10개를 모으고, 연막으로 추격차를 따돌린다
(() => {
  const $ = id => document.getElementById(id);
  const TILE = 32, VIEW = 480, MW = 30, MH = 40, FONT = "'Jua', sans-serif";
  const DIRS = [[0, -1], [1, 0], [0, 1], [-1, 0]];            // 0 위, 1 오른쪽, 2 아래, 3 왼쪽
  const KEY_DIR = { up: 0, right: 1, down: 2, left: 3 };
  const CUTS = 40, PLAZAS = 18;                                // 막는 도로 구간 수, 광장 수
  const SPEED = 6, EMPTY_SPEED = 0.4;                          // 내 차 속도(칸/초), 연료가 없을 때 비율
  const FUEL_TIME = 60, LOW_FUEL = 20, RESPAWN_FUEL = 30;
  const SMOKE_COST = 5, SMOKE_COOL = 0.25, SMOKE_LIFE = 3, SPIN_TIME = 2.5;
  const FLAGS = 10, LUCKY_FUEL = 30, LUCKY_SCORE = 500;
  const ENEMY_MAX = 6, ENEMY_FAR = 12, SECOND_BEST = 0.2;
  const RESPAWN = 1.5, HIT = 0.6, CLEAR_WAIT = 1.2;
  const CONE = 55 * Math.PI / 180, CONE_LEN = 240, NEAR = 74;  // 내 헤드라이트 각도·길이, 근거리 시야
  const FOE_CONE = 30 * Math.PI / 180, FOE_LEN = 128, FLAG_GLOW = 18, TURN_TIME = 0.08;
  const RK = 6;                                                // 레이더: 한 칸 6px
  const FLAG_COLOR = { N: '#ffd23f', S: '#35e0ff', L: '#ff6ad5' };

  // ── 소리: Web Audio API로 합성하는 8비트 효과음 ──
  class Sfx {
    constructor() { this.ctx = null; this.eng = null; this.muted = GR.store.get('chase.mute', false); }

    // 브라우저 자동 재생 차단 때문에 첫 입력 때 만들거나 다시 켠다
    unlock() {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!this.ctx && AC) {
        const c = this.ctx = new AC();
        this.out = c.createGain();
        this.out.gain.value = this.muted ? 0 : 1;
        this.out.connect(c.destination);
        this.buf = c.createBuffer(1, c.sampleRate, c.sampleRate);        // 화이트 노이즈 1초
        const d = this.buf.getChannelData(0);
        for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      }
      if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
    }

    // 음 하나: f0에서 f1로 변하고, 끝은 지수 감쇠로 부드럽게 줄인다
    tone(type, f0, f1, at, dur, vol) {
      if (!this.ctx) return;
      const c = this.ctx, t = c.currentTime + at, o = c.createOscillator(), g = c.createGain();
      o.type = type;
      o.frequency.setValueAtTime(f0, t);
      if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + dur);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g).connect(this.out);
      o.start(t);
      o.stop(t + dur + 0.02);
    }

    // 저역 통과 필터를 거친 화이트 노이즈
    noise(at, dur, vol, f0, f1) {
      if (!this.ctx) return;
      const c = this.ctx, t = c.currentTime + at, src = c.createBufferSource(), lp = c.createBiquadFilter(), g = c.createGain();
      src.buffer = this.buf;
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(f0, t);
      lp.frequency.exponentialRampToValueAtTime(f1, t + dur);
      g.gain.setValueAtTime(vol, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      src.connect(lp).connect(g).connect(this.out);
      src.start(t);
      src.stop(t + dur + 0.02);
    }

    melody(type, notes, step, vol) { notes.forEach((f, i) => this.tone(type, f, f, i * step, step * 0.95, vol)); }

    smoke() { this.noise(0, 0.28, 0.5, 900, 180); this.tone('square', 170, 55, 0, 0.26, 0.2); }
    spin() { this.melody('square', [880, 1175, 880, 1175, 784, 1047], 0.07, 0.12); }
    flag(n) { const f = 523.25 * 2 ** (Math.min(n, 12) / 12); this.melody('square', [f, f * 1.5], 0.08, 0.16); }   // 모을수록 반음씩 높아짐
    fanfare() { this.melody('square', [523, 659, 784, 1047], 0.09, 0.18); }
    warn() { this.tone('square', 1320, 1320, 0, 0.14, 0.14); }
    crash() { this.noise(0, 0.7, 0.7, 1800, 80); this.tone('sawtooth', 90, 28, 0, 0.6, 0.45); }
    clear() { this.melody('square', [523, 659, 784, 1047, 784, 1047, 1319], 0.11, 0.18); }
    over() { this.melody('triangle', [523, 494, 440, 392, 330, 262], 0.16, 0.3); }

    // 주행 엔진음: 플레이 중에만 켜고, 그 밖의 상태나 음소거에서는 바로 끈다
    engine(on, slow) {
      const c = this.ctx;
      on = on && !this.muted && !!c;
      if (on && !this.eng) {
        const o = c.createOscillator(), lfo = c.createOscillator(), depth = c.createGain(), g = c.createGain();
        o.type = 'triangle';
        lfo.type = 'square';
        lfo.frequency.value = 13;
        depth.gain.value = 0.035;
        g.gain.value = 0.08;
        lfo.connect(depth).connect(g.gain);
        o.connect(g).connect(this.out);
        o.start();
        lfo.start();
        this.eng = { o, lfo, depth, g };
      } else if (!on && this.eng) {
        const { o, lfo, depth, g } = this.eng, t = c.currentTime;
        depth.disconnect();
        g.gain.setTargetAtTime(0.0001, t, 0.01);
        o.stop(t + 0.06);
        lfo.stop(t + 0.06);
        this.eng = null;
      }
      if (this.eng) this.eng.o.frequency.value = slow ? 60 : 92;
    }

    setMuted(m) {
      this.muted = m;
      GR.store.set('chase.mute', m);
      if (this.ctx) this.out.gain.setTargetAtTime(m ? 0 : 1, this.ctx.currentTime, 0.01);
      if (m) this.engine(false);
    }
  }
  const sfx = new Sfx();

  // ── 상태 ──
  let map, rocks, flags, foes = [], smokes = [], particles = [], texts = [], pl = null, startAt;
  let state = 'ready';     // ready | playing | paused | crash | clear | over
  let round = 1, score = 0, lives = 3, best = GR.store.get('chase.best', 0);
  let fuel = 100, collected = 0, mult = 1, foeSpeed = 0;
  let cool = 0, wait = 0, beep = 0, clock = 0, last = 0, overAt = 0, bonusBase = 0, bonusFuel = 0;

  const idx = (x, y) => y * MW + x;
  const road = (x, y) => x >= 0 && y >= 0 && x < MW && y < MH && map[idx(x, y)] === 1;
  const open = (x, y) => road(x, y) && !rocks.has(idx(x, y));                    // 바위가 없는 도로
  const exits = (x, y, ok) => DIRS.filter(([dx, dy]) => ok(x + dx, y + dy)).length;
  const rnd = n => Math.floor(Math.random() * n);
  const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = rnd(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const man = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
  const near = (a, b, r) => Math.hypot(a.x - b.x, a.y - b.y) < r;
  const pos = c => ({ x: c.tx + DIRS[c.dir][0] * c.p, y: c.ty + DIRS[c.dir][1] * c.p });
  const dirAng = d => (d - 1) * Math.PI / 2;

  // ── 맵 ──
  // BFS: from에서 ok인 칸만 밟아 닿을 수 있는 칸
  function reach(from, ok) {
    const seen = new Uint8Array(MW * MH), q = [from];
    seen[idx(from.x, from.y)] = 1;
    for (let i = 0; i < q.length; i++) {
      for (const [dx, dy] of DIRS) {
        const x = q[i].x + dx, y = q[i].y + dy;
        if (ok(x, y) && !seen[idx(x, y)]) { seen[idx(x, y)] = 1; q.push({ x, y }); }
      }
    }
    return seen;
  }
  function allReached(from, ok) {
    const seen = reach(from, ok);
    for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) if (ok(x, y) && !seen[idx(x, y)]) return false;
    return true;
  }

  // 3칸·4칸 간격을 섞어 도로 줄 위치를 정한다 (1에서 시작해 맵 안쪽 끝에서 끝남)
  const roadLines = (n3, n4) => shuffle([...Array(n3).fill(3), ...Array(n4).fill(4)]).reduce((a, s) => [...a, a[a.length - 1] + s], [1]);
  const between = (a, b) => Array.from({ length: b - a - 1 }, (_, i) => a + 1 + i);

  // 도시 블록형 순환 미로: 격자 도로를 모두 뚫고, 막다른 길이 생기지 않는 구간만 골라 막는다
  function buildMap() {
    map = new Uint8Array(MW * MH);
    rocks = new Set();
    const xs = roadLines(5, 3), ys = roadLines(7, 4);          // 가로 1~28, 세로 1~38
    for (const y of ys) for (let x = 1; x <= MW - 2; x++) map[idx(x, y)] = 1;
    for (const x of xs) for (let y = 1; y <= MH - 2; y++) map[idx(x, y)] = 1;

    const segs = [];
    xs.forEach((x, i) => ys.forEach((y, j) => {
      if (i + 1 < xs.length) segs.push({ a: [x, y], b: [xs[i + 1], y], cells: between(x, xs[i + 1]).map(c => idx(c, y)) });
      if (j + 1 < ys.length) segs.push({ a: [x, y], b: [x, ys[j + 1]], cells: between(y, ys[j + 1]).map(c => idx(x, c)) });
    }));
    let cut = 0;
    for (const s of shuffle(segs)) {
      if (cut >= CUTS) break;
      if (exits(...s.a, road) <= 2 || exits(...s.b, road) <= 2) continue;       // 양 끝 교차로에 길이 2개 이상 남아야 한다
      s.cells.forEach(c => { map[c] = 0; });
      if (allReached({ x: xs[0], y: ys[0] }, road)) cut++;
      else s.cells.forEach(c => { map[c] = 1; });
    }

    // 광장: 네거리의 대각선 칸을 터서 바위를 돌아갈 수 있는 넓은 도로를 만든다
    const crossings = [];
    for (const x of xs.slice(1, -1)) for (const y of ys.slice(1, -1)) if (exits(x, y, road) === 4) crossings.push([x, y]);
    for (const [x, y] of shuffle(crossings).slice(0, PLAZAS)) {
      for (const dx of [-1, 1]) for (const dy of [-1, 1]) map[idx(x + dx, y + dy)] = 1;
    }
    return { xs, ys };
  }

  // 바위: 3면 이상 뚫린 칸에만, 놓아도 막다른 길과 고립 구역이 생기지 않을 때만
  function placeRocks(n) {
    const cands = [];
    for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) {
      if (road(x, y) && exits(x, y, road) >= 3 && man({ x, y }, startAt) >= 6) cands.push({ x, y });
    }
    for (const c of shuffle(cands)) {
      if (rocks.size >= n) break;
      if (exits(c.x, c.y, open) < 3) continue;
      rocks.add(idx(c.x, c.y));
      const fine = DIRS.every(([dx, dy]) => !open(c.x + dx, c.y + dy) || exits(c.x + dx, c.y + dy, open) >= 2) && allReached(startAt, open);
      if (!fine) rocks.delete(idx(c.x, c.y));
    }
  }

  // 깃발: 맵을 2x5 구역으로 나눠 구역마다 하나씩 → 고르게 퍼진다
  function placeFlags() {
    flags = [];
    const types = shuffle(['S', 'L', ...Array(FLAGS - 2).fill('N')]);
    for (let i = 0; i < FLAGS; i++) {
      const x0 = 1 + (i % 2) * 14, y0 = 1 + Math.floor(i / 2) * 8, cells = [];
      for (let y = y0; y < Math.min(y0 + 8, MH - 1); y++) for (let x = x0; x < x0 + 14; x++) {
        if (open(x, y) && man({ x, y }, startAt) >= 4) cells.push({ x, y });
      }
      if (cells.length) flags.push({ ...cells[rnd(cells.length)], type: types[i], got: false });
    }
  }

  // 출발점에서 모든 도로와 깃발에 닿을 수 있고, 막다른 길이 없는지 확인
  function verify() {
    if (flags.length !== FLAGS) return false;
    const seen = reach(startAt, open);
    for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) {
      if (open(x, y) && (!seen[idx(x, y)] || exits(x, y, open) < 2)) return false;
    }
    return flags.every(f => seen[idx(f.x, f.y)]);
  }

  function placeFoes(n) {
    const cands = [];
    for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) if (open(x, y) && man({ x, y }, startAt) >= ENEMY_FAR) cands.push({ x, y });
    foes = [];
    for (const c of shuffle(cands)) {
      if (foes.length >= n) break;
      if (foes.every(e => man(e.home, c) >= 4)) foes.push({ home: c });
    }
  }

  const car = (x, y) => {
    const dir = [0, 1, 3, 2].find(d => open(x + DIRS[d][0], y + DIRS[d][1]));
    return { tx: x, ty: y, dir, p: 0, want: -1, ang: dirAng(dir), spin: 0, immune: 0 };
  };

  // 차량 위치만 처음 자리로 (깃발·점수는 그대로)
  function resetCars() {
    pl = car(startAt.x, startAt.y);
    foes.forEach(e => Object.assign(e, car(e.home.x, e.home.y)));
    smokes = [];
    cool = 0;
  }

  function buildRound() {
    for (let i = 0; i < 30; i++) {
      const { xs, ys } = buildMap();
      startAt = { x: xs.reduce((a, b) => (Math.abs(b - 15) < Math.abs(a - 15) ? b : a)), y: ys[ys.length - 2] };
      placeRocks(1 + round * 2);                               // 1라운드 3개, 라운드마다 2개씩
      placeFlags();
      if (verify()) break;
    }
    placeFoes(Math.min(ENEMY_MAX, 1 + round));                 // 1라운드 2대, 라운드마다 1대씩
    foeSpeed = Math.min(SPEED - 0.4, 4.4 + 0.3 * (round - 1));
    fuel = 100; collected = 0; mult = 1; beep = 0;
    particles = []; texts = [];
    resetCars();
    paintRadarMap();
  }

  // ── 주행 ──
  // 칸 중앙에 닿을 때마다 choose로 다음 방향을 정하며 dist만큼 나아간다 → 항상 도로 중앙선 위
  function advance(c, dist, choose) {
    c.p += dist;
    while (c.p >= 1) {
      c.p -= 1;
      c.tx += DIRS[c.dir][0];
      c.ty += DIRS[c.dir][1];
      c.dir = choose(c);
    }
  }

  // 내 차: 예약한 방향이 열려 있으면 그쪽으로, 앞이 벽이면 열린 좌우로 자동 회전
  function steer(c) {
    const can = d => road(c.tx + DIRS[d][0], c.ty + DIRS[d][1]);
    if (c.want >= 0 && can(c.want)) { const d = c.want; c.want = -1; return d; }
    if (can(c.dir)) return c.dir;
    const l = (c.dir + 3) % 4, r = (c.dir + 1) % 4;
    if (can(l) && can(r)) return Math.random() < 0.5 ? l : r;
    return can(l) ? l : can(r) ? r : (c.dir + 2) % 4;
  }

  // 추격차: 후진을 뺀 열린 길 중 내 차와 가까워지는 쪽, 20%는 차선책 (한 줄로 뭉치지 않게)
  function chase(e) {
    const back = (e.dir + 2) % 4, p = pos(pl), tgt = { x: Math.round(p.x), y: Math.round(p.y) };
    const far = d => man({ x: e.tx + DIRS[d][0], y: e.ty + DIRS[d][1] }, tgt);
    const opts = [0, 1, 2, 3].filter(d => d !== back && open(e.tx + DIRS[d][0], e.ty + DIRS[d][1])).sort((a, b) => far(a) - far(b));
    if (!opts.length) return back;
    return opts.length > 1 && Math.random() < SECOND_BEST ? opts[1] : opts[0];
  }

  // 차체와 헤드라이트 각도가 진행 방향을 TURN_TIME에 걸쳐 따라 돈다
  function turnToward(c, dt) {
    let diff = dirAng(c.dir) - c.ang;
    diff = Math.atan2(Math.sin(diff), Math.cos(diff));
    const step = Math.PI / 2 / TURN_TIME * dt;
    c.ang += Math.max(-step, Math.min(step, diff));
  }

  function steerInput(d) {
    if (state !== 'playing') return;
    if (d === (pl.dir + 2) % 4) {                              // 후진은 같은 선 위라 바로 돈다
      pl.tx += DIRS[pl.dir][0];
      pl.ty += DIRS[pl.dir][1];
      pl.p = 1 - pl.p;
      pl.dir = d;
      pl.want = -1;
    } else pl.want = d === pl.dir ? -1 : d;                    // 다음 교차로에서 돌도록 예약
  }

  function burn(n) {
    const had = fuel;
    fuel = Math.max(0, fuel - n);
    if (had > LOW_FUEL && fuel <= LOW_FUEL) GR.buzz();
  }

  // 연막: 내 차 바로 뒤 칸 (뒤가 벽이면 내 칸)
  function smoke() {
    if (state !== 'playing' || cool > 0 || fuel <= 0) return;
    const p = pos(pl), x = Math.round(p.x), y = Math.round(p.y);
    const bx = x - DIRS[pl.dir][0], by = y - DIRS[pl.dir][1];
    smokes.push(road(bx, by) ? { x: bx, y: by, life: SMOKE_LIFE } : { x, y, life: SMOKE_LIFE });
    burn(SMOKE_COST);
    cool = SMOKE_COOL;
    sfx.smoke();
  }

  function collect(f) {
    f.got = true;
    const pts = (f.type === 'L' ? LUCKY_SCORE : 100 * (collected + 1)) * mult;
    score += pts;
    collected++;
    if (f.type === 'S') mult = 2;                              // 이후 깃발 점수 2배
    if (f.type === 'L') fuel = Math.min(100, fuel + LUCKY_FUEL);
    if (f.type === 'N') sfx.flag(collected); else sfx.fanfare();
    texts.push({ x: (f.x + 0.5) * TILE, y: f.y * TILE, text: '+' + pts, life: 0.9 });
    updateHud();
    if (collected === FLAGS) {
      state = 'clear';
      wait = CLEAR_WAIT;
      bonusBase = score;
      bonusFuel = fuel;
      smokes = [];
      sfx.clear();
    }
  }

  function crash() {
    state = 'crash';
    wait = RESPAWN;
    lives--;
    updateHud();
    GR.buzz(true);
    sfx.crash();
    const p = pos(pl);
    for (let i = 0; i < 28; i++) {
      const a = Math.random() * Math.PI * 2, v = 40 + Math.random() * 160;
      particles.push({ x: (p.x + 0.5) * TILE, y: (p.y + 0.5) * TILE, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0.5 + Math.random() * 0.6, c: ['#ffd23f', '#ff8a3d', '#fff'][i % 3] });
    }
  }

  function gameOver() {
    state = 'over';
    overAt = clock;
    $('overScore').textContent = score;
    $('overBest').textContent = best;
    GR.show('popOver', true);
    sfx.over();
  }

  function start() {
    sfx.unlock();
    score = 0; lives = 3; round = 1;
    buildRound();
    state = 'playing';
    updateHud();
    ['popStart', 'popPause', 'popOver'].forEach(id => GR.show(id, false));
  }

  function setPaused(on) {
    if (state !== (on ? 'playing' : 'paused')) return;
    state = on ? 'paused' : 'playing';
    GR.show('popPause', on);
  }

  function setMuted(m) {
    sfx.setMuted(m);
    $('btnMute').textContent = m ? '🔇' : '🔊';
  }

  function updateHud() {
    if (score > best) { best = score; GR.store.set('chase.best', best); }
    $('round').textContent = round;
    $('score').textContent = score;
    $('best').textContent = best;
    document.querySelectorAll('#lives svg').forEach((el, i) => el.classList.toggle('off', i >= lives));
  }

  function update(dt) {
    clock += dt;
    for (const p of particles) { p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt; }
    particles = particles.filter(p => p.life > 0);
    for (const t of texts) { t.y -= 30 * dt; t.life -= dt; }
    texts = texts.filter(t => t.life > 0);

    if (state === 'crash') {
      if ((wait -= dt) > 0) return;
      if (lives <= 0) return gameOver();
      resetCars();
      fuel = Math.max(fuel, RESPAWN_FUEL);
      state = 'playing';
      return;
    }
    if (state === 'clear') {                                   // 남은 연료를 점수로 바꾼 뒤 다음 라운드
      if (fuel > 0) {
        fuel = Math.max(0, fuel - 50 * dt);
        score = bonusBase + Math.round((bonusFuel - fuel) * 10);
        updateHud();
      } else if ((wait -= dt) <= 0) {
        round++;
        buildRound();
        state = 'playing';
        updateHud();
      }
      return;
    }
    if (state !== 'playing') return;

    cool -= dt;
    burn(100 / FUEL_TIME * dt);
    if (fuel > LOW_FUEL) beep = 0;
    else if ((beep -= dt) <= 0) { sfx.warn(); beep = 1.2; }

    advance(pl, SPEED * (fuel > 0 ? 1 : EMPTY_SPEED) * dt, steer);
    turnToward(pl, dt);
    const pp = pos(pl);

    for (const s of smokes) s.life -= dt;
    smokes = smokes.filter(s => s.life > 0);

    for (const f of flags) if (!f.got && near(pp, f, 0.5)) collect(f);
    if (state !== 'playing') return;

    for (const i of rocks) if (near(pp, { x: i % MW, y: Math.floor(i / MW) }, HIT)) return crash();

    for (const e of foes) {
      if (e.spin > 0) {                                        // 스핀: 제자리에서 돌고, 추격과 충돌 판정이 꺼진다
        e.ang += dt * 14;
        if ((e.spin -= dt) <= 0) { e.spin = 0; e.immune = 1; }
        continue;
      }
      if (e.immune > 0) e.immune -= dt;
      advance(e, foeSpeed * dt, chase);
      turnToward(e, dt);
      const ep = pos(e);
      if (e.immune <= 0 && smokes.some(s => near(ep, s, HIT))) { e.spin = SPIN_TIME; sfx.spin(); continue; }
      if (near(ep, pp, HIT)) return crash();
    }
  }

  // ── 그리기 ──
  const canvas = $('field');
  const ctx = GR.fitCanvas(canvas, VIEW, VIEW, () => draw());
  const dark = document.createElement('canvas');               // 어둠 레이어 (메인 캔버스와 따로)
  dark.width = dark.height = VIEW;
  const dctx = dark.getContext('2d');
  const radar = $('radar'), rctx = radar.getContext('2d');
  radar.width = MW * RK * 2;
  radar.height = MH * RK * 2;
  rctx.scale(2, 2);
  const radarMap = document.createElement('canvas');           // 레이더의 도로 그림 (라운드마다 한 번)
  radarMap.width = MW * RK;
  radarMap.height = MH * RK;

  function paintRadarMap() {
    const g = radarMap.getContext('2d');
    g.fillStyle = '#04150c';
    g.fillRect(0, 0, MW * RK, MH * RK);
    g.fillStyle = '#12482d';
    for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) if (road(x, y)) g.fillRect(x * RK, y * RK, RK, RK);
    g.fillStyle = 'rgba(90, 255, 170, .1)';
    for (let x = 0; x <= MW; x++) g.fillRect(x * RK, 0, 1, MH * RK);
    for (let y = 0; y <= MH; y++) g.fillRect(0, y * RK, MW * RK, 1);
  }

  function drawRadar() {
    rctx.drawImage(radarMap, 0, 0);
    const dot = (o, r, c) => { rctx.fillStyle = c; rctx.fillRect((o.x + 0.5) * RK - r, (o.y + 0.5) * RK - r, r * 2, r * 2); };
    const blink = Math.floor(clock * 4) % 2 === 0;
    for (const f of flags) if (!f.got && (f.type === 'N' || blink)) dot(f, 2, FLAG_COLOR[f.type]);
    for (const e of foes) dot(pos(e), 2.5, '#ff3b4e');
    dot(pos(pl), 3, '#4db8ff');
  }

  function drawFuel() {
    const el = $('fuel');
    el.style.width = fuel + '%';
    el.style.background = fuel > 50 ? '#3ddc6a' : fuel > LOW_FUEL ? '#ffd23f' : '#ff4d5e';
    $('fuelWarn').hidden = fuel > LOW_FUEL;
  }

  function drawCar(c, body, glass) {
    const p = pos(c);
    ctx.save();
    ctx.translate((p.x + 0.5) * TILE, (p.y + 0.5) * TILE);
    ctx.rotate(c.ang);
    ctx.fillStyle = '#0a0d16';                                 // 바퀴
    for (const [wx, wy] of [[-10, -11], [4, -11], [-10, 7], [4, 7]]) ctx.fillRect(wx, wy, 7, 4);
    GR.rr(ctx, -13, -8, 26, 16, 5);
    ctx.fillStyle = body;
    ctx.fill();
    ctx.fillStyle = glass;
    ctx.fillRect(-1, -6, 6, 12);
    ctx.fillStyle = '#fff6b0';                                 // 헤드라이트
    ctx.fillRect(11, -7, 3, 4);
    ctx.fillRect(11, 3, 3, 4);
    ctx.restore();
  }

  // 부채꼴 빛: g(메인 또는 어둠 레이어)에 색을 바꿔가며 그린다
  function cone(g, x, y, ang, width, len, rgb, a) {
    const grad = g.createRadialGradient(x, y, 0, x, y, len);
    grad.addColorStop(0, `rgba(${rgb},${a})`);
    grad.addColorStop(0.7, `rgba(${rgb},${a * 0.6})`);
    grad.addColorStop(1, `rgba(${rgb},0)`);
    g.fillStyle = grad;
    g.beginPath();
    g.moveTo(x, y);
    g.arc(x, y, len, ang - width / 2, ang + width / 2);
    g.closePath();
    g.fill();
  }
  // 어둠을 부채꼴로 뚫는다: 폭을 줄여가며 겹쳐서 가장자리가 부드럽다
  function cutCone(x, y, ang, width, len, a) {
    for (const [w, k] of [[1, 0.5], [0.8, 0.6], [0.6, 0.7]]) cone(dctx, x, y, ang, width * w, len, '0,0,0', a * k);
  }
  function cutSpot(x, y, r, a) {
    const grad = dctx.createRadialGradient(x, y, 0, x, y, r);
    grad.addColorStop(0, `rgba(0,0,0,${a})`);
    grad.addColorStop(0.6, `rgba(0,0,0,${a * 0.7})`);
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    dctx.fillStyle = grad;
    dctx.beginPath();
    dctx.arc(x, y, r, 0, Math.PI * 2);
    dctx.fill();
  }

  // 연료가 적으면 헤드라이트가 떨리고, 바닥나면 간헐적으로 깜빡인다 (완전히 꺼지지는 않는다)
  function lightPower() {
    if (fuel <= 0) return Math.sin(clock * 9) > 0.6 || Math.sin(clock * 23) > 0.8 ? 0.35 : 0.85;
    if (fuel <= LOW_FUEL) return 0.84 + 0.12 * Math.sin(clock * 37);
    return 1;
  }

  const front = c => { const p = pos(c); return { x: (p.x + 0.5) * TILE + Math.cos(c.ang) * 12, y: (p.y + 0.5) * TILE + Math.sin(c.ang) * 12 }; };

  function draw() {
    if (!pl) return;
    const pp = pos(pl), px = (pp.x + 0.5) * TILE, py = (pp.y + 0.5) * TILE;
    const cx = Math.max(0, Math.min(MW * TILE - VIEW, px - VIEW / 2));          // 카메라: 맵 밖은 보이지 않게
    const cy = Math.max(0, Math.min(MH * TILE - VIEW, py - VIEW / 2));
    const alive = state !== 'crash' && state !== 'over';

    ctx.fillStyle = '#0d1222';
    ctx.fillRect(0, 0, VIEW, VIEW);
    ctx.save();
    ctx.translate(-cx, -cy);

    const x0 = Math.floor(cx / TILE), y0 = Math.floor(cy / TILE);
    for (let y = y0; y <= y0 + 15 && y < MH; y++) for (let x = x0; x <= x0 + 15 && x < MW; x++) {
      const X = x * TILE, Y = y * TILE;
      if (road(x, y)) { ctx.fillStyle = '#273152'; ctx.fillRect(X + 14, Y + 14, 4, 4); continue; }
      ctx.fillStyle = '#16204a';
      ctx.fillRect(X, Y, TILE + 0.5, TILE + 0.5);
      ctx.fillStyle = '#4f6bff';                               // 도로와 맞닿은 변에 네온 윤곽
      if (road(x, y - 1)) ctx.fillRect(X, Y, TILE, 2);
      if (road(x, y + 1)) ctx.fillRect(X, Y + TILE - 2, TILE, 2);
      if (road(x - 1, y)) ctx.fillRect(X, Y, 2, TILE);
      if (road(x + 1, y)) ctx.fillRect(X + TILE - 2, Y, 2, TILE);
    }

    for (const i of rocks) {
      const X = (i % MW + 0.5) * TILE, Y = (Math.floor(i / MW) + 0.5) * TILE;
      ctx.fillStyle = '#7d8799';
      ctx.beginPath();
      [[-11, 6], [-8, -6], [-1, -11], [8, -8], [12, 2], [6, 10], [-5, 11]].forEach(([a, b], n) => (n ? ctx.lineTo(X + a, Y + b) : ctx.moveTo(X + a, Y + b)));
      ctx.fill();
      ctx.fillStyle = '#b3bccb';
      ctx.beginPath();
      [[-6, -5], [-1, -9], [5, -7], [0, -3]].forEach(([a, b], n) => (n ? ctx.lineTo(X + a, Y + b) : ctx.moveTo(X + a, Y + b)));
      ctx.fill();
    }

    for (const f of flags) {
      if (f.got) continue;
      const X = (f.x + 0.5) * TILE, Y = (f.y + 0.5) * TILE;
      ctx.fillStyle = '#e8eefc';
      ctx.fillRect(X - 7, Y - 11, 2, 22);
      ctx.fillStyle = FLAG_COLOR[f.type];
      ctx.beginPath();
      ctx.moveTo(X - 5, Y - 11);
      ctx.lineTo(X + 11, Y - 5);
      ctx.lineTo(X - 5, Y + 1);
      ctx.closePath();
      ctx.fill();
      if (f.type !== 'N') {
        ctx.fillStyle = '#10152b';
        ctx.font = '9px ' + FONT;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(f.type, X, Y - 4.5);
      }
    }

    for (const s of smokes) {
      const X = (s.x + 0.5) * TILE, Y = (s.y + 0.5) * TILE;
      ctx.globalAlpha = Math.min(1, s.life / 0.6) * 0.92;
      ctx.fillStyle = '#f2f5ff';
      for (const [ox, oy, r] of [[-6, 2, 8], [5, 4, 7], [0, -5, 9], [8, -3, 6], [-8, -4, 6]]) {
        ctx.beginPath();
        ctx.arc(X + ox + Math.sin(clock * 5 + ox) * 1.5, Y + oy, r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }

    for (const e of foes) {
      const f = front(e);
      cone(ctx, f.x, f.y, e.ang, FOE_CONE, FOE_LEN, '255,70,70', 0.38);          // 붉은빛 헤드라이트
      drawCar(e, '#ff3b4e', '#ffd0d5');
    }
    if (alive) {
      const f = front(pl);
      cone(ctx, f.x, f.y, pl.ang, CONE, CONE_LEN, '255,240,170', 0.14);
      drawCar(pl, '#2f8fff', '#cfeaff');
    }

    // 어둠 레이어: 따로 채우고 빛 영역만 뚫은 뒤 메인 캔버스 위에 덮는다
    dctx.globalCompositeOperation = 'source-over';
    dctx.clearRect(0, 0, VIEW, VIEW);
    dctx.fillStyle = 'rgba(4, 7, 18, 0.94)';
    dctx.fillRect(0, 0, VIEW, VIEW);
    dctx.globalCompositeOperation = 'destination-out';
    for (const f of flags) if (!f.got) cutSpot((f.x + 0.5) * TILE - cx, (f.y + 0.5) * TILE - cy, FLAG_GLOW, 0.5);
    for (const e of foes) {
      const f = front(e), p = pos(e);
      cutCone(f.x - cx, f.y - cy, e.ang, FOE_CONE, FOE_LEN, 0.9);
      cutSpot((p.x + 0.5) * TILE - cx, (p.y + 0.5) * TILE - cy, 20, 0.55);
    }
    const k = lightPower(), f = front(pl);
    cutCone(f.x - cx, f.y - cy, pl.ang, CONE, CONE_LEN, k);
    cutSpot(px - cx, py - cy, NEAR, 0.6 + 0.35 * k);
    ctx.restore();
    ctx.drawImage(dark, 0, 0, VIEW, VIEW);

    ctx.save();
    ctx.translate(-cx, -cy);
    for (const p of particles) {
      ctx.globalAlpha = Math.min(1, p.life * 2);
      ctx.fillStyle = p.c;
      ctx.fillRect(p.x - 3, p.y - 3, 6, 6);
    }
    ctx.font = '16px ' + FONT;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#fff3a8';
    for (const t of texts) {
      ctx.globalAlpha = Math.min(1, t.life * 2);
      ctx.fillText(t.text, t.x, t.y);
    }
    ctx.globalAlpha = 1;
    ctx.restore();

    if (state === 'clear') {
      ctx.fillStyle = 'rgba(4, 6, 14, .78)';
      ctx.fillRect(0, VIEW / 2 - 48, VIEW, 96);
      ctx.fillStyle = '#fff';
      ctx.font = '28px ' + FONT;
      ctx.fillText(GR.t('roundClear', round), VIEW / 2, VIEW / 2 - 14);
      ctx.fillStyle = '#ffd23f';
      ctx.font = '18px ' + FONT;
      ctx.fillText(GR.t('fuelBonus', Math.round(bonusFuel * 10)), VIEW / 2, VIEW / 2 + 20);
    }
    ctx.textBaseline = 'alphabetic';
  }

  function frame(t) {
    const dt = Math.min(0.05, (t - last) / 1000);
    last = t;
    if (state !== 'paused') update(dt);
    sfx.engine(state === 'playing', fuel <= 0);
    draw();
    drawRadar();
    drawFuel();
    requestAnimationFrame(frame);
  }

  // ── 입력 ── (e.code로 받아 한글 입력 상태에서도 동작)
  const KEYS = { ArrowUp: 0, ArrowRight: 1, ArrowDown: 2, ArrowLeft: 3, KeyW: 0, KeyD: 1, KeyS: 2, KeyA: 3 };
  addEventListener('keydown', e => {
    sfx.unlock();
    if (e.code in KEYS) {
      e.preventDefault();
      steerInput(KEYS[e.code]);
    } else if (e.code === 'Space' || e.code === 'Enter') {
      e.preventDefault();
      if (state === 'playing') { if (e.code === 'Space') smoke(); }
      else if (!e.repeat && (state === 'ready' || (state === 'over' && clock - overAt > 0.8))) start();
    } else if (e.code === 'KeyP') setPaused(state === 'playing');
    else if (e.code === 'KeyM') setMuted(!sfx.muted);
  });
  document.querySelectorAll('.key').forEach(el => {
    GR.hold(el, () => {
      sfx.unlock();
      if (el.dataset.key === 'smoke') smoke(); else steerInput(KEY_DIR[el.dataset.key]);
    });
  });
  $('btnStart').onclick = start;
  $('btnPause').onclick = () => setPaused(true);
  $('btnResume').onclick = () => setPaused(false);
  $('btnMute').onclick = () => { sfx.unlock(); setMuted(!sfx.muted); };
  document.querySelectorAll('[data-restart]').forEach(el => { el.onclick = start; });
  document.addEventListener('visibilitychange', () => { if (document.hidden) setPaused(true); });

  setMuted(sfx.muted);
  buildRound();
  updateHud();
  requestAnimationFrame(frame);
})();
