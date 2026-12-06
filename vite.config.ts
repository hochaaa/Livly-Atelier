import react from '@vitejs/plugin-react';
import type { IncomingMessage } from 'node:http';
import { defineConfig, loadEnv, type Plugin } from 'vite';

/**
 * 로컬 개발용: `npm run dev`에서도 /api/recommend가 동작하도록
 * Vercel 함수와 같은 핸들러를 Vite 개발 서버에 연결한다. (배포 시에는 Vercel이 api/recommend.ts를 실행)
 */
function localApi(env: Record<string, string>): Plugin {
  return {
    name: 'livly-local-api',
    configureServer(server) {
      server.middlewares.use('/api/recommend', async (req, res) => {
        try {
          const body = await readBody(req);
          const mod = await server.ssrLoadModule('/api/_lib/handler.ts');
          const out = await mod.handleRecommend({
            method: req.method ?? 'GET',
            body,
            authorization: req.headers.authorization ?? null,
            env: { ...process.env, ...env },
          });
          res.statusCode = out.status;
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          res.end(JSON.stringify(out.body));
        } catch (e) {
          res.statusCode = 500;
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          res.end(JSON.stringify({ status: 'error', code: 'server', message: (e as Error).message }));
        }
      });
    },
  };
}

function readBody(req: IncomingMessage): Promise<unknown> {
  return new Promise((resolve) => {
    let data = '';
    req.on('data', (c) => (data += c));
    req.on('end', () => {
      try {
        resolve(data ? JSON.parse(data) : null);
      } catch {
        resolve(null);
      }
    });
  });
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  return {
    plugins: [react(), localApi(env)],
  };
});
