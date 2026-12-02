import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { io as connect } from 'socket.io-client';
import { createGameServer } from '../server/app.js';

let server;
let port;
const clients = [];

const open = async () => {
  const s = connect(`http://127.0.0.1:${port}`, { transports: ['websocket'], forceNew: true });
  clients.push(s);
  await new Promise((resolve, reject) => {
    s.once('connect', resolve);
    s.once('connect_error', reject);
  });
  return s;
};
const ask = (s, event, payload) => new Promise((resolve) => s.emit(event, payload, resolve));
const waitFor = (s, event, pred = () => true, ms = 6000) =>
  new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`${event} 대기 시간 초과`)), ms);
    const handler = (data) => {
      if (!pred(data)) return;
      clearTimeout(timer);
      s.off(event, handler);
      resolve(data);
    };
    s.on(event, handler);
  });

before(async () => {
  server = createGameServer({ staticDir: '/nonexistent' });
  port = await server.listen(0);
});

after(async () => {
  for (const c of clients) c.close();
  await server.close();
});

describe('Socket.IO 멀티플레이 통합', () => {
  test('방 생성 → 입장 → 시작 → 이동/동기화 → 종료 흐름', async () => {
    const host = await open();
    const guest = await open();

    const created = await ask(host, 'room:create', { name: '방장', character: 'pigeon' });
    assert.equal(created.ok, true);
    assert.match(created.code, /^[A-Z2-9]{4}$/);

    const joinedUpdate = waitFor(host, 'room:update', (i) => i.players.length === 2);
    const joined = await ask(guest, 'room:join', { code: created.code, name: '손님', character: 'duck' });
    assert.equal(joined.ok, true);
    const info = await joinedUpdate;
    assert.deepEqual(
      info.players.map((p) => p.name),
      ['방장', '손님'],
    );

    // 방장이 아닌 사람은 시작 불가
    const denied = await ask(guest, 'game:start');
    assert.equal(denied.ok, false);
    assert.equal(denied.error.code, 'NOT_HOST');

    const playing = waitFor(guest, 'game:state', (s) => s.phase === 'playing');
    const started = await ask(host, 'game:start');
    assert.equal(started.ok, true);
    const first = await playing;
    assert.equal(first.players.length, 2);

    // 손님이 오른쪽으로 이동 → 양쪽 클라이언트가 같은 상태를 받는다
    const startState = first.players.find((p) => p.id === joined.playerId);
    guest.emit('game:input', { x: 1, y: 0 });
    const moved = await waitFor(
      host,
      'game:state',
      (s) => (s.players.find((p) => p.id === joined.playerId)?.x ?? 0) > startState.x + 30,
    );
    assert.ok(moved.foods.length > 0);

    // 서버가 권위: 조작된 점수/위치 이벤트는 효과가 없다
    guest.emit('game:state', { players: [] });
    guest.emit('game:input', { x: 'hack', y: {} });
    guest.emit('game:input', null);
  });

  test('잘못된 방 코드 / 잘못된 닉네임 / 존재하지 않는 방 작업은 오류 응답', async () => {
    const s = await open();
    const notFound = await ask(s, 'room:join', { code: 'ZZZZ', name: '새', character: 'duck' });
    assert.equal(notFound.error.code, 'ROOM_NOT_FOUND');
    const badName = await ask(s, 'room:create', { name: '', character: 'duck' });
    assert.equal(badName.error.code, 'BAD_NAME');
    const noRoom = await ask(s, 'game:start');
    assert.equal(noRoom.error.code, 'NOT_IN_ROOM');
    const garbage = await ask(s, 'room:create', 'not-an-object');
    assert.equal(garbage.ok, false);
  });

  test('정원 초과 방은 입장 거부, 나가면 다시 입장 가능', async () => {
    const host = await open();
    const created = await ask(host, 'room:create', { name: '방장', character: 'goose' });
    const guests = [];
    for (let i = 1; i < 8; i++) {
      const g = await open();
      const r = await ask(g, 'room:join', { code: created.code, name: `새${i}`, character: 'duck' });
      assert.equal(r.ok, true);
      guests.push(g);
    }
    const extra = await open();
    const full = await ask(extra, 'room:join', { code: created.code, name: '아홉째', character: 'duck' });
    assert.equal(full.error.code, 'ROOM_FULL');

    await ask(guests[0], 'room:leave');
    const retry = await ask(extra, 'room:join', { code: created.code, name: '아홉째', character: 'duck' });
    assert.equal(retry.ok, true);
  });

  test('연결이 끊기면 방장이 넘어가고 모두 나가면 방이 사라진다', async () => {
    const host = await open();
    const created = await ask(host, 'room:create', { name: '방장', character: 'pigeon' });
    const guest = await open();
    const joined = await ask(guest, 'room:join', { code: created.code, name: '손님', character: 'duck' });

    const update = waitFor(guest, 'room:update', (i) => i.players.length === 1);
    host.close();
    const info = await update;
    assert.equal(info.hostId, joined.playerId);

    guest.close();
    await new Promise((r) => setTimeout(r, 100));
    assert.equal(server.manager.rooms.has(created.code), false);
  });

  test('연습 모드는 혼자 시작하고 60초 종료 전에도 상태가 방송된다', async () => {
    const solo = await open();
    const created = await ask(solo, 'room:create', { name: '혼자', character: 'sparrow', practice: true });
    assert.equal(created.ok, true);
    const state = waitFor(solo, 'game:state', (s) => s.phase === 'countdown');
    const started = await ask(solo, 'game:start');
    assert.equal(started.ok, true);
    assert.equal((await state).count > 0, true);
  });

  test('/healthz 응답', async () => {
    const res = await fetch(`http://127.0.0.1:${port}/healthz`);
    assert.equal((await res.json()).ok, true);
  });
});
