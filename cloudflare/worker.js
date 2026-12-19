// ねこ世界 Image Studio — Cloudflare Workers AI 中継Worker
// GitHub Pages版から呼ぶための最小中継。Cloudflareのトークンはブラウザに置かず、
// Workers AIバインディング（env.AI）経由で自分のアカウントの無料枠を使う。
// デプロイ手順は同フォルダのREADME.md参照。
const MODEL = '@cf/black-forest-labs/flux-2-klein-4b';
const DEFAULT_ORIGINS = [
  'https://heyuchicat.github.io',
  'http://localhost:5173',
  'http://127.0.0.1:5173',
  'http://localhost:8000',
  'http://127.0.0.1:8000',
];

function allowedOrigins(env) {
  const extra = String(env.ALLOWED_ORIGINS || '')
    .split(',').map((s) => s.trim()).filter(Boolean);
  return [...DEFAULT_ORIGINS, ...extra];
}

function corsHeaders(request, env) {
  const origin = request.headers.get('Origin') || '';
  const headers = {
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, X-Relay-Token',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  };
  if (allowedOrigins(env).includes(origin)) {
    headers['Access-Control-Allow-Origin'] = origin;
  }
  return headers;
}

function json(request, env, body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', ...corsHeaders(request, env) },
  });
}

function clampInt(v, lo, hi, fallback) {
  const n = parseInt(v, 10);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(hi, Math.max(lo, n));
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: corsHeaders(request, env) });
    }
    if (request.method === 'GET') {
      return json(request, env, { ok: true, model: MODEL, service: 'neko-image-studio-relay' });
    }
    if (request.method !== 'POST') {
      return json(request, env, { error: 'POSTのみ対応' }, 405);
    }
    // 任意の共有シークレット。wrangler secret put RELAY_TOKEN で設定した場合だけ照合する。
    // 未設定だとURLを知る誰でも無料枠を使えるので、設定を推奨。
    if (env.RELAY_TOKEN && request.headers.get('X-Relay-Token') !== env.RELAY_TOKEN) {
      return json(request, env, { error: '中継トークンが一致しません' }, 401);
    }
    if (!env.AI || typeof env.AI.run !== 'function') {
      return json(request, env, { error: 'Workers AIバインディング（AI）が未設定です' }, 500);
    }

    let form;
    try {
      form = await request.formData();
    } catch {
      return json(request, env, { error: 'multipart/form-dataで送ってください' }, 400);
    }
    const prompt = String(form.get('prompt') || '').trim();
    if (!prompt) return json(request, env, { error: 'promptが空です' }, 400);
    if (prompt.length > 12000) return json(request, env, { error: 'promptが長すぎます' }, 400);

    const out = new FormData();
    out.append('prompt', prompt);
    out.append('width', String(clampInt(form.get('width'), 256, 1920, 1024)));
    out.append('height', String(clampInt(form.get('height'), 256, 1920, 768)));
    const guidance = parseFloat(form.get('guidance'));
    if (Number.isFinite(guidance)) out.append('guidance', String(Math.min(10, Math.max(0, guidance))));
    const seed = parseInt(form.get('seed'), 10);
    if (Number.isFinite(seed)) out.append('seed', String(seed));

    // 参照画像は最大4枚（input_image_0〜3）。512x512未満への縮小は送信側（Image Studio）で行う。
    for (let i = 0; i < 4; i++) {
      const f = form.get('input_image_' + i);
      if (!f) continue;
      if (typeof f === 'string' || !f.type || !f.type.startsWith('image/')) {
        return json(request, env, { error: `input_image_${i} は画像ファイルで送ってください` }, 400);
      }
      if (f.size > 8 * 1024 * 1024) {
        return json(request, env, { error: `input_image_${i} が大きすぎます（8MBまで）` }, 400);
      }
      out.append('input_image_' + i, f, f.name || `input_image_${i}.png`);
    }

    try {
      // FormDataはそのまま渡せないので、Responseでシリアライズしてboundary付きContent-Typeを得る（公式手順）。
      const formResponse = new Response(out);
      const resp = await env.AI.run(MODEL, {
        multipart: {
          body: formResponse.body,
          contentType: formResponse.headers.get('content-type'),
        },
      });
      // 応答形状は環境で揺れるため、base64 JSON / バイナリ / ストリームの全部を受ける。
      if (resp && typeof resp === 'object' && typeof resp.image === 'string') {
        return json(request, env, { image: resp.image, model: MODEL });
      }
      if (resp && typeof resp === 'object' && resp.result && typeof resp.result.image === 'string') {
        return json(request, env, { image: resp.result.image, model: MODEL });
      }
      if (resp instanceof ArrayBuffer || resp instanceof Uint8Array) {
        return new Response(resp, {
          headers: { 'Content-Type': 'image/png', ...corsHeaders(request, env) },
        });
      }
      if (resp && typeof resp.pipeTo === 'function') {
        return new Response(resp, {
          headers: { 'Content-Type': 'image/png', ...corsHeaders(request, env) },
        });
      }
      return json(request, env, { error: 'Workers AIから画像が返りませんでした' }, 502);
    } catch (e) {
      const message = String((e && e.message) || e || 'Workers AIエラー').slice(0, 500);
      const status = /429|rate|quota|neuron|limit/i.test(message) ? 429 : 502;
      return json(request, env, { error: message }, status);
    }
  },
};
