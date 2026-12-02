import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { Server } from 'socket.io';
import { RoomManager } from './game/RoomManager.js';
import { RoomError } from './game/Room.js';

const here = path.dirname(fileURLToPath(import.meta.url));
export const DEFAULT_STATIC_DIR = path.resolve(here, '../dist');

const TICK_MS = 16; // 서버 시뮬레이션 주기(약 60Hz)
const BROADCAST_EVERY = 3; // 3틱마다 상태 전송(약 20Hz)

const asObject = (v) => (v && typeof v === 'object' ? v : {});

/**
 * Express + Socket.IO 게임 서버를 만든다. (테스트에서도 재사용)
 * 프로덕션에서는 Vite 빌드 결과(dist)를 같은 Origin에서 함께 서빙한다.
 */
export function createGameServer({ staticDir = DEFAULT_STATIC_DIR, rng = Math.random } = {}) {
  const app = express();
  app.disable('x-powered-by');
  app.get('/healthz', (_req, res) => res.json({ ok: true }));

  const indexFile = path.join(staticDir, 'index.html');
  if (fs.existsSync(indexFile)) {
    app.use(express.static(staticDir, { maxAge: '1h' }));
    app.use((req, res, next) => (req.method === 'GET' ? res.sendFile(indexFile) : next()));
  }

  const httpServer = http.createServer(app);
  const io = new Server(httpServer, { serveClient: false, maxHttpBufferSize: 1e5 });
  const manager = new RoomManager({ rng });

  const flush = (room) => {
    if (room.consumeInfoDirty()) io.to(room.code).emit('room:update', room.roomInfo());
  };

  const leaveCurrent = (socket) => {
    const left = manager.leave(socket.id);
    if (!left) return;
    socket.leave(left.room.code);
    if (!left.destroyed) flush(left.room);
  };

  io.on('connection', (socket) => {
    const respond = (ack, fn) => {
      let payload;
      try {
        payload = { ok: true, ...fn() };
      } catch (err) {
        if (err instanceof RoomError) {
          payload = { ok: false, error: { code: err.code, message: err.message } };
        } else {
          console.error(err);
          payload = { ok: false, error: { code: 'INTERNAL', message: '문제가 생겼어요. 잠시 후 다시 시도해 주세요.' } };
        }
      }
      if (typeof ack === 'function') ack(payload);
    };

    const requireRoom = () => {
      const room = manager.roomOf(socket.id);
      if (!room) throw new RoomError('NOT_IN_ROOM', '방에 들어와 있지 않아요.');
      return room;
    };

    socket.on('room:create', (payload, ack) =>
      respond(ack, () => {
        const { name, character, practice } = asObject(payload);
        leaveCurrent(socket);
        const room = manager.createRoom(socket.id, { name, character, practice });
        socket.join(room.code);
        flush(room);
        return { code: room.code, playerId: socket.id };
      }),
    );

    socket.on('room:join', (payload, ack) =>
      respond(ack, () => {
        const { code, name, character } = asObject(payload);
        leaveCurrent(socket);
        const room = manager.joinRoom(socket.id, { code, name, character });
        socket.join(room.code);
        flush(room);
        return { code: room.code, playerId: socket.id };
      }),
    );

    socket.on('room:leave', (_payload, ack) =>
      respond(ack, () => {
        leaveCurrent(socket);
        return {};
      }),
    );

    socket.on('player:character', (payload, ack) =>
      respond(ack, () => {
        const room = requireRoom();
        room.setCharacter(socket.id, asObject(payload).character);
        flush(room);
        return {};
      }),
    );

    socket.on('game:start', (_payload, ack) =>
      respond(ack, () => {
        const room = requireRoom();
        room.start(socket.id);
        flush(room);
        return {};
      }),
    );

    socket.on('game:rematch', (_payload, ack) =>
      respond(ack, () => {
        const room = requireRoom();
        room.rematch(socket.id);
        flush(room);
        return {};
      }),
    );

    socket.on('game:input', (payload) => {
      const { x, y } = asObject(payload);
      manager.roomOf(socket.id)?.setInput(socket.id, x, y);
    });

    socket.on('disconnect', () => leaveCurrent(socket));
  });

  // 게임 루프: 서버가 시간을 진행시키고 상태를 방송한다.
  let last = performance.now();
  let tick = 0;
  const timer = setInterval(() => {
    const now = performance.now();
    const dt = Math.min((now - last) / 1000, 0.1);
    last = now;
    tick++;
    for (const room of manager.activeRooms()) {
      room.update(dt);
      const changed = room.infoDirty;
      flush(room);
      if (changed || tick % BROADCAST_EVERY === 0) {
        io.to(room.code).volatile.emit('game:state', room.snapshot());
      }
    }
  }, TICK_MS);

  return {
    app,
    httpServer,
    io,
    manager,
    listen(port = 0) {
      return new Promise((resolve) => {
        httpServer.listen(port, () => resolve(httpServer.address().port));
      });
    },
    close() {
      clearInterval(timer);
      return new Promise((resolve) => {
        io.close(() => resolve());
      });
    },
  };
}
