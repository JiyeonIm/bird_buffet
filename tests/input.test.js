import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { keysToVector, joystickVector, sameVector, InputController } from '../client/src/game/input.js';
import { clampInput, sanitizeName } from '../server/game/rules.js';

describe('모바일 터치(가상 조이스틱) 입력', () => {
  test('중앙 데드존에서는 움직이지 않는다', () => {
    assert.deepEqual(joystickVector(2, 2, 50), { x: 0, y: 0 });
    assert.deepEqual(joystickVector(0, 0, 50), { x: 0, y: 0 });
  });

  test('드래그 방향과 세기가 벡터로 변환된다', () => {
    const v = joystickVector(25, 0, 50);
    assert.ok(Math.abs(v.x - 0.5) < 1e-9 && v.y === 0);
    const up = joystickVector(0, -50, 50);
    assert.ok(Math.abs(up.y + 1) < 1e-9);
  });

  test('반경 밖으로 끌어도 크기는 1을 넘지 않는다', () => {
    const v = joystickVector(300, 400, 50);
    assert.ok(Math.abs(Math.hypot(v.x, v.y) - 1) < 1e-9);
    assert.ok(Math.abs(v.x - 0.6) < 1e-9 && Math.abs(v.y - 0.8) < 1e-9);
  });

  test('잘못된 반경이면 0', () => {
    assert.deepEqual(joystickVector(10, 10, 0), { x: 0, y: 0 });
  });

  test('서버도 조작된 큰 입력을 1로 제한한다', () => {
    const v = clampInput(300, 400);
    assert.ok(Math.abs(Math.hypot(v.x, v.y) - 1) < 1e-9);
  });
});

describe('키보드 입력', () => {
  test('방향키/WASD → 벡터, 대각선은 정규화', () => {
    assert.deepEqual(keysToVector(new Set(['left'])), { x: -1, y: 0 });
    const d = keysToVector(new Set(['up', 'right']));
    assert.ok(Math.abs(Math.hypot(d.x, d.y) - 1) < 1e-9);
    assert.deepEqual(keysToVector(new Set(['left', 'right'])), { x: 0, y: 0 });
    assert.deepEqual(keysToVector(new Set()), { x: 0, y: 0 });
  });

  test('sameVector', () => {
    assert.ok(sameVector({ x: 0.5, y: 0 }, { x: 0.51, y: 0 }));
    assert.ok(!sameVector({ x: 0.5, y: 0 }, { x: 0.7, y: 0 }));
  });

  test('InputController: 변화가 있을 때만 전송, 조이스틱/키보드 합성, reset 시 정지', () => {
    globalThis.document ??= { hidden: false, addEventListener() {}, removeEventListener() {} };
    const sent = [];
    const c = new InputController((v) => sent.push(v));
    c.setStick({ x: 0.5, y: 0 });
    assert.deepEqual(sent.at(-1), { x: 0.5, y: 0 });
    c.flush(true);
    assert.equal(sent.length, 1, '같은 값은 다시 보내지 않는다');
    c.keys.add('down');
    c.flush(true);
    assert.deepEqual(sent.at(-1), { x: 0, y: 1 }, '키보드가 우선');
    c.reset();
    assert.deepEqual(sent.at(-1), { x: 0, y: 0 });
  });
});

describe('닉네임 검증', () => {
  test('길이/문자 제한', () => {
    assert.equal(sanitizeName('  새   친구 '), '새 친구');
    assert.equal(sanitizeName('12345678'), '12345678');
    assert.equal(sanitizeName('123456789'), null);
    assert.equal(sanitizeName(''), null);
    assert.equal(sanitizeName('\u0000\u0007'), null);
    assert.equal(sanitizeName(null), null);
    assert.equal(sanitizeName({}), null);
  });
});
