// 먹이 SVG (중심 0,0). 그림은 반지름 약 10으로 그리고 판정 반경(14)에 맞춰 1.3배로 키운다.
export const FOOD_COLORS = ['#c98e4a', '#ff5d73', '#ffd23f', '#ff9eb1', '#f0c987'];

const FOODS = [
  // seed: 해바라기씨
  `<ellipse rx="6.5" ry="10" fill="#d9a15a" transform="rotate(35)"/><path d="M-1 -8 L1 8" stroke="#8c5a2b" stroke-width="2" transform="rotate(35)"/>`,
  // berry: 열매
  `<circle r="8.5" fill="#ff5d73"/><circle cx="-3" cy="-3" r="2.2" fill="#fff" opacity=".7"/><path d="M0 -8 Q5 -13 9 -9 Q4 -6 0 -8Z" fill="#4cb36a"/>`,
  // corn: 옥수수 알갱이
  `<ellipse rx="7.5" ry="9.5" fill="#ffd23f"/><path d="M-3 -6 V6 M3 -6 V6 M-7 0 H7" stroke="#e8a914" stroke-width="1.6"/>`,
  // worm: 지렁이
  `<path d="M-9 4 Q-5 -8 0 2 Q5 12 9 -4" stroke="#ff9eb1" stroke-width="6" fill="none" stroke-linecap="round"/><circle cx="8" cy="-4.5" r="1.1" fill="#2d2433"/>`,
  // bread: 빵부스러기
  `<path d="M-9 3 Q-10 -7 0 -8 Q10 -9 9 2 Q8 9 0 9 Q-8 9 -9 3Z" fill="#f0c987"/><circle cx="-3" cy="-1" r="1.4" fill="#c99654"/><circle cx="3" cy="3" r="1.4" fill="#c99654"/>`,
];

export function foodMarkup(kind, bonus) {
  const glow = bonus ? `<circle r="17" class="food-glow" fill="#fff6a8" opacity=".75"/>` : '';
  return `<g transform="scale(1.3)">${glow}${FOODS[kind] ?? FOODS[0]}</g>`;
}
