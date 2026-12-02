// 서버와 클라이언트가 함께 쓰는 상수. (게임 규칙의 단일 출처)

export const MAP_SIZE = 700;
export const GAME_DURATION = 60; // 초
export const COUNTDOWN_SECONDS = 3;

export const MAX_PLAYERS = 8;
export const MIN_PLAYERS = 2;
export const NAME_MAX_LENGTH = 8;

export const ROOM_CODE_LENGTH = 4;
export const ROOM_CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // 헷갈리는 0/O/1/I 제외

// 캐릭터 크기 / 속도
export const BASE_RADIUS = 27;
export const GROW_PER_SCORE = 0.75;
export const MAX_GROW_SCORE = 36;
export const BASE_SPEED = 230; // px/s
export const MIN_SPEED = 100;
export const SPEED_LOSS_PER_SCORE = 4;

// 먹이
export const FOOD_RADIUS = 14;
export const FOOD_INITIAL = 16;
export const FOOD_TARGET = 18; // 평소 유지하는 먹이 수
export const FOOD_SPAWN_INTERVAL = 0.3; // 초
export const FOOD_KINDS = ['seed', 'berry', 'corn', 'worm', 'bread'];

// 보너스 이벤트: 각 구간 안에서 무작위 시각(경과 초)에 먹이가 쏟아진다.
export const BONUS_WINDOWS = [
  [14, 24],
  [36, 46],
];
export const BONUS_WARNING = 3; // 낙하 전 알림 시간(초)
export const BONUS_FOOD_COUNT = 20;
export const BONUS_RADIUS = 95;

export const CHARACTERS = [
  { id: 'pigeon', name: '비둘기', desc: '통통한 회색 몸에 반짝이는 목 무늬' },
  { id: 'sparrow', name: '참새', desc: '작고 동그란 갈색 새' },
  { id: 'longtailed', name: '오목눈이', desc: '솜뭉치처럼 폭신한 하얀 새' },
  { id: 'duck', name: '오리', desc: '꽥꽥 노란 아기 오리' },
  { id: 'cockatiel', name: '왕관앵무', desc: '노란 볏과 주황색 볼' },
  { id: 'goose', name: '거위', desc: '하얀 몸에 긴 목' },
];

export const TITLES = {
  first: '오늘의 먹짱',
  second: '뷔페 단골',
  third: '야무진 한입',
  last: '소식좌',
  // 4위 이하(최하위 제외)는 순위마다 다른 칭호를 받는다. (최대 8명 → 4~7위)
  middle: ['부지런한 부리', '쪼아쪼아 장인', '한입만 새', '느긋한 산책러'],
};
