// 물수제비: 돌을 한 번 던져 물에 닿을 때마다 터치로 튕기며 가장 멀리 보내는 기록 게임
(() => {
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const rand = (lo, hi) => lo + Math.random() * (hi - lo);
  const $ = id => document.getElementById(id);

  // 화면: 휴대폰은 세로로, PC는 가로로 넓게 채운다. 물리 계산은 두 화면이 같다
  const area = document.querySelector('.stage');
  const W = area.clientWidth < 600 ? 600 : 820;
  const H = Math.round(clamp(W * (area.clientHeight - 30) / (area.clientWidth - 24), 400, 900));
  const SEA = Math.round(H * 0.66), CEIL = SEA - 230, LEAD = Math.round(W * 0.24), FS = W === 600 ? 1.3 : 1;
  const FONT = "'Jua', sans-serif";

  const STEP = 1 / 120, METER = 10;
  const GRAV = 760, START_Y = SEA - 74, THROW_VY = -150;
  const CHARGE = 1.1, V_MIN = 300, V_MAX = 460, V_CAP = 560, SLOWEST = 150;   // 던지는 힘, 최고 속도, 가라앉는 속도
  const PERFECT = 0.06, GOOD = 0.16;                        // 물에 닿는 순간과의 차이(초)
  const KEEP = { PERFECT: 0.97, GOOD: 0.9, BAD: 0.65 };     // 튕긴 뒤 남는 속도. BAD는 너무 일찍 누른 것
  const HOLD = 0.35, HOLD_G = 0.35;                         // 누르고 있는 동안(최대 0.35초) 더 높이 뜬다
  const HARD_AT = 4000;                                     // 4,000m까지 점점 어려워진다
  const COMBO = 5, COMBO_V = 40;                            // PERFECT 5번 연속마다 속도 보너스
  const ISLE_AT = 3000, ISLE_GAP = 4000, ISLE_W = 260;      // 섬 위치(px)
  const FX_TIME = 8, WEATHER_TIME = 6, OVER_DELAY = 0.9;
  const WIND = { tail: 12, storm: -12, fog: 0 };
  const ITEMS = ['turbo', 'feather', 'tube', 'focus'];
  const GOOD_THINGS = ['turbo', 'turbo', 'turbo', 'feather', 'feather', 'focus', 'focus', 'tube', 'dolphin', 'dolphin', 'dolphin', 'whale', 'whale'];
  const BAD_THINGS = ['gull', 'shark'];
  const ZONE = { dolphin: 70, shark: 55 };                  // 물 위에서 닿는 범위(가운데에서 좌우)
  const NAMES = GR.t('isleNames').split(',');
  const HELP = '#8df0a8', HARM = '#ff9d8f';

  const ctx = GR.fitCanvas($('field'), W, H, () => draw());

  let state = 'ready', resumeTo = 'aim', best = GR.store.get('skip.best', 0), mark = best, passedBest = false;
  let stone, clock = 0, power = 0, charging = false, chargeT = 0, holding = false, boostT = 0, tapAt = null, contactAt = 0;
  let hops, combo, maxCombo, isles, fx, tube, weather, weatherT, things, spawnX, overT, why;
  let banner, floats, rings, drops, trail;

  const dist = () => Math.max(0, Math.floor(stone.x / METER));
  const hard = () => clamp(dist() / HARD_AT, 0, 1);
  const wide = () => (1 - 0.25 * hard()) * (fx.focus > 0 ? 1.7 : 1);          // 판정 폭
  const amp = () => weather && weather.kind === 'storm' ? 10 : 3;
  const surface = (x, t) => SEA + amp() * Math.sin(x / 44 + t * 2.2);
  const hopSpeed = v => 300 + v * 0.15;

  // x가 섬 안이면 섬 번호, 아니면 -1
  function isleAt(x) {
    const k = Math.floor((x - ISLE_AT) / ISLE_GAP);
    return k >= 0 && x - ISLE_AT - k * ISLE_GAP < ISLE_W ? k : -1;
  }
  function ground(x, t) {
    const k = isleAt(x);
    if (k < 0) return surface(x, t);
    return SEA + 4 - 24 * Math.sqrt(Math.sin(Math.PI * (x - ISLE_AT - k * ISLE_GAP) / ISLE_W));
  }
  // 터치 없이 저절로 튕기는 곳
  function zoneAt(x) {
    if (isleAt(x) >= 0) return { kind: 'isle' };
    return things.find(o => ZONE[o.kind] && !o.got && Math.abs(o.x - x) < ZONE[o.kind]) || null;
  }

  function advance(s, dt, boosting) {
    s.v = clamp(s.v + (weather ? WIND[weather.kind] : 0) * dt, 0, V_CAP);
    s.vy += GRAV * (fx.feather > 0 ? 0.7 : 1) * (boosting ? HOLD_G : 1) * dt;
    s.x += s.v * dt;
    s.y += s.vy * dt;
    if (s.y < CEIL) { s.y = CEIL; s.vy = Math.max(0, s.vy); }
  }

  function reset() {
    stone = { x: 0, y: START_Y, v: 0, vy: 0 };
    power = chargeT = boostT = hops = combo = maxCombo = isles = overT = 0;
    charging = holding = tube = passedBest = false;
    tapAt = weather = banner = null;
    fx = { feather: 0, focus: 0 };
    weatherT = 9; spawnX = 900; mark = best;
    things = []; floats = []; rings = []; drops = []; trail = [];
  }

  function start() {
    reset();
    state = 'aim';
    for (const id of ['popStart', 'popPause', 'popOver']) GR.show(id, false);
    hud();
  }

  function hud() {
    $('dist').textContent = dist() + 'm';
    $('best').textContent = Math.max(best, dist()) + 'm';
    $('hops').textContent = hops;
  }

  const say = (text, color) => { banner = { text, color, t: 1.6 }; };
  const faster = v => { stone.v = Math.min(V_CAP, stone.v + v); };

  function splash(n, x = stone.x, y = stone.y) {
    rings.push({ x, t: 0 });
    for (let i = 0; i < n && drops.length < 80; i++) drops.push({ x, y, vx: rand(-90, 130), vy: rand(-260, -80), t: rand(0.4, 0.8) });
  }

  function down() {
    holding = true;
    if (state === 'aim') { if (!charging) { charging = true; chargeT = power = 0; } }
    else if (state === 'fly') { if (tapAt === null && boostT <= 0) tapAt = clock; }
    else if (state === 'skim') judge(clock - contactAt);
  }

  function up() {
    holding = false;
    if (state !== 'aim' || !charging) return;
    charging = false;
    stone.v = V_MIN + (V_MAX - V_MIN) * power;
    stone.vy = THROW_VY;
    state = 'fly';
  }

  function hop(vy) {
    stone.vy = vy;
    stone.y = ground(stone.x, clock) - 1;
    boostT = HOLD;
    tapAt = null;
    hops++;
    state = 'fly';
    hud();
  }

  function judge(diff) {
    const w = wide(), grade = diff <= PERFECT * w ? 'PERFECT' : diff <= GOOD * w ? 'GOOD' : 'BAD';
    stone.v *= KEEP[grade] - 0.03 * hard();
    combo = grade === 'PERFECT' ? combo + 1 : 0;
    maxCombo = Math.max(maxCombo, combo);
    splash(grade === 'PERFECT' ? 14 : 8);
    floats.push({ text: grade + (combo > 1 ? ' x' + combo : ''), x: stone.x, y: stone.y - 40, t: 0.8, color: { PERFECT: '#ffe27a', GOOD: '#ffffff', BAD: HARM }[grade] });
    if (combo && combo % COMBO === 0) { faster(COMBO_V); say(GR.t('sm.combo', combo), HELP); }
    if (stone.v < SLOWEST) sink('slow');
    else hop(-hopSpeed(stone.v));
  }

  function autoHop(z) {
    splash(12);
    if (z.kind === 'isle') { faster(70); hop(-430); return; }
    z.got = true;
    if (z.kind === 'dolphin') { faster(50); say(GR.t('sm.dolphin'), HELP); hop(-500); return; }
    stone.v *= 0.65; combo = 0;
    say(GR.t('sm.shark'), HARM);
    if (stone.v < SLOWEST) sink('slow');
    else hop(-hopSpeed(stone.v));
  }

  function sink(reason) {
    if (tube) {                                             // 구명 튜브: 한 번 되살아난다
      tube = false;
      stone.v = Math.max(stone.v, 280);
      say(GR.t('sm.saved'), HELP);
      hop(-430);
      return;
    }
    why = reason;
    state = 'sunk';
    overT = OVER_DELAY;
    splash(20);
    if (dist() > best) { best = dist(); GR.store.set('skip.best', best); }
    hud();
  }

  // 앞쪽에 아이템과 동물을 놓는다 (섬 둘레는 비운다)
  function spawn() {
    while (spawnX < stone.x + W + 200) {
      if (isleAt(spawnX) < 0 && isleAt(spawnX + 170) < 0 && isleAt(spawnX - 110) < 0) {
        const list = Math.random() < 0.64 - 0.2 * hard() ? GOOD_THINGS : BAD_THINGS;
        const kind = list[Math.floor(Math.random() * list.length)];
        things.push({ kind, x: spawnX, y: SEA - rand(60, 165), seed: rand(0, 6) });
      }
      spawnX += rand(420, 740);
    }
    things = things.filter(o => o.x > stone.x - W);
  }

  function touchThings() {
    for (const o of things) {
      if (o.got) continue;
      const near = Math.hypot(o.x - stone.x, o.y - stone.y);
      if (ITEMS.includes(o.kind) && near < 36) {
        o.got = true;
        if (o.kind === 'turbo') faster(110);
        else if (o.kind === 'tube') tube = true;
        else fx[o.kind] = FX_TIME;
        say(GR.t('sm.' + o.kind), HELP);
      } else if (o.kind === 'gull' && near < 30) {
        o.got = true;
        stone.v *= 0.92; stone.vy = Math.max(stone.vy, 260); boostT = 0;
        say(GR.t('sm.gull'), HARM);
      } else if (o.kind === 'whale' && Math.abs(o.x - stone.x) < 30 && stone.y > SEA - 170) {
        o.got = true;
        faster(20); stone.vy = -430; boostT = HOLD; tapAt = null;
        say(GR.t('sm.whale'), HELP);
      }
    }
  }

  function updateWeather(dt) {
    if (weather) {
      if ((weather.t -= dt) <= 0) { weather = null; weatherT = rand(8, 13); }
    } else if ((weatherT -= dt) <= 0) {
      const kind = Math.random() < 0.45 - 0.15 * hard() ? 'tail' : Math.random() < 0.5 ? 'storm' : 'fog';
      weather = { kind, t: WEATHER_TIME };
      say(GR.t('sm.' + kind), kind === 'tail' ? HELP : HARM);
    }
  }

  function step(dt) {
    if (state === 'paused') return;
    clock += dt;
    if (banner && (banner.t -= dt) <= 0) banner = null;
    for (const f of floats) { f.t -= dt; f.y -= 30 * dt; }
    for (const r of rings) r.t += dt;
    for (const d of drops) { d.t -= dt; d.vy += 700 * dt; d.x += d.vx * dt; d.y += d.vy * dt; }
    floats = floats.filter(f => f.t > 0); rings = rings.filter(r => r.t < 0.9); drops = drops.filter(d => d.t > 0);

    if (state === 'aim' && charging) { const p = (chargeT += dt) / CHARGE % 2; power = p <= 1 ? p : 2 - p; }
    if (state === 'sunk') {
      stone.y += 55 * dt;
      if (overT > 0 && (overT -= dt) <= 0) result();
    }
    if (state !== 'fly' && state !== 'skim') return;

    for (const k in fx) fx[k] = Math.max(0, fx[k] - dt);
    updateWeather(dt);
    spawn();
    for (const o of things) if (o.kind === 'gull') { o.x -= 40 * dt; o.y += Math.sin(clock * 2 + o.seed) * 14 * dt; }

    if (state === 'fly') {
      const boosting = holding && boostT > 0 && stone.vy < 0;
      boostT = boosting ? boostT - dt : 0;                  // 손을 떼면 이번 튕김의 상승은 끝
      advance(stone, dt, boosting);
      touchThings();
      if (stone.vy > 0 && stone.y >= ground(stone.x, clock)) {
        stone.y = ground(stone.x, clock);
        const z = zoneAt(stone.x);
        if (z) autoHop(z);
        else if (tapAt !== null) judge(clock - tapAt);
        else { state = 'skim'; contactAt = clock; splash(4); }
      }
    } else {                                                // 물에 닿은 직후: 살짝 늦은 터치까지 받아 준다
      stone.x += stone.v * dt;
      stone.y = ground(stone.x, clock);
      const z = zoneAt(stone.x);
      if (z) autoHop(z);
      else if (clock - contactAt > GOOD * wide()) sink('late');
    }

    trail.push({ x: stone.x, y: stone.y });
    if (trail.length > 26) trail.shift();
    const k = Math.floor((stone.x - ISLE_AT) / ISLE_GAP) + 1;
    if (k > isles) { isles = k; say(GR.t('sm.isle', NAMES[(k - 1) % NAMES.length]), HELP); }
    if (mark > 0 && !passedBest && dist() > mark) { passedBest = true; say(GR.t('newRecord'), '#ffe27a'); }
    $('dist').textContent = dist() + 'm';
    $('best').textContent = Math.max(best, dist()) + 'm';
  }

  function result() {
    state = 'over';
    $('overWhy').textContent = GR.t('fail.' + why);
    $('overDist').textContent = dist() + 'm';
    $('overBest').textContent = best + 'm';
    $('overNew').hidden = !(dist() === best && best > mark);
    $('overIsles').textContent = isles;
    $('overHops').textContent = hops;
    $('overCombo').textContent = maxCombo;
    GR.show('popOver', true);
  }

  // 지금 손을 떼면 물에 닿을 때까지 남은 시간과 위치 (착지 고리)
  function nextContact() {
    const s = { ...stone };
    for (let t = STEP; t < 3; t += STEP) {
      advance(s, STEP, false);
      if (s.vy > 0 && s.y >= ground(s.x, clock + t)) return { t, x: s.x, y: s.y, zone: zoneAt(s.x) };
    }
    return null;
  }

  function setPaused(on) {
    if (on) {
      if (!['aim', 'fly', 'skim'].includes(state)) return;
      resumeTo = state; state = 'paused'; charging = holding = false; power = 0;
    } else {
      if (state !== 'paused') return;
      state = resumeTo;
    }
    GR.show('popPause', on);
  }

  // ---------- 그림 ----------
  // 700m마다 낮 → 노을 → 밤 → 새벽: [하늘 위, 하늘 아래, 해·달, 먼 섬, 뒤 물결, 바다, 앞 물결, 깊은 바다]
  const SKIES = [
    ['#4aa8e0', '#e6f7ea', '#fff4c2', '#8ecbc4', '#7fd3d2', '#2f9fbd', '#1f7fa8', '#12507f'],
    ['#5b4691', '#ffb57d', '#ffe59a', '#a65a82', '#f0949a', '#94609f', '#6a4a92', '#2f2a66'],
    ['#0e1536', '#40539a', '#f6f2dc', '#27336a', '#4a6cb0', '#2a4687', '#1f3670', '#0d183e'],
    ['#7da2de', '#ffd8c4', '#fff2d6', '#b59cc6', '#a5d0df', '#5b9fc6', '#417fae', '#1f4f7f'],
  ].map(set => set.map(h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16))));

  function palette() {
    const p = Math.max(0, stone.x) / METER / 700 % 4, i = Math.floor(p), f = clamp((p - i - 0.6) / 0.4, 0, 1);
    const mix = SKIES[i].map((c, k) => 'rgb(' + c.map((v, j) => Math.round(v + (SKIES[(i + 1) % 4][k][j] - v) * f)).join() + ')');
    return { mix, night: i === 2 ? 1 - f : i === 1 ? f : 0 };
  }

  const dot = (g, x, y, r, color) => { g.fillStyle = color; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
  const oval = (g, x, y, rx, ry, color, a = 0) => { g.fillStyle = color; g.beginPath(); g.ellipse(x, y, rx, ry, a, 0, 7); g.fill(); };
  const poly = (g, pts, color) => { g.fillStyle = color; g.beginPath(); pts.forEach(([x, y]) => g.lineTo(x, y)); g.fill(); };
  const curve = (g, d, color, x, y, s = 1) => { g.save(); g.translate(x, y); g.scale(s, s); g.fillStyle = color; g.fill(new Path2D(d)); g.restore(); };

  // 아이템·동물·날씨 그림. 안내 창의 작은 그림도 같은 함수로 그린다
  const PICS = {
    turbo(g) { badge(g, '#ff8a3c'); poly(g, [[3, -13], [-9, 2], [-1, 2], [-4, 13], [9, -3], [1, -3]], '#fff'); },
    feather(g) { badge(g, '#7fb8ff'); oval(g, 1, -1, 5, 13, '#fff', 0.6); g.strokeStyle = '#4d86d8'; g.lineWidth = 1.6; g.beginPath(); g.moveTo(8, -11); g.lineTo(-9, 13); g.stroke(); },
    tube(g) {
      badge(g, '#58cbb0'); g.lineWidth = 6.5; g.strokeStyle = '#fff'; g.beginPath(); g.arc(0, 0, 9, 0, 7); g.stroke();
      g.strokeStyle = '#f0525f'; for (let i = 0; i < 4; i++) { g.beginPath(); g.arc(0, 0, 9, i * 1.571, i * 1.571 + 0.7); g.stroke(); }
    },
    focus(g) { badge(g, '#b58cf0'); g.lineWidth = 2.6; g.strokeStyle = '#fff'; for (const r of [11, 6]) { g.beginPath(); g.arc(0, 0, r, 0, 7); g.stroke(); } dot(g, 0, 0, 2.4, '#fff'); },
    dolphin(g) {
      curve(g, 'M-34 14C-24-10 0-20 20-8C27-6 34-3 37 1C31 4 24 4 19 4C6 2-10 6-20 20C-25 27-33 28-40 27C-36 23-34 19-34 14z', '#5b8fd0', 0, 0);
      curve(g, 'M-4-15C-6-24-12-29-19-30C-17-23-17-17-14-11z', '#4a7bbb', 0, 0);
      curve(g, 'M19 4C6 2-8 5-17 16C-8 8 6 8 19 4z', '#dcecff', 0, 0); dot(g, 20, -3, 1.9, '#17305a');
    },
    whale(g) {
      curve(g, 'M-40 18C-42-10-16-22 10-18C32-14 42 2 42 18z', '#7fa3dc', 0, 6);
      curve(g, 'M-6 24C12 20 28 14 41 14L42 24z', '#dbe7f7', 0, 0); dot(g, 24, 8, 2.4, '#14284a');
      curve(g, 'M-36 8C-46 4-52-6-50-14C-44-10-40-10-36-12C-36-6-34 0-30 4z', '#7fa3dc', 0, 6);
    },
    gull(g) {
      const f = Math.sin(clock * 9) * 7;
      oval(g, 0, 2, 14, 7, '#fff', -0.1); dot(g, -13, -2, 6, '#fff');
      poly(g, [[-18, -3], [-26, 0], [-17, 2]], '#ffb02e'); dot(g, -15, -3, 1.6, '#26304f');
      poly(g, [[-5, 0], [8, -18 - f], [22, -14 - f], [8, 3]], '#cfd9ea'); poly(g, [[12, 0], [24, 3], [13, 7]], '#e4ebf6');
    },
    shark(g) {
      curve(g, 'M-14 16C-10-8 2-22 18-27C14-12 16 4 24 16z', '#93a1ba', 0, 0);
      curve(g, 'M2 16C4 0 10-14 18-27C14-12 16 4 24 16z', '#6f7d98', 0, 0);
      curve(g, 'M-46 16C-44 8-38 2-31-1C-33 6-31 12-27 16z', '#93a1ba', 0, 0);
    },
    tail(g) { wind(g, '#3fc478'); },
    storm(g) { cloud(g, '#6d7793'); poly(g, [[2, 6], [-6, 17], [0, 17], [-3, 26], [8, 13], [2, 13]], '#ffd84a'); },
    fog(g) { cloud(g, '#a9b6ca'); g.strokeStyle = '#8b99b0'; g.lineWidth = 3; for (const y of [12, 19]) { g.beginPath(); g.moveTo(-17 + (y - 12), y); g.lineTo(15 + (y - 12) / 2, y); g.stroke(); } },
  };
  function badge(g, color) {
    dot(g, 0, 0, 24, 'rgba(255,255,255,.35)'); dot(g, 0, 0, 20, color);
    g.fillStyle = 'rgba(255,255,255,.28)'; g.beginPath(); g.arc(0, 0, 20, Math.PI, 0); g.fill();
    g.strokeStyle = '#fff'; g.lineWidth = 3; g.beginPath(); g.arc(0, 0, 20, 0, 7); g.stroke();
  }
  function cloud(g, color) { for (const [x, y, r] of [[-12, 0, 9], [0, -6, 12], [12, 0, 9]]) dot(g, x, y, r, color); g.fillRect(-13, 0, 26, 9); }
  function wind(g, color) {
    g.strokeStyle = color; g.lineWidth = 4; g.lineCap = 'round';
    for (const [x, y, w] of [[-20, -10, 26], [-14, 0, 34], [-20, 10, 22]]) { g.beginPath(); g.moveTo(x, y); g.lineTo(x + w, y); g.arc(x + w, y - 5, 5, 1.57, -1.6, true); g.stroke(); }
  }
  function pic(kind, x, y, s = 1) { ctx.save(); ctx.translate(x, y); ctx.scale(s, s); PICS[kind](ctx); ctx.restore(); }

  function text(str, x, y, size, color, align = 'center') {
    ctx.font = size + 'px ' + FONT; ctx.textAlign = align; ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round'; ctx.lineWidth = size / 5; ctx.strokeStyle = 'rgba(16, 32, 66, .75)';
    ctx.strokeText(str, x, y); ctx.fillStyle = color; ctx.fillText(str, x, y);
  }

  // 화면 전체 폭의 물결 한 겹
  function wave(base, high, len, speed, cam, color) {
    ctx.fillStyle = color; ctx.beginPath(); ctx.moveTo(0, H);
    for (let x = 0; x <= W + 10; x += 10) ctx.lineTo(x, base + high * Math.sin((x + cam) / len + clock * speed));
    ctx.lineTo(W + 10, H); ctx.fill();
  }

  function drawSky(c, night, cam) {
    const g = ctx.createLinearGradient(0, 0, 0, SEA);
    g.addColorStop(0, c[0]); g.addColorStop(1, c[1]);
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, SEA + 20);
    if (night > 0) for (let i = 0; i < 46; i++) dot(ctx, i * 137 % W, i * 71 % (SEA - 70), 1 + i % 3 * 0.6, `rgba(255,255,255,${night * (0.45 + 0.4 * Math.sin(clock * 2 + i))})`);
    const sx = W * 0.62, sy = SEA - 120;
    ctx.globalAlpha = 0.16; for (const r of [96, 70]) dot(ctx, sx, sy, r, c[2]);
    ctx.globalAlpha = 1; dot(ctx, sx, sy, 46, c[2]);
    if (night > 0.5) { ctx.globalAlpha = 0.12; dot(ctx, sx - 12, sy - 8, 9, '#000'); dot(ctx, sx + 14, sy + 12, 6, '#000'); ctx.globalAlpha = 1; }
    for (let i = 0; i < 6; i++) {                           // 종이를 오려 붙인 듯한 납작한 구름
      const x = ((i * 233 - cam * (0.06 + i % 3 * 0.03)) % (W + 240) + W + 240) % (W + 240) - 120, y = 90 + i * 83 % Math.max(60, SEA - 210), s = 0.8 + i % 3 * 0.35;
      curve(ctx, 'M-62 11a11 11 0 0 1 11-11H-30V-1a15 15 0 0 1 15-15H21a15 15 0 0 1 15 15V0H51a11 11 0 0 1 0 22H-51A11 11 0 0 1-62 11z', `rgba(255,255,255,${0.75 - night * 0.55})`, x, y, s);
    }
    ctx.fillStyle = c[3];                                   // 멀리 보이는 섬들
    for (let i = 0; i < 5; i++) {
      const x = ((i * 290 - cam * 0.16) % (W + 420) + W + 420) % (W + 420) - 210, h = 34 + i * 37 % 40;
      ctx.beginPath(); ctx.moveTo(x - 120, SEA + 10); ctx.quadraticCurveTo(x - 30, SEA - h * 1.7, x + 20, SEA - h * 0.7); ctx.quadraticCurveTo(x + 60, SEA - h * 1.2, x + 130, SEA + 10); ctx.fill();
    }
  }

  function palm(x, y, s) {
    ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
    ctx.strokeStyle = '#9a6a42'; ctx.lineWidth = 8; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(2, -40, 16, -74); ctx.stroke();
    const sway = Math.sin(clock * 1.6) * 0.06;
    for (const [a, color] of [[-0.35, '#2f9462'], [0.35, '#37a970'], [-2.75, '#2f9462'], [-3.5, '#37a970'], [-1.55, '#45bd80']]) {
      ctx.save(); ctx.translate(16, -74); ctx.rotate(a + sway); curve(ctx, 'M0 0C14-14 34-14 48 4C32-2 16 0 0 6z', color, 0, 0); ctx.restore();
    }
    dot(ctx, 12, -68, 5, '#7a4d2b'); dot(ctx, 21, -67, 5, '#8c5a34');
    ctx.restore();
  }

  function drawIsle(k) {
    const x = ISLE_AT + k * ISLE_GAP, pts = [];
    for (let i = 0; i <= 26; i++) pts.push([x + i * 10, ground(Math.min(x + i * 10, x + ISLE_W - 0.01), clock)]);
    poly(ctx, [[x - 6, SEA + 60], ...pts, [x + ISLE_W + 6, SEA + 60]], '#f3d79b');
    poly(ctx, [[x + 40, SEA + 60], ...pts.slice(4, 23).map(([a, b]) => [a, b + 9]), [x + 220, SEA + 60]], '#e6c27c');
    palm(x + 176, SEA - 14, 1); palm(x + 208, SEA - 10, 0.72);
    curve(ctx, 'M-26 0C-24-16-10-24 4-22C18-22 26-10 28 0z', '#46b67a', x + 62, SEA - 13);
    ctx.fillStyle = '#8b5e3c'; ctx.fillRect(x + 108, SEA - 48, 5, 32);          // 섬 이름 팻말
    const name = NAMES[k % NAMES.length]; ctx.font = '17px ' + FONT;
    const w = ctx.measureText(name).width + 22;
    ctx.fillStyle = '#fff5e4'; GR.rr(ctx, x + 110 - w / 2, SEA - 72, w, 28, 8); ctx.fill();
    ctx.strokeStyle = '#8d9dea'; ctx.lineWidth = 3; ctx.stroke();
    ctx.fillStyle = '#4d5f9c'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(name, x + 110, SEA - 57);
  }

  // 부두 위에서 돌을 던지는 해달
  function drawOtter() {
    const pull = state === 'aim' ? power : 0;
    for (const x of [-150, -90, -30]) { ctx.fillStyle = '#7b5236'; ctx.fillRect(x, SEA - 30, 9, 90); }
    ctx.fillStyle = '#b98458'; GR.rr(ctx, -LEAD - 40, SEA - 38, LEAD + 32, 13, 4); ctx.fill();
    ctx.fillStyle = 'rgba(0,0,0,.14)'; for (let x = -LEAD - 20; x < -14; x += 26) ctx.fillRect(x, SEA - 38, 2, 13);
    ctx.save(); ctx.translate(-52, SEA - 38); ctx.rotate(-pull * 0.22);
    curve(ctx, 'M-14-6C-30-4-40-12-44-22C-32-20-24-20-12-18z', '#7d5539', 0, 0);
    oval(ctx, 0, -24, 17, 25, '#94684a'); oval(ctx, 4, -21, 10, 18, '#e9cfae');
    oval(ctx, -7, -2, 9, 4, '#7d5539'); oval(ctx, 9, -2, 9, 4, '#7d5539');
    dot(ctx, -10, -66, 5, '#7d5539'); dot(ctx, 12, -67, 5, '#7d5539');
    oval(ctx, 2, -56, 17, 15, '#94684a'); oval(ctx, 8, -52, 10, 8, '#f1dcc0');
    dot(ctx, 3, -59, 2.3, '#2b2338'); dot(ctx, 13, -59, 2.3, '#2b2338'); oval(ctx, 9, -55, 3.2, 2.3, '#4b3340');
    ctx.restore();
    ctx.strokeStyle = '#7d5539'; ctx.lineWidth = 9; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-46 - pull * 6, SEA - 68); ctx.lineTo(handX(pull) - 8, state === 'aim' || state === 'ready' ? START_Y + 6 + pull * 8 : START_Y - 8); ctx.stroke();
  }
  const handX = pull => -16 - pull * 74;

  function drawStone() {
    const idle = state === 'aim' || state === 'ready' || (state === 'paused' && resumeTo === 'aim');
    const x = idle ? handX(power) : stone.x, y = idle ? START_Y + power * 8 : stone.y - 7;
    const hot = combo >= COMBO || stone.v > 480;
    if (!idle && state !== 'sunk') trail.forEach((p, i) => { ctx.globalAlpha = i / trail.length * 0.5; dot(ctx, p.x, p.y - 7, 2 + i / trail.length * 7, fx.feather > 0 ? '#cfe6ff' : hot ? '#ffb347' : '#fff'); });
    ctx.globalAlpha = 1;
    if (tube) { ctx.lineCap = 'butt'; ctx.strokeStyle = '#fff'; ctx.lineWidth = 7; ctx.beginPath(); ctx.ellipse(x, y + 2, 19, 11, 0, 0, 7); ctx.stroke(); ctx.strokeStyle = '#f0525f'; for (const a of [0.2, 1.8, 3.3, 4.9]) { ctx.beginPath(); ctx.ellipse(x, y + 2, 19, 11, 0, a, a + 0.7); ctx.stroke(); } }
    ctx.save(); ctx.translate(x, y); ctx.rotate(idle ? 0 : clamp(stone.vy / 900, -0.4, 0.4));
    oval(ctx, 0, 0, 15, 11, '#5d6784'); oval(ctx, -1, -2, 13, 8, '#8590ae'); oval(ctx, -5, -5, 5, 2.4, 'rgba(255,255,255,.55)', -0.3);
    dot(ctx, 3, -1, 1.9, '#1d2540'); dot(ctx, 10, -1, 1.9, '#1d2540');
    ctx.strokeStyle = '#1d2540'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(6.5, 2, 2.4, 0.2, 2.9); ctx.stroke();
    ctx.restore();
  }

  // 착지 고리: 바깥 고리가 안쪽 원에 겹칠 때 터치. 초록은 저절로 튕기는 곳, 빨강은 상어
  function drawTarget() {
    const c = state === 'fly' && !(weather && weather.kind === 'fog') && nextContact();
    if (!c) return;
    const now = c.t <= GOOD * wide(), color = c.zone ? c.zone.kind === 'shark' ? '#ff6b61' : '#8df0a8' : now ? '#ffe27a' : '#fff';
    ctx.strokeStyle = color; ctx.lineWidth = now ? 5 : 3;
    ctx.beginPath(); ctx.ellipse(c.x, c.y, 20, 9, 0, 0, 7); ctx.stroke();
    if (c.t < 0.7 && !c.zone) { ctx.lineWidth = 3; ctx.beginPath(); ctx.ellipse(c.x, c.y, 20 + c.t * 110, 9 + c.t * 50, 0, 0, 7); ctx.stroke(); }
  }

  function drawPanel() {
    const bar = 150 * FS, h = 20 * FS;                       // 속도 막대
    ctx.fillStyle = 'rgba(16, 32, 66, .45)'; GR.rr(ctx, 14, 14, bar + 8, h + 8, (h + 8) / 2); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,.6)'; ctx.lineWidth = 2; ctx.stroke();
    const f = clamp((stone.v - SLOWEST) / (V_CAP - SLOWEST), 0, 1);
    if (f > 0.03) { ctx.fillStyle = f < 0.18 ? '#ff6b61' : f > 0.8 ? '#ffb347' : '#7be3a0'; GR.rr(ctx, 18, 18, Math.max(h, bar * f), h, h / 2); ctx.fill(); }
    text(GR.t('speed'), 18 + bar / 2, 19 + h / 2, 14 * FS, '#fff');
    let x = 32 * FS, y = 62 * FS;                            // 지금 걸린 효과와 남은 시간
    const on = [...(tube ? [['tube', 1]] : []), ...['feather', 'focus'].filter(k => fx[k] > 0).map(k => [k, fx[k] / FX_TIME]), ...(weather ? [[weather.kind, weather.t / WEATHER_TIME]] : [])];
    for (const [k, left] of on) {
      dot(ctx, x, y, 19 * FS, 'rgba(16, 32, 66, .45)'); pic(k, x, y - (WIND[k] === undefined || k === 'tail' ? 0 : 3), 0.62 * FS);
      ctx.strokeStyle = k === 'storm' || k === 'fog' ? '#ff9d8f' : '#8df0a8'; ctx.lineWidth = 3.5; ctx.lineCap = 'butt';
      ctx.beginPath(); ctx.arc(x, y, 19 * FS, -1.571, -1.571 + left * 6.283); ctx.stroke();
      x += 44 * FS;
    }
    const gx = W - 32 * FS, gy = 34 * FS, r = 19 * FS, turn = -1.571 + isles % NAMES.length / NAMES.length * 6.283;   // 지구 한 바퀴 여행
    dot(ctx, gx, gy, r, '#4a9fe6'); ctx.save(); ctx.beginPath(); ctx.arc(gx, gy, r, 0, 7); ctx.clip();
    oval(ctx, gx - r * 0.4, gy - r * 0.35, r * 0.5, r * 0.35, '#5cc98a', 0.4); oval(ctx, gx + r * 0.45, gy + r * 0.2, r * 0.38, r * 0.55, '#5cc98a', 0.3); ctx.restore();
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(gx, gy, r + 3, 0, 7); ctx.stroke();
    dot(ctx, gx + Math.cos(turn) * (r + 3), gy + Math.sin(turn) * (r + 3), 5.5, '#ffd84a');
    const left = Math.max(0, Math.ceil((ISLE_AT + isles * ISLE_GAP - stone.x) / METER));
    text(NAMES[isles % NAMES.length], gx - r - 14, gy - 10 * FS, 16 * FS, '#fff', 'right');
    text(left + 'm', gx - r - 14, gy + 10 * FS, 15 * FS, '#ffe27a', 'right');
  }

  function draw() {
    if (!stone) return;
    const cam = stone.x - LEAD, { mix: c, night } = palette(), storm = weather && weather.kind === 'storm', fog = weather && weather.kind === 'fog';
    ctx.lineCap = 'round';
    drawSky(c, night, cam);
    if (storm) { ctx.fillStyle = 'rgba(28, 34, 58, .45)'; ctx.fillRect(0, 0, W, SEA + 20); }
    wave(SEA - 9, 4 + amp() * 0.4, 70, 1.1, cam * 0.55, c[4]);

    ctx.save();
    ctx.translate(-cam, 0);
    if (cam < 60) drawOtter();
    const k = Math.floor((stone.x - ISLE_AT + W) / ISLE_GAP);
    for (const i of [k - 1, k]) if (i >= 0) drawIsle(i);
    if (mark > 0) {                                          // 내 최고 기록 부표
      const bx = mark * METER, by = surface(bx, clock);
      ctx.fillStyle = '#fff'; ctx.fillRect(bx - 2, by - 74, 4, 70); poly(ctx, [[bx + 2, by - 74], [bx + 44, by - 62], [bx + 2, by - 50]], '#ffc83d');
      oval(ctx, bx, by, 17, 12, '#f0525f'); text(GR.t('bestShort') + ' ' + mark + 'm', bx, by - 90, 16, '#ffe27a');
    }
    for (const o of things) {
      if (o.got || o.x < cam - 80 || o.x > cam + W + 80) continue;
      if (ITEMS.includes(o.kind)) pic(o.kind, o.x, o.y + Math.sin(clock * 3 + o.seed) * 4, 1.05);
      else if (o.kind === 'gull') pic('gull', o.x, o.y, 1.15);
      else if (o.kind === 'whale') {
        const top = SEA - 158 + Math.sin(clock * 8) * 6;
        ctx.globalAlpha = 0.75; poly(ctx, [[o.x - 9, SEA - 16], [o.x - 14, top + 14], [o.x + 14, top + 14], [o.x + 9, SEA - 16]], '#d8f3ff');
        for (const [dx, dy, r] of [[-20, 8, 13], [0, 0, 17], [20, 8, 13]]) dot(ctx, o.x + dx, top + dy, r, '#eefaff');
        ctx.globalAlpha = 1; pic('whale', o.x, SEA - 14, 1.15);
      } else pic(o.kind, o.x + (o.kind === 'shark' ? Math.sin(clock * 2 + o.seed) * 8 : 0), SEA - 12 + Math.sin(clock * 3 + o.seed) * 5, o.kind === 'dolphin' ? 1.25 : 1.15);
    }
    ctx.restore();

    ctx.globalAlpha = 0.94;                                  // 실제로 돌이 닿는 물결
    ctx.fillStyle = c[5]; ctx.beginPath(); ctx.moveTo(0, H);
    for (let x = 0; x <= W + 10; x += 10) ctx.lineTo(x, surface(x + cam, clock));
    ctx.lineTo(W + 10, H); ctx.fill(); ctx.globalAlpha = 1;
    ctx.strokeStyle = 'rgba(255,255,255,.7)'; ctx.lineWidth = 2.5; ctx.beginPath();
    for (let x = 0; x <= W + 10; x += 10) ctx.lineTo(x, surface(x + cam, clock));
    ctx.stroke();

    ctx.save();
    ctx.translate(-cam, 0);
    for (const i of [k - 1, k]) if (i >= 0 && stone.x > ISLE_AT + i * ISLE_GAP - W) {   // 모래섬은 물결 앞으로
      const x = ISLE_AT + i * ISLE_GAP; ctx.save(); ctx.beginPath(); ctx.rect(x - 6, 0, ISLE_W + 12, SEA + 14); ctx.clip(); drawIsle(i); ctx.restore();
    }
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 2.5;
    for (const r of rings) { ctx.globalAlpha = 1 - r.t / 0.9; for (const m of [1, 0.55]) { ctx.beginPath(); ctx.ellipse(r.x, SEA + 3, (10 + r.t * 70) * m, (4 + r.t * 16) * m, 0, 0, 7); ctx.stroke(); } }
    ctx.globalAlpha = 1;
    drawStone();
    for (const d of drops) dot(ctx, d.x, d.y, 3, 'rgba(235, 250, 255, .9)');
    ctx.restore();

    wave(SEA + 40, 6, 58, 1.5, cam * 1.12, c[6]);
    const deep = ctx.createLinearGradient(0, SEA + 60, 0, H);
    deep.addColorStop(0, 'rgba(0,0,0,0)'); deep.addColorStop(1, c[7]);
    ctx.fillStyle = deep; ctx.fillRect(0, SEA + 60, W, H - SEA - 60);
    for (let i = 0; i < 7; i++) {                            // 물고기 그림자
      const x = ((i * 173 - cam * 1.12 - clock * (14 + i * 4)) % (W + 100) + W + 100) % (W + 100) - 50, y = SEA + 74 + i * 47 % Math.max(20, H - SEA - 100);
      curve(ctx, 'M-14 0C-6-8 6-8 12 0L20-6L20 6L12 0C6 8-6 8-14 0z', 'rgba(255,255,255,.16)', x, y, 0.8 + i % 3 * 0.3);
    }
    ctx.save(); ctx.translate(-cam, 0);
    drawTarget();
    for (const f of floats) { ctx.globalAlpha = Math.min(1, f.t * 2.5); text(f.text, f.x, f.y, 22 * FS, f.color); }
    ctx.restore(); ctx.globalAlpha = 1;

    if (storm) { ctx.strokeStyle = 'rgba(210, 228, 255, .5)'; ctx.lineWidth = 2; for (let i = 0; i < 60; i++) { const x = (i * 97 + 4000 - clock * 260 % 4000) % (W + 60), y = (i * 61 + clock * 760) % H; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - 7, y + 18); ctx.stroke(); } }
    if (weather && weather.kind === 'tail') { ctx.strokeStyle = 'rgba(255,255,255,.55)'; ctx.lineWidth = 3; for (let i = 0; i < 9; i++) { const x = (i * 131 + clock * 700) % (W + 200) - 100, y = 60 + i * 59 % (SEA - 80); ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 70, y); ctx.stroke(); } }
    if (fog) for (let i = 0; i < 6; i++) { const x = ((i * 190 - clock * 30) % (W + 300) + W + 300) % (W + 300) - 150; oval(ctx, x, SEA - 60 + i % 3 * 44, 190, 46, 'rgba(236, 241, 248, .5)'); }

    drawPanel();
    if (state === 'aim') {
      const w = 260 * FS, x = (W - w) / 2, y = SEA + 66;
      ctx.fillStyle = '#fff5e4'; GR.rr(ctx, x - 6, y - 6, w + 12, 36, 18); ctx.fill(); ctx.strokeStyle = '#8d9dea'; ctx.lineWidth = 4; ctx.stroke();
      ctx.fillStyle = '#cfdcec'; GR.rr(ctx, x, y, w, 24, 12); ctx.fill();
      if (power > 0.02) { ctx.fillStyle = power > 0.85 ? '#ff7a59' : '#ffc83d'; GR.rr(ctx, x, y, Math.max(24, w * power), 24, 12); ctx.fill(); }
      text(GR.t(charging ? 'letGo' : 'holdIt'), W / 2, y - 26, 20 * FS, '#fff');
    }
    if (banner) {
      let size = 28 * FS; ctx.font = size + 'px ' + FONT;
      size *= Math.min(1, (W - 40) / ctx.measureText(banner.text).width);
      ctx.globalAlpha = Math.min(1, banner.t * 3); text(banner.text, W / 2, 104 * FS, size, banner.color); ctx.globalAlpha = 1;
    }
  }

  // 안내 창의 작은 그림
  function drawGuide() {
    document.querySelectorAll('[data-pic]').forEach(cv => {
      const g = cv.getContext('2d'), k = cv.dataset.pic, s = { dolphin: 1.05, whale: 0.95, shark: 1.05 }[k] || (ITEMS.includes(k) ? 1.5 : 1.45);
      g.translate(cv.width / 2 + (k === 'shark' ? 8 : k === 'whale' ? 4 : 0), cv.height / 2); g.scale(s, s); PICS[k](g);
    });
  }

  let last = 0, rest = 0;
  function frame(t) {
    // 고정 간격으로 나눠 계산해 화면 속도가 달라도 타이밍이 같다
    rest += Math.min(0.05, (t - last) / 1000);
    last = t;
    for (; rest >= STEP; rest -= STEP) step(STEP);
    draw();
    requestAnimationFrame(frame);
  }

  addEventListener('keydown', e => {
    if (e.code === 'Space') {
      e.preventDefault();
      if (e.repeat) return;
      if (state === 'ready' || state === 'over') start();
      else if (state === 'paused') setPaused(false);
      else down();
    } else if (e.code === 'KeyP' || e.code === 'Escape') {
      e.preventDefault();
      setPaused(state !== 'paused');
    }
  });
  addEventListener('keyup', e => { if (e.code === 'Space') { e.preventDefault(); up(); } });
  area.addEventListener('pointerdown', e => { e.preventDefault(); area.setPointerCapture(e.pointerId); down(); });
  area.addEventListener('pointerup', up);
  area.addEventListener('pointercancel', () => { charging = holding = false; power = 0; });
  GR.hold(document.querySelector('.key'), down, up);

  $('btnStart').onclick = start;
  $('btnPause').onclick = () => setPaused(true);
  $('btnResume').onclick = () => setPaused(false);
  document.querySelectorAll('[data-restart]').forEach(el => { el.onclick = start; });
  document.addEventListener('visibilitychange', () => { if (document.hidden) setPaused(true); });

  reset();
  hud();
  drawGuide();
  requestAnimationFrame(frame);
})();
