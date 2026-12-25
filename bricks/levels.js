// 벽돌깨기 단계 생성: 단계 번호(1~100)로 항상 같은 배치를 만든다.
// 칸 값: 0 빈칸, 1~3 남은 내구도, 9 강철(폭탄으로만 깨짐)
const LEVEL_COLS = 10, LEVEL_MAX = 100, STEEL = 9;

function makeLevel(n) {
  // 시드 고정 난수(mulberry32)
  let a = n * 7919;
  const rng = () => {
    a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };

  const tier = Math.floor((n - 1) / 10);          // 0~9, 10단계마다 어려워짐
  const R = 4 + Math.ceil(tier * 0.85);            // 4줄에서 12줄까지
  const mid = (R - 1) / 2, half = LEVEL_COLS / 2;
  const patterns = [
    () => true,                                                    // 가득
    (r, c) => (r + c) % 2 === 0,                                   // 체크
    (r, c) => 4.5 - c <= 0.5 + r * 4.5 / (R - 1),                  // 피라미드
    (r, c) => 4.5 - c <= 0.5 + (1 - Math.abs(r - mid) / mid) * 4.5, // 다이아몬드
    (r, c) => c % 3 !== 2,                                         // 세로 줄무늬
    r => r % 2 === 0,                                              // 가로 줄무늬
    (r, c) => r === 0 || r === R - 1 || c === 0 || (r >= 2 && r <= R - 3 && c >= 3), // 액자
    (r, c) => Math.abs((4.5 - c) - Math.abs(r - mid) * 4.5 / mid) < 1.2,            // X자
    (r, c) => Math.floor(r + 1.5 * Math.sin(c * 0.7) + 2) % 3 !== 0,                // 물결
    () => rng() > 0.35,                                            // 무작위
  ];
  const on = patterns[(n - 1) % patterns.length];
  const p2 = Math.min(0.45, tier * 0.1);
  const p3 = Math.max(0, Math.min(0.3, (tier - 3) * 0.05));

  // 왼쪽 절반만 만들고 좌우 대칭으로 복사
  const grid = [];
  for (let r = 0; r < R; r++) {
    const row = Array(LEVEL_COLS).fill(0);
    for (let c = 0; c < half; c++) {
      if (!on(r, c)) continue;
      const x = rng();
      row[c] = row[LEVEL_COLS - 1 - c] = x < p3 ? 3 : x < p3 + p2 ? 2 : 1;
    }
    grid.push(row);
  }
  // 강철 벽돌: 21단계부터 조금씩 늘어난다
  for (let i = 0; i < tier - 1; i++) {
    const r = 1 + Math.floor(rng() * (R - 1)), c = Math.floor(rng() * half);
    if (grid[r][c]) grid[r][c] = grid[r][LEVEL_COLS - 1 - c] = STEEL;
  }
  return grid;
}

if (typeof module !== 'undefined') module.exports = { makeLevel, STEEL, LEVEL_MAX };
