import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// 개발 환경: Vite(5173)가 /socket.io 요청을 게임 서버로 프록시한다.
// 프로덕션: Express가 dist를 서빙하므로 같은 Origin으로 연결된다.
const serverPort = process.env.SERVER_PORT || 3001;

export default defineConfig({
  root: 'client',
  plugins: [react()],
  build: { outDir: '../dist', emptyOutDir: true },
  server: {
    host: true, // 같은 네트워크의 휴대폰으로도 테스트할 수 있게 한다
    proxy: {
      '/socket.io': { target: `http://localhost:${serverPort}`, ws: true },
    },
  },
});
