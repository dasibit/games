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
      chase: 'Night Chase', chaseTitle: 'Night Chase - Game Room',
      round: 'Round', fuel: 'Fuel', lowFuel: 'LOW FUEL', smoke: 'Smoke', sound: 'Sound',
      chaseGoal: 'Collect all 10 flags in the dark.\nSmoke makes the red cars behind you spin.\nWatch your fuel and the radar.',
      chaseKeys: 'Arrows or WASD Steer\nSpace Smoke\nP Pause, M Mute',
      roundClear: 'ROUND {0} CLEAR', fuelBonus: 'Fuel bonus +{0}',
      drum: 'Drummer Rhythm', drumTitle: 'Drummer Rhythm - Game Room',
      song0: 'Festival March', song1: 'Opening Dash', song2: 'Speed Festival Rock',
      easy: 'Easy', normal: 'Normal', hard: 'Hard',
      noteSpeed: 'Note speed', sync: 'Audio sync', autoplay: 'Autoplay', practice: 'Free practice',
      practiceOn: 'Free practice: hit the drum any way you like', songSelect: 'Song select',
      drumKeys: 'F J Dum (center)   D K Tak (rim)\nEsc Pause',
      don: 'Dum', ka: 'Tak', combo: '{0} combo', hits: '{0} hits!', bonus: '+{0} BONUS!', fever: 'FEVER TIME!',
      drumClear: 'Stage Clear!', drumFail: 'Not cleared', maxCombo: 'Max combo', judges: 'Perfect / Good / Miss',
      rollHits: 'Roll hits', balloons: 'Balloons popped', gauge: 'Groove gauge',
      space: 'Star Raid', spaceTitle: 'Star Raid - Game Room',
      arcade: 'Arcade', rush: 'Boss Rush', arcadeSub: 'Space, cave, then a boss', rushSub: 'Three bosses against the clock',
      spaceGoal: 'Match the pod color to the boss weak point.\nRED pierces, BLUE bounces off walls, YELLOW crawls along them.',
      spaceKeys: 'Arrows or WASD Move   Z or Space Fire (hold to charge)\nX or Shift Power-up   C Launch or recall pod\n1 2 3 or V Pod color   P Pause, M Mute',
      fireBtn: 'Fire', powerBtn: 'Power', podBtn: 'Pod', colorBtn: 'Color', modeSelect: 'Mode select',
      rushClear: 'BOSS RUSH CLEAR!', time: 'Time', noMiss: 'No-miss bonus', newRecord: 'New record!', bestTime: 'Best time',
      land: 'Land Grab', landTitle: 'Land Grab - Game Room', area: 'Area',
      landGoal: 'Draw lines to claim 80% of the field.\nA slow cut scores double. Squeeze the boss into a tiny space to crush it.',
      landKeys: 'Arrows or WASD Move\nSpace or Z + direction Fast cut\nShift or X + direction Slow cut x2\nE Safe clear, P Pause, M Mute',
      optAuto: 'Cut with arrow keys alone (fast)', optExtend: 'Keep going after 80% to crush the boss',
      upload: 'Upload my photos', restore: 'Default neon art', safeClear: 'Clear (E)', fastBtn: 'Fast', slowBtn: 'Slow x2',
      clearReady: 'CLEAR READY! [E] safe clear / reach 95% to crush the boss',
      bubble: 'Bubble Trap', bubbleTitle: 'Bubble Trap - Game Room', powerUps: 'Power',
      bubbleGoal: 'Trap enemies in bubbles and pop them. Pop several at once for big bonuses.\nBoss tip: pop a lightning bubble so its bolt flies across into the boss.',
      bubbleKeys: 'Arrows or A/D Move, Up / W / X Jump\nSpace or Z Blow a bubble\nHold jump while landing on a bubble to bounce\nP Pause, M Mute',
      bubbleTouch: 'Use the pad below to play\nHold Jump while landing on a bubble to bounce',
      jumpBtn: 'Jump', bubbleBtn: 'Bubble', bubbleClear: 'ALL STAGE CLEAR!', loop2: 'Loop 2', finalScore: 'Final score',
      merge: 'Number Merge', mergeTitle: 'Number Merge - Game Room', topTile: 'Top tile',
      mergeGoal: 'Slide every tile at once.\nTwo tiles with the same number merge into one.\nThe game ends when nothing can move.',
      mergeKeys: 'Arrows or WASD Slide\nSpace Pause', mergeTouch: 'Swipe on the board to slide',
      sudoku: 'Sudoku', sudokuTitle: 'Sudoku - Game Room', boardSize: 'Size', elapsed: 'Time', empty: 'Empty', erase: 'Erase',
      sudokuGoal: 'Fill every row, column and box\nwith 1 to {0}, once each.',
      sudokuKeys: 'Click a cell, then pick a number\nArrows Move, number keys Enter\nBackspace Erase, Space Pause',
      sudokuTouch: 'Tap a cell, then tap a number',
      run: 'Endless Dash', runTitle: 'Endless Dash - Game Room', stars: 'Stars',
      runGoal: 'Jump over rocks, crates and holes.\nDo not jump into the birds.\nEach star is worth 10 points.',
      runKeys: 'Space, ↑ or click Jump\nP Pause', runTouch: 'Tap the screen or the button to jump',
      skip: 'Stone Skip', skipTitle: 'Stone Skip - Game Room', distance: 'Distance', hops: 'Skips', isles: 'Islands', perfectRun: 'Perfect run',
      actBtn: 'Throw / Skip', splash: 'Splash!', speed: 'Speed', holdIt: 'Hold to charge', letGo: 'Let go to throw!', helps: 'Helps', harms: 'Hinders',
      skipGoal: 'How far can one stone go?\nTap as it touches the water. Keep holding to fly higher.\nIslands give your speed back.',
      skipKeys: 'Space or mouse to play, P Pause',
      isleNames: 'Jeju,Okinawa,Guam,Fiji,Hawaii,Galapagos,Cuba,Azores,Canary,Madagascar,Maldives,Bali',
      'sk.turbo': 'Turbo', 'sk.feather': 'Feather', 'sk.tube': 'Life ring', 'sk.focus': 'Focus', 'sk.dolphin': 'Dolphin', 'sk.whale': 'Whale', 'sk.tail': 'Tailwind',
      'sk.gull': 'Seagull', 'sk.shark': 'Shark', 'sk.storm': 'Storm', 'sk.fog': 'Fog',
      'sm.turbo': 'Turbo! Speed up', 'sm.feather': 'Feather! Longer skips', 'sm.tube': 'Life ring! One rescue', 'sm.focus': 'Focus! Easier timing',
      'sm.dolphin': 'Dolphin leap!', 'sm.whale': 'Whale spout!', 'sm.tail': 'Tailwind! Speed up', 'sm.gull': 'Hit a seagull!', 'sm.shark': 'Shark bite! Slowed down',
      'sm.storm': 'Storm! Headwind and big waves', 'sm.fog': 'Fog! The ring is hidden', 'sm.saved': 'Rescued by the life ring!', 'sm.combo': '{0} perfects in a row! Speed up', 'sm.isle': 'Reached {0}!',
      'fail.late': 'No tap on the water', 'fail.slow': 'The stone lost its speed',
      tower: 'Sky Tower', towerTitle: 'Sky Tower - Game Room', floors: 'Floors', towerPerfect: 'Perfect', dropBtn: 'Drop',
      towerGoal: 'Stop each moving floor on top of the tower.\nWhatever hangs over is cut off.\nMiss completely and the game ends.',
      towerKeys: 'Space, ↓ or click Drop\nP Pause', towerTouch: 'Tap the screen or the button to drop',
      paint: 'Tidy Paints', paintTitle: 'Tidy Paints - Game Room', moves: 'Moves', sorted: 'Sorted', undo: 'Undo',
      paintGoal: 'Pour paint until every bottle\nholds a single color.\nPour onto the same color or into an empty bottle.',
      paintKeys: 'Click a bottle, then click where to pour\nArrows Move, Space Pick or pour\nZ Undo, R Retry, P Pause',
      paintTouch: 'Tap a bottle, then tap where to pour', paintStuck: 'No more moves. Undo or retry.',
      castle: 'Hold the Castle', castleTitle: 'Hold the Castle - Game Room', wave: 'Wave', gold: 'Gold', upgrade: 'Upgrade', sell: 'Sell', livesLeft: 'Lives left',
      castleGoal: 'Build towers beside the road\nand stop everyone who marches on the castle.',
      castleKeys: 'Click a grass cell, then a tower\nArrows Move, 1-4 Build\nU Upgrade, X Sell, F Speed\nSpace Next wave, P Pause',
      castleTouch: 'Tap a grass cell, then choose a tower.\nTap a tower to upgrade or sell it.',
      castleFell: 'The castle has fallen', pickCell: 'Pick a grass cell to build on', pickTower: 'Choose a tower', needGold: 'Not enough gold',
      waveClear: 'Wave clear! +{0} gold', waveNo: '▶ Wave {0}',
      'ct.bow': 'Archer', 'ct.cannon': 'Cannon', 'ct.frost': 'Frost', 'ct.bolt': 'Thunder',
      'cd.bow': 'Fast, strong on flyers', 'cd.cannon': 'Hits groups, not flyers', 'cd.frost': 'Slows enemies down', 'cd.bolt': 'Pierces armor, chains',
      jigsaw: 'My Photo Puzzle', jigsawSize: '12 to 150 pieces',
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
      chase: '야간 추격전', chaseTitle: '야간 추격전 - 게임방',
      round: '라운드', fuel: '연료', lowFuel: '연료 부족', smoke: '연막', sound: '소리',
      chaseGoal: '어둠 속에서 깃발 10개를 모두 모으세요.\n연막을 뿌리면 뒤쫓는 빨간 차가 빙글 돕니다.\n연료와 레이더를 잘 보세요.',
      chaseKeys: '방향키 또는 WASD 조향\n스페이스 연막\nP 일시정지, M 음소거',
      roundClear: '라운드 {0} 클리어', fuelBonus: '연료 보너스 +{0}',
      drum: '드러머 리듬', drumTitle: '드러머 리듬 - 게임방',
      song0: '축제 행진곡', song1: '오프닝 대시', song2: '질주 축제 록',
      easy: '쉬움', normal: '보통', hard: '어려움',
      noteSpeed: '노트 속도', sync: '싱크 보정', autoplay: '자동 연주', practice: '자유 연습',
      practiceOn: '자유 연습: 마음대로 북을 쳐 보세요', songSelect: '곡 선택',
      drumKeys: 'F J 쿵(가운데)   D K 딱(테두리)\nEsc 일시정지',
      don: '쿵', ka: '딱', combo: '{0} 콤보', hits: '{0}연타!', bonus: '+{0} BONUS!', fever: 'FEVER TIME!',
      drumClear: '스테이지 클리어!', drumFail: '클리어 실패', maxCombo: '최대 콤보', judges: 'Perfect / Good / Miss',
      rollHits: '총 연타 수', balloons: '터뜨린 풍선', gauge: '흥 게이지',
      space: '우주 슈팅', spaceTitle: '우주 슈팅 - 게임방',
      arcade: '아케이드', rush: '보스 러시', arcadeSub: '우주, 동굴, 그리고 보스', rushSub: '보스 3종 연속 타임어택',
      spaceGoal: '포드 색을 보스의 약점 색에 맞추세요.\n빨강은 꿰뚫고, 파랑은 벽에 튕기고, 노랑은 벽을 타고 갑니다.',
      spaceKeys: '방향키 또는 WASD 이동   Z 또는 스페이스 사격(누르고 있으면 충전)\nX 또는 Shift 파워업   C 포드 발사·호출\n1 2 3 또는 V 포드 색   P 일시정지, M 음소거',
      fireBtn: '사격', powerBtn: '파워', podBtn: '포드', colorBtn: '색', modeSelect: '모드 선택',
      rushClear: '보스 러시 클리어!', time: '기록', noMiss: '노미스 보너스', newRecord: '신기록!', bestTime: '최단 기록',
      land: '땅따먹기', landTitle: '땅따먹기 - 게임방', area: '점령률',
      landGoal: '선을 그어 땅의 80%를 차지하세요.\n저속 컷은 점수가 2배. 보스를 좁은 곳에 가두면 폭파됩니다.',
      landKeys: '방향키 또는 WASD 이동\n스페이스·Z + 방향 고속 컷\nShift·X + 방향 저속 2배 컷\nE 안전 클리어, P 일시정지, M 음소거',
      optAuto: '방향키만으로 자동 출격(고속)', optExtend: '80% 뒤에도 계속해 보스 폭파에 도전',
      upload: '내 사진 올리기', restore: '기본 네온 아트로', safeClear: '클리어 (E)', fastBtn: '고속', slowBtn: '저속 x2',
      clearReady: 'CLEAR READY! [E]키로 안전 클리어 / 95% 도달 시 보스 폭파',
      bubble: '방울 대작전', bubbleTitle: '방울 대작전 - 게임방', powerUps: '파워업',
      bubbleGoal: '방울로 적을 가두고 터뜨리세요. 여러 개를 한꺼번에 터뜨리면 큰 보너스.\n보스 공략: 번개 방울을 터뜨려 번개가 보스를 지나가게 하세요.',
      bubbleKeys: '방향키 또는 A/D 이동, 위·W·X 점프\n스페이스·Z 방울 쏘기\n점프를 누른 채 방울을 밟으면 튀어 오릅니다\nP 일시정지, M 음소거',
      bubbleTouch: '아래 패드로 조작하세요\n점프를 누른 채 방울을 밟으면 튀어 오릅니다',
      jumpBtn: '점프', bubbleBtn: '방울', bubbleClear: '올 스테이지 클리어!', loop2: '2회차 도전', finalScore: '최종 점수',
      merge: '숫자 합치기', mergeTitle: '숫자 합치기 - 게임방', topTile: '최고 타일',
      mergeGoal: '모든 타일을 한 방향으로 밉니다.\n같은 숫자 두 개가 만나면 하나로 합쳐집니다.\n더 움직일 수 없으면 끝납니다.',
      mergeKeys: '방향키 또는 WASD 밀기\n스페이스 일시정지', mergeTouch: '판 위를 손가락으로 밀어 주세요',
      sudoku: '스도쿠', sudokuTitle: '스도쿠 - 게임방', boardSize: '크기', elapsed: '시간', empty: '빈칸', erase: '지우기',
      sudokuGoal: '가로줄, 세로줄, 굵은 선 상자마다\n1부터 {0}까지를 한 번씩 채우세요.',
      sudokuKeys: '칸을 누른 뒤 숫자를 고르세요\n방향키 이동, 숫자키 입력\n백스페이스 지우기, 스페이스 일시정지',
      sudokuTouch: '칸을 누른 뒤 아래 숫자를 누르세요',
      run: '끝없는 달리기', runTitle: '끝없는 달리기 - 게임방', stars: '별',
      runGoal: '바위, 상자, 구멍은 뛰어넘으세요.\n새는 뛰지 말고 밑으로 지나가세요.\n별 하나는 10점입니다.',
      runKeys: '스페이스·↑ 또는 마우스 클릭으로 점프\nP 일시정지', runTouch: '화면이나 버튼을 눌러 점프하세요',
      skip: '물수제비', skipTitle: '물수제비 - 게임방', distance: '거리', hops: '튕김', isles: '지나온 섬', perfectRun: '연속 완벽',
      actBtn: '던지기 / 튕기기', splash: '풍덩!', speed: '속도', holdIt: '누르고 있으면 힘이 차요', letGo: '떼면 던져요!', helps: '도움', harms: '방해',
      skipGoal: '돌 하나로 얼마나 멀리 갈 수 있을까요?\n물에 닿는 순간 터치, 계속 누르면 더 높이 뜹니다.\n섬에 닿으면 속도가 살아납니다.',
      skipKeys: '스페이스나 마우스로 조작, P 일시정지',
      isleNames: '제주도,오키나와,괌,피지,하와이,갈라파고스,쿠바,아조레스,카나리아,마다가스카르,몰디브,발리',
      'sk.turbo': '터보', 'sk.feather': '깃털', 'sk.tube': '구명 튜브', 'sk.focus': '집중', 'sk.dolphin': '돌고래', 'sk.whale': '고래', 'sk.tail': '순풍',
      'sk.gull': '갈매기', 'sk.shark': '상어', 'sk.storm': '폭풍', 'sk.fog': '안개',
      'sm.turbo': '터보! 속도가 올라요', 'sm.feather': '깃털! 더 멀리 튀어요', 'sm.tube': '구명 튜브! 한 번 살려 줘요', 'sm.focus': '집중! 타이밍이 쉬워져요',
      'sm.dolphin': '돌고래 점프!', 'sm.whale': '고래 물기둥!', 'sm.tail': '순풍! 속도가 올라요', 'sm.gull': '갈매기와 쿵!', 'sm.shark': '상어가 물었어요! 느려져요',
      'sm.storm': '폭풍! 맞바람과 큰 파도', 'sm.fog': '안개! 고리가 안 보여요', 'sm.saved': '구명 튜브로 살았어요!', 'sm.combo': '완벽 {0}번 연속! 속도 상승', 'sm.isle': '{0} 도착!',
      'fail.late': '물에 닿을 때 누르지 못했어요', 'fail.slow': '돌의 힘이 빠졌어요',
      tower: '탑 쌓기', towerTitle: '탑 쌓기 - 게임방', floors: '층', towerPerfect: '딱 맞음', dropBtn: '멈추기',
      towerGoal: '움직이는 층을 탑 위에서 멈추세요.\n삐져나온 만큼 잘려 나갑니다.\n완전히 빗나가면 끝납니다.',
      towerKeys: '스페이스·↓ 또는 마우스 클릭으로 멈추기\nP 일시정지', towerTouch: '화면이나 버튼을 눌러 멈추세요',
      paint: '물감 나누기', paintTitle: '물감 나누기 - 게임방', moves: '옮긴 횟수', sorted: '모은 색', undo: '되돌리기',
      paintGoal: '물감을 옮겨 부어\n병마다 한 가지 색만 모으세요.\n같은 색 위나 빈 병에만 부을 수 있습니다.',
      paintKeys: '병을 누른 뒤 부을 병을 누르세요\n방향키 이동, 스페이스 고르기·붓기\nZ 되돌리기, R 다시 하기, P 일시정지',
      paintTouch: '병을 누른 뒤 부을 병을 누르세요', paintStuck: '더 부을 곳이 없어요. 되돌리거나 다시 해 보세요.',
      castle: '성 지키기', castleTitle: '성 지키기 - 게임방', wave: '웨이브', gold: '금', upgrade: '강화', sell: '팔기', livesLeft: '남은 목숨',
      castleGoal: '길가에 탑을 세워\n성으로 몰려오는 적을 막으세요.',
      castleKeys: '풀밭 칸을 누른 뒤 탑을 고르세요\n방향키 이동, 1~4 짓기\nU 강화, X 팔기, F 빠르게\n스페이스 다음 웨이브, P 일시정지',
      castleTouch: '풀밭 칸을 누른 뒤 탑을 고르세요.\n탑을 누르면 강화하거나 팔 수 있습니다.',
      castleFell: '성이 무너졌어요', pickCell: '탑을 지을 풀밭 칸을 누르세요', pickTower: '지을 탑을 고르세요', needGold: '금이 모자라요',
      waveClear: '막아 냈어요! 금 +{0}', waveNo: '▶ 웨이브 {0}',
      'ct.bow': '활 탑', 'ct.cannon': '대포', 'ct.frost': '얼음 탑', 'ct.bolt': '번개 탑',
      'cd.bow': '빠르게 쏘고 하늘에 강함', 'cd.cannon': '무리에 강함, 하늘은 못 맞힘', 'cd.frost': '적을 느리게 함', 'cd.bolt': '갑옷을 뚫고 옮겨붙음',
      jigsaw: '내 사진 퍼즐', jigsawSize: '12~150조각',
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

  // 위급상황 진동: 짧게(기본) 또는 길게
  function buzz(long) { if (navigator.vibrate) navigator.vibrate(long ? 400 : 80); }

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

  return { hold, fitCanvas, store, show, rr, t, buzz };
})();
