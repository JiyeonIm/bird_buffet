import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { RoomError } from '../server/game/Room.js';
import { RoomManager } from '../server/game/RoomManager.js';
import { radiusFor, speedFor } from '../server/game/rules.js';
import {
  MAP_SIZE,
  MAX_PLAYERS,
  GAME_DURATION,
  FOOD_RADIUS,
  BASE_RADIUS,
  BASE_SPEED,
  MIN_SPEED,
  BONUS_FOOD_COUNT,
  BONUS_WARNING,
} from '../shared/constants.js';
import { seededRng, makeRoom, startPlaying, placeSingleFood } from './helpers.js';

const throwsCode = (fn, code) =>
  assert.throws(fn, (e) => e instanceof RoomError && e.code === code, `${code} 오류가 나야 해요`);

describe('방 생성 및 입장', () => {
  test('방을 만들면 만든 사람이 방장이 되고 코드는 4자리', () => {
    const m = new RoomManager({ rng: seededRng(3) });
    const room = m.createRoom('s1', { name: '민지', character: 'duck' });
    assert.match(room.code, /^[A-HJ-NP-Z2-9]{4}$/);
    assert.equal(room.hostId, 's1');
    assert.equal(room.players.size, 1);
    assert.equal(m.roomOf('s1'), room);
  });

  test('코드로 입장하면 목록에 추가되고 소문자 코드도 허용', () => {
    const m = new RoomManager({ rng: seededRng(3) });
    const room = m.createRoom('s1', { name: '민지', character: 'duck' });
    m.joinRoom('s2', { code: room.code.toLowerCase(), name: '철수', character: 'goose' });
    assert.deepEqual(
      room.roomInfo().players.map((p) => p.name),
      ['민지', '철수'],
    );
  });

  test('잘못된 방 코드는 ROOM_NOT_FOUND', () => {
    const m = new RoomManager();
    throwsCode(() => m.joinRoom('s1', { code: 'ZZZZ', name: 'a', character: 'duck' }), 'ROOM_NOT_FOUND');
    throwsCode(() => m.joinRoom('s1', { code: '', name: 'a', character: 'duck' }), 'ROOM_NOT_FOUND');
    throwsCode(() => m.joinRoom('s1', { code: 123, name: 'a', character: 'duck' }), 'ROOM_NOT_FOUND');
  });

  test('닉네임/캐릭터 검증', () => {
    const m = new RoomManager();
    throwsCode(() => m.createRoom('s1', { name: '', character: 'duck' }), 'BAD_NAME');
    throwsCode(() => m.createRoom('s1', { name: '   ', character: 'duck' }), 'BAD_NAME');
    throwsCode(() => m.createRoom('s1', { name: '아주아주긴닉네임입니다', character: 'duck' }), 'BAD_NAME');
    throwsCode(() => m.createRoom('s1', { name: 123, character: 'duck' }), 'BAD_NAME');
    throwsCode(() => m.createRoom('s1', { name: '새', character: 'dragon' }), 'BAD_CHARACTER');
    assert.equal(m.rooms.size, 0, '검증에 실패하면 방이 남지 않아야 해요');
    const room = m.createRoom('s1', { name: ' <b>새</b> ', character: 'duck' });
    assert.equal(room.players.get('s1').name, 'b새/b');
  });

  test('최대 인원(8명)을 넘으면 ROOM_FULL', () => {
    const room = makeRoom(MAX_PLAYERS);
    throwsCode(() => room.addPlayer('extra', { name: '늦둥이', character: 'duck' }), 'ROOM_FULL');
    assert.equal(room.players.size, MAX_PLAYERS);
  });

  test('연습 방에는 혼자만 입장 가능', () => {
    const m = new RoomManager();
    const room = m.createRoom('s1', { name: '혼자', character: 'duck', practice: true });
    throwsCode(() => m.joinRoom('s2', { code: room.code, name: '손님', character: 'duck' }), 'ROOM_FULL');
  });

  test('게임이 시작된 방에는 입장할 수 없다', () => {
    const room = startPlaying(makeRoom(2));
    throwsCode(() => room.addPlayer('late', { name: '지각', character: 'duck' }), 'IN_PROGRESS');
  });
});

describe('게임 시작 및 종료', () => {
  test('방장만 시작할 수 있고 최소 2명이 필요', () => {
    const solo = makeRoom(1);
    throwsCode(() => solo.start('p0'), 'NOT_ENOUGH_PLAYERS');
    const room = makeRoom(2);
    throwsCode(() => room.start('p1'), 'NOT_HOST');
    room.start('p0');
    assert.equal(room.phase, 'countdown');
    throwsCode(() => room.start('p0'), 'BAD_PHASE');
  });

  test('연습 모드는 혼자서도 시작 가능', () => {
    const room = makeRoom(1, { practice: true });
    room.start('p0');
    assert.equal(room.phase, 'countdown');
  });

  test('3초 카운트다운 후 플레이, 60초 뒤 종료', () => {
    const room = makeRoom(2);
    room.start('p0');
    room.update(1);
    assert.equal(room.phase, 'countdown');
    assert.equal(room.snapshot().count, 2);
    room.update(2.01);
    assert.equal(room.phase, 'playing');
    for (let i = 0; i < 59; i++) room.update(1);
    assert.equal(room.phase, 'playing');
    room.update(1.01);
    assert.equal(room.phase, 'result');
    assert.equal(room.timeLeft, 0);
    assert.ok(room.results);
    assert.equal(GAME_DURATION, 60);
  });

  test('시작 시 모든 플레이어가 서로 다른 위치에서 같은 조건으로 시작', () => {
    const room = makeRoom(8);
    room.start('p0');
    const ps = [...room.players.values()];
    const keys = new Set(ps.map((p) => `${Math.round(p.x)},${Math.round(p.y)}`));
    assert.equal(keys.size, 8);
    for (const p of ps) {
      assert.equal(p.score, 0);
      assert.equal(p.radius, BASE_RADIUS);
    }
    assert.ok(room.foods.size > 0, '시작 시 먹이가 배치돼야 해요');
  });

  test('카운트다운 중에는 움직일 수 없다', () => {
    const room = makeRoom(2);
    room.start('p0');
    const before = room.players.get('p0').x;
    room.setInput('p0', 1, 0);
    room.update(1);
    assert.equal(room.players.get('p0').x, before);
  });

  test('게임이 끝나면 방장이 다시 시작할 수 있다', () => {
    const room = startPlaying(makeRoom(2));
    room.players.get('p1').score = 5;
    room.update(GAME_DURATION + 1);
    assert.equal(room.phase, 'result');
    throwsCode(() => room.rematch('p1'), 'NOT_HOST');
    room.rematch('p0');
    assert.equal(room.phase, 'countdown');
    assert.equal(room.players.get('p1').score, 0);
    assert.equal(room.results, null);
  });

  test('보너스 이벤트: 먼저 알림 → 3초 뒤 먹이가 쏟아진다', () => {
    const room = startPlaying(makeRoom(3));
    let warnedAt = null;
    let droppedAt = null;
    for (let t = 0; t < 30 && droppedAt === null; t += 0.05) {
      const before = [...room.foods.values()].filter((f) => f.bonus).length;
      room.update(0.05);
      if (room.bonus && warnedAt === null) warnedAt = t;
      const after = [...room.foods.values()].filter((f) => f.bonus).length;
      if (after - before >= BONUS_FOOD_COUNT - 2) droppedAt = t;
    }
    assert.notEqual(warnedAt, null, '알림이 먼저 와야 해요');
    assert.notEqual(droppedAt, null, '보너스 먹이가 떨어져야 해요');
    assert.ok(droppedAt - warnedAt >= BONUS_WARNING - 0.2);
  });

  test('보너스 위치는 모든 플레이어와의 거리 차이가 작은 곳을 고른다', () => {
    const room = startPlaying(makeRoom(2));
    const [a, b] = [...room.players.values()];
    a.x = 80;
    a.y = 350;
    b.x = 620;
    b.y = 350;
    room.elapsed = 100; // 보너스 알림 시점을 강제로 지나게 함
    room.bonusSchedule = [100 + BONUS_WARNING];
    room.bonusIndex = 0;
    room.update(0.01);
    assert.ok(room.bonus);
    const da = Math.hypot(a.x - room.bonus.x, a.y - room.bonus.y);
    const db = Math.hypot(b.x - room.bonus.x, b.y - room.bonus.y);
    assert.ok(Math.abs(da - db) < 300, `거리 차이 ${Math.abs(da - db)}`);
  });
});

describe('이동', () => {
  test('여러 플레이어가 동시에 각자 다른 방향으로 움직인다', () => {
    const room = startPlaying(makeRoom(3));
    for (const p of room.players.values()) {
      p.x = 500;
      p.y = 500;
    }
    room.setInput('p0', 1, 0);
    room.setInput('p1', 0, 1);
    room.setInput('p2', -1, 0);
    room.foods.clear();
    room.update(0.5);
    const [p0, p1, p2] = ['p0', 'p1', 'p2'].map((id) => room.players.get(id));
    assert.ok(p0.x > 500 && p0.y === 500);
    assert.ok(p1.y > 500 && p1.x === 500);
    assert.ok(p2.x < 500 && p2.y === 500);
  });

  test('조작된 큰 입력값도 속도 상한을 넘지 않는다', () => {
    const room = startPlaying(makeRoom(2));
    const p = room.players.get('p0');
    p.x = 500;
    p.y = 500;
    room.setInput('p0', 50, 50);
    room.foods.clear();
    room.update(1);
    const moved = Math.hypot(p.x - 500, p.y - 500);
    assert.ok(moved <= BASE_SPEED + 0.001, `moved=${moved}`);
  });

  test('잘못된 입력은 무시한다', () => {
    const room = startPlaying(makeRoom(2));
    room.setInput('p0', NaN, 1);
    room.setInput('p0', 'a', 1);
    room.setInput('p0', Infinity, 0);
    room.setInput('nobody', 1, 1);
    assert.deepEqual(room.players.get('p0').input, { x: 0, y: 0 });
  });

  test('맵 경계를 벗어나지 않는다 (캐릭터 크기 반영)', () => {
    const room = startPlaying(makeRoom(2));
    const p = room.players.get('p0');
    room.foods.clear();
    for (const [ix, iy] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]) {
      room.setInput('p0', ix, iy);
      for (let i = 0; i < 40; i++) room.update(0.1);
      assert.ok(p.x >= p.radius && p.x <= MAP_SIZE - p.radius, `x=${p.x}`);
      assert.ok(p.y >= p.radius && p.y <= MAP_SIZE - p.radius, `y=${p.y}`);
    }
  });

  test('플레이어끼리 겹쳐도 막히지 않는다 (충돌 없음)', () => {
    const room = startPlaying(makeRoom(2));
    const [a, b] = [...room.players.values()];
    a.x = 400;
    a.y = 500;
    b.x = 500;
    b.y = 500;
    room.foods.clear();
    room.setInput('p0', 1, 0);
    room.update(0.5);
    assert.ok(a.x > 500);
  });
});

describe('먹이 획득 / 점수 / 크기', () => {
  test('먹이에 닿으면 점수 +1, 먹이는 사라진다', () => {
    const room = startPlaying(makeRoom(2));
    const p = room.players.get('p0');
    p.x = 300;
    p.y = 300;
    placeSingleFood(room, 300 + p.radius + FOOD_RADIUS - 2, 300);
    room.update(0.016);
    assert.equal(p.score, 1);
    assert.equal(room.foods.has(9999), false);
  });

  test('닿지 않으면 획득하지 못한다', () => {
    const room = startPlaying(makeRoom(2));
    const p = room.players.get('p0');
    p.x = 300;
    p.y = 300;
    placeSingleFood(room, 300 + p.radius + FOOD_RADIUS + 20, 300);
    room.update(0.016);
    assert.equal(p.score, 0);
    assert.equal(room.foods.has(9999), true);
  });

  test('이동 중 먹이를 자동으로 먹는다', () => {
    const room = startPlaying(makeRoom(2));
    const p = room.players.get('p0');
    p.x = 300;
    p.y = 300;
    placeSingleFood(room, 380, 300);
    room.setInput('p0', 1, 0);
    for (let i = 0; i < 10; i++) room.update(0.05);
    assert.equal(p.score, 1);
  });

  test('같은 먹이를 두 플레이어가 동시에 먹을 수 없다 (가까운 쪽만 획득)', () => {
    const room = startPlaying(makeRoom(2));
    const [a, b] = [...room.players.values()];
    a.x = 500;
    a.y = 500;
    b.x = 520;
    b.y = 500;
    placeSingleFood(room, 512, 500); // b가 더 가깝다
    room.update(0.016);
    assert.equal(a.score + b.score, 1, '점수 합이 1이어야 해요');
    assert.equal(b.score, 1);
    assert.equal(room.foods.size, 0);
  });

  test('정확히 같은 거리면 먼저 입장한 쪽이 얻고, 한 번만 얻는다', () => {
    const room = startPlaying(makeRoom(2));
    const [a, b] = [...room.players.values()];
    a.x = 480;
    a.y = 500;
    b.x = 520;
    b.y = 500;
    placeSingleFood(room, 500, 500);
    room.update(0.016);
    room.update(0.016);
    assert.equal(a.score + b.score, 1);
    assert.equal(a.score, 1);
  });

  test('먹이를 먹을수록 커지고 느려지며, 크기와 속도에는 한계가 있다', () => {
    assert.equal(radiusFor(0), BASE_RADIUS);
    assert.equal(speedFor(0), BASE_SPEED);
    let prevR = radiusFor(0);
    let prevS = speedFor(0);
    for (let s = 1; s <= 80; s++) {
      assert.ok(radiusFor(s) >= prevR);
      assert.ok(speedFor(s) <= prevS);
      prevR = radiusFor(s);
      prevS = speedFor(s);
    }
    assert.ok(radiusFor(10) > radiusFor(0));
    assert.ok(speedFor(10) < speedFor(0));
    assert.equal(speedFor(1000), MIN_SPEED);
    assert.equal(radiusFor(1000), radiusFor(60));
  });

  test('점수가 오르면 실제 이동 거리가 줄고 반지름이 커진다', () => {
    const room = startPlaying(makeRoom(2));
    room.foods.clear();
    const slim = room.players.get('p0');
    slim.x = 100;
    slim.y = 300;
    room.setInput('p0', 1, 0);
    const fat = room.players.get('p1');
    fat.score = 30;
    fat.radius = radiusFor(30);
    fat.x = 100;
    fat.y = 600;
    room.setInput('p1', 1, 0);
    room.update(0.1);
    assert.ok(fat.x - 100 < slim.x - 100);
    assert.ok(fat.radius > slim.radius);
  });

  test('먹이는 게임 중 계속 생성되고 상한을 넘지 않는다', () => {
    const room = startPlaying(makeRoom(2));
    room.foods.clear();
    for (let i = 0; i < 100; i++) room.update(0.1);
    assert.ok(room.foods.size > 5);
    assert.ok(room.foods.size <= 100);
    const ids = [...room.foods.keys()];
    assert.equal(new Set(ids).size, ids.length);
  });

  test('보너스 먹이 점수도 일반 먹이와 동일하게 +1', () => {
    const room = startPlaying(makeRoom(2));
    const p = room.players.get('p0');
    p.x = 200;
    p.y = 200;
    room.foods.clear();
    room.foods.set(1, { id: 1, x: 205, y: 200, kind: 0, bonus: true });
    room.update(0.016);
    assert.equal(p.score, 1);
  });
});

describe('최종 순위', () => {
  const finish = (scores) => {
    const room = startPlaying(makeRoom(scores.length));
    scores.forEach((s, i) => {
      room.players.get(`p${i}`).score = s;
    });
    room.update(GAME_DURATION + 1);
    return room.results;
  };

  test('점수 순으로 순위와 칭호를 매긴다', () => {
    const r = finish([3, 10, 7, 1]);
    assert.deepEqual(
      r.map((x) => x.id),
      ['p1', 'p2', 'p0', 'p3'],
    );
    assert.deepEqual(
      r.map((x) => x.rank),
      [1, 2, 3, 4],
    );
    assert.deepEqual(
      r.map((x) => x.title),
      ['오늘의 먹짱', '뷔페 단골', '야무진 한입', '소식좌'],
    );
  });

  test('동점이면 공동 순위', () => {
    const r = finish([5, 5, 2, 1]);
    assert.deepEqual(
      r.map((x) => x.rank),
      [1, 1, 3, 4],
    );
    assert.equal(r[0].title, r[1].title);
  });

  test('2~3명일 때는 칭호가 겹치지 않는다 (소식좌는 4위 이하에만)', () => {
    const two = finish([4, 2]);
    assert.deepEqual(
      two.map((x) => x.title),
      ['오늘의 먹짱', '뷔페 단골'],
    );
    const three = finish([4, 3, 2]);
    assert.deepEqual(
      three.map((x) => x.title),
      ['오늘의 먹짱', '뷔페 단골', '야무진 한입'],
    );
  });

  test('5명 이상: 중간 순위는 별도 칭호, 순위가 다르면 칭호가 겹치지 않는다', () => {
    const r = finish([9, 8, 7, 6, 5, 4]);
    assert.equal(r[3].title, '부지런한 부리');
    assert.equal(r[4].title, '쪼아쪼아 장인');
    assert.equal(r[5].title, '소식좌');
    const byRank = new Map(r.map((x) => [x.rank, x.title]));
    assert.equal(new Set(byRank.values()).size, byRank.size);
  });

  test('모두 동점이면 모두 1위이고 소식좌는 없다', () => {
    const r = finish([0, 0, 0, 0]);
    assert.ok(r.every((x) => x.rank === 1 && x.title === '오늘의 먹짱'));
  });

  test('결과에는 점수와 최종 캐릭터 크기가 담긴다', () => {
    const room = startPlaying(makeRoom(2));
    const p = room.players.get('p0');
    p.score = 12;
    p.radius = radiusFor(12);
    room.update(GAME_DURATION + 1);
    const mine = room.roomInfo().results.find((x) => x.id === 'p0');
    assert.equal(mine.score, 12);
    assert.equal(mine.radius, radiusFor(12));
  });
});

describe('연결 해제', () => {
  test('방장이 나가면 다음 사람이 방장이 된다', () => {
    const m = new RoomManager({ rng: seededRng(5) });
    const room = m.createRoom('a', { name: 'A', character: 'duck' });
    m.joinRoom('b', { code: room.code, name: 'B', character: 'duck' });
    m.joinRoom('c', { code: room.code, name: 'C', character: 'duck' });
    const left = m.leave('a');
    assert.equal(left.destroyed, false);
    assert.equal(room.hostId, 'b');
    assert.equal(room.consumeInfoDirty(), true);
    assert.equal(m.roomOf('a'), null);
  });

  test('모두 나가면 방이 정리된다', () => {
    const m = new RoomManager({ rng: seededRng(5) });
    const room = m.createRoom('a', { name: 'A', character: 'duck' });
    m.joinRoom('b', { code: room.code, name: 'B', character: 'duck' });
    m.leave('a');
    const left = m.leave('b');
    assert.equal(left.destroyed, true);
    assert.equal(m.rooms.size, 0);
    assert.equal(m.leave('b'), null);
  });

  test('게임 중 나가도 남은 사람들의 게임은 계속되고 나간 사람은 결과에서 빠진다', () => {
    const room = startPlaying(makeRoom(3));
    room.removePlayer('p2');
    assert.equal(room.phase, 'playing');
    room.update(0.1);
    assert.equal(room.snapshot().players.length, 2);
    room.update(GAME_DURATION + 1);
    assert.deepEqual(room.results.map((r) => r.id).sort(), ['p0', 'p1']);
  });

  test('게임 중 방장이 나가면 방장이 넘어가고 재시작도 새 방장만 가능', () => {
    const room = startPlaying(makeRoom(3));
    room.removePlayer('p0');
    assert.equal(room.hostId, 'p1');
    room.update(GAME_DURATION + 1);
    throwsCode(() => room.rematch('p2'), 'NOT_HOST');
    room.rematch('p1');
    assert.equal(room.phase, 'countdown');
  });

  test('나간 사람은 더 이상 이동/판정에 참여하지 않는다', () => {
    const room = startPlaying(makeRoom(2));
    room.setInput('p1', 1, 0);
    room.removePlayer('p1');
    room.update(1);
    assert.equal(room.players.has('p1'), false);
  });
});
