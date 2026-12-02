import { createGameServer } from './app.js';

const port = Number(process.env.PORT) || 3001;
const server = createGameServer();

const actualPort = await server.listen(port);
console.log(`Bird Buffet 서버가 ${actualPort} 포트에서 실행 중이에요.`);

const shutdown = async () => {
  await server.close();
  process.exit(0);
};
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
