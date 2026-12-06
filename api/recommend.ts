// Vercel 서버리스 함수: POST /api/recommend (GET은 예열용)
// OpenAI API 키는 Vercel 환경 변수 OPENAI_API_KEY에만 둔다.
import type { IncomingMessage, ServerResponse } from 'node:http';
import { handleRecommend } from './_lib/handler.js';

type VercelReq = IncomingMessage & { body?: unknown };

export default async function handler(req: VercelReq, res: ServerResponse) {
  const out = await handleRecommend({
    method: req.method ?? 'GET',
    body: req.body,
    authorization: req.headers.authorization ?? null,
    env: process.env,
  });
  res.statusCode = out.status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(out.body));
}
