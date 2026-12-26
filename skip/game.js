// 물수제비: 힘을 모아 돌을 던지고, 물에 닿는 순간 터치해 튕기며 다음 섬까지 건너가는 게임 (50단계)
(() => {
  const W = 480, H = 360, SEA = 270, STEP = 1 / 120;
  const GRAV = 900, CHARGE = 1.1;                    // 힘은 1.1초에 가득 차고, 계속 누르면 다시 줄어든다
  const VX_MIN = 200, VX_MAX = 400, SLOWEST = 130;   // 던지는 빠르기(약~강), 이보다 느려지면 가라앉는다
  const START_Y = SEA - 60, THROW_VY = -120;
  const PERFECT = 0.06, GOOD = 0.16;                 // 물에 닿는 순간과의 차이(초)
  const KEEP = { PERFECT: 0.93, GOOD: 0.84 };        // 튕긴 뒤 남는 빠르기
  const STAGE_MAX = 50, NEAR = 480, FAR = 1500;      // 섬까지의 거리(px): 1단계 → 50단계
  const OVER_DELAY = 0.8;
  const FONT = "'Jua', sans-serif";
  const POPUPS = ['popSelect', 'popPause', 'popClear', 'popFail'];

  const $ = id => document.getElementById(id);
  const ctx = GR.fitCanvas($('field'), W, H, () => draw());

  let state = 'select', resumeTo = 'aim', stage = 1, goal = 0, wind = 0, amp = 0;
  let stone, clock = 0, power = 0, charging = false, chargeT = 0, tapAt = null, contactAt = 0;
  let hops = 0, perfects = 0, overT = 0, why = '', banner = null, rings = [], camX = -110;

  const windOf = s => Math.max(0, s - 20) * 0.3;     // 21단계부터 맞바람
  const waveOf = s => Math.max(0, s - 10) * 0.22;    // 11단계부터 파도
  const surface = (x, t, a) => SEA + a * Math.sin(x / 38 + t * 2.4);
  const hopSpeed = vx => 220 + vx * 0.25;            // 느려질수록 낮게, 빠른 박자로 튄다

  function advance(s, dt, w) {
    s.vx = Math.max(0, s.vx - w * dt);
    s.vy += GRAV * dt;
    s.x += s.vx * dt;
    s.y += s.vy * dt;
  }

  const goalOf = s => Math.round(NEAR + (FAR - NEAR) * (s - 1) / (STAGE_MAX - 1));
  const meters = () => Math.max(0, Math.ceil((goal - stone.x) / 10)) + 'm';

  function hud() {
    $('stage').textContent = stage;
    $('remain').textContent = meters();
    $('hops').textContent = hops;
  }

  function startStage(s) {
    stage = s; goal = goalOf(s); wind = windOf(s); amp = waveOf(s);
    stone = { x: 0, y: START_Y, vx: 0, vy: 0 };
    power = chargeT = 0; charging = false; tapAt = null;
    hops = perfects = 0; banner = null; rings = []; camX = -110;
    state = 'aim';
    POPUPS.forEach(id => GR.show(id, false));
    hud();
  }

  function down() {
    if (state === 'aim') { if (!charging) { charging = true; chargeT = 0; power = 0; } }
    else if (state === 'fly') { if (tapAt === null) tapAt = clock; }      // 한 번 튈 때 첫 터치만 인정
    else if (state === 'skim') bounce(clock - contactAt);
  }

  function up() {
    if (state !== 'aim' || !charging) return;
    charging = false;
    stone.vx = VX_MIN + (VX_MAX - VX_MIN) * power;
    stone.vy = THROW_VY;
    state = 'fly';
    tapAt = null;
  }

  function bounce(diff) {
    const grade = diff <= PERFECT ? 'PERFECT' : 'GOOD';
    stone.vx *= KEEP[grade];
    hops++;
    if (grade === 'PERFECT') perfects++;
    rings.push({ x: stone.x, t: 0 });
    hud();
    if (stone.vx < SLOWEST) { sink('slow'); return; }
    stone.vy = -hopSpeed(stone.vx);
    stone.y = surface(stone.x, clock, amp) - 1;
    banner = { text: grade === 'PERFECT' ? 'PERFECT!' : 'GOOD', color: grade === 'PERFECT' ? '#ffd23c' : '#9fe0ff', t: 0.6 };
    state = 'fly';
    tapAt = null;
  }

  function sink(reason) {
    why = reason;
    state = 'sunk';
    overT = OVER_DELAY;
    rings.push({ x: stone.x, t: 0 });
    hud();
  }

  function arrive() {
    state = 'landed';
    overT = OVER_DELAY;
    stone.x = goal + 20; stone.y = SEA - 18;
    GR.store.set('skip.unlocked', Math.max(GR.store.get('skip.unlocked', 1), Math.min(STAGE_MAX, stage + 1)));
    banner = null;
    hud();
  }

  function step(dt) {
    if (state === 'select' || state === 'paused') return;
    clock += dt;
    for (const r of rings) r.t += dt;
    rings = rings.filter(r => r.t < 0.8);
    if (banner && (banner.t -= dt) <= 0) banner = null;

    if (state === 'aim') {
      if (charging) { const p = (chargeT += dt) / CHARGE % 2; power = p <= 1 ? p : 2 - p; }
    } else if (state === 'fly') {
      advance(stone, dt, wind);
      if (stone.x >= goal) arrive();
      else if (stone.vy > 0 && stone.y >= surface(stone.x, clock, amp)) {
        stone.y = surface(stone.x, clock, amp);
        if (tapAt === null) { state = 'skim'; contactAt = clock; }
        else if (clock - tapAt <= GOOD) bounce(clock - tapAt);
        else sink('early');
      }
      hud();
    } else if (state === 'skim') {                   // 물에 닿은 직후: 살짝 늦은 터치까지 받아 준다
      stone.x += stone.vx * dt;
      stone.y = surface(stone.x, clock, amp);
      if (stone.x >= goal) arrive();
      else if (clock - contactAt > GOOD) sink('late');
    } else if (state === 'sunk' || state === 'landed') {
      if (state === 'sunk') stone.y += 60 * dt;
      if (overT > 0 && (overT -= dt) <= 0) result();
    }
  }

  function result() {
    if (state === 'landed') {
      $('clearTitle').textContent = stage === STAGE_MAX ? GR.t('allClear') : GR.t('stageClear', stage);
      $('clearHops').textContent = hops;
      $('clearPerfect').textContent = perfects;
      $('btnNext').hidden = stage === STAGE_MAX;
      GR.show('popClear', true);
    } else {
      $('failWhy').textContent = GR.t('fail.' + why);
      $('failRemain').textContent = meters();
      GR.show('popFail', true);
    }
  }

  // 지금 날아가는 돌이 물에 닿을 때까지 남은 시간과 그 위치 (타이밍 고리용)
  function nextContact() {
    const s = { ...stone };
    for (let t = STEP; t < 2; t += STEP) {
      advance(s, STEP, wind);
      if (s.vy > 0 && s.y >= surface(s.x, clock + t, amp)) return { t, x: s.x };
    }
    return null;
  }

  function showSelect() {
    const unlocked = GR.store.get('skip.unlocked', 1), box = $('levels');
    startStage(unlocked);                            // 배경에는 다음에 도전할 단계를 보여 준다
    state = 'select';
    box.textContent = '';
    for (let s = 1; s <= STAGE_MAX; s++) {
      const b = document.createElement('button');
      b.textContent = s;
      b.disabled = s > unlocked;
      b.onclick = () => startStage(s);
      box.append(b);
    }
    GR.show('popSelect', true);
    box.children[unlocked - 1].scrollIntoView({ block: 'center' });
  }

  function setPaused(on) {
    if (on) {
      if (!['aim', 'fly', 'skim'].includes(state)) return;
      resumeTo = state; state = 'paused'; charging = false; power = 0;
    } else {
      if (state !== 'paused') return;
      state = resumeTo;
    }
    GR.show('popPause', on);
  }

  function island(x, width, flag, palm) {                    // palm: 야자수 위치(섬 폭에 대한 비율)
    ctx.fillStyle = '#f2d28a';
    ctx.beginPath(); ctx.ellipse(x + width / 2, SEA + 8, width / 2, 24, 0, Math.PI, 0); ctx.fill();
    ctx.fillStyle = '#4fbf7a';
    ctx.beginPath(); ctx.ellipse(x + width / 2, SEA - 6, width / 2 - 22, 10, 0, Math.PI, 0); ctx.fill();
    ctx.fillStyle = '#8a5a32'; ctx.fillRect(x + width * palm, SEA - 62, 7, 52);
    ctx.fillStyle = '#2f9e5a';
    for (const a of [-2.7, -2.1, -1.1, -0.4]) { ctx.beginPath(); ctx.ellipse(x + width * palm + 3 + Math.cos(a) * 20, SEA - 62 + Math.sin(a) * 9, 20, 5, a, 0, 7); ctx.fill(); }
    if (flag) {
      ctx.fillStyle = '#fff'; ctx.fillRect(x + 24, SEA - 60, 3, 46);
      ctx.fillStyle = '#ee5563'; ctx.beginPath(); ctx.moveTo(x + 27, SEA - 60); ctx.lineTo(x + 50, SEA - 52); ctx.lineTo(x + 27, SEA - 44); ctx.fill();
    }
  }

  // 지구를 한 바퀴 도는 여행에서 지금 위치
  function globe() {
    const cx = 440, cy = 40, a = -Math.PI / 2 + (stage - 1) / STAGE_MAX * Math.PI * 2;
    ctx.fillStyle = '#3f8fe0'; ctx.beginPath(); ctx.arc(cx, cy, 22, 0, 7); ctx.fill();
    ctx.fillStyle = '#4fbf7a';
    for (const [dx, dy, rx, ry] of [[-7, -7, 9, 6], [8, 3, 7, 10], [-6, 11, 6, 4]]) { ctx.beginPath(); ctx.ellipse(cx + dx, cy + dy, rx, ry, 0.5, 0, 7); ctx.fill(); }
    ctx.strokeStyle = 'rgba(255,255,255,.5)'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(cx, cy, 29, 0, 7); ctx.stroke();
    ctx.fillStyle = '#ffd23c'; ctx.beginPath(); ctx.arc(cx + Math.cos(a) * 29, cy + Math.sin(a) * 29, 5, 0, 7); ctx.fill();
    ctx.fillStyle = '#1d4e7a'; ctx.font = '13px ' + FONT;
    ctx.fillText(stage + ' / ' + STAGE_MAX, cx, cy + 46);
  }

  function draw() {
    if (!stone) return;
    if (state !== 'paused') camX = Math.max(-110, Math.min(stone.x, goal) - 110);
    const sky = ctx.createLinearGradient(0, 0, 0, SEA);
    sky.addColorStop(0, '#5fa8ee'); sky.addColorStop(1, '#d6f0ff');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = 'rgba(255,255,255,.85)';
    for (let i = 0; i < 4; i++) {
      const x = ((i * 190 + 60 - camX * 0.15) % (W + 120) + W + 120) % (W + 120) - 60;
      for (const [dx, r] of [[0, 14], [18, 19], [38, 13]]) { ctx.beginPath(); ctx.arc(x + dx, 90 + (i % 2) * 40, r, 0, 7); ctx.fill(); }
    }
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    ctx.save();
    ctx.translate(-camX, 0);
    island(-110, 140, false, 0.16);
    island(goal, 170, true, 0.62);
    // 던지는 아이
    ctx.fillStyle = '#ffcf9e'; ctx.beginPath(); ctx.arc(-44, SEA - 56, 9, 0, 7); ctx.fill();
    ctx.fillStyle = '#ee5563'; ctx.fillRect(-52, SEA - 47, 16, 24);
    ctx.strokeStyle = '#ffcf9e'; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(-38, SEA - 44); ctx.lineTo(state === 'aim' ? -10 - power * 14 : -18, state === 'aim' ? START_Y + power * 10 : SEA - 62); ctx.stroke();
    // 바다
    ctx.fillStyle = 'rgba(35, 112, 196, .92)';
    ctx.beginPath(); ctx.moveTo(camX, H);
    for (let x = camX; x <= camX + W + 8; x += 8) ctx.lineTo(x, surface(x, clock, amp));
    ctx.lineTo(camX + W + 8, H); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.3)';
    for (let x = Math.floor(camX / 70) * 70; x < camX + W; x += 70) { ctx.fillRect(x + 8, SEA + 30, 20, 3); ctx.fillRect(x + 42, SEA + 62, 16, 3); }
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 2;
    for (const r of rings) { ctx.globalAlpha = 1 - r.t / 0.8; ctx.beginPath(); ctx.ellipse(r.x, SEA, 8 + r.t * 50, 3 + r.t * 10, 0, 0, 7); ctx.stroke(); }
    ctx.globalAlpha = 1;
    // 타이밍 고리: 고리가 작은 원에 겹칠 때 터치
    const c = state === 'fly' && nextContact();
    if (c && c.t < 0.6) {
      ctx.strokeStyle = '#ffd23c';
      ctx.beginPath(); ctx.arc(c.x, SEA, 9, 0, 7); ctx.stroke();
      ctx.strokeStyle = '#fff';
      ctx.beginPath(); ctx.arc(c.x, SEA, 9 + c.t * 70, 0, 7); ctx.stroke();
    }
    // 돌
    const stx = state === 'aim' ? -10 - power * 14 : stone.x, sty = state === 'aim' ? START_Y + power * 10 : stone.y;
    ctx.fillStyle = state === 'fly' && tapAt !== null ? '#ffd23c' : '#59607a';
    ctx.beginPath(); ctx.ellipse(stx, sty - 4, 9, 6, state === 'aim' ? 0 : clock * 14 % 7, 0, 7); ctx.fill();
    ctx.restore();

    globe();
    ctx.font = '16px ' + FONT; ctx.fillStyle = '#1d4e7a';
    if (wind > 0) ctx.fillText('◀ ' + GR.t('wind') + ' ' + Math.ceil(wind), 60, 24);
    if (state === 'aim') {
      ctx.fillStyle = 'rgba(10, 30, 60, .55)'; GR.rr(ctx, 120, 318, 240, 22, 11); ctx.fill();
      if (power > 0.02) { ctx.fillStyle = power > 0.85 ? '#ee5563' : '#ffd23c'; GR.rr(ctx, 123, 321, 234 * power, 16, 8); ctx.fill(); }
      ctx.fillStyle = '#fff'; ctx.fillText(GR.t('power'), 240, 305);
    }
    if (banner) { ctx.font = '26px ' + FONT; ctx.fillStyle = banner.color; ctx.strokeStyle = '#1d4e7a'; ctx.lineWidth = 4; ctx.strokeText(banner.text, W / 2, 120); ctx.fillText(banner.text, W / 2, 120); }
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
      if (!e.repeat) down();
    } else if (e.code === 'KeyP' || e.code === 'Escape') {
      e.preventDefault();
      setPaused(state !== 'paused');
    }
  });
  addEventListener('keyup', e => { if (e.code === 'Space') { e.preventDefault(); up(); } });
  const area = document.querySelector('.stage');
  area.addEventListener('pointerdown', e => { e.preventDefault(); area.setPointerCapture(e.pointerId); down(); });
  area.addEventListener('pointerup', up);
  area.addEventListener('pointercancel', () => { charging = false; power = 0; });
  GR.hold(document.querySelector('.key'), down, up);

  $('btnPause').onclick = () => setPaused(true);
  $('btnResume').onclick = () => setPaused(false);
  $('btnNext').onclick = () => startStage(stage + 1);
  document.querySelectorAll('[data-retry]').forEach(el => { el.onclick = () => startStage(stage); });
  document.querySelectorAll('[data-select]').forEach(el => { el.onclick = showSelect; });
  document.addEventListener('visibilitychange', () => { if (document.hidden) setPaused(true); });

  showSelect();
  requestAnimationFrame(frame);
})();
