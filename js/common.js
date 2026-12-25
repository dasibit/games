// 게임방 공용 도구: 다국어, 아이콘, 터치 패드, 캔버스 크기 맞춤, 저장
const GR = (() => {
  const store = {
    get(key, fallback) {
      const v = localStorage.getItem('gr.' + key);
      return v === null ? fallback : JSON.parse(v);
    },
    set(key, value) { localStorage.setItem('gr.' + key, JSON.stringify(value)); },
  };

  // 문구: 기본은 영어, 로비에서 한국어로 바꿀 수 있다
  const STR = {
    en: {
      room: 'Game Room', blocks: 'Block Stack', bricks: 'Brick Breaker',
      blocksTitle: 'Block Stack - Game Room', bricksTitle: 'Brick Breaker - Game Room',
      play: 'Play', best: 'Best score', reached: 'Stage reached',
      score: 'Score', level: 'Level', lines: 'Lines', next: 'Next', stage: 'Stage', lives: 'Lives',
      paused: 'Paused', pausedBody: 'Game paused', gameOver: 'Game Over',
      blocksKeys: '← → Move\n↓ Drop faster\n↑ Rotate',
      bricksKeys: '← → Move paddle\nSpace or ↑ Launch ball',
      padHint: 'Use the pad below to play',
      selectStage: 'Select Stage', stageClear: 'Stage {0} Clear', allClear: 'All Stages Clear',
      launch: 'Launch', launchPc: 'Press Space to launch', launchTouch: 'Tap Launch',
      toRoom: 'Back to game room', pause: 'Pause', resume: 'Resume', restart: 'Restart', start: 'Start',
      left: 'Left', right: 'Right', drop: 'Drop faster', rotate: 'Rotate',
      retry: 'Retry stage', nextStage: 'Next stage',
      'item.multi': '×3', 'item.bomb': 'BOMB', 'item.spawn': 'BRICK', 'item.wide': 'WIDE',
      'item.slow': 'SLOW', 'item.pierce': 'PIERCE', 'item.life': '♥',
      'got.multi': 'Multi-ball!', 'got.bomb': 'Bomb armed!', 'got.spawn': 'Bricks appeared!',
      'got.wide': 'Wide paddle!', 'got.slow': 'Slow ball!', 'got.pierce': 'Piercing ball!', 'got.life': '+1 life',
      'fx.wide': 'Wide', 'fx.slow': 'Slow', 'fx.pierce': 'Pierce',
      snake: 'Hardcore Snake', snakeTitle: 'Hardcore Snake - Game Room',
      map: 'Map', food: 'Food', bestShort: 'Best', shield: 'Shield', up: 'Up', down: 'Down',
      snakeGoal: 'Eat 5 food to reach the next stage.\nRed snakes hunt you in the fog.\nThe star makes you invincible for 7 seconds.',
      snakeKeys: 'Arrows or WASD Move\nSpace Pause',
      stageUp: 'STAGE {0} - Map expanded!',
    },
    ko: {
      room: '게임방', blocks: '블록 쌓기', bricks: '벽돌깨기',
      blocksTitle: '블록 쌓기 - 게임방', bricksTitle: '벽돌깨기 - 게임방',
      play: '시작', best: '최고 점수', reached: '도달 단계',
      score: '점수', level: '레벨', lines: '줄', next: '다음', stage: '단계', lives: '목숨',
      paused: '일시정지', pausedBody: '잠시 멈췄습니다', gameOver: '게임 오버',
      blocksKeys: '← → 이동\n↓ 빠르게 내리기\n↑ 회전',
      bricksKeys: '← → 패들 이동\n스페이스 또는 ↑ 공 발사',
      padHint: '아래 패드로 조작합니다',
      selectStage: '단계 선택', stageClear: '{0}단계 클리어', allClear: '모든 단계 클리어',
      launch: '발사', launchPc: '스페이스로 발사', launchTouch: '발사 버튼을 누르세요',
      toRoom: '게임방으로', pause: '일시정지', resume: '계속', restart: '다시 시작', start: '시작',
      left: '왼쪽', right: '오른쪽', drop: '빠르게 내리기', rotate: '회전',
      retry: '이 단계 다시', nextStage: '다음 단계',
      'item.multi': '×3', 'item.bomb': '폭탄', 'item.spawn': '벽돌', 'item.wide': '확대',
      'item.slow': '느림', 'item.pierce': '관통', 'item.life': '♥',
      'got.multi': '멀티볼!', 'got.bomb': '폭탄 장전!', 'got.spawn': '벽돌이 생겼다!',
      'got.wide': '패들 확대!', 'got.slow': '느린 공!', 'got.pierce': '관통 공!', 'got.life': '목숨 +1',
      'fx.wide': '확대', 'fx.slow': '느림', 'fx.pierce': '관통',
      snake: '하드코어 스네이크', snakeTitle: '하드코어 스네이크 - 게임방',
      map: '맵', food: '먹이', bestShort: '최고', shield: '무적', up: '위', down: '아래',
      snakeGoal: '먹이 5개를 먹으면 다음 단계로 갑니다.\n안개 속에서 붉은 뱀이 쫓아옵니다.\n별을 먹으면 7초 동안 무적입니다.',
      snakeKeys: '방향키 또는 WASD 이동\n스페이스 일시정지',
      stageUp: 'STAGE {0} - 맵 확장!',
    },
  };
  const lang = store.get('lang', 'en') === 'ko' ? 'ko' : 'en';
  const t = (key, arg) => STR[lang][key].replace('{0}', arg);

  document.documentElement.lang = lang;
  document.querySelectorAll('[data-i18n]').forEach(el => { el.textContent = t(el.dataset.i18n); });
  document.querySelectorAll('[data-i18n-label]').forEach(el => { el.setAttribute('aria-label', t(el.dataset.i18nLabel)); });
  document.querySelectorAll('[data-lang]').forEach(el => {
    el.classList.toggle('on', el.dataset.lang === lang);
    el.onclick = () => { store.set('lang', el.dataset.lang); location.reload(); };
  });

  const ICONS = {
    list: 'M4 6h3v3H4zM9 6h11v3H9zM4 10.5h3v3H4zM9 10.5h11v3H9zM4 15h3v3H4zM9 15h11v3H9z',
    play: 'M8 5v14l11-7z',
    pause: 'M6 5h4v14H6zM14 5h4v14h-4z',
    restart: 'M17.65 6.35A7.96 7.96 0 0 0 12 4a8 8 0 1 0 7.73 10h-2.08A6 6 0 1 1 12 6c1.66 0 3.14.69 4.22 1.78L13 11h7V4l-2.35 2.35z',
    left: 'M15 5l-8 7 8 7z',
    right: 'M9 5l8 7-8 7z',
    down: 'M5 9l7 8 7-8z',
    up: 'M5 15l7-8 7 8z',
  };
  document.querySelectorAll('[data-icon]').forEach(el => {
    el.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${ICONS[el.dataset.icon]}"/></svg>`;
  });

  if (matchMedia('(pointer: coarse)').matches) document.body.classList.add('touch');

  // 누르고 있는 동안 동작하는 패드 버튼
  function hold(el, down, up) {
    el.addEventListener('pointerdown', e => {
      e.preventDefault();
      el.setPointerCapture(e.pointerId);
      el.classList.add('on');
      down();
    });
    const end = () => {
      if (!el.classList.contains('on')) return;
      el.classList.remove('on');
      if (up) up();
    };
    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', end);
    el.addEventListener('contextmenu', e => e.preventDefault());
  }

  // 캔버스를 부모 영역에 비율 유지로 맞추고, 논리 좌표(W x H)로 그릴 수 있게 한다
  function fitCanvas(canvas, W, H, redraw) {
    const ctx = canvas.getContext('2d');
    const box = canvas.parentElement;
    new ResizeObserver(() => {
      const s = Math.min((box.clientWidth - 24) / W, (box.clientHeight - 30) / H);
      const dpr = window.devicePixelRatio || 1;
      canvas.style.width = W * s + 'px';
      canvas.style.height = H * s + 'px';
      canvas.width = Math.round(W * s * dpr);
      canvas.height = Math.round(H * s * dpr);
      ctx.setTransform(canvas.width / W, 0, 0, canvas.height / H, 0, 0);
      redraw();
    }).observe(box);
    return ctx;
  }

  function show(id, on) { document.getElementById(id).classList.toggle('show', on); }

  // 둥근 사각형 경로
  function rr(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  return { hold, fitCanvas, store, show, rr, t };
})();
