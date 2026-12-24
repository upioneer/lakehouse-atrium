import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import cors from '@fastify/cors';
import fastifyStatic from '@fastify/static';
import websocket from '@fastify/websocket';
import Fastify from 'fastify';
import { loadConfig } from './config.js';
import { registerApiRoutes } from './routes/api.js';
import { AtriumStore } from './store/atrium-store.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

async function main(): Promise<void> {
  const config = loadConfig();
  const store = new AtriumStore(config);
  await store.init();

  const app = Fastify({
    logger: { level: 'info' },
    bodyLimit: 3 * 1024 * 1024
  });

  await app.register(cors, { origin: true });
  await app.register(websocket);
  await registerApiRoutes(app, store);

  // Serve built kiosk SPA when apps/web/dist exists
  const webDist = path.resolve(__dirname, '../../web/dist');
  if (fs.existsSync(webDist)) {
    await app.register(fastifyStatic, {
      root: webDist,
      prefix: '/'
    });

    app.setNotFoundHandler((request, reply) => {
      if (
        request.url.startsWith('/api/') ||
        request.url.startsWith('/ws/') ||
        request.url === '/healthz'
      ) {
        return reply.code(404).send({ error: 'NOT_FOUND' });
      }
      return reply.sendFile('index.html');
    });
  }

  const shutdown = async () => {
    store.stop();
    await app.close();
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);

  await app.listen({ port: config.port, host: config.host });
  app.log.info(
    `THEE Lakehouse Atrium server running at http://${config.host}:${config.port} (mode=${config.displayMode})`
  );
}

main().catch((err) => {
  console.error('Fatal server startup error:', err);
  process.exit(1);
});
