// 착용 레이어를 Supabase Storage에 올리고 items 테이블의 layer_url, layer_order를 연결한다.
//
// 사용법 (프로젝트 폴더에서):
//   1) .env.local에 SUPABASE_SERVICE_ROLE_KEY=... 추가 (Supabase > Project Settings > API Keys의 service_role 또는 secret 키)
//   2) npm run upload:wearables
//
// - 원본: assets/wearable_v1 (manifest.json, character/base.png, wearable/*.png)
// - 대상: Storage 공개 버킷 "wearables" → character/base.png, items/<ID>.png
// - 여러 번 실행해도 안전하다 (덮어쓰기).
// - Node 18 이상에서 동작하도록 supabase-js 없이 REST API(fetch)만 사용한다.
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const ASSETS = join(ROOT, 'assets', 'wearable_v1');
const BUCKET = 'wearables'; // shared/avatar.ts의 WEARABLE_BUCKET과 같은 값

// 품질 문제로 합성에 쓰지 않는 레이어 (→ 화면에서는 썸네일 격자로 대체)
// 예: { B03: '레이어가 비어 있음' } — B03은 화면 녹화로 다시 만들어 지금은 제외 대상 없음
const EXCLUDE = {};
const MIN_PIXELS = 1000; // 이보다 작으면 경고 (A02 꼬리처럼 원래 작은 레이어는 예외)
const SMALL_OK = new Set(['A02']);

function loadEnv() {
  const env = { ...process.env };
  for (const f of ['.env', '.env.local']) {
    const p = join(ROOT, f);
    if (!existsSync(p)) continue;
    for (const line of readFileSync(p, 'utf8').split('\n')) {
      const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
      if (m) env[m[1]] = m[2].replace(/^["']|["']$/g, '');
    }
  }
  return env;
}

const env = loadEnv();
const URL_ = (env.SUPABASE_URL || env.VITE_SUPABASE_URL || '').replace(/\/$/, '');
const KEY = env.SUPABASE_SERVICE_ROLE_KEY || '';
if (!URL_ || URL_.includes('YOUR-PROJECT')) fail('.env.local의 VITE_SUPABASE_URL을 확인해 주세요.');
if (!KEY) fail('.env.local에 SUPABASE_SERVICE_ROLE_KEY를 넣어 주세요. (Supabase > Project Settings > API Keys)');
if (!existsSync(join(ASSETS, 'manifest.json'))) fail(`착용 이미지 폴더가 없습니다: ${ASSETS}`);

// 레거시 service_role 키(JWT)는 Authorization에도, 새 secret 키(sb_secret_)는 apikey 헤더에만 넣는다.
const authHeaders = KEY.startsWith('eyJ') ? { apikey: KEY, Authorization: `Bearer ${KEY}` } : { apikey: KEY };

function fail(msg) {
  console.error(`✖ ${msg}`);
  process.exit(1);
}

async function api(method, path, { body, headers = {} } = {}) {
  const res = await fetch(`${URL_}${path}`, { method, headers: { ...authHeaders, ...headers }, body });
  const text = await res.text();
  return { ok: res.ok, status: res.status, text };
}

async function ensureBucket() {
  const r = await api('POST', '/storage/v1/bucket', {
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ id: BUCKET, name: BUCKET, public: true }),
  });
  if (r.ok) return console.log(`✔ 공개 버킷 "${BUCKET}" 생성`);
  if (/already exists|Duplicate/i.test(r.text) || r.status === 409) {
    const u = await api('PUT', `/storage/v1/bucket/${BUCKET}`, {
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: BUCKET, name: BUCKET, public: true }),
    });
    if (!u.ok) fail(`버킷을 공개로 설정하지 못했습니다 (${u.status}): ${u.text}`);
    return console.log(`✔ 버킷 "${BUCKET}" 이미 있음 → 공개 설정 확인`);
  }
  fail(`버킷을 만들지 못했습니다 (${r.status}): ${r.text}`);
}

async function upload(localRel, remotePath) {
  const data = readFileSync(join(ASSETS, localRel));
  const r = await api('POST', `/storage/v1/object/${BUCKET}/${remotePath}`, {
    headers: { 'Content-Type': 'image/png', 'x-upsert': 'true', 'Cache-Control': '3600' },
    body: data,
  });
  if (!r.ok) fail(`${localRel} 업로드 실패 (${r.status}): ${r.text}`);
  return `${URL_}/storage/v1/object/public/${BUCKET}/${remotePath}`;
}

async function linkItem(id, layer_url, layer_order) {
  const body = layer_order == null ? { layer_url } : { layer_url, layer_order };
  const r = await api('PATCH', `/rest/v1/items?id=eq.${encodeURIComponent(id)}`, {
    headers: { 'Content-Type': 'application/json', Prefer: 'return=representation' },
    body: JSON.stringify(body),
  });
  if (!r.ok) fail(`items(${id}) 갱신 실패 (${r.status}): ${r.text}`);
  if (r.text === '[]') console.warn(`  ! items 테이블에 ${id}가 없습니다 (schema.sql을 먼저 실행했는지 확인)`);
}

const manifest = JSON.parse(readFileSync(join(ASSETS, 'manifest.json'), 'utf8'));
console.log(`Supabase: ${URL_}`);
await ensureBucket();

const baseUrl = await upload(manifest.base, 'character/base.png');
console.log(`✔ 기본 아바타 업로드 → ${baseUrl}`);

let linked = 0;
const skipped = [];
for (const it of manifest.items) {
  if (!it.layer_url) {
    await linkItem(it.id, null, null);
    skipped.push(`${it.id} (착용 이미지 없음)`);
    continue;
  }
  if (EXCLUDE[it.id]) {
    await linkItem(it.id, null, it.layer_order);
    skipped.push(`${it.id} (${EXCLUDE[it.id]})`);
    continue;
  }
  if ((it.nontransparent_pixels ?? Infinity) < MIN_PIXELS && !SMALL_OK.has(it.id)) {
    console.warn(`  ! ${it.id} 레이어가 매우 작습니다 (${it.nontransparent_pixels}px). 결과를 확인해 주세요.`);
  }
  const url = await upload(it.layer_url, `items/${it.id}.png`);
  await linkItem(it.id, url, it.layer_order);
  linked++;
  process.stdout.write(`\r✔ 착용 레이어 업로드·연결 ${linked}개`);
}
// 조합 전용 레이어 (예: A01__D01.png — shared/avatar.ts의 LAYER_VARIANTS). 원래 레이어 옆(items/)에 올리기만 한다.
const variants = readdirSync(join(ASSETS, 'wearable')).filter((f) => /^[A-Z]\d{2}__[A-Z]\d{2}\.png$/.test(f));
for (const f of variants) await upload(`wearable/${f}`, `items/${f}`);
console.log(`\n✔ 완료: ${linked}개 연결${variants.length ? `, 조합 전용 레이어 ${variants.length}개 (${variants.join(', ')})` : ''}`);
if (skipped.length) console.log(`  썸네일 격자로 대체되는 아이템: ${skipped.join(', ')}`);
