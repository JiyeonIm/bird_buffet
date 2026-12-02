import { Room } from '../server/game/Room.js';

/** 재현 가능한 난수 (mulberry32) */
export function seededRng(seed = 1) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** n명이 들어 있는 방 */
export function makeRoom(n = 2, opts = {}) {
  const room = new Room('ABCD', { rng: seededRng(7), ...opts });
  for (let i = 0; i < n; i++) room.addPlayer(`p${i}`, { name: `새${i}`, character: 'sparrow' });
  return room;
}

/** 카운트다운을 끝내고 플레이 상태로 */
export function startPlaying(room) {
  room.start(room.hostId);
  room.update(3.01);
  if (room.phase !== 'playing') throw new Error('playing 상태가 아니에요: ' + room.phase);
  return room;
}

/** 맵의 먹이를 모두 지우고 지정 위치에 하나만 둔다 (판정 테스트용) */
export function placeSingleFood(room, x, y) {
  room.foods.clear();
  room.foods.set(9999, { id: 9999, x, y, kind: 0, bonus: false });
}
