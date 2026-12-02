// 직접 그린 SVG 캐릭터. 좌표계: 중심 (0,0), 몸통 반지름 약 40, 오른쪽을 바라보는 옆모습.
// id를 쓰지 않아 여러 곳에 중복 삽입해도 안전하다.
//
// 만화 그림체:
//  - 몸/머리/꼬리 같은 큰 덩어리는 하나로 합쳐 굵은 외곽선 하나로 감싼다. (merged)
//  - 면은 평평한 단색, 광택/그라데이션 없음.
//  - 새마다 몸의 자세와 비율이 다르다. 처음엔 날씬하고, 먹을수록 통통해지는 건 렌더러가 담당한다.

const O = '#4a3844'; // 외곽선 색
const W = 3.4; // 외곽선 굵기

// ── 합쳐 그리기: 외곽선용 어두운 실루엣을 모두 먼저 그리고, 그 위에 면을 칠한다.
//    그러면 덩어리끼리 겹친 안쪽 선은 사라지고 바깥 외곽선만 남는다.
const OUTLINE = `fill="${O}" stroke="${O}" stroke-width="${W * 2}" stroke-linejoin="round" stroke-linecap="round"`;

const ell =
  (cx, cy, rx, ry, fill, rot = 0) =>
  (mode) =>
    `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" ${mode === 'o' ? OUTLINE : `fill="${fill}"`}` +
    `${rot ? ` transform="rotate(${rot} ${cx} ${cy})"` : ''}/>`;

const poly = (d, fill) => (mode) => `<path d="${d}" ${mode === 'o' ? OUTLINE : `fill="${fill}"`}/>`;

const strk = (d, w, fill) => (mode) =>
  mode === 'o'
    ? `<path d="${d}" fill="none" stroke="${O}" stroke-width="${w + W * 2}" stroke-linecap="round" stroke-linejoin="round"/>`
    : `<path d="${d}" fill="none" stroke="${fill}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;

const merged = (...parts) => parts.map((p) => p('o')).join('') + parts.map((p) => p('f')).join('');

// ── 안쪽 무늬 (외곽선 없음)
const el = (cx, cy, rx, ry, fill, rot = 0) =>
  `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="${fill}"${rot ? ` transform="rotate(${rot} ${cx} ${cy})"` : ''}/>`;
const pw = (d, fill) => `<path d="${d}" fill="${fill}"/>`;
const line = (d, c, w, extra = '') =>
  `<path d="${d}" stroke="${c}" stroke-width="${w}" fill="none" stroke-linecap="round" stroke-linejoin="round" ${extra}/>`;

/** 외곽선 있는 작은 도형 (부리 등) */
const po = (d, fill, w = 3) =>
  `<path d="${d}" fill="${fill}" stroke="${O}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round"/>`;

/** 눈: 까만 타원 + 흰 점 하나 */
const eye = (x, y, r = 5.6) =>
  `<ellipse cx="${x}" cy="${y}" rx="${r * 0.88}" ry="${r * 1.08}" fill="${O}"/>` +
  `<circle cx="${x + r * 0.3}" cy="${y - r * 0.4}" r="${r * 0.36}" fill="#fff"/>`;

const blush = (x, y, r = 4.6) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#ff9db0" opacity=".8"/>`;

/** 가는 다리와 발가락. xs: 다리 위치, y0~y1: 다리 길이 */
const legs = (c, xs, y0, y1) => {
  const d = xs.map((x) => `M${x} ${y0} V${y1} M${x - 7} ${y1 + 1.5} L${x} ${y1} L${x + 7} ${y1 + 1.5}`).join(' ');
  return (
    `<g fill="none" stroke-linecap="round" stroke-linejoin="round">` +
    `<path d="${d}" stroke="${O}" stroke-width="8.5"/><path d="${d}" stroke="${c}" stroke-width="3.8"/></g>`
  );
};

const ART = {
  // ─── 비둘기: 가슴이 앞으로 튀어나온 통통한 몸에 작은 머리, 목의 초록·보라 무늬, 날개의 검은 줄 두 개
  pigeon: () =>
    legs('#f08fa0', [-4, 12], 28, 43) +
    merged(
      poly('M-22 10 L-68 22 L-64 40 L-18 30Z', '#7e889f'),
      ell(0, 8, 41, 27, '#b4bccb', -20),
      ell(28, -17, 13.5, 13, '#b4bccb'),
    ) +
    el(9, 17, 26, 15, '#d9dee8', -20) +
    pw('M-34 8 Q-8 -14 26 0 Q4 24 -36 22Z', '#98a4ba') +
    line('M-22 6 Q-6 -3 14 5', '#566179', 3.6) +
    line('M-24 14 Q-8 6 10 13', '#566179', 3.6) +
    el(21, -4, 12, 8.5, '#46b99a', -35) +
    el(24, -1, 8.5, 5.5, '#9a6bdc', -35) +
    `<circle cx="32" cy="-20" r="6" fill="#f7a025"/><ellipse cx="32.4" cy="-20" rx="3" ry="3.6" fill="${O}"/>` +
    `<circle cx="33.6" cy="-21.6" r="1.3" fill="#fff"/>` +
    po('M40 -21 Q55 -19 54 -15 Q48 -11 40 -13Z', '#f3b9c0') +
    el(41.5, -20.5, 4, 3, '#fff', 0) +
    blush(28, -10, 4),

  // ─── 참새: 작고 다부진 몸에 큰 머리, 밤색 정수리, 뺨의 검은 점, 검은 턱받이, 짧은 원뿔형 부리
  sparrow: () =>
    legs('#eab07a', [-2, 12], 28, 43) +
    merged(
      poly('M-20 8 L-62 12 L-60 30 L-18 28Z', '#6b4026'),
      ell(-2, 8, 36, 26, '#c18a5c', -15),
      ell(24, -15, 18, 17, '#c18a5c'),
    ) +
    el(6, 16, 24, 15, '#f6e8cf', -15) +
    pw('M7 -18 Q8 -33 24 -33 Q38 -32 41 -19 Q26 -26 7 -18Z', '#8f4c28') +
    pw('M-30 4 Q-8 -12 18 0 Q0 24 -32 20Z', '#85502f') +
    line('M-22 5 Q-8 -2 10 3', '#f8ead0', 3) +
    line('M-24 13 Q-8 7 6 11', '#f8ead0', 3) +
    el(25, -9, 11, 8, '#fbf0df') +
    `<circle cx="23" cy="-8" r="2.8" fill="${O}"/>` +
    el(35, -3, 5.5, 5, O) +
    line('M13 -17 Q5 -18 -3 -13', '#5a3320', 3.6) +
    eye(30, -18, 5.8) +
    po('M40 -16 L55 -12 L40 -6Z', '#f4c874') +
    blush(14, 1, 4.4),

  // ─── 오목눈이: 솜뭉치 같은 하얀 몸, 폭신한 가장자리, 위로 휘어진 가늘고 긴 꼬리
  longtailed: () => {
    let bumps = [];
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2 + 0.2;
      bumps.push(ell(+(2 + Math.cos(a) * 28).toFixed(1), +(4 + Math.sin(a) * 25).toFixed(1), 9, 9, '#fff'));
    }
    return (
      legs('#f0a89c', [-2, 12], 30, 43) +
      merged(
        strk('M-20 8 Q-48 10 -70 -18', 7, '#5a4b52'),
        ...bumps,
        ell(2, 4, 31, 28, '#fff'),
      ) +
      line('M-64 -16 Q-46 -2 -26 6', '#fff', 2, 'opacity=".9"') +
      el(8, 16, 22, 12, '#fdf0f3') +
      pw('M-26 -8 Q-20 -26 -2 -28 Q-8 -14 -25 0Z', '#e0b9ad') +
      el(-8, 10, 14, 9, '#f0e0e0', -10) +
      line('M-17 10 Q-8 6 1 10', '#d2bcb8', 2) +
      line('M8 -14 Q21 -20 32 -11', '#c79a8f', 4) +
      eye(21, -4, 5.6) +
      `<circle cx="33" cy="1" r="3.4" fill="${O}"/>` +
      blush(11, 9, 4.6)
    );
  },

  // ─── 오리: 가로로 긴 배 모양 몸통, 위로 들린 꽁지, 짧은 목, 넓적한 주황 부리, 물갈퀴 발
  duck: () =>
    po('M-14 34 L-20 47 Q-6 51 4 47 L0 34Z', '#ff9330') +
    po('M10 34 L8 47 Q22 51 30 47 L26 34Z', '#ff9330') +
    merged(
      poly('M-30 6 L-60 -10 L-54 16 L-28 20Z', '#f6c12a'),
      ell(-2, 12, 41, 24, '#ffd84a'),
      ell(18, -4, 12, 20, '#ffd84a', -15),
      ell(26, -20, 15, 14.5, '#ffd84a'),
    ) +
    el(4, 21, 32, 12, '#ffec9a') +
    pw('M-32 6 Q-6 -8 24 6 Q6 26 -34 20Z', '#f8c83a') +
    line('M-22 12 Q-10 7 2 13', '#c98d12', 2.4) +
    line('M-24 19 Q-12 14 -2 20', '#c98d12', 2.4) +
    po('M20 -33 Q14 -48 28 -43 Q34 -40 28 -32Z', '#ffd84a') +
    po('M37 -22 Q52 -27 62 -19 Q64 -11 54 -10 Q44 -9 37 -13Z', '#ff9b2f') +
    line('M39 -15 Q50 -13 60 -16', O, 2.2) +
    eye(28, -22, 5.8) +
    blush(23, -12, 4.4),

  // ─── 왕관앵무: 꼿꼿이 선 날씬한 몸, 앞으로 휘는 노란 볏, 동그란 주황 볼, 길게 늘어진 꼬리
  cockatiel: () =>
    legs('#cfc4bb', [-6, 8], 38, 48) +
    // 볏은 머리 뒤에서 시작해 앞으로 휘어 올라간다
    po('M2 -36 Q-12 -64 -26 -58 Q-10 -52 2 -28Z', '#ffc41c') +
    po('M10 -39 Q2 -70 -10 -66 Q0 -54 8 -32Z', '#ffd43d') +
    po('M19 -40 Q16 -73 6 -71 Q9 -56 14 -33Z', '#ffc41c') +
    merged(
      poly('M-12 20 L-48 56 L-36 64 L-4 36Z', '#7a818b'),
      ell(0, 12, 27, 33, '#9ba4af', -6),
      ell(14, -22, 19, 18.5, '#ffe874'),
    ) +
    el(8, 20, 17, 22, '#c8cfd7', -6) +
    pw('M-24 0 Q-6 -8 6 8 Q0 40 -22 36Z', '#808b97') +
    line('M-22 2 Q-6 -4 4 10', '#fbfbf5', 6) +
    `<circle cx="24" cy="-15" r="8.8" fill="#ff8a3d"/>` +
    eye(18, -26, 5.8) +
    po('M31 -28 Q46 -26 43 -14 Q36 -16 32 -20Z', '#a8acb4'),

  // ─── 거위: 가로로 긴 하얀 몸, 부드러운 S자 긴 목, 작은 머리, 주황 부리
  goose: () =>
    legs('#ff9330', [-12, 12], 36, 47) +
    merged(
      poly('M-34 4 L-64 -10 L-58 16 L-34 22Z', '#fff'),
      ell(-2, 14, 42, 26, '#fff'),
      strk('M14 0 Q42 -14 28 -34 Q22 -44 30 -50', 15, '#fff'),
      ell(31, -52, 12.5, 12, '#fff'),
    ) +
    pw('M-32 12 Q-8 0 22 12 Q8 32 -30 28Z', '#e4e8f3') +
    line('M-22 14 Q-12 9 0 14 M-20 22 Q-8 17 6 22', '#c9cfdf', 2.4) +
    eye(34, -54, 4.4) +
    po('M42 -57 Q62 -53 62 -47 Q54 -42 42 -46Z', '#ff9b2f') +
    line('M44 -50 Q54 -50 60 -49', O, 2) +
    blush(28, -44, 3.6),
};

/** 머리/볏이 몸통 위로 튀어나온 정도 (이름표 위치 계산용, 반지름 대비 배수) */
export const HEAD_ROOM = {
  pigeon: 0.95,
  sparrow: 1.0,
  longtailed: 0.95,
  duck: 1.3,
  cockatiel: 1.8,
  goose: 1.7,
};

export function characterMarkup(id) {
  return (ART[id] ?? ART.sparrow)();
}

/** 선택 카드/로비/결과 화면용 정적 SVG 문자열 */
export function characterSvg(id) {
  return `<svg viewBox="-72 -72 144 144" aria-hidden="true">${characterMarkup(id)}</svg>`;
}
