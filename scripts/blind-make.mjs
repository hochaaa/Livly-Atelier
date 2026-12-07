// 블라인드 평가 세트 실행기: `npm run blind:make` (옵션: -- --seed 7)
// eval-recommend.mjs와 같은 방식으로 TypeScript 파일을 그대로 실행한다.
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import { createServer, loadEnv } from 'vite';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const i = args.indexOf('--seed');
const seed = Number(i >= 0 ? args[i + 1] : 20261208) || 20261208;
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
  const mod = await server.ssrLoadModule('/scripts/blind-make.ts');
  await mod.main({ env, root, seed });
} catch (e) {
  console.error(`\n세트 만들기 실패: ${e instanceof Error ? e.message : e}`);
  process.exitCode = 1;
} finally {
  await server.close();
}
