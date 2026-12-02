import {
  BASE_RADIUS,
  GROW_PER_SCORE,
  MAX_GROW_SCORE,
  BASE_SPEED,
  MIN_SPEED,
  SPEED_LOSS_PER_SCORE,
  NAME_MAX_LENGTH,
  ROOM_CODE_LENGTH,
  ROOM_CODE_CHARS,
  TITLES,
} from '../../shared/constants.js';

/** 점수에 따른 캐릭터 반지름 (상한 있음) */
export function radiusFor(score) {
  return BASE_RADIUS + Math.min(score, MAX_GROW_SCORE) * GROW_PER_SCORE;
}

/** 점수에 따른 이동 속도: 점진적으로 느려지고 최솟값에서 멈춘다 */
export function speedFor(score) {
  return Math.max(MIN_SPEED, BASE_SPEED - score * SPEED_LOSS_PER_SCORE);
}

/** 닉네임 검증/정리. 유효하지 않으면 null */
export function sanitizeName(raw) {
  if (typeof raw !== 'string') return null;
  const cleaned = raw
    .replace(/[\p{Cc}\p{Cf}<>]/gu, '')
    .replace(/\s+/g, ' ')
    .trim();
  const length = Array.from(cleaned).length;
  if (length < 1 || length > NAME_MAX_LENGTH) return null;
  return cleaned;
}

/** 방 코드 정규화. 형식이 틀리면 null */
export function normalizeRoomCode(raw) {
  if (typeof raw !== 'string') return null;
  const code = raw.trim().toUpperCase();
  if (code.length !== ROOM_CODE_LENGTH) return null;
  for (const ch of code) if (!ROOM_CODE_CHARS.includes(ch)) return null;
  return code;
}

/** 이동 입력 검증: 유한한 숫자만 받고 크기를 1 이하로 제한 */
export function clampInput(x, y) {
  if (typeof x !== 'number' || typeof y !== 'number') return null;
  if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
  const len = Math.hypot(x, y);
  if (len < 0.05) return { x: 0, y: 0 };
  const scale = len > 1 ? 1 / len : 1;
  return { x: x * scale, y: y * scale };
}

/** 순위(공동 순위 허용)에 맞는 칭호. 서로 다른 순위는 칭호가 겹치지 않는다. */
export function titleFor(rank, lastRank) {
  if (rank === 1) return TITLES.first;
  if (rank === 2) return TITLES.second;
  if (rank === 3) return TITLES.third;
  if (rank === lastRank) return TITLES.last;
  return TITLES.middle[(rank - 4) % TITLES.middle.length];
}

/**
 * 최종 순위 계산. 점수가 같으면 공동 순위(1, 2, 2, 4 ...).
 * @param {{id:string,name:string,character:string,score:number,radius:number,order:number}[]} list
 */
export function rankPlayers(list) {
  const sorted = [...list].sort((a, b) => b.score - a.score || a.order - b.order);
  const ranked = [];
  sorted.forEach((p, i) => {
    const rank = i > 0 && p.score === sorted[i - 1].score ? ranked[i - 1].rank : i + 1;
    ranked.push({ id: p.id, name: p.name, character: p.character, score: p.score, radius: p.radius, rank });
  });
  const lastRank = ranked.length ? ranked[ranked.length - 1].rank : 0;
  return ranked.map((r) => ({ ...r, title: titleFor(r.rank, lastRank) }));
}
