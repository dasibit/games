// 드러머 리듬: 오른쪽에서 흘러오는 음표를 판정원에서 박자에 맞춰 치는 북 리듬 게임
(() => {
  const $ = id => document.getElementById(id);
  const W = matchMedia('(max-width: 720px)').matches ? 560 : 900, H = 380, FONT = "'Jua', sans-serif";
  const HIT_X = 190, DRUM_X = 90, TRACK_Y = 170, R = 24, BIG = 1.45, SCROLL = 360;   // SCROLL: 1.0배속일 때 px/초
  const PERFECT = 0.045, GOOD = 0.095, MISS = 0.135, BIG_PAIR = 0.045, ROLL_SLACK = 0.03;
  const CLEAR_AT = 75, MAX_PARTICLES = 120, FEVER_RATE = 1.2;
  const GX = 250, GW = W - 24 - GX, GY = 20, GH = 24;                                 // 흥 게이지 위치
  const COLOR = { don: '#ff6b8a', ka: '#35d0c0', roll: '#ffc93c', balloon: '#ff8a3d' };
  const KEYMAP = { KeyD: ['ka', 0], KeyF: ['don', 0], KeyJ: ['don', 1], KeyK: ['ka', 1] };
  const CONFETTI = ['#ff6b8a', '#35d0c0', '#ffc93c', '#8f9fec', '#7be36f', '#fff'];

  // ── 내장 3곡 ──
  // chart: 마디마다 문자열 하나 (글자 수로 마디를 등분). d 쿵, k 딱, D·K 큰 음표, r 연타 시작, b 풍선 시작, - 이어짐, . 쉼
  // prog: 마디별 화음 [근음(반음), 3음], motifs: 8분음표 8개짜리 가락(화음 구성음 번호), form: 마디별로 쓸 가락
  // fever: 피버 타임 구간 [시작 마디, 끝 마디)
  const SONGS = [
    {
      bpm: 105, balloon: 7, base: 261.63, lead: 'square', leadVol: 0.05,
      prog: [[0, 4], [5, 4], [7, 4], [0, 4], [9, 3], [5, 4], [7, 4], [0, 4]],
      motifs: [[0, null, 2, null, 3, null, 2, null], [3, 3, 2, null, 1, null, 0, null], [0, 2, 3, 2, 4, 3, 2, null]],
      form: [0, 0, 1, 1, 0, 0, 1, 2], bass: [0, null, 7, null, 0, null, 7, null], kick: [0, 4], snare: [2, 6],
      fever: [[16, 24]],
      chart: [
        '................',
        'd...d...d...d...', 'd...d...k...k...', 'd...k...d...k...', 'd...d...k.k.k...',
        'd.d.k...d.d.k...', 'd...k.k.d...k...', 'd.d.k.k.d.d.k...', 'D.......K.......',
        'r-----------....', 'd...k...d...k...', 'd.d.k...d.d.k...', 'k.k.d...k.k.d...',
        'b-----------....', 'd...d...k...k...', 'd.d.k.k.d...D...',
        'd.d.k.d.d.d.k...', 'k.k.d.k.k.k.d...', 'd.k.d.k.d.d.k.k.', 'D...K...D...K...',
        'd.d.k.d.d.d.k...', 'd.k.k.d.d.k.k.d.', 'r-------....d.k.', 'D...D...K...K...',
        'd...k...d...k...', 'D...............',
      ],
    },
    {
      bpm: 132, balloon: 10, base: 261.63, lead: 'sawtooth', leadVol: 0.04,
      prog: [[5, 4], [7, 4], [9, 3], [9, 3], [5, 4], [7, 4], [0, 4], [4, 4]],
      motifs: [[2, null, 3, 2, null, 1, 2, null], [4, 3, 2, 3, 4, null, 3, null], [0, 2, 3, 2, 3, 4, 5, null]],
      form: [0, 1, 0, 2], bass: [0, 0, 0, 0, 0, 0, 7, 7], kick: [0, 3, 4], snare: [2, 6],
      fever: [[12, 18], [24, 32]],
      chart: [
        '................',
        'd...d...k...d...', 'ddk.....ddk.....', 'd...k...ddk.d...', 'kkd.....kkd.....',
        'ddk.ddk.d...k...', 'kkd.kkd.k...d...', 'd.d.k.k.ddk.d...', 'D.......K...D...',
        'd.k.d.k.ddk.k...', 'r-------....d...', 'ddk.d.k.kkd.d...',
        'ddk.ddk.ddk.d.k.', 'kkd.kkd.kkd.k.d.', 'd.d.k.d.d.k.d.k.', 'D...D...K.K.D...', 'ddk.kkd.ddk.kkd.', 'd.k.d.k.D.......',
        'b-----------....', 'd...k...d.d.k...', 'ddk.d...kkd.k...', 'd.d.d.k.k.k.d...', 'ddk...kkd...', 'r-------....D...',
        'ddk.ddk.d.k.d.k.', 'kkd.kkd.k.d.k.d.', 'd.d.k.k.ddk.ddk.', 'D...K...D.K.D...',
        'ddk.kkd.ddk.d.k.', 'd.k.d.k.d.k.ddk.', 'kkd.kkd.ddk.ddk.', 'D...D...K.......',
      ],
    },
    {
      bpm: 156, balloon: 14, base: 261.63, lead: 'square', leadVol: 0.045, hat16: true,
      prog: [[4, 3], [2, 4], [0, 4], [2, 4], [4, 3], [7, 4], [2, 4], [11, 4]],
      motifs: [[3, 2, 3, 4, 3, 2, 1, 2], [5, 4, 3, 4, 5, null, 4, null], [0, 1, 2, 3, 4, 3, 2, 1]],
      form: [0, 0, 1, 2], bass: [0, 12, 0, 12, 0, 12, 0, 12], kick: [0, 2, 4, 6], snare: [2, 6],
      fever: [[14, 21], [28, 38]],
      chart: [
        '................',
        'd.d.k.k.d.d.k.k.', 'd.k.d.k.ddkkd.k.', 'd.d.k.d.k.k.d.k.', 'ddkkddkkd...k...',
        'd.k.ddk.d.k.kkd.', 'dkdkd.k.dkdkk.d.', 'd.d.k.k.ddddk.k.', 'D...K...D.D.K...',
        'ddk.ddk.kkd.kkd.', 'dkdkdkdkd...k...', 'r-------....d.k.', 'd.d.kkd.k.k.ddk.', 'D.K.D.K.dddd....',
        'dkdkd.k.dkdkd.k.', 'ddkkddkkd.d.k.k.', 'd.k.dkdkd.k.dkdk', 'D...D...K.K.D.K.', 'dkdkdkdkk.k.d.d.', 'ddk.kkd.dkdkdkd.', 'kdkdkdkdd...D...',
        'b---------------', '--------........',
        'd.d.k.k.d.k.d.k.', 'ddkkd.k.ddkkd.k.', 'dkdkd...kdkdk...', 'd.k.ddk.d.k.ddk.', 'r-----------....',
        'dkdkdkdkd.k.d.k.', 'ddkkddkkdkdkd...', 'D.D.K.K.dkdkd.k.', 'dkdkd.k.kdkdk.d.', 'ddk.ddk.dkdkdkdk',
        'D...K...D...K...', 'dkdkdkdkdkdkd...', 'kdkdkdkdk.d.k.d.', 'ddkkddkkddkkd.k.', 'D.......D.......',
      ],
    },
  ];

  function parseChart(song) {
    const bar = 240 / song.bpm, out = [];
    let open = null;
    song.chart.forEach((row, b) => [...row].forEach((ch, i) => {
      const t = b * bar + i * bar / row.length;
      if (ch === '-') return;
      if (open) { open.end = t; open = null; }                 // 연타·풍선은 '-'가 끝나는 곳까지
      if (ch === '.') return;
      if (ch === 'r' || ch === 'b') {
        open = { type: ch === 'r' ? 'roll' : 'balloon', t, end: t, hits: 0, need: song.balloon, state: 'idle' };
        out.push(open);
      } else out.push({ type: ch.toLowerCase() === 'd' ? 'don' : 'ka', big: ch === 'D' || ch === 'K', t, done: false });
    }));
    if (open) open.end = song.chart.length * bar;
    return out;
  }

  // 반주(가락 + 베이스 + 리듬)와 시작 전 4박 카운트를 시간순 목록으로 만든다
  function buildMusic(song) {
    const beat = 60 / song.bpm, ev = [], f = semi => song.base * 2 ** (semi / 12);
    for (let i = 4; i >= 1; i--) ev.push({ t: -i * beat, kind: 'count' });
    for (let b = 0; b < song.chart.length; b++) {
      const [root, third] = song.prog[b % song.prog.length], tones = [0, third, 7, 12, 12 + third, 19];
      const motif = song.motifs[song.form[b % song.form.length]];
      for (let i = 0; i < 8; i++) {
        const t = b * beat * 4 + i * beat / 2;
        if (song.kick.includes(i)) ev.push({ t, kind: 'kick' });
        if (song.snare.includes(i)) ev.push({ t, kind: 'snare' });
        ev.push({ t, kind: 'hat' });
        if (song.hat16) ev.push({ t: t + beat / 4, kind: 'hat' });
        if (song.bass[i] !== null) ev.push({ t, kind: 'tone', wave: 'triangle', f: f(root + song.bass[i] - 12), dur: beat * 0.45, vol: 0.13 });
        if (motif[i] !== null) ev.push({ t, kind: 'tone', wave: song.lead, f: f(root + tones[motif[i]]), dur: beat * 0.42, vol: song.leadVol });
      }
    }
    return ev.sort((a, b) => a.t - b.t);
  }

  // ── 소리: Web Audio API 합성 ──
  let ctx = null, master = null, noiseBuf = null;
  function audio() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!ctx && AC) {
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.9;
      master.connect(ctx.destination);
      noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    return ctx;
  }
  function tone(wave, f0, f1, at, dur, vol) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = wave;
    o.frequency.setValueAtTime(f0, at);
    if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, at + dur);
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(vol, at + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    o.connect(g).connect(master);
    o.start(at);
    o.stop(at + dur + 0.02);
  }
  function noise(at, dur, vol, type, freq, q) {
    const src = ctx.createBufferSource(), fl = ctx.createBiquadFilter(), g = ctx.createGain();
    src.buffer = noiseBuf;
    fl.type = type;
    fl.frequency.value = freq;
    if (q) fl.Q.value = q;
    g.gain.setValueAtTime(vol, at);
    g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    src.connect(fl).connect(g).connect(master);
    src.start(at);
    src.stop(at + dur + 0.02);
  }
  const snd = {
    // 쿵: 165Hz → 62Hz로 떨어지는 몸통 + 짧은 어택 클릭. pitch로 풍선이 터질수록 높아진다
    don(at, pitch = 1) { tone('sine', 165 * pitch, 62 * pitch, at, 0.2, 0.8); tone('triangle', 165 * pitch, 62 * pitch, at, 0.14, 0.3); noise(at, 0.012, 0.3, 'highpass', 1800); },
    // 딱: 걸러낸 짧은 화이트 노이즈 + 950Hz 테두리 공명
    ka(at) { noise(at, 0.05, 0.45, 'bandpass', 3200, 1.2); tone('triangle', 950, 900, at, 0.07, 0.3); },
    pop(at) { noise(at, 0.12, 0.8, 'bandpass', 1400, 0.8); [784, 988, 1319].forEach((f, i) => tone('square', f, f, at + 0.03 + i * 0.07, 0.12, 0.14)); },
    fever(at) { [523, 659, 784, 1047, 1319].forEach((f, i) => tone('triangle', f, f, at + i * 0.06, 0.22, 0.2)); },
    kick(at) { tone('sine', 120, 45, at, 0.14, 0.3); },
    snare(at) { noise(at, 0.09, 0.14, 'highpass', 1500); },
    hat(at) { noise(at, 0.025, 0.06, 'highpass', 6000); },
  };
  function playEvent(e, at) {
    if (e.kind === 'tone') tone(e.wave, e.f, e.f, at, e.dur, e.vol);
    else if (e.kind === 'count') snd.ka(at);
    else snd[e.kind](at);
  }

  // ── 상태 ──
  let state = 'menu';            // menu | countdown | playing | paused | result
  let resumeTo = 'playing', sel = 0, song = null, practice = false, auto = false, speed = 1, offset = 0;
  let all = [], notes = [], rolls = [], balloons = [], feverIntervals = [], music = [];
  let t0 = 0, endTime = 0, head = 0, mi = 0, gain = 0, gauge = 0, lastBig = null, autoAt = 0, autoHand = 0;
  let stats = { score: 0, combo: 0, maxCombo: 0, perfect: 0, good: 0, miss: 0, rollHits: 0, pops: 0 };
  let particles = [], flyers = [], popups = [], judgeText = null, bubble = null, banner = -9, wasFever = false, fireBeat = 0, lastNow = 0;
  const lights = [-9, -9, -9, -9];                             // 북 점등 시각: 쿵 왼·오른, 딱 왼·오른

  // 기준 시계는 오디오 시계 하나뿐. 음표 위치와 판정 모두 이 값으로 계산한다 (offset: 싱크 보정)
  const now = () => (ctx ? ctx.currentTime - t0 - offset : 0);
  const inFever = t => feverIntervals.some(f => t >= f.start && t < f.end);
  const rate = (pts, t) => Math.round(pts * (inFever(t) ? FEVER_RATE : 1));
  const noteX = (t, at) => HIT_X + (t - at) * SCROLL * speed;  // 판정원X + (도착시간 - 현재시간) * 스크롤속도

  function burst(n, x, y, colors, power) {
    n = Math.min(n, MAX_PARTICLES - particles.length);         // 전체 파티클은 최대 120개
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, v = power * (0.4 + Math.random() * 0.6);
      particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0.5 + Math.random() * 0.5, c: colors[i % colors.length] });
    }
  }

  function begin(practiceMode) {
    if (!audio()) return;
    if (ctx.state === 'suspended') ctx.resume();
    practice = practiceMode;
    song = practice ? null : SONGS[sel];
    speed = +$('optSpeed').value;
    offset = +$('optSync').value / 1000;
    auto = !practice && $('optAuto').checked;
    stats = { score: 0, combo: 0, maxCombo: 0, perfect: 0, good: 0, miss: 0, rollHits: 0, pops: 0 };
    gauge = 0; head = 0; mi = 0; lastBig = null; autoAt = 0;
    particles = []; flyers = []; popups = []; judgeText = null; bubble = null; banner = -9; wasFever = false; fireBeat = 0;
    if (song) {
      const bar = 240 / song.bpm;
      all = parseChart(song);
      notes = all.filter(n => n.type === 'don' || n.type === 'ka');
      rolls = all.filter(n => n.type === 'roll');
      balloons = all.filter(n => n.type === 'balloon');
      feverIntervals = song.fever.map(([a, b]) => ({ start: a * bar, end: b * bar }));
      music = buildMusic(song);
      gain = 100 / (notes.length * 0.75);                      // 음표의 75%를 PERFECT로 치면 가득 찬다
      endTime = song.chart.length * bar + 1.2;
      t0 = ctx.currentTime + bar + 0.4;                        // 4박 카운트 뒤에 곡이 시작된다
      state = 'countdown';
    } else {
      all = notes = rolls = balloons = feverIntervals = music = [];
      t0 = ctx.currentTime;
      endTime = Infinity;
      state = 'playing';
    }
    ['popMenu', 'popPause', 'popResult'].forEach(id => GR.show(id, false));
  }

  // 선행 예약: 25ms마다 앞으로 100ms 안의 반주를 미리 예약한다
  function schedule() {
    if (!ctx || (state !== 'countdown' && state !== 'playing')) return;
    const until = ctx.currentTime + 0.1;
    while (mi < music.length && t0 + music[mi].t < until) {
      playEvent(music[mi], Math.max(ctx.currentTime, t0 + music[mi].t));
      mi++;
    }
  }
  setInterval(schedule, 25);

  // ── 판정 ──
  function miss(n) {
    n.done = n.missed = true;
    stats.combo = 0;
    stats.miss++;
    gauge = Math.max(0, gauge - gain * 2);
    judgeText = { text: 'MISS', at: now(), c: '#9fb2d8' };
  }

  function judge(n, type, hand, t) {
    const d = Math.abs(n.t - t);
    if (n.type !== type || d > GOOD) return miss(n);            // 다른 종류를 쳤거나 95~135ms 어긋남
    const perfect = d <= PERFECT;
    n.done = true;
    stats.combo++;
    stats.maxCombo = Math.max(stats.maxCombo, stats.combo);
    stats[perfect ? 'perfect' : 'good']++;
    const pts = rate(perfect ? 300 + Math.min(10, Math.floor(stats.combo / 10)) * 30 : 150, t);
    stats.score += pts;
    gauge = Math.min(100, gauge + (perfect ? gain : gain / 2));
    if (n.big) lastBig = { type, hand, at: t, pts, paired: false };
    judgeText = { text: perfect ? 'PERFECT' : 'GOOD', at: t, c: perfect ? '#ffd23f' : '#fff' };
    flyers.push({ at: t, c: COLOR[n.type], r: n.big ? R * BIG : R });
    burst(perfect ? 8 : 4, HIT_X, TRACK_Y, perfect ? ['#ffd23f', '#ffb020', '#fff3a8'] : ['#fff'], 220);
  }

  // 키 입력 한 번. 우선순위: 큰 음표 양손 → ① 일반/큰 음표 → ② 풍선(쿵만) → ③ 연타
  function press(type, hand, t = now()) {
    if (!ctx) return;
    lights[(type === 'don' ? 0 : 2) + hand] = t;
    const at = ctx.currentTime;
    if (state !== 'playing') { if (state === 'countdown') snd[type](at); return; }

    if (lastBig && !lastBig.paired && lastBig.type === type && lastBig.hand !== hand && t - lastBig.at <= BIG_PAIR) {
      lastBig.paired = true;                                   // 45ms 안의 양손 동시 타격: 점수 2배
      stats.score += lastBig.pts;
      burst(26, HIT_X, TRACK_Y, CONFETTI, 380);
      popups.push({ text: '×2', at: t, x: HIT_X + 70, y: TRACK_Y - 60 });
      return snd[type](at);
    }

    for (let i = head; i < notes.length && notes[i].t - t <= MISS; i++) {
      if (!notes[i].done && Math.abs(notes[i].t - t) <= MISS) { judge(notes[i], type, hand, t); return snd[type](at); }
    }

    const b = balloons.find(b => b.state !== 'popped' && t >= b.t && t <= b.end);
    if (b && type === 'don') {
      b.hits++;
      stats.rollHits++;
      stats.score += rate(200, t);
      snd.don(at, 1 + 0.8 * b.hits / b.need);                  // 터질수록 높은 소리
      if (b.hits >= b.need) {
        b.state = 'popped';
        stats.pops++;
        const bonus = rate(1000, t);
        stats.score += bonus;
        gauge = Math.min(100, gauge + gain * 3);
        burst(48, HIT_X, TRACK_Y, CONFETTI, 460);
        popups.push({ text: GR.t('bonus', bonus), at: t, x: W / 2, y: 96 });
        snd.pop(at);
      }
      return;
    }

    const r = rolls.find(r => t >= r.t - ROLL_SLACK && t <= r.end + ROLL_SLACK);
    if (r) {
      r.hits++;
      stats.rollHits++;
      stats.score += rate(100, t);
      bubble = { n: r.hits, at: t };
      burst(2, HIT_X, TRACK_Y, ['#ffc93c'], 160);
    }
    snd[type](at);
  }

  // 자동 연주: 음표는 정확한 시각에, 연타와 풍선은 빠르게 번갈아 친다
  function autoplay(t) {
    for (let i = head; i < notes.length && notes[i].t <= t; i++) {
      const n = notes[i];
      if (n.done) continue;
      autoHand ^= 1;
      press(n.type, autoHand, n.t);
      if (n.big) press(n.type, autoHand ^ 1, n.t);
    }
    const busy = balloons.some(b => b.state !== 'popped' && t >= b.t && t <= b.end) || rolls.some(r => t >= r.t && t <= r.end);
    if (busy && t - autoAt >= 0.055) { autoAt = t; autoHand ^= 1; press('don', autoHand, t); }
  }

  function update(t) {
    if (state === 'countdown' && t >= 0) state = 'playing';
    if (state !== 'playing') return;
    if (auto) autoplay(t);
    while (head < notes.length && (notes[head].done || t > notes[head].t + MISS)) {
      if (!notes[head].done) miss(notes[head]);                 // 135ms 넘게 지나가면 MISS
      head++;
    }
    for (const b of balloons) {                                 // 풍선 상태: idle → active(판정원에 고정) → popped 또는 timeout
      if (b.state === 'idle' && t >= b.t) b.state = 'active';
      if (b.state === 'active' && t > b.end) { b.state = 'timeout'; b.outAt = t; }   // 못 터뜨려도 MISS가 아니다
    }
    const fever = inFever(t);
    if (fever && !wasFever) { banner = t; snd.fever(ctx.currentTime); }
    wasFever = fever;
    if (song && fever) {                                        // 피버 타임: 두 박마다 불꽃놀이
      const beat2 = Math.floor(t * song.bpm / 120);
      if (beat2 !== fireBeat) { fireBeat = beat2; burst(14, 300 + Math.random() * (W - 340), 60 + Math.random() * 40, CONFETTI, 240); }
    }
    if (t > endTime) finish();
  }

  function finish() {
    state = 'result';
    const clear = gauge >= CLEAR_AT, key = 'drum.best.' + sel;
    if (!auto && stats.score > GR.store.get(key, 0)) GR.store.set(key, stats.score);
    $('resTitle').textContent = GR.t(clear ? 'drumClear' : 'drumFail');
    $('resScore').textContent = stats.score;
    $('resBest').textContent = GR.store.get(key, 0);
    $('resCombo').textContent = stats.maxCombo;
    $('resJudge').textContent = `${stats.perfect} / ${stats.good} / ${stats.miss}`;
    $('resRoll').textContent = stats.rollHits;
    $('resPop').textContent = stats.pops;
    $('resGauge').textContent = Math.floor(gauge) + '%';
    GR.show('popResult', true);
  }

  function setPaused(on) {
    if (on ? state !== 'playing' && state !== 'countdown' : state !== 'paused') return;
    if (on) { resumeTo = state; state = 'paused'; ctx.suspend(); }   // 오디오 시계가 멈추므로 음표도 함께 멈춘다
    else { state = resumeTo; ctx.resume(); }
    GR.show('popPause', on);
  }

  function toMenu() {
    state = 'menu';
    music = [];
    SONGS.forEach((s, i) => { $('best' + i).textContent = GR.store.get('drum.best.' + i, 0); });
    ['popPause', 'popResult'].forEach(id => GR.show(id, false));
    GR.show('popMenu', true);
  }

  // ── 그리기 ──
  const canvas = $('field');
  const c = GR.fitCanvas(canvas, W, H, () => draw(now()));
  const disc = (x, y, r) => { c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill(); };
  const ring = (x, y, r) => { c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.stroke(); };
  const label = (text, x, y, size, color, align = 'center') => { c.font = size + 'px ' + FONT; c.textAlign = align; c.fillStyle = color; c.fillText(text, x, y); };

  function drawHead(x, r, color, alpha) {
    c.globalAlpha = alpha;
    c.fillStyle = '#fff5e4';
    disc(x, TRACK_Y, r);
    c.fillStyle = color;
    disc(x, TRACK_Y, r - 4);
    c.strokeStyle = 'rgba(255,255,255,.55)';
    c.lineWidth = 2;
    ring(x, TRACK_Y, r * 0.55);
    c.globalAlpha = 1;
  }

  function drawNote(n, t) {
    if (n.type === 'roll') {
      const x0 = noteX(n.t, t), x1 = noteX(n.end, t);
      if (x0 > W + 40 || x1 < -40) return;
      c.fillStyle = '#fff5e4';
      GR.rr(c, x0 - R, TRACK_Y - R, x1 - x0 + R * 2, R * 2, R);
      c.fill();
      c.fillStyle = COLOR.roll;
      GR.rr(c, x0 - R + 4, TRACK_Y - R + 4, x1 - x0 + R * 2 - 8, R * 2 - 8, R - 4);
      c.fill();
      return;
    }
    if (n.type === 'balloon') {
      if (n.state === 'popped') return;
      let x = n.state === 'idle' ? noteX(n.t, t) : HIT_X, k = 1 + 0.7 * n.hits / n.need;   // 칠수록 부푼다
      if (n.state === 'timeout') {                              // 바람이 빠지며 왼쪽으로 사라진다
        const u = (t - n.outAt) / 0.5;
        if (u >= 1) return;
        x -= u * 130;
        k *= 1 - u;
      }
      if (x > W + 60) return;
      const shake = n.state === 'active' && n.hits ? Math.sin(t * 90) * 1.5 * k : 0, r = R * 1.1 * k;
      c.fillStyle = '#fff5e4';
      disc(x + shake, TRACK_Y, r + 4);
      c.fillStyle = COLOR.balloon;
      disc(x + shake, TRACK_Y, r);
      c.fillStyle = 'rgba(255,255,255,.5)';
      disc(x + shake - r * 0.35, TRACK_Y - r * 0.35, r * 0.22);
      c.fillStyle = COLOR.balloon;                              // 꼭지
      c.beginPath();
      c.moveTo(x + shake + r - 2, TRACK_Y);
      c.lineTo(x + shake + r + 9, TRACK_Y - 6);
      c.lineTo(x + shake + r + 9, TRACK_Y + 6);
      c.fill();
      c.textBaseline = 'middle';
      label(n.need - n.hits, x + shake, TRACK_Y + 1, 20 * Math.min(k, 1.4), '#fff');
      c.textBaseline = 'alphabetic';
      return;
    }
    if (n.done && !n.missed) return;
    const x = noteX(n.t, t);
    if (x > W + 40 || x < 110) return;
    drawHead(x, n.big ? R * BIG : R, COLOR[n.type], n.missed ? 0.3 : 1);
  }

  function drawDrum(t, dy) {
    const y = TRACK_Y + dy, lit = i => t - lights[i] >= 0 && t - lights[i] < 0.12;
    c.fillStyle = '#1d2850';
    c.fillRect(0, 116, 140, 108);
    c.fillStyle = '#6072cc';
    disc(DRUM_X, y + 5, 47);
    c.fillStyle = '#b9c4ee';                                    // 테두리
    disc(DRUM_X, y, 47);
    c.lineWidth = 13;
    c.strokeStyle = COLOR.ka;
    if (lit(2)) { c.beginPath(); c.arc(DRUM_X, y, 40.5, Math.PI / 2, Math.PI * 1.5); c.stroke(); }
    if (lit(3)) { c.beginPath(); c.arc(DRUM_X, y, 40.5, -Math.PI / 2, Math.PI / 2); c.stroke(); }
    c.fillStyle = '#fff5e4';                                    // 가운데
    disc(DRUM_X, y, 34);
    c.fillStyle = COLOR.don;
    if (lit(0)) { c.beginPath(); c.arc(DRUM_X, y, 34, Math.PI / 2, Math.PI * 1.5); c.fill(); }
    if (lit(1)) { c.beginPath(); c.arc(DRUM_X, y, 34, -Math.PI / 2, Math.PI / 2); c.fill(); }
    c.fillStyle = '#8d9dea';
    c.fillRect(DRUM_X - 1.5, y - 47, 3, 94);
  }

  function draw(t) {
    const dt = Math.max(0, Math.min(0.05, t - lastNow));
    lastNow = t;
    const live = state !== 'menu', fever = live && inFever(t);
    const beatPos = song ? ((t * song.bpm / 60) % 1 + 1) % 1 : 0, pulse = 1 - beatPos;   // 박마다 1에서 0으로

    c.fillStyle = '#141d3a';
    c.fillRect(0, 0, W, H);

    // 트랙 (피버 타임에는 따뜻한 황금·주황빛)
    if (fever) {
      const g = c.createLinearGradient(0, 118, 0, 222);
      g.addColorStop(0, '#ff8a3d');
      g.addColorStop(0.5, '#ffcf5a');
      g.addColorStop(1, '#ff7a3d');
      c.fillStyle = g;
    } else c.fillStyle = '#0c1226';
    c.fillRect(0, 118, W, 104);
    c.fillStyle = fever ? '#b3480f' : '#2a3566';
    c.fillRect(0, 115, W, 3);
    c.fillRect(0, 222, W, 3);

    if (fever) {                                                // 판정원 둘레에서 박자에 맞춰 뛰는 불꽃 오라
      ['#ff5a1f', '#ffb020', '#fff0a0'].forEach((col, i) => { c.globalAlpha = 0.3 + 0.3 * pulse; c.fillStyle = col; disc(HIT_X, TRACK_Y, 46 + pulse * 16 - i * 9); });
      c.globalAlpha = 1;
    }
    c.lineWidth = 3;
    c.strokeStyle = fever ? '#7a2c00' : '#e8eefc';
    ring(HIT_X, TRACK_Y, R + 4);
    c.strokeStyle = fever ? 'rgba(122,44,0,.45)' : 'rgba(232,238,252,.35)';
    ring(HIT_X, TRACK_Y, R * BIG + 4);

    // 음표는 늦은 것부터 그린다 → 빠른 연속 음표에서 먼저 칠 음표가 위에 온다
    for (let i = all.length - 1; i >= 0; i--) drawNote(all[i], t);

    drawDrum(t, fever ? -Math.abs(Math.sin(beatPos * Math.PI)) * 9 : 0);

    // 흥 게이지와 CLEAR 기준선
    c.fillStyle = '#0c1226';
    GR.rr(c, GX, GY, GW, GH, 12);
    c.fill();
    if (gauge > 0) {
      const g = c.createLinearGradient(GX, 0, GX + GW, 0);
      if (gauge >= CLEAR_AT) for (let i = 0; i <= 6; i++) g.addColorStop(i / 6, `hsl(${(t * 140 + i * 60) % 360}, 95%, 62%)`);   // 75% 이상: 무지개빛
      else { g.addColorStop(0, '#ff6b8a'); g.addColorStop(1, '#ffb36b'); }
      c.save();
      GR.rr(c, GX, GY, GW, GH, 12);
      c.clip();
      c.fillStyle = g;
      c.fillRect(GX, GY, GW * gauge / 100, GH);
      c.restore();
    }
    c.strokeStyle = '#8d9dea';
    c.lineWidth = 2;
    GR.rr(c, GX, GY, GW, GH, 12);
    c.stroke();
    const cx = GX + GW * CLEAR_AT / 100;
    c.fillStyle = '#fff';
    c.fillRect(cx - 1, GY - 4, 2, GH + 8);
    label('CLEAR', cx, GY + GH + 20, 13, gauge >= CLEAR_AT ? '#ffd23f' : '#cfe0ff');

    label(GR.t('score'), 20, 24, 13, '#9fb2d8', 'left');
    label(stats.score, 20, 52, 28, '#fff', 'left');
    if (stats.combo >= 2) label(GR.t('combo', stats.combo), HIT_X, 104, 18, '#ffd23f');

    // 친 음표가 판정원에서 게이지로 포물선을 그리며 날아간다
    flyers = flyers.filter(f => t - f.at < 0.4 && t >= f.at);
    for (const f of flyers) {
      const u = (t - f.at) / 0.4, tx = GX + GW * gauge / 100;
      c.fillStyle = f.c;
      disc(HIT_X + (tx - HIT_X) * u, TRACK_Y + (GY + GH / 2 - TRACK_Y) * u - 70 * Math.sin(Math.PI * u), f.r * (1 - 0.6 * u));
    }

    for (const p of particles) { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 420 * dt; p.life -= dt; }
    particles = particles.filter(p => p.life > 0);
    for (const p of particles) {
      c.globalAlpha = Math.min(1, p.life * 2.5);
      c.fillStyle = p.c;
      c.fillRect(p.x - 3, p.y - 3, 6, 6);
    }
    c.globalAlpha = 1;

    if (judgeText && t - judgeText.at < 0.45 && t >= judgeText.at) {
      const u = (t - judgeText.at) / 0.45;
      c.globalAlpha = 1 - u * u;
      label(judgeText.text, HIT_X, 262 - u * 10, 24, judgeText.c);
      c.globalAlpha = 1;
    }
    if (bubble && t - bubble.at < 0.6 && t >= bubble.at) {      // 연타 말풍선
      c.fillStyle = '#fff5e4';
      GR.rr(c, HIT_X + 34, 62, 118, 34, 14);
      c.fill();
      label(GR.t('hits', bubble.n), HIT_X + 93, 86, 19, '#c2630f');
    }
    popups = popups.filter(p => t - p.at < 1.1 && t >= p.at);
    for (const p of popups) {
      const u = (t - p.at) / 1.1;
      c.globalAlpha = u < 0.8 ? 1 : (1 - u) * 5;
      label(p.text, p.x, p.y - u * 14, 26 + 8 * Math.min(1, u * 6), '#ffd23f');
      c.globalAlpha = 1;
    }
    if (t - banner < 1.6 && t >= banner) {                      // 피버 타임 진입 배너
      const u = (t - banner) / 1.6, x = W / 2 + (u < 0.15 ? (1 - u / 0.15) * W * 0.6 : u > 0.85 ? -((u - 0.85) / 0.15) * W * 0.6 : 0);
      c.fillStyle = '#b3480f';
      c.fillRect(0, 62, W, 44);
      c.save();
      c.translate(x, 94);
      c.rotate(-0.03);
      label(GR.t('fever'), 0, 0, 32 + 4 * pulse, '#fff3a8');
      c.restore();
    }

    if (state === 'countdown' || (state === 'paused' && resumeTo === 'countdown')) {
      c.textBaseline = 'middle';
      label(Math.min(4, Math.ceil(-t * song.bpm / 60)), W / 2 + 60, TRACK_Y, 72, '#fff');
      c.textBaseline = 'alphabetic';
    }

    // 아래: 조작 안내와 곡 진행
    const legend = [['D', 'ka'], ['F', 'don'], ['J', 'don'], ['K', 'ka']];
    legend.forEach(([k, type], i) => {
      const x = W / 2 - 150 + i * 100;
      c.fillStyle = COLOR[type];
      GR.rr(c, x - 40, 296, 80, 34, 12);
      c.fill();
      label(k + ' ' + GR.t(type), x, 320, 18, '#fff');
    });
    if (practice && live) label(GR.t('practiceOn'), W / 2, 356, 16, '#cfe0ff');
    else if (song && live) {
      c.fillStyle = '#0c1226';
      c.fillRect(24, 352, W - 48, 6);
      c.fillStyle = '#8d9dea';
      c.fillRect(24, 352, (W - 48) * Math.max(0, Math.min(1, t / endTime)), 6);
      if (auto) label('AUTO', W - 24, 346, 14, '#ffd23f', 'right');
    }
  }

  function frame() {
    const t = now();
    update(t);
    draw(t);
    requestAnimationFrame(frame);
  }

  // ── 입력 ──
  addEventListener('keydown', e => {
    if (e.code in KEYMAP) {
      e.preventDefault();
      if (!e.repeat) press(...KEYMAP[e.code]);                  // 꾹 누르고 있어도 한 번만
    } else if (e.code === 'Escape') setPaused(state !== 'paused');
    else if (state !== 'menu' && (e.code === 'Space' || e.code.startsWith('Arrow'))) e.preventDefault();
  });
  document.querySelectorAll('[data-hit]').forEach(el => { GR.hold(el, () => press(el.dataset.hit, +el.dataset.hand)); });
  document.querySelectorAll('[data-song]').forEach(el => {
    el.onclick = () => {
      sel = +el.dataset.song;
      document.querySelectorAll('[data-song]').forEach(b => b.classList.toggle('on', b === el));
    };
  });
  const showOpts = () => {
    $('valSpeed').textContent = (+$('optSpeed').value).toFixed(1) + 'x';
    $('valSync').textContent = (+$('optSync').value > 0 ? '+' : '') + $('optSync').value + 'ms';
  };
  $('optSpeed').value = GR.store.get('drum.speed', 1);
  $('optSync').value = GR.store.get('drum.sync', 0);
  $('optSpeed').oninput = () => { GR.store.set('drum.speed', +$('optSpeed').value); showOpts(); };
  $('optSync').oninput = () => { GR.store.set('drum.sync', +$('optSync').value); showOpts(); };
  $('btnStart').onclick = () => begin(false);
  $('btnPractice').onclick = () => begin(true);
  $('btnPause').onclick = () => setPaused(true);
  $('btnResume').onclick = () => setPaused(false);
  document.querySelectorAll('[data-restart]').forEach(el => { el.onclick = () => begin(practice); });
  document.querySelectorAll('[data-menu]').forEach(el => { el.onclick = toMenu; });
  document.addEventListener('visibilitychange', () => { if (document.hidden) setPaused(true); });

  showOpts();
  toMenu();
  requestAnimationFrame(frame);
})();
