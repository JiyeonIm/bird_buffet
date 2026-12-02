import { io } from 'socket.io-client';

// 서버 주소를 지정하지 않으면 현재 페이지와 같은 Origin으로 연결한다.
// (개발 중에는 Vite 프록시가, 배포 시에는 같은 Express 서버가 받는다.)
export const socket = io({ transports: ['websocket', 'polling'] });

/** 확인 응답(ack)을 Promise로 감싼다. 실패하면 사용자에게 보여줄 메시지로 reject */
export function request(event, payload) {
  return new Promise((resolve, reject) => {
    if (!socket.connected) {
      reject(new Error('서버에 연결하는 중이에요. 잠시 후 다시 시도해 주세요.'));
      return;
    }
    socket.timeout(5000).emit(event, payload, (err, res) => {
      if (err) return reject(new Error('서버 응답이 없어요. 다시 시도해 주세요.'));
      if (!res?.ok) return reject(new Error(res?.error?.message ?? '알 수 없는 오류가 생겼어요.'));
      resolve(res);
    });
  });
}
