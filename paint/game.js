// 물감 나누기: 병의 물감을 옮겨 부어, 병마다 한 가지 색만 모은다
(() => {
  const W = 400, H = 450, STAGE_MAX = 50, CAP = 4, SPARE = 2;     // 병 하나에 4칸, 빈 병 2개
  const BW = 38, UNIT = 29, BH = CAP * UNIT + 14;                 // 병 안쪽 너비, 한 칸 높이, 안쪽 높이(위쪽 여유 14px)
  const MOUTH_Y = [66, 284], GAP = 74, LIFT = 16;                 // 줄마다 병 입구의 y, 병 사이의 최대 간격, 고른 병을 드는 높이
  const MOVE_T = 0.2, POUR_T = 0.12, CLEAR_DELAY = 0.9;           // 병이 오가는 시간, 한 칸 붓는 시간, 다 모은 뒤 결과 창까지(초)
  const SEED = 1000;                                              // 50단계가 모두 풀리고 차츰 어려워지도록 골라 둔 값. 바꾸면 못 푸는 단계가 생길 수 있다
  // 색 수: 3색으로 시작해 처음에는 빨리, 뒤로 갈수록 천천히 늘어 42단계부터 12색
  const colorsAt = stage => Math.min(12, 3 + Math.floor(1.42 * Math.sqrt(stage - 1)));
  // 물감: 색, 무늬 [꼭짓점 수, 안쪽 반지름 비율, 돌린 각도]. 색이 비슷해 보여도 무늬로 구별할 수 있다
  const PAINTS = [
    ['#f0445a', 12, 0.97, 0], ['#3f6fe8', 3, 0.5, 0], ['#ffd93b', 5, 0.45, 0], ['#4dbb4a', 4, 0.71, 0],
    ['#9a5cf0', 4, 0.35, 0], ['#ff9436', 4, 0.71, 0.785], ['#6bd0ff', 6, 0.5, 0], ['#ff9bd0', 3, 0.5, 3.142],
    ['#9c5f38', 2, 0.35, 0], ['#12a596', 2, 0.35, 1.571], ['#f7f0dc', 4, 0.3, 0.785], ['#7d88a8', 5, 0.81, 0],
  ];
  const POPUPS = ['popSelect', 'popPause', 'popClear'];

  const $ = id => document.getElementById(id);
  const ctx = GR.fitCanvas($('field'), W, H, () => draw());

  let state = 'select', stage = 1, tubes = [], log = [], sel = -1, cur = -1, stuck = false, wait = 0;
  let pouring = null, lift = [], capT = [];                       // 붓는 동작, 병마다 들린 높이, 마개가 닫힌 뒤 지난 시간

  // 단계마다 늘 같은 문제가 나오도록 씨앗값으로 만드는 난수
  function rng(seed) {
    return () => {
      seed = seed + 0x6D2B79F5 | 0;
      let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }

  // 색마다 4칸씩 섞어 병에 나눠 담고 빈 병을 더한다
  function deal(stage) {
    const n = colorsAt(stage), rand = rng(SEED + stage);
    const units = Array.from({ length: n * CAP }, (_, i) => i % n);
    for (let i = units.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [units[i], units[j]] = [units[j], units[i]]; }
    return Array.from({ length: n + SPARE }, (_, i) => units.slice(i * CAP, (i + 1) * CAP));
  }

  // ---- 규칙 ----
  const top = b => b[b.length - 1];
  const run = b => { let k = 0; while (k < b.length && b[b.length - 1 - k] === top(b)) k++; return k; };   // 맨 위에 이어진 같은 색 칸 수
  const isDone = b => b.length === CAP && run(b) === CAP;
  const canPour = (a, b) => a !== b && a.length > 0 && b.length < CAP && (!b.length || top(a) === top(b));
  // 쓸모 있는 수가 하나라도 있는지: 한 색뿐인 병을 빈 병에 옮기는 것은 뺀다
  const anyMove = () => tubes.some(a => tubes.some(b => canPour(a, b) && (b.length || run(a) < a.length)));

  function hud() {
    $('stage').textContent = stage;
    $('moves').textContent = log.length;
    $('sorted').textContent = tubes.filter(isDone).length + '/' + colorsAt(stage);
  }

  function startStage(s) {
    stage = s;
    tubes = deal(stage);
    log = []; sel = cur = -1; stuck = false; pouring = null;
    lift = tubes.map(() => 0); capT = tubes.map(() => 0);
    state = 'playing';
    POPUPS.forEach(id => GR.show(id, false));
    hud();
  }

  function pour(a, b) {
    const n = Math.min(run(tubes[a]), CAP - tubes[b].length);
    pouring = { a, b, n, color: top(tubes[a]), from: tubes[a].slice(), to: tubes[b].slice(), t: 0 };
    tubes[b].push(...tubes[a].splice(-n));
    log.push([a, b, n]);
    sel = -1;
    hud();
  }

  // 붓는 동작을 끝낸다. 다 모았는지, 막혔는지는 이때 본다
  function settle() {
    if (!pouring) return;
    lift[pouring.a] = 0;
    capT[pouring.b] = 0;
    pouring = null;
    if (tubes.every(b => !b.length || isDone(b))) { state = 'done'; wait = CLEAR_DELAY; }
    else stuck = !anyMove();
  }

  function tap(i) {
    settle();                                                     // 붓는 중에 누르면 그 동작은 바로 끝낸다
    if (state !== 'playing') return;
    if (i < 0 || i === sel) sel = -1;
    else if (sel >= 0 && canPour(tubes[sel], tubes[i])) pour(sel, i);
    else sel = tubes[i].length && !isDone(tubes[i]) ? i : -1;
  }

  function undo() {
    settle();
    if (state !== 'playing' || !log.length) return;
    const [a, b, n] = log.pop();
    tubes[a].push(...tubes[b].splice(-n));
    sel = -1; stuck = false;
    hud();
  }

  function clear() {
    state = 'clear';
    const last = stage === STAGE_MAX;
    GR.store.set('paint.unlocked', Math.max(GR.store.get('paint.unlocked', 1), Math.min(STAGE_MAX, stage + 1)));
    $('clearTitle').textContent = last ? GR.t('allClear') : GR.t('stageClear', stage);
    $('clearMoves').textContent = log.length;
    $('btnNext').hidden = last;
    GR.show('popClear', true);
  }

  function showSelect() {
    state = 'select';
    const unlocked = GR.store.get('paint.unlocked', 1), box = $('levels');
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

  function step(dt) {
    if (state !== 'playing' && state !== 'done') return;
    tubes.forEach((b, i) => { lift[i] += ((i === sel ? LIFT : 0) - lift[i]) * Math.min(1, dt * 18); capT[i] += dt; });
    if (pouring && (pouring.t += dt) >= MOVE_T * 2 + pouring.n * POUR_T) settle();
    if (state === 'done' && (wait -= dt) <= 0) clear();
  }

  // ---- 그리기 ----
  // 병을 두 줄로 나눠 놓는다: 병의 가운데 x, 입구 y
  function spot(i) {
    const first = Math.ceil(tubes.length / 2), row = i < first ? 0 : 1, n = row ? tubes.length - first : first;
    return { x: W / 2 + ((i - row * first) - (n - 1) / 2) * Math.min(GAP, W / n), y: MOUTH_Y[row] };
  }

  // 병을 a만큼 기울였을 때 v칸의 물감이 차오르는 높이(붓는 쪽 입구 모서리에서 아래로 잰 거리). 부피가 그대로이도록 계산한다
  function surface(v, a) {
    const up = BW * Math.sin(a), down = BH * Math.cos(a), lo = Math.min(up, down), all = BW * BH;
    const wide = all / Math.max(up, down), area = v * UNIT * BW, corner = wide * lo / 2;
    const deep = area < corner ? Math.sqrt(2 * lo * area / wide)
      : area > all - corner ? up + down - Math.sqrt(2 * lo * (all - area) / wide)
      : area / wide + lo / 2;
    return down - deep;
  }
  // v칸이 남았을 때 물감이 입구 모서리에 딱 닿는 기울기
  function tiltFor(v) {
    const area = v * UNIT * BW, all = BW * BH;
    return area > all / 2 ? Math.atan(2 * (all - area) / (BW * BW)) : area > 0 ? Math.atan(BH * BH / (2 * area)) : Math.PI / 2;
  }

  function drawMark(color, x, y) {
    const [hex, n, inner, turn] = PAINTS[color];
    ctx.fillStyle = ['#ffd93b', '#f7f0dc', '#6bd0ff', '#ff9bd0'].includes(hex) ? 'rgba(60,50,110,.4)' : 'rgba(255,255,255,.6)';
    ctx.beginPath();
    for (let k = 0; k < n * 2; k++) {
      const a = turn + k * Math.PI / n, r = k % 2 ? 7 * inner : 7;
      ctx.lineTo(x + r * Math.sin(a), y - r * Math.cos(a));
    }
    ctx.fill();
  }

  // 병 하나: (x, y)는 붓는 쪽(side: 오른쪽 1, 왼쪽 -1) 입구 모서리, parts는 아래부터 [색, 칸 수]
  function drawBottle(parts, x, y, a, side) {
    const left = side > 0 ? -BW : 0;
    const glass = () => {
      ctx.beginPath();
      ctx.moveTo(left, 0); ctx.lineTo(left, BH - 14);
      ctx.arcTo(left, BH, left + 14, BH, 14); ctx.arcTo(left + BW, BH, left + BW, BH - 14, 14);
      ctx.lineTo(left + BW, 0);
    };
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(a * side);
    ctx.save();
    glass();
    ctx.clip();
    ctx.fillStyle = 'rgba(255,255,255,.12)';
    ctx.fillRect(left, 0, BW, BH);
    ctx.rotate(-a * side);                                        // 물감의 윗면은 병을 기울여도 늘 수평이다
    let v = parts.reduce((sum, p) => sum + p[1], 0);
    for (let i = parts.length - 1; i >= 0; i--) {
      if (parts[i][1] <= 0) continue;
      const level = surface(v, a);
      ctx.fillStyle = PAINTS[parts[i][0]][0];
      ctx.fillRect(-300, level, 600, 600);
      ctx.fillStyle = 'rgba(255,255,255,.35)';
      ctx.fillRect(-300, level, 600, 3);
      v -= parts[i][1];
    }
    ctx.restore();
    ctx.fillStyle = 'rgba(255,255,255,.22)';
    GR.rr(ctx, left + 5, 10, 5, BH - 30, 2.5); ctx.fill();
    ctx.strokeStyle = 'rgba(226,236,255,.85)';
    ctx.lineWidth = 3;
    glass(); ctx.stroke();
    ctx.fillStyle = '#e2ecff';
    GR.rr(ctx, left - 5, -5, BW + 10, 7, 3.5); ctx.fill();
    ctx.restore();
  }

  // 다 모은 병: 마개가 내려와 닫히고 물감 방울이 튄다
  function drawCap(i, x, y) {
    const t = Math.min(1, capT[i] / 0.25);
    ctx.globalAlpha = t;
    ctx.fillStyle = '#c98a4b';
    GR.rr(ctx, x - 14, y - 17 - (1 - t) * 24, 28, 17, 5); ctx.fill();
    ctx.fillStyle = '#e3ad70';
    GR.rr(ctx, x - 14, y - 17 - (1 - t) * 24, 28, 6, 3); ctx.fill();
    const s = capT[i] / 0.7;
    if (s < 1) {
      ctx.globalAlpha = 1 - s;
      ctx.fillStyle = PAINTS[tubes[i][0]][0];
      for (let k = 0; k < 10; k++) {
        const a = k * Math.PI / 5, r = 16 + 40 * Math.sqrt(s);
        ctx.beginPath(); ctx.arc(x + r * Math.cos(a), y - 6 + r * Math.sin(a) * 0.8, 4 * (1 - s) + 1, 0, 7); ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  }

  const ease = t => t * t * (3 - 2 * t);

  function drawPouring() {
    const { a, b, n, color, from, to, t } = pouring;
    const s = spot(a), d = spot(b), amount = from.length;
    const p = Math.max(0, Math.min(1, (t - MOVE_T) / (n * POUR_T)));               // 부은 정도
    const near = ease(Math.max(0, Math.min(1, t < MOVE_T ? t / MOVE_T : 1 - (t - MOVE_T - n * POUR_T) / MOVE_T)));
    // 기울인 병이 화면 밖으로 나가지 않게, 가장자리에서는 안쪽에서 붓는다
    const side = d.x < 150 ? -1 : d.x > W - 150 ? 1 : s.x <= d.x ? 1 : -1;
    const x0 = s.x + side * BW / 2, y0 = s.y - LIFT, x1 = d.x - side * 3, y1 = d.y - 12;
    const x = x0 + (x1 - x0) * near, y = y0 + (y1 - y0) * near;
    if (p > 0 && p < 1) {                                         // 떨어지는 물감 줄기
      ctx.fillStyle = PAINTS[color][0];
      GR.rr(ctx, x1 - 3, y1 - 2, 6, d.y + BH - (to.length + n * p) * UNIT - y1 + 4, 3); ctx.fill();
    }
    drawBottle(joined([...from.slice(0, amount - n).map(c => [c, 1]), [color, n * (1 - p)]]), x, y, Math.max(1e-4, tiltFor(amount - n * p) * near), side);
  }

  function draw() {
    ctx.fillStyle = '#2b3765';
    ctx.fillRect(0, 0, W, H);
    for (const y of MOUTH_Y) {                                    // 선반
      ctx.fillStyle = '#8a5a34'; ctx.fillRect(0, y + BH + 3, W, 13);
      ctx.fillStyle = '#b57b48'; ctx.fillRect(0, y + BH + 3, W, 5);
      ctx.fillStyle = 'rgba(0,0,0,.18)'; ctx.fillRect(0, y + BH + 16, W, 6);
    }
    tubes.forEach((b, i) => {
      if (pouring && i === pouring.a) return;
      const { x, y } = spot(i), filling = pouring && i === pouring.b;
      const p = filling ? Math.max(0, Math.min(1, (pouring.t - MOVE_T) / (pouring.n * POUR_T))) : 0;
      const parts = filling ? [...pouring.to.map(c => [c, 1]), [pouring.color, pouring.n * p]] : b.map(c => [c, 1]);
      drawBottle(joined(parts), x + BW / 2, y - lift[i], 1e-4, 1);
      (filling ? pouring.to : b).forEach((c, k) => drawMark(c, x, y - lift[i] + BH - (k + 0.5) * UNIT + 1));
      if (!filling && isDone(b)) drawCap(i, x, y);
      if (i === cur) {
        ctx.fillStyle = '#ffd23c';
        ctx.beginPath(); ctx.moveTo(x, y + BH + 22); ctx.lineTo(x - 9, y + BH + 35); ctx.lineTo(x + 9, y + BH + 35); ctx.fill();
      }
    });
    if (pouring) drawPouring();
    if (stuck && !pouring) {
      ctx.font = "18px 'Jua', sans-serif";
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      const w = ctx.measureText(GR.t('paintStuck')).width + 36;
      ctx.fillStyle = '#ee5563'; GR.rr(ctx, W / 2 - w / 2, 231, w, 34, 17); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.fillText(GR.t('paintStuck'), W / 2, 249);
    }
  }
  // 이어진 같은 색은 한 덩어리로 그린다
  const joined = parts => parts.reduce((out, [c, v]) => { const last = out[out.length - 1]; if (last && last[0] === c) last[1] += v; else out.push([c, v]); return out; }, []);

  let last = 0;
  function frame(t) {
    step(Math.min(0.05, (t - last) / 1000));
    last = t;
    draw();
    requestAnimationFrame(frame);
  }

  $('field').addEventListener('pointerdown', e => {
    const box = $('field').getBoundingClientRect();
    const x = (e.clientX - box.left) / box.width * W, y = (e.clientY - box.top) / box.height * H;
    const row = y < H / 2 ? MOUTH_Y[0] : MOUTH_Y[1];
    cur = -1;
    tap(tubes.findIndex((b, i) => { const s = spot(i); return s.y === row && Math.abs(x - s.x) <= Math.min(GAP, W / 7) / 2; }));
  });

  const MOVES = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
  addEventListener('keydown', e => {
    if (MOVES[e.code]) {
      e.preventDefault();
      if (state !== 'playing') return;
      const [dx, dy] = MOVES[e.code], first = Math.ceil(tubes.length / 2), end = tubes.length - 1;
      if (cur < 0) cur = 0;
      else if (dx) cur = Math.max(0, Math.min(end, cur + dx));
      else if (dy > 0 && cur < first) cur = Math.min(end, cur + first);
      else if (dy < 0 && cur >= first) cur -= first;
    } else if (e.code === 'Space') {
      e.preventDefault();
      if (!e.repeat && cur >= 0) tap(cur);
    } else if (e.code === 'KeyZ' || e.code === 'Backspace') {
      e.preventDefault();
      undo();
    } else if (e.code === 'KeyR') {
      if (state === 'playing') startStage(stage);
    } else if (e.code === 'KeyP' || e.code === 'Escape') {
      e.preventDefault();
      if (!e.repeat) setPaused(state === 'playing');
    }
  });

  $('btnUndo').onclick = undo;
  $('btnPause').onclick = () => setPaused(true);
  $('btnResume').onclick = () => setPaused(false);
  $('btnNext').onclick = () => startStage(stage + 1);
  document.querySelectorAll('[data-retry]').forEach(el => { el.onclick = () => startStage(stage); });
  document.querySelectorAll('[data-select]').forEach(el => { el.onclick = showSelect; });

  hud();
  showSelect();
  requestAnimationFrame(frame);
})();
