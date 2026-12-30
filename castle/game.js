// 성 지키기: 길가에 탑을 세워, 길을 따라 오는 적이 성에 닿기 전에 막는다
(() => {
  const CELL = 40, COLS = 9, ROWS = 11, W = COLS * CELL, H = ROWS * CELL, STEP = 1 / 60;
  const LIVES = 10, GOLD = 150, WAVE_MAX = 10, LV_MAX = 3;
  const POWER = 1.8, REACH = 0.2, UP_COST = [1, 1.7];             // 강화: 공격력 1.8배, 사거리 +0.2칸, 값은 탑 값의 1배·1.7배
  const SELL = 0.7;                                               // 팔면 들인 금의 70%를 돌려받는다
  const HP_GROW = 1.17;                                           // 웨이브마다 적의 체력이 1.17배가 된다
  const CROWD = 7, CROWD_UP = 1.4;                                // 첫 웨이브 적의 양, 웨이브마다 늘어나는 양
  const BONUS = 20, BONUS_UP = 4;                                 // 웨이브를 막으면 받는 금, 웨이브마다 늘어나는 금
  const SLOW_T = 1.6, JUMP = 75, FADE = 0.7;                      // 느려지는 시간(초), 번개가 옮겨붙는 거리(px)와 그때마다 줄어드는 비율
  const GATE = 28, OVER_DELAY = 1.1;                              // 성문 앞 거리(px), 무너진 뒤 결과 창까지(초)

  // 탑: 값, 사거리(칸), 초당 발사 수, 공격력
  const TOWERS = {
    bow: { cost: 50, range: 2.5, rate: 1.8, dmg: 10, air: 2, color: '#ffc04a' },                           // 하늘의 적에게는 2배로 아프다
    cannon: { cost: 90, range: 2.2, rate: 0.7, dmg: 40, splash: 44, ground: true, color: '#59638c' },      // 여럿을 한꺼번에, 하늘은 못 맞힘
    frost: { cost: 60, range: 2, rate: 1.1, dmg: 4, splash: 48, slow: 0.5, color: '#7fe0ff' },             // 걸음을 절반으로, 강화하면 더 느리게
    bolt: { cost: 110, range: 2.6, rate: 0.8, dmg: 22, pierce: true, jumps: 2, color: '#c08bff' },         // 갑옷을 무시하고 둘에게 더 옮겨붙음
  };
  // 적: 체력, 빠르기(px/s), 금, 다음 적까지의 간격(초), 덩치(웨이브의 양을 나눌 때 쓴다), 갑옷(막아 내는 비율)
  const FOES = {
    slime: { hp: 30, speed: 42, gold: 5, gap: 0.8, bulk: 1 },
    rat: { hp: 20, speed: 84, gold: 4, gap: 0.5, bulk: 0.8 },
    beetle: { hp: 48, speed: 34, gold: 8, gap: 1, bulk: 1.7, armor: 0.7, from: 2, before: 'slime' },    // 2단계부터 나온다
    bat: { hp: 44, speed: 60, gold: 5, gap: 0.6, bulk: 1, fly: true, from: 3, before: 'rat' },          // 3단계부터 나온다
    golem: { hp: 480, speed: 24, gold: 60, gap: 2, armor: 0.5, harm: 5 },                              // 마지막 웨이브의 대장
  };
  // 2~9번째 웨이브에 섞이는 적. 단계마다 시작하는 자리가 다르다
  const MIX = [['rat'], ['slime', 'beetle'], ['bat'], ['slime', 'rat'], ['beetle'], ['bat', 'rat'], ['slime'], ['beetle', 'bat']];
  // 단계: 적의 체력 배수와 길(칸 좌표를 이은 꺾인 선). 길은 모두 성(4,10)에서 끝난다
  const STAGES = [
    { hp: 1.2, roads: ['1,-1 1,1 7,1 7,4 1,4 1,7 4,7 4,10'] },
    { hp: 1, roads: ['4,-1 4,2 1,2 1,5 7,5 7,8 4,8 4,10'] },
    { hp: 1.1, roads: ['-1,1 6,1 6,4 2,4 2,7 7,7 7,9 4,9 4,10'] },
    { hp: 0.7, roads: ['1,-1 1,3 3,3 3,6 1,6 1,8 4,8 4,10', '7,-1 7,3 5,3 5,6 7,6 7,8 4,8 4,10'] },
    { hp: 1.65, roads: ['7,-1 7,1 1,1 1,8 3,8 3,4 6,4 6,9 4,9 4,10'] },
    { hp: 0.95, roads: ['-1,1 3,1 3,4 1,4 1,7 4,7 4,10', '9,1 5,1 5,4 7,4 7,7 4,7 4,10'] },
    { hp: 1.85, roads: ['0,-1 0,1 8,1 8,3 0,3 0,5 8,5 8,7 4,7 4,10'] },
    { hp: 1.25, roads: ['4,-1 4,3 7,3 7,6 4,6 4,10'] },
    { hp: 1.75, roads: ['0,-1 0,2 4,2 4,5 7,5 7,7 1,7 1,9 4,9 4,10', '8,-1 8,2 4,2 4,5 7,5 7,7 1,7 1,9 4,9 4,10'] },
    { hp: 2.05, roads: ['8,-1 8,1 0,1 0,4 8,4 8,7 2,7 2,9 4,9 4,10'] },
  ];
  // 두 단계마다 바뀌는 땅의 빛깔: 풀밭 두 가지, 길, 길 가장자리, 나무
  const LANDS = [
    ['#93d36c', '#89ca63', '#ecd09a', '#c79f62', '#3f9d52'], ['#e8cf86', '#e0c57a', '#f7ead0', '#c9a263', '#7fae4a'],
    ['#e3edf7', '#d8e5f2', '#b9c6d8', '#93a4bd', '#4f8f86'], ['#d8995a', '#cf8f51', '#f0d3a6', '#a86a3a', '#c4502f'],
    ['#4a5a86', '#44537d', '#8c86a8', '#5d5880', '#2f7f7a'],
  ];
  const POPUPS = ['popSelect', 'popPause', 'popClear', 'popOver'];
  const KINDS = Object.keys(TOWERS);

  const $ = id => document.getElementById(id);
  const ctx = GR.fitCanvas($('field'), W, H, () => draw());

  let state = 'select', stage = 1, wave = 0, running = false, gold = 0, lives = LIVES, fast = false;
  let roads = [], blocked = new Set(), towers = [], foes = [], shots = [], fx = [], queue = [], spawnT = 0, spawned = 0;
  let sel = null, cursor = [4, 5], clock = 0, note = '', noteT = 0, hurtT = 0, overT = 0;

  // 길을 곧은 토막으로 나눈다. 적의 위치는 길을 따라 걸어온 거리 하나로 나타낸다
  function makeRoad(text) {
    const pts = text.split(' ').map(p => p.split(',').map(v => (+v + 0.5) * CELL)), parts = [];
    let len = 0;
    for (let i = 1; i < pts.length; i++) {
      const [x, y] = pts[i - 1], [u, v] = pts[i], n = Math.abs(u - x) + Math.abs(v - y);
      parts.push({ x, y, dx: (u - x) / n, dy: (v - y) / n, from: len, n });
      len += n;
    }
    return { pts, parts, len };
  }
  function at(road, d) {
    const p = road.parts.find(p => d < p.from + p.n) || road.parts[road.parts.length - 1], k = d - p.from;
    return { x: p.x + p.dx * k, y: p.y + p.dy * k, dx: p.dx, dy: p.dy };
  }

  // 웨이브에 나올 적을 순서대로 늘어놓는다. 덩치의 합이 웨이브마다 정한 양이 되도록 수를 정한다
  function makeWave(s, w) {
    const kinds = (w === 1 ? ['slime'] : w === WAVE_MAX ? ['slime', 'beetle'] : MIX[(w - 2 + (s - 1) * 3) % MIX.length])
      .map(k => s < FOES[k].from ? FOES[k].before : k);
    const counts = kinds.map(k => Math.round((CROWD + CROWD_UP * (w - 1)) / kinds.length / FOES[k].bulk)), out = [];
    for (let i = 0; i < Math.max(...counts); i++) kinds.forEach((k, j) => { if (i < counts[j]) out.push(k); });
    if (w === WAVE_MAX) out.splice(Math.floor(out.length / 2), 0, 'golem');
    return out;
  }

  const towerAt = (c, r) => towers.find(t => t.c === c && t.r === r);
  const canBuild = (c, r) => c >= 0 && c < COLS && r >= 0 && r < ROWS && !blocked.has(c + ',' + r) && !towerAt(c, r);
  const reach = t => (TOWERS[t.kind].range + (t.lv - 1) * REACH) * CELL;
  const upCost = t => Math.round(TOWERS[t.kind].cost * UP_COST[t.lv - 1]);
  const refund = t => Math.round(t.spent * SELL);

  function say(text) { note = text; noteT = 1.6; }

  // ---- 진행 ----
  function startStage(s) {
    stage = s;
    roads = STAGES[s - 1].roads.map(makeRoad);
    blocked = new Set(['3,10', '4,10', '5,10']);                  // 성이 서 있는 칸과 길에는 짓지 못한다
    for (const road of roads) for (let d = 0; d < road.len; d += CELL / 2) { const p = at(road, d); blocked.add(Math.floor(p.x / CELL) + ',' + Math.floor(p.y / CELL)); }
    towers = []; foes = []; shots = []; fx = []; queue = [];
    wave = 0; running = false; gold = GOLD; lives = LIVES; sel = null; noteT = hurtT = 0;
    state = 'playing';
    POPUPS.forEach(id => GR.show(id, false));
    refresh();
  }

  function startWave() {
    if (state !== 'playing' || running) return;
    wave++;
    running = true;
    queue = makeWave(stage, wave);
    spawnT = 0; spawned = 0;
    refresh();
  }

  function build(kind) {
    if (state !== 'playing') return;
    if (!sel || !canBuild(...sel)) return say(GR.t('pickCell'));
    const { cost } = TOWERS[kind];
    if (gold < cost) return say(GR.t('needGold'));
    gold -= cost;
    const [c, r] = sel;
    towers.push({ kind, c, r, x: (c + 0.5) * CELL, y: (r + 0.5) * CELL, lv: 1, cd: 0, spent: cost, ang: -Math.PI / 2, kick: 0 });
    towers.sort((a, b) => a.y - b.y);
    sel = null;
    refresh();
  }

  function upgrade() {
    const t = sel && towerAt(...sel);
    if (state !== 'playing' || !t || t.lv === LV_MAX) return;
    const cost = upCost(t);
    if (gold < cost) return say(GR.t('needGold'));
    gold -= cost; t.spent += cost; t.lv++;
    refresh();
  }

  function sell() {
    const t = sel && towerAt(...sel);
    if (state !== 'playing' || !t) return;
    gold += refund(t);
    towers = towers.filter(o => o !== t);
    sel = null;
    refresh();
  }

  function clearStage() {
    state = 'clear';
    const last = stage === STAGES.length;
    GR.store.set('castle.unlocked', Math.max(GR.store.get('castle.unlocked', 1), Math.min(STAGES.length, stage + 1)));
    $('clearTitle').textContent = last ? GR.t('allClear') : GR.t('stageClear', stage);
    $('clearLives').textContent = lives;
    $('btnNext').hidden = last;
    GR.show('popClear', true);
  }

  function spawn() {
    const kind = queue.shift(), k = FOES[kind], road = roads[spawned++ % roads.length];
    const hp = k.hp * STAGES[stage - 1].hp * HP_GROW ** (wave - 1);
    foes.push({ kind, road, d: 0, hp, max: hp, slowT: 0, slow: 1, face: 1, born: clock, ...at(road, 0) });
    spawnT = k.gap;
  }

  function hit(e, dmg, k, lv) {
    if (e.hp <= 0) return;
    const f = FOES[e.kind];
    e.hp -= dmg * (f.fly && k.air || 1) * (f.armor && !k.pierce ? 1 - f.armor : 1);
    if (k.slow) { e.slow = Math.min(e.slowT > 0 ? e.slow : 1, k.slow - (lv - 1) * 0.1); e.slowT = SLOW_T; }
    if (e.hp <= 0) { gold += FOES[e.kind].gold; fx.push({ kind: 'puff', x: e.x, y: e.y, t: 0, life: 0.4, big: e.kind === 'golem' }); refresh(); }
  }

  // 사거리 안에서 성에 가장 가까운 적을 고른다. 얼음 탑은 아직 느려지지 않은 적부터 노린다
  function pick(t, k) {
    let best = null, low = Infinity;
    for (const e of foes) {
      if (e.hp <= 0 || (k.ground && FOES[e.kind].fly) || Math.hypot(e.x - t.x, e.y - t.y) > reach(t)) continue;
      const far = e.road.len - e.d + (k.slow && e.slowT > 0.3 ? 1e4 : 0);
      if (far < low) { low = far; best = e; }
    }
    return best;
  }

  function fire(t, k, e) {
    const dmg = k.dmg * POWER ** (t.lv - 1);
    t.cd = 1 / k.rate; t.kick = 1; t.ang = Math.atan2(e.y - t.y, e.x - t.x);
    if (!k.jumps) { shots.push({ kind: t.kind, lv: t.lv, dmg, e, x: t.x, y: t.y - 10, tx: e.x, ty: e.y }); return; }
    const chain = [e], path = [[t.x, t.y - 20], [e.x, e.y]];      // 번개는 바로 맞고 가까운 적에게 옮겨붙는다
    while (chain.length <= k.jumps) {
      const from = chain[chain.length - 1];
      const near = foes.filter(o => o.hp > 0 && !chain.includes(o) && Math.hypot(o.x - from.x, o.y - from.y) < JUMP)
        .sort((a, b) => Math.hypot(a.x - from.x, a.y - from.y) - Math.hypot(b.x - from.x, b.y - from.y))[0];
      if (!near) break;
      chain.push(near); path.push([near.x, near.y]);
    }
    fx.push({ kind: 'bolt', path, t: 0, life: 0.18 });
    chain.forEach((o, i) => hit(o, dmg * FADE ** i, k, t.lv));
  }

  function land(s) {
    const k = TOWERS[s.kind];
    if (!k.splash) { hit(s.e, s.dmg, k, s.lv); return; }
    fx.push({ kind: k.slow ? 'ice' : 'boom', x: s.tx, y: s.ty, r: k.splash, t: 0, life: 0.3 });
    for (const e of foes) if (!(k.ground && FOES[e.kind].fly) && Math.hypot(e.x - s.tx, e.y - s.ty) <= k.splash) hit(e, s.dmg, k, s.lv);
  }

  function step(dt) {
    if (state === 'paused' || state === 'select') return;
    clock += dt;
    noteT -= dt; hurtT -= dt;
    for (const f of fx) f.t += dt;
    fx = fx.filter(f => f.t < f.life);
    if (state === 'fallen' && (overT -= dt) <= 0) { state = 'over'; $('overWave').textContent = wave; GR.show('popOver', true); }
    if (state !== 'playing') return;

    if (queue.length && (spawnT -= dt) <= 0) spawn();
    for (const e of foes) {
      e.slowT -= dt;
      e.d += FOES[e.kind].speed * (e.slowT > 0 ? e.slow : 1) * dt;
      const p = at(e.road, e.d);
      e.x = p.x; e.y = p.y;
      if (p.dx) e.face = p.dx;
      if (e.d >= e.road.len - GATE) {                             // 성문에 닿았다
        e.hp = 0;
        lives = Math.max(0, lives - (FOES[e.kind].harm || 1));
        hurtT = 0.4;
        GR.buzz(lives === 0);
        refresh();
      }
    }
    foes = foes.filter(e => e.hp > 0);
    if (!lives) { state = 'fallen'; overT = OVER_DELAY; return; }

    for (const t of towers) {
      const k = TOWERS[t.kind];
      t.cd -= dt; t.kick = Math.max(0, t.kick - dt * 5);
      if (t.cd > 0) continue;
      const e = pick(t, k);
      if (e) fire(t, k, e);
    }
    for (const s of shots) {
      if (s.e.hp > 0) { s.tx = s.e.x; s.ty = s.e.y; }             // 맞히려던 적이 사라지면 마지막 자리로 날아간다
      const far = Math.hypot(s.tx - s.x, s.ty - s.y), go = (s.kind === 'cannon' ? 260 : 420) * dt;
      if (far <= go) { s.done = true; land(s); } else { s.x += (s.tx - s.x) / far * go; s.y += (s.ty - s.y) / far * go; }
    }
    shots = shots.filter(s => !s.done);
    foes = foes.filter(e => e.hp > 0);

    if (running && !queue.length && !foes.length) {
      running = false;
      if (wave === WAVE_MAX) { refresh(); clearStage(); return; }
      const bonus = BONUS + BONUS_UP * wave;
      gold += bonus;
      say(GR.t('waveClear', bonus));
      refresh();
    }
  }

  // ---- 화면 아래 줄과 버튼 ----
  function icon(size, paint) {
    const cv = document.createElement('canvas'), g = cv.getContext('2d');
    cv.width = cv.height = size * 2;
    g.scale(2 * size / 44, 2 * size / 44);
    paint(g);
    return cv;
  }
  function make(tag, text) { const el = document.createElement(tag); el.textContent = text; return el; }

  function refresh() {
    const t = sel && towerAt(...sel);
    $('stage').textContent = stage;
    $('wave').textContent = wave + '/' + WAVE_MAX;
    $('gold').textContent = gold;
    $('lives').textContent = lives;
    $('shop').hidden = !!t;
    $('care').hidden = !t;
    for (const b of $('shop').children) b.classList.toggle('off', gold < TOWERS[b.dataset.kind].cost);
    if (t) {
      const max = t.lv === LV_MAX;
      $('upCost').textContent = max ? 'MAX' : '-' + upCost(t);
      $('btnUp').classList.toggle('off', max || gold < upCost(t));
      $('sellGold').textContent = '+' + refund(t);
    }
    // 고른 것이 있으면 그 설명을, 없으면 다음에 올 적을 보여 준다
    const tip = t ? GR.t('ct.' + t.kind) + ' Lv ' + t.lv + '\n' + GR.t('cd.' + t.kind) : sel ? GR.t('pickTower') : !towers.length ? GR.t('pickCell') : '';
    $('tip').textContent = tip;
    $('tip').hidden = !tip;
    $('next').hidden = !!tip;
    if (!tip) drawNext();
    $('btnWave').textContent = GR.t('waveNo', running ? wave : Math.min(WAVE_MAX, wave + 1));
    $('btnWave').classList.toggle('off', running);
    $('btnSpeed').textContent = fast ? 'x2' : 'x1';
  }

  function drawNext() {
    const g = $('next').getContext('2d'), count = {};
    for (const k of makeWave(stage, running ? wave : Math.min(WAVE_MAX, wave + 1))) count[k] = (count[k] || 0) + 1;
    g.setTransform(2, 0, 0, 2, 0, 0);
    g.clearRect(0, 0, 180, 34);
    g.font = "15px 'Jua', sans-serif"; g.textBaseline = 'middle'; g.fillStyle = '#dbe3ff';
    Object.keys(count).forEach((kind, i) => {
      g.save(); g.translate(16 + i * 60, 19); g.scale(0.8, 0.8);
      drawFoe(g, { kind, x: 0, y: kind === 'bat' ? 12 : 0, face: 1, born: 0 }, 0.3);
      g.restore();
      g.fillStyle = '#dbe3ff'; g.fillText('×' + count[kind], 31 + i * 60, 19);
    });
  }

  function showSelect() {
    state = 'select';
    const unlocked = GR.store.get('castle.unlocked', 1), box = $('levels');
    box.textContent = '';
    STAGES.forEach((_, i) => {
      const b = make('button', i + 1);
      b.disabled = i + 1 > unlocked;
      b.onclick = () => startStage(i + 1);
      box.append(b);
    });
    POPUPS.forEach(id => GR.show(id, id === 'popSelect'));
  }

  function setPaused(on) {
    if (state !== (on ? 'playing' : 'paused')) return;
    state = on ? 'paused' : 'playing';
    GR.show('popPause', on);
  }

  // ---- 그리기 ----
  const dot = (g, x, y, r, color) => { g.fillStyle = color; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
  const oval = (g, x, y, a, b, color) => { g.fillStyle = color; g.beginPath(); g.ellipse(x, y, a, b, 0, 0, 7); g.fill(); };
  const box = (g, x, y, w, h, r, color) => { g.fillStyle = color; GR.rr(g, x, y, w, h, r); g.fill(); };
  const poly = (g, pts, color) => { g.fillStyle = color; g.beginPath(); for (const [x, y] of pts) g.lineTo(x, y); g.closePath(); g.fill(); };

  function drawTower(g, t) {
    const k = TOWERS[t.kind];
    g.save();
    g.translate(t.x, t.y);
    oval(g, 0, 13, 17, 6, 'rgba(0,0,0,.2)');
    box(g, -14, -1, 28, 16, 5, '#8e97b5');                         // 돌 받침
    box(g, -14, -1, 28, 6, 3, '#c3cbe2');
    if (t.kind === 'bow') {
      box(g, -9, -15, 18, 17, 3, '#b9793f'); box(g, -11, -17, 22, 6, 3, '#e0a566');
      g.save(); g.translate(0, -15); g.rotate(t.ang);
      g.strokeStyle = '#6d3f1c'; g.lineWidth = 3; g.beginPath(); g.arc(-3, 0, 11, -1.15, 1.15); g.stroke();
      g.strokeStyle = '#fff6df'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(1.5, -10); g.lineTo(-5 + t.kick * 5, 0); g.lineTo(1.5, 10); g.stroke();
      if (t.kick < 0.5) { g.fillStyle = '#fff6df'; g.fillRect(-5, -1, 15, 2); poly(g, [[14, 0], [8, -3.5], [8, 3.5]], k.color); }
      g.restore();
    } else if (t.kind === 'cannon') {
      dot(g, 0, -7, 11, '#39405f');
      g.save(); g.translate(0, -8); g.rotate(t.ang);
      box(g, -4 - t.kick * 5, -6, 23, 12, 4, k.color); box(g, 14 - t.kick * 5, -7.5, 6, 15, 2, '#2a3050');
      g.restore();
      dot(g, 0, -8, 5, '#7f8ab5');
    } else if (t.kind === 'frost') {
      const y = -13 - t.kick * 3;
      poly(g, [[0, y - 14], [9, y], [0, y + 13], [-9, y]], k.color);
      poly(g, [[0, y - 14], [9, y], [0, y + 2]], '#d9f7ff'); poly(g, [[-9, y], [0, y + 2], [0, y + 13]], '#46b4e6');
      dot(g, -9, 0, 4, '#fff'); dot(g, 0, 1, 5, '#fff'); dot(g, 9, 0, 4, '#fff');
    } else {
      poly(g, [[-7, 1], [-3, -14], [3, -14], [7, 1]], '#5b4596');
      dot(g, 0, -18, 9 + t.kick * 2, 'rgba(192,139,255,.35)'); dot(g, 0, -18, 6.5, k.color); dot(g, -2, -20, 2.2, '#fff');
    }
    for (let i = 0; i < t.lv && t.lv > 1; i++) { dot(g, (i - (t.lv - 1) / 2) * 8, 10, 3.4, '#7a5310'); dot(g, (i - (t.lv - 1) / 2) * 8, 10, 2.4, '#ffd84d'); }
    g.restore();
  }

  function drawFoe(g, e, time) {
    const k = FOES[e.kind], beat = Math.sin((time - e.born) * k.speed * 0.16);
    g.save();
    g.translate(e.x, e.y);
    oval(g, 0, 9, e.kind === 'golem' ? 17 : 10, e.kind === 'golem' ? 6 : 4, 'rgba(0,0,0,.2)');
    g.scale(e.face < 0 ? -1 : 1, 1);
    if (e.kind === 'slime') {
      g.save(); g.translate(0, 9); g.scale(1 + beat * 0.1, 1 - beat * 0.12);
      g.fillStyle = '#3fae62'; g.beginPath(); g.moveTo(-12, 0); g.bezierCurveTo(-13, -22, 13, -22, 12, 0); g.closePath(); g.fill();
      g.fillStyle = '#7fe08f'; g.beginPath(); g.ellipse(-3, -12, 5, 3, -0.4, 0, 7); g.fill();
      dot(g, 2, -8, 2.2, '#17402a'); dot(g, 8, -8, 2.2, '#17402a');
      g.restore();
    } else if (e.kind === 'rat') {
      g.strokeStyle = '#d99aa8'; g.lineWidth = 2; g.beginPath(); g.moveTo(-9, 4); g.quadraticCurveTo(-17, 6 + beat * 4, -19, -1); g.stroke();
      oval(g, -1, 3, 11, 7, '#8b90ab'); dot(g, 8, 0, 6, '#a3a8c2'); dot(g, 5, -6, 3.4, '#d99aa8');
      dot(g, 10, -1, 1.5, '#1d2240'); dot(g, 14, 1, 1.6, '#d9607a');
      g.fillStyle = '#6d7290'; g.fillRect(-6 + beat * 3, 8, 4, 3); g.fillRect(3 - beat * 3, 8, 4, 3);
    } else if (e.kind === 'beetle') {
      g.strokeStyle = '#22284a'; g.lineWidth = 2;
      for (const x of [-7, 0, 7]) { g.beginPath(); g.moveTo(x, 5); g.lineTo(x + beat * 2.5, 11); g.stroke(); }
      dot(g, 11, 3, 5, '#22284a'); dot(g, 13, 1, 1.5, '#ffd84d');
      g.fillStyle = '#4a69b8'; g.beginPath(); g.arc(0, 6, 13, Math.PI, 0); g.closePath(); g.fill();
      g.strokeStyle = '#a9c0f5'; g.lineWidth = 2.5; g.beginPath(); g.arc(0, 6, 9, Math.PI * 1.1, Math.PI * 1.45); g.stroke();
      g.strokeStyle = '#2d4384'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(0, -7); g.lineTo(0, 6); g.stroke();
    } else if (e.kind === 'bat') {
      g.translate(0, -14 + beat * 2);
      for (const s of [-1, 1]) poly(g, [[s * 3, -2], [s * 11, -9 - beat * 5], [s * 18, -2 - beat * 7], [s * 13, 1 - beat * 3], [s * 9, 4 - beat * 2]], '#6a3fa8');
      dot(g, 0, 0, 7, '#8a5bd0'); poly(g, [[-6, -4], [-5, -11], [-1, -6]], '#8a5bd0'); poly(g, [[6, -4], [5, -11], [1, -6]], '#8a5bd0');
      dot(g, 0, -1, 1.7, '#fff'); dot(g, 4, -1, 1.7, '#fff');
    } else {
      box(g, -17, -8 + beat, 9, 17, 4, '#7d7468'); box(g, 9, -8 - beat, 9, 17, 4, '#7d7468');
      box(g, -11, 2, 9, 9, 3, '#6b6359'); box(g, 3, 2, 9, 9, 3, '#6b6359');
      box(g, -13, -22, 26, 27, 7, '#968c7e'); box(g, -13, -22, 26, 8, 6, '#b5ab9b');
      g.strokeStyle = '#6b6359'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(-9, -4); g.lineTo(-4, 0); g.lineTo(-6, 4); g.stroke();
      dot(g, 0, -10, 2.6, '#ff9b2f'); dot(g, 8, -10, 2.6, '#ff9b2f');
    }
    g.restore();
  }

  function drawLand() {
    const [a, b, road, edge, leaf] = LANDS[Math.floor((stage - 1) / 2)];
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
      ctx.fillStyle = (r + c) % 2 ? a : b;
      ctx.fillRect(c * CELL, r * CELL, CELL, CELL);
    }
    ctx.lineJoin = ctx.lineCap = 'round';
    for (const [color, width] of [[edge, 34], [road, 28]]) for (const { pts } of roads) {
      ctx.strokeStyle = color; ctx.lineWidth = width;
      ctx.beginPath(); pts.forEach(([x, y]) => ctx.lineTo(x, y)); ctx.stroke();
    }
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {   // 빈 칸의 나무·돌·풀. 탑을 지으면 사라진다
      const kind = (c * 7 + r * 13 + stage * 5) % 10, x = (c + 0.5) * CELL, y = (r + 0.5) * CELL;
      if (!canBuild(c, r)) continue;
      if (kind === 0) { oval(ctx, x, y + 10, 11, 4, 'rgba(0,0,0,.15)'); ctx.fillStyle = '#8a5a34'; ctx.fillRect(x - 2, y, 4, 10); dot(ctx, x, y - 6, 10, leaf); dot(ctx, x - 3, y - 9, 4, 'rgba(255,255,255,.25)'); }
      else if (kind === 4) { oval(ctx, x, y + 5, 10, 6, edge); oval(ctx, x - 2, y + 3, 7, 4, 'rgba(255,255,255,.35)'); }
      else if (kind === 7) { ctx.strokeStyle = leaf; ctx.lineWidth = 2; ctx.beginPath(); for (const s of [-4, 0, 4]) { ctx.moveTo(x + s, y + 6); ctx.lineTo(x + s * 1.8, y - 2); } ctx.stroke(); }
    }
    if (!running && state === 'playing') for (const r of roads) for (let i = 0; i < 3; i++) {   // 적이 들어올 곳을 화살표로 알린다
      const p = at(r, 26 + (clock * 34 + i * 26) % 78);
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(Math.atan2(p.dy, p.dx));
      ctx.strokeStyle = '#ee5563'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(-4, -7); ctx.lineTo(4, 0); ctx.lineTo(-4, 7); ctx.stroke();
      ctx.restore();
    }
  }

  function drawCastle() {
    const x = 4.5 * CELL + (hurtT > 0 ? Math.sin(clock * 70) * 3 : 0), y = H - 4;
    oval(ctx, x, y, 58, 6, 'rgba(0,0,0,.2)');
    box(ctx, x - 40, y - 34, 80, 34, 3, '#c3cbe2');
    for (let i = -3; i <= 3; i++) ctx.fillRect(x + i * 11 - 4, y - 40, 8, 8);
    for (const s of [-1, 1]) {
      box(ctx, x + s * 46 - 11, y - 46, 22, 46, 3, '#a9b2cf');
      poly(ctx, [[x + s * 46 - 14, y - 45], [x + s * 46, y - 66], [x + s * 46 + 14, y - 45]], '#e25563');
      box(ctx, x + s * 46 - 3, y - 36, 6, 10, 3, '#4a5580');
    }
    ctx.fillStyle = '#6b4a2f'; ctx.beginPath(); ctx.arc(x, y - 14, 12, Math.PI, 0); ctx.lineTo(x + 12, y); ctx.lineTo(x - 12, y); ctx.fill();
    ctx.strokeStyle = '#8f98b8'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(x, y - 14, 13, Math.PI, 0); ctx.stroke();
    if (hurtT > 0) { ctx.globalAlpha = hurtT; box(ctx, x - 60, y - 68, 120, 70, 8, '#ff3b4e'); ctx.globalAlpha = 1; }
    if (lives <= 3) for (let i = 0; i < 4; i++) {                  // 위험할 때는 연기가 오른다
      const s = (clock * 0.6 + i / 4) % 1;
      dot(ctx, x - 24 + i * 16 + Math.sin(clock * 2 + i) * 4, y - 40 - s * 40, 4 + s * 7, `rgba(60,60,80,${0.5 * (1 - s)})`);
    }
  }

  function drawFx(f) {
    const s = f.t / f.life;
    ctx.globalAlpha = 1 - s;
    if (f.kind === 'bolt') {
      for (const [color, width] of [['#c08bff', 6], ['#fff', 2]]) {
        ctx.strokeStyle = color; ctx.lineWidth = width; ctx.beginPath();
        f.path.forEach(([x, y], i) => {
          if (i) { const [u, v] = f.path[i - 1]; for (const q of [0.25, 0.5, 0.75]) ctx.lineTo(u + (x - u) * q + Math.sin(q * 40 + f.t * 90) * 5, v + (y - v) * q + Math.cos(q * 50 + f.t * 90) * 5); }
          ctx.lineTo(x, y);
        });
        ctx.stroke();
      }
    } else if (f.kind === 'puff') {
      for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3, r = (f.big ? 34 : 18) * Math.sqrt(s); dot(ctx, f.x + r * Math.cos(a), f.y + r * Math.sin(a), (f.big ? 9 : 5) * (1 - s) + 1, '#fff'); }
    } else {
      dot(ctx, f.x, f.y, f.r * (0.4 + 0.6 * s), f.kind === 'ice' ? 'rgba(160,232,255,.7)' : 'rgba(255,170,60,.8)');
      if (f.kind === 'boom') dot(ctx, f.x, f.y, f.r * 0.5 * (1 - s), '#fff3c4');
    }
    ctx.globalAlpha = 1;
  }

  function drawSel() {
    const [c, r] = sel, x = (c + 0.5) * CELL, y = (r + 0.5) * CELL, t = towerAt(c, r);
    const ring = (radius, color, width) => { ctx.strokeStyle = color; ctx.lineWidth = width; ctx.beginPath(); ctx.arc(x, y, radius, 0, 7); ctx.stroke(); };
    if (t) { dot(ctx, x, y, reach(t), 'rgba(255,255,255,.18)'); ring(reach(t), '#fff', 2); }
    else for (const k of KINDS) ring(TOWERS[k].range * CELL, TOWERS[k].color, 2);   // 지을 수 있는 탑마다의 사거리
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 3;
    GR.rr(ctx, x - 18, y - 18, 36, 36, 7); ctx.stroke();
  }

  function draw() {
    if (!roads.length) return;
    drawLand();
    drawCastle();
    if (sel) drawSel();
    for (const o of [...towers, ...foes].sort((a, b) => a.y - b.y)) if (o.lv) drawTower(ctx, o); else drawFoe(ctx, o, clock);
    for (const e of foes) {
      const wide = e.kind === 'golem' ? 36 : 22, top = e.y - (e.kind === 'golem' ? 32 : e.kind === 'bat' ? 30 : 20);
      if (e.slowT > 0) { ctx.strokeStyle = 'rgba(110,215,255,.9)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(e.x, e.y + 9, wide / 2 + 2, 6, 0, 0, 7); ctx.stroke(); }
      if (e.hp < e.max) { ctx.fillStyle = 'rgba(20,24,50,.7)'; ctx.fillRect(e.x - wide / 2 - 1, top - 1, wide + 2, 5); ctx.fillStyle = e.hp > e.max * 0.35 ? '#6be06b' : '#ff5d6c'; ctx.fillRect(e.x - wide / 2, top, wide * e.hp / e.max, 3); }
    }
    for (const s of shots) {
      const a = Math.atan2(s.ty - s.y, s.tx - s.x);
      if (s.kind === 'bow') { ctx.save(); ctx.translate(s.x, s.y); ctx.rotate(a); ctx.fillStyle = '#6d3f1c'; ctx.fillRect(-8, -1, 13, 2); poly(ctx, [[8, 0], [3, -3], [3, 3]], '#fff6df'); ctx.restore(); }
      else dot(ctx, s.x, s.y, s.kind === 'cannon' ? 5 : 4.5, s.kind === 'cannon' ? '#22284a' : '#bff0ff');
    }
    fx.forEach(drawFx);
    if (noteT > 0) {
      ctx.globalAlpha = Math.min(1, noteT * 3);
      ctx.font = "19px 'Jua', sans-serif"; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      const w = ctx.measureText(note).width + 34;
      box(ctx, W / 2 - w / 2, 184, w, 36, 18, 'rgba(28,36,80,.88)');
      ctx.fillStyle = '#ffe07a'; ctx.fillText(note, W / 2, 203);
      ctx.globalAlpha = 1;
    }
  }

  let last = 0, rest = 0;
  function frame(t) {
    // 고정 간격으로 나눠 계산해 화면 속도가 달라도 같은 결과가 나온다. 빠르게는 같은 간격을 두 배로 돌린다
    rest += Math.min(0.05, (t - last) / 1000) * (fast ? 2 : 1);
    last = t;
    for (; rest >= STEP; rest -= STEP) step(STEP);
    draw();
    requestAnimationFrame(frame);
  }

  function choose(c, r) {
    sel = canBuild(c, r) || towerAt(c, r) ? [c, r] : null;
    if (sel) cursor = sel;
    refresh();
  }
  function setFast() { fast = !fast; refresh(); }

  for (const kind of KINDS) {
    const b = document.createElement('button');
    b.className = 'key';
    b.dataset.kind = kind;
    b.append(icon(36, g => drawTower(g, { kind, x: 22, y: 26, lv: 1, ang: -0.6, kick: 0 })), make('span', GR.t('ct.' + kind)), make('small', TOWERS[kind].cost));
    b.onclick = () => build(kind);
    $('shop').append(b);
    const fig = document.createElement('figure');
    fig.append(icon(36, g => drawTower(g, { kind, x: 22, y: 26, lv: 1, ang: -0.6, kick: 0 })), make('b', GR.t('ct.' + kind)), make('span', GR.t('cd.' + kind)));
    $('guide').append(fig);
  }
  $('next').width = 360; $('next').height = 68;

  $('field').addEventListener('pointerdown', e => {
    if (state !== 'playing') return;
    const b = $('field').getBoundingClientRect();
    const c = Math.floor((e.clientX - b.left) / b.width * COLS), r = Math.floor((e.clientY - b.top) / b.height * ROWS);
    if (sel && sel[0] === c && sel[1] === r) { sel = null; refresh(); } else choose(c, r);
  });

  const MOVES = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] };
  addEventListener('keydown', e => {
    const digit = /^(Digit|Numpad)([1-4])$/.exec(e.code);
    if (MOVES[e.code]) {
      e.preventDefault();
      if (state !== 'playing') return;
      let [c, r] = cursor;                                        // 길은 건너뛰고 다음에 고를 수 있는 칸으로 간다
      if (sel) do { c += MOVES[e.code][0]; r += MOVES[e.code][1]; } while (c >= 0 && c < COLS && r >= 0 && r < ROWS && !canBuild(c, r) && !towerAt(c, r));
      if (canBuild(c, r) || towerAt(c, r)) choose(c, r);
    } else if (digit) build(KINDS[digit[2] - 1]);
    else if (e.code === 'KeyU') upgrade();
    else if (e.code === 'KeyX' || e.code === 'Delete') sell();
    else if (e.code === 'KeyF') setFast();
    else if (e.code === 'Space') {
      e.preventDefault();
      if (e.repeat) return;
      if (state === 'paused') setPaused(false); else startWave();
    } else if (e.code === 'KeyP' || e.code === 'Escape') {
      e.preventDefault();
      if (!e.repeat) setPaused(state === 'playing');
    }
  });

  $('btnWave').onclick = startWave;
  $('btnSpeed').onclick = setFast;
  $('btnUp').onclick = upgrade;
  $('btnSell').onclick = sell;
  $('btnPause').onclick = () => setPaused(true);
  $('btnResume').onclick = () => setPaused(false);
  $('btnNext').onclick = () => startStage(stage + 1);
  document.querySelectorAll('[data-retry]').forEach(el => { el.onclick = () => startStage(stage); });
  document.querySelectorAll('[data-select]').forEach(el => { el.onclick = showSelect; });
  document.addEventListener('visibilitychange', () => { if (document.hidden) setPaused(true); });

  refresh();
  showSelect();
  requestAnimationFrame(frame);
})();
