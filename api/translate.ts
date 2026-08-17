// DeepL translation proxy. The API key is server-side only.
//
// Hardening notes:
// - Requires a verified Firebase ID token — the previous anonymous access
//   with wildcard CORS made the DeepL quota drainable by anyone. Signed-out
//   visitors gracefully see original-language titles (client handles null).
// - Input is capped (batch size, per-text and total characters) so a single
//   request cannot burn the monthly character budget.
// - No CORS headers: the endpoint is called same-origin only.

import type { VercelRequest, VercelResponse } from '@vercel/node';
import { verifyRequestAuth } from './_lib/firebaseAdmin';

const MAX_TEXTS = 10;
const MAX_TEXT_CHARS = 2_000;
const MAX_TOTAL_CHARS = 5_000;

function getDeepLEndpoint(apiKey: string): string {
  return apiKey.endsWith(':fx')
    ? 'https://api-free.deepl.com/v2/translate'
    : 'https://api.deepl.com/v2/translate';
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'method_not_allowed' });

  const apiKey = process.env.DEEPL_API_KEY;
  if (!apiKey) return res.status(503).json({ error: 'translation_not_configured' });

  const user = await verifyRequestAuth(req);
  if (!user) return res.status(401).json({ error: 'authentication_required' });

  const body = (req.body ?? {}) as { texts?: unknown; sourceLang?: unknown };
  const { texts, sourceLang } = body;

  if (
    !Array.isArray(texts) ||
    texts.length === 0 ||
    texts.length > MAX_TEXTS ||
    !texts.every(t => typeof t === 'string' && t.length <= MAX_TEXT_CHARS) ||
    (texts as string[]).reduce((sum, t) => sum + t.length, 0) > MAX_TOTAL_CHARS ||
    typeof sourceLang !== 'string' ||
    !/^[A-Za-z]{2}$/.test(sourceLang)
  ) {
    return res.status(400).json({ error: 'invalid_body' });
  }

  try {
    const upstream = await fetch(getDeepLEndpoint(apiKey), {
      method: 'POST',
      headers: {
        Authorization: `DeepL-Auth-Key ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ text: texts, source_lang: sourceLang.toUpperCase(), target_lang: 'EN' }),
    });
    const responseBody = await upstream.json();
    return res.status(upstream.status).json(responseBody);
  } catch {
    return res.status(502).json({ error: 'upstream_error' });
  }
}
