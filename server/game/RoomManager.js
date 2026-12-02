import { ROOM_CODE_CHARS, ROOM_CODE_LENGTH } from '../../shared/constants.js';
import { Room, RoomError } from './Room.js';
import { normalizeRoomCode } from './rules.js';

/** 방 생성/입장/퇴장과 소켓-방 매핑을 관리한다. (서버 메모리 기반) */
export class RoomManager {
  constructor({ rng = Math.random } = {}) {
    this.rng = rng;
    this.rooms = new Map(); // code -> Room
    this.socketRoom = new Map(); // socketId -> code
  }

  #generateCode() {
    for (let tries = 0; tries < 100; tries++) {
      let code = '';
      for (let i = 0; i < ROOM_CODE_LENGTH; i++) {
        code += ROOM_CODE_CHARS[Math.floor(this.rng() * ROOM_CODE_CHARS.length)];
      }
      if (!this.rooms.has(code)) return code;
    }
    throw new RoomError('INTERNAL', '방 코드를 만들지 못했어요. 잠시 후 다시 시도해 주세요.');
  }

  createRoom(socketId, { name, character, practice = false } = {}) {
    if (this.socketRoom.has(socketId)) throw new RoomError('ALREADY_IN_ROOM', '이미 방에 들어와 있어요.');
    const room = new Room(this.#generateCode(), { practice: practice === true, rng: this.rng });
    room.addPlayer(socketId, { name, character }); // 검증 실패 시 방은 등록되지 않는다
    this.rooms.set(room.code, room);
    this.socketRoom.set(socketId, room.code);
    return room;
  }

  joinRoom(socketId, { code, name, character } = {}) {
    if (this.socketRoom.has(socketId)) throw new RoomError('ALREADY_IN_ROOM', '이미 방에 들어와 있어요.');
    const normalized = normalizeRoomCode(code);
    const room = normalized && this.rooms.get(normalized);
    if (!room) throw new RoomError('ROOM_NOT_FOUND', '방을 찾을 수 없어요. 코드를 다시 확인해 주세요.');
    room.addPlayer(socketId, { name, character });
    this.socketRoom.set(socketId, room.code);
    return room;
  }

  /** @returns {{room: Room, destroyed: boolean} | null} */
  leave(socketId) {
    const code = this.socketRoom.get(socketId);
    if (!code) return null;
    this.socketRoom.delete(socketId);
    const room = this.rooms.get(code);
    if (!room) return null;
    room.removePlayer(socketId);
    const destroyed = room.players.size === 0;
    if (destroyed) this.rooms.delete(code); // 비어 있는 방 정리
    return { room, destroyed };
  }

  roomOf(socketId) {
    const code = this.socketRoom.get(socketId);
    return code ? (this.rooms.get(code) ?? null) : null;
  }

  /** update(dt)가 필요한 방들 */
  activeRooms() {
    return [...this.rooms.values()].filter((r) => r.phase === 'countdown' || r.phase === 'playing');
  }
}
