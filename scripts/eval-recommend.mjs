// 추천 품질 점검 실행기: `npm run eval` (옵션: -- --repeat 2 --only pink-full,chip-cute --mock)
// TypeScript 파일을 그대로 실행하려고 Vite의 SSR 모듈 로더를 쓴다 (별도 설치 필요 없음).
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import { createServer, loadEnv } from 'vite';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const arg = (name) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : undefined;
};

const repeat = Math.max(1, Number(arg('repeat') ?? 2) || 2);
const only = (arg('only') ?? '').split(',').map((s) => s.trim()).filter(Boolean);
const mock = args.includes('--mock');
const env = { ...process.env, ...loadEnv('development', root, '') };

const server = await createServer({
  root,
  configFile: false,
  logLevel: 'error',
  server: { middlewareMode: true, hmr: false, ws: false },
  appType: 'custom',
  optimizeDeps: { noDiscovery: true, include: [] },
});
try {
  const mod = await server.ssrLoadModule('/scripts/eval-recommend.ts');
  await mod.main({ env, root, repeat, only, mock });
} catch (e) {
  console.error(`\n점검 실패: ${e instanceof Error ? e.message : e}`);
  process.exitCode = 1;
} finally {
  await server.close();
}
