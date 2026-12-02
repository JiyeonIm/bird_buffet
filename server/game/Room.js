import {
  MAP_SIZE,
  GAME_DURATION,
  COUNTDOWN_SECONDS,
  MAX_PLAYERS,
  MIN_PLAYERS,
  BASE_RADIUS,
  FOOD_RADIUS,
  FOOD_INITIAL,
  FOOD_TARGET,
  FOOD_SPAWN_INTERVAL,
  FOOD_KINDS,
  BONUS_WINDOWS,
  BONUS_WARNING,
  BONUS_FOOD_COUNT,
  BONUS_RADIUS,
  CHARACTERS,
} from '../../shared/constants.js';
import { radiusFor, speedFor, sanitizeName, clampInput, rankPlayers } from './rules.js';

const CHARACTER_IDS = new Set(CHARACTERS.map((c) => c.id));
const FOOD_MARGIN = 28;
const FOOD_HARD_CAP = 100;

export class RoomError extends Error {
  constructor(code, message) {
    super(message);
    this.name = 'RoomError';
    this.code = code;
  }
}

const round1 = (n) => Math.round(n * 10) / 10;

/**
 * 한 게임 방. 게임 상태의 단일 진실 공급원이며 타이머/네트워크에 의존하지 않는다.
 * 외부(드라이버)가 update(dt)를 주기적으로 호출해 시간을 진행시킨다.
 */
export class Room {
  constructor(code, { practice = false, rng = Math.random, maxPlayers } = {}) {
    this.code = code;
    this.practice = practice;
    this.rng = rng;
    this.maxPlayers = practice ? 1 : (maxPlayers ?? MAX_PLAYERS);

    this.players = new Map();
    this.hostId = null;
    this.phase = 'lobby'; // lobby | countdown | playing | result
    this.results = null;

    this.foods = new Map();
    this.foodCounter = 0;
    this.joinCounter = 0;

    this.countdownLeft = 0;
    this.timeLeft = GAME_DURATION;
    this.elapsed = 0;
    this.spawnTimer = 0;

    this.bonus = null;
    this.bonusSchedule = [];
    this.bonusIndex = 0;

    this.infoDirty = false;
  }

  // ---------------------------------------------------------------- 참가자

  addPlayer(id, { name, character }) {
    if (this.players.has(id)) throw new RoomError('ALREADY_IN_ROOM', '이미 이 방에 들어와 있어요.');
    if (this.phase !== 'lobby') {
      throw new RoomError('IN_PROGRESS', '이미 게임이 시작된 방이에요. 다음 판을 기다려 주세요.');
    }
    if (this.players.size >= this.maxPlayers) {
      throw new RoomError(
        'ROOM_FULL',
        this.practice ? '연습 방에는 혼자만 들어갈 수 있어요.' : `방이 가득 찼어요. (최대 ${this.maxPlayers}명)`,
      );
    }
    const cleanName = sanitizeName(name);
    if (!cleanName) throw new RoomError('BAD_NAME', '닉네임은 1~8자로 입력해 주세요.');
    if (!CHARACTER_IDS.has(character)) throw new RoomError('BAD_CHARACTER', '캐릭터를 선택해 주세요.');

    const player = {
      id,
      name: cleanName,
      character,
      order: this.joinCounter++,
      x: MAP_SIZE / 2,
      y: MAP_SIZE / 2,
      radius: BASE_RADIUS,
      score: 0,
      face: 1,
      input: { x: 0, y: 0 },
    };
    this.players.set(id, player);
    if (!this.hostId) this.hostId = id;
    this.infoDirty = true;
    return player;
  }

  /** 플레이어를 내보낸다. 방장이 나가면 다음 사람에게 넘긴다. */
  removePlayer(id) {
    if (!this.players.delete(id)) return false;
    if (this.hostId === id) {
      const next = [...this.players.values()].sort((a, b) => a.order - b.order)[0];
      this.hostId = next ? next.id : null;
    }
    this.infoDirty = true;
    return true;
  }

  setCharacter(id, character) {
    const player = this.players.get(id);
    if (!player) throw new RoomError('NOT_IN_ROOM', '방에 들어와 있지 않아요.');
    if (this.phase !== 'lobby') throw new RoomError('BAD_PHASE', '대기실에서만 바꿀 수 있어요.');
    if (!CHARACTER_IDS.has(character)) throw new RoomError('BAD_CHARACTER', '캐릭터를 선택해 주세요.');
    player.character = character;
    this.infoDirty = true;
  }

  setInput(id, x, y) {
    const player = this.players.get(id);
    if (!player) return;
    const v = clampInput(x, y);
    if (v) player.input = v;
  }

  // ---------------------------------------------------------------- 진행 제어

  start(requesterId) {
    if (requesterId !== this.hostId) throw new RoomError('NOT_HOST', '방장만 시작할 수 있어요.');
    if (this.phase !== 'lobby') throw new RoomError('BAD_PHASE', '이미 게임이 진행 중이에요.');
    this.#assertEnoughPlayers();
    this.#beginMatch();
  }

  rematch(requesterId) {
    if (requesterId !== this.hostId) throw new RoomError('NOT_HOST', '방장만 다시 시작할 수 있어요.');
    if (this.phase !== 'result') throw new RoomError('BAD_PHASE', '게임이 끝난 뒤에 다시 시작할 수 있어요.');
    this.#assertEnoughPlayers();
    this.#beginMatch();
  }

  #assertEnoughPlayers() {
    const min = this.practice ? 1 : MIN_PLAYERS;
    if (this.players.size < min) {
      throw new RoomError('NOT_ENOUGH_PLAYERS', `최소 ${min}명이 있어야 시작할 수 있어요.`);
    }
  }

  #beginMatch() {
    this.foods.clear();
    this.results = null;
    this.bonus = null;
    this.bonusIndex = 0;
    this.elapsed = 0;
    this.spawnTimer = 0;
    this.timeLeft = GAME_DURATION;
    this.countdownLeft = COUNTDOWN_SECONDS;

    const list = [...this.players.values()].sort((a, b) => a.order - b.order);
    const slots = this.#shuffle(list.map((_, i) => i));
    const angleOffset = this.rng() * Math.PI * 2;
    list.forEach((p, i) => {
      if (list.length === 1) {
        p.x = MAP_SIZE / 2;
        p.y = MAP_SIZE / 2;
      } else {
        const angle = angleOffset + (slots[i] / list.length) * Math.PI * 2;
        p.x = MAP_SIZE / 2 + Math.cos(angle) * MAP_SIZE * 0.3;
        p.y = MAP_SIZE / 2 + Math.sin(angle) * MAP_SIZE * 0.3;
      }
      p.score = 0;
      p.radius = BASE_RADIUS;
      p.face = 1;
      p.input = { x: 0, y: 0 };
    });

    this.bonusSchedule = BONUS_WINDOWS.map(([a, b]) => a + this.rng() * (b - a)).sort((a, b) => a - b);
    for (let i = 0; i < FOOD_INITIAL; i++) this.#addFood(...this.#randomFoodPos());

    this.phase = 'countdown';
    this.infoDirty = true;
  }

  #finish() {
    this.phase = 'result';
    this.bonus = null;
    for (const p of this.players.values()) p.input = { x: 0, y: 0 };
    this.results = rankPlayers([...this.players.values()]);
    this.infoDirty = true;
  }

  // ---------------------------------------------------------------- 시간 진행

  /** @param {number} dt 경과 시간(초) */
  update(dt) {
    if (!(dt > 0)) return;
    if (this.phase === 'countdown') {
      this.countdownLeft -= dt;
      if (this.countdownLeft <= 0) {
        this.phase = 'playing';
        this.countdownLeft = 0;
        this.infoDirty = true;
      }
      return;
    }
    if (this.phase !== 'playing') return;

    this.#movePlayers(dt);
    this.#spawnFood(dt);
    this.#updateBonus(dt);
    this.#resolveEating();

    this.elapsed += dt;
    this.timeLeft = Math.max(0, this.timeLeft - dt);
    if (this.timeLeft <= 0) this.#finish();
  }

  #movePlayers(dt) {
    for (const p of this.players.values()) {
      const { x, y } = p.input;
      if (x === 0 && y === 0) continue;
      const speed = speedFor(p.score);
      p.x += x * speed * dt;
      p.y += y * speed * dt;
      if (Math.abs(x) > 0.1) p.face = x > 0 ? 1 : -1;
      this.#clampToMap(p);
    }
  }

  #clampToMap(p) {
    const min = p.radius;
    const max = MAP_SIZE - p.radius;
    p.x = Math.min(max, Math.max(min, p.x));
    p.y = Math.min(max, Math.max(min, p.y));
  }

  /**
   * 먹이 획득 판정. 먹이마다 닿은 플레이어 중 가장 가까운 한 명만 얻고
   * 즉시 맵에서 제거하므로 같은 먹이를 두 번 얻을 수 없다.
   */
  #resolveEating() {
    if (this.foods.size === 0) return;
    const players = [...this.players.values()];
    for (const food of [...this.foods.values()]) {
      let best = null;
      let bestD2 = Infinity;
      for (const p of players) {
        const reach = p.radius + FOOD_RADIUS;
        const dx = p.x - food.x;
        const dy = p.y - food.y;
        const d2 = dx * dx + dy * dy;
        if (d2 > reach * reach) continue;
        if (d2 < bestD2 || (d2 === bestD2 && p.order < best.order)) {
          best = p;
          bestD2 = d2;
        }
      }
      if (!best) continue;
      this.foods.delete(food.id);
      best.score += 1;
      best.radius = radiusFor(best.score);
      this.#clampToMap(best);
    }
  }

  // ---------------------------------------------------------------- 먹이 / 보너스

  #spawnFood(dt) {
    this.spawnTimer += dt;
    while (this.spawnTimer >= FOOD_SPAWN_INTERVAL) {
      this.spawnTimer -= FOOD_SPAWN_INTERVAL;
      if (this.foods.size < FOOD_TARGET) this.#addFood(...this.#randomFoodPos());
    }
  }

  #addFood(x, y, bonus = false) {
    if (this.foods.size >= FOOD_HARD_CAP) return;
    const id = ++this.foodCounter;
    const kind = Math.floor(this.rng() * FOOD_KINDS.length);
    this.foods.set(id, { id, x, y, kind, bonus });
  }

  #randomFoodPos() {
    let x = 0;
    let y = 0;
    for (let tries = 0; tries < 12; tries++) {
      x = FOOD_MARGIN + this.rng() * (MAP_SIZE - FOOD_MARGIN * 2);
      y = FOOD_MARGIN + this.rng() * (MAP_SIZE - FOOD_MARGIN * 2);
      let blocked = false;
      for (const p of this.players.values()) {
        const reach = p.radius + FOOD_RADIUS + 12;
        if ((p.x - x) ** 2 + (p.y - y) ** 2 < reach * reach) {
          blocked = true;
          break;
        }
      }
      if (!blocked) break;
    }
    return [x, y];
  }

  #updateBonus(dt) {
    if (!this.bonus) {
      const dropAt = this.bonusSchedule[this.bonusIndex];
      if (dropAt !== undefined && this.elapsed >= dropAt - BONUS_WARNING) {
        const { x, y } = this.#pickBonusSpot();
        this.bonus = { x, y, left: BONUS_WARNING };
      }
      return;
    }
    this.bonus.left -= dt;
    if (this.bonus.left <= 0) {
      this.#dropBonus(this.bonus);
      this.bonus = null;
      this.bonusIndex++;
    }
  }

  /**
   * 보너스 위치: 후보 여러 곳 중 모든 플레이어와의 거리 차이(최대-최소)가
   * 가장 작은 곳을 골라 특정 플레이어에게 일방적으로 유리하지 않게 한다.
   */
  #pickBonusSpot() {
    const margin = BONUS_RADIUS + 20;
    const players = [...this.players.values()];
    const candidates = [];
    for (let i = 0; i < 10; i++) {
      candidates.push({
        x: margin + this.rng() * (MAP_SIZE - margin * 2),
        y: margin + this.rng() * (MAP_SIZE - margin * 2),
      });
    }
    if (players.length < 2) return candidates[0];
    let best = candidates[0];
    let bestSpread = Infinity;
    for (const c of candidates) {
      const dists = players.map((p) => Math.hypot(p.x - c.x, p.y - c.y));
      const spread = Math.max(...dists) - Math.min(...dists);
      if (spread < bestSpread) {
        bestSpread = spread;
        best = c;
      }
    }
    return best;
  }

  #dropBonus({ x, y }) {
    for (let i = 0; i < BONUS_FOOD_COUNT; i++) {
      const angle = this.rng() * Math.PI * 2;
      const dist = Math.sqrt(this.rng()) * BONUS_RADIUS;
      const fx = Math.min(MAP_SIZE - FOOD_MARGIN, Math.max(FOOD_MARGIN, x + Math.cos(angle) * dist));
      const fy = Math.min(MAP_SIZE - FOOD_MARGIN, Math.max(FOOD_MARGIN, y + Math.sin(angle) * dist));
      this.#addFood(fx, fy, true);
    }
  }

  #shuffle(arr) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(this.rng() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }

  // ---------------------------------------------------------------- 직렬화

  consumeInfoDirty() {
    const dirty = this.infoDirty;
    this.infoDirty = false;
    return dirty;
  }

  /** 대기실/결과 등 가끔 바뀌는 정보 */
  roomInfo() {
    const players = [...this.players.values()]
      .sort((a, b) => a.order - b.order)
      .map((p) => ({ id: p.id, name: p.name, character: p.character }));
    return {
      code: this.code,
      phase: this.phase,
      practice: this.practice,
      hostId: this.hostId,
      maxPlayers: this.maxPlayers,
      minPlayers: this.practice ? 1 : MIN_PLAYERS,
      players,
      results: this.phase === 'result' ? this.results : null,
    };
  }

  /** 실시간 상태 (초당 약 20회 전송) */
  snapshot() {
    return {
      phase: this.phase,
      count: this.phase === 'countdown' ? Math.ceil(this.countdownLeft) : 0,
      timeLeft: round1(this.timeLeft),
      players: [...this.players.values()].map((p) => ({
        id: p.id,
        x: round1(p.x),
        y: round1(p.y),
        r: round1(p.radius),
        s: p.score,
        f: p.face,
      })),
      foods: [...this.foods.values()].map((f) => [f.id, Math.round(f.x), Math.round(f.y), f.kind, f.bonus ? 1 : 0]),
      bonus: this.bonus ? { x: Math.round(this.bonus.x), y: Math.round(this.bonus.y), left: round1(this.bonus.left) } : null,
    };
  }
}
