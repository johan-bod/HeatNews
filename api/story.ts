// Story share pages (/s/:id, rewritten here — see vercel.json).
//
// Social crawlers get real og: metadata for the specific story instead of the
// generic app card; browsers are redirected on to the live globe with the
// story open (/app?story=<id>). Story data comes from the server-refreshed
// pool, so links resolve for as long as the story is in the live window.

import type { VercelRequest, VercelResponse } from '@vercel/node';
import { getAdminDb } from './_lib/firebaseAdmin';

const SCALES = ['local', 'regional', 'national', 'international'] as const;
const APP_URL = () => process.env.APP_URL || process.env.VITE_APP_URL || 'https://heatstory.app';

interface PoolArticle {
  article_id: string;
  title: string;
  description?: string;
  image_url?: string;
  source_id?: string;
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function page(title: string, description: string, image: string, redirectTo: string): string {
  const t = escapeHtml(title);
  const d = escapeHtml(description);
  const img = escapeHtml(image);
  const url = escapeHtml(redirectTo);
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>${t} — HeatStory</title>
<meta name="description" content="${d}">
<meta property="og:type" content="article">
<meta property="og:site_name" content="HeatStory">
<meta property="og:title" content="${t}">
<meta property="og:description" content="${d}">
<meta property="og:image" content="${img}">
<meta property="og:url" content="${url}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${t}">
<meta name="twitter:description" content="${d}">
<meta name="twitter:image" content="${img}">
<meta http-equiv="refresh" content="0;url=${url}">
<style>body{background:#0a0a0f;color:#e7e5e4;font-family:system-ui;display:grid;place-items:center;min-height:100vh;margin:0}</style>
</head>
<body><p>Opening story on the globe… <a href="${url}">continue</a></p>
<script>window.location.replace(${JSON.stringify(redirectTo)})</script>
</body>
</html>`;
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'GET') return res.status(405).json({ error: 'method_not_allowed' });

  const id = typeof req.query.id === 'string' ? req.query.id : '';
  const appUrl = APP_URL();
  const fallbackRedirect = `${appUrl}/app`;
  const defaultImage = `${appUrl}/og-image.png`;

  if (!id) {
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    return res.status(302).setHeader('Location', fallbackRedirect).end();
  }

  const redirectTo = `${appUrl}/app?story=${encodeURIComponent(id)}`;

  let article: PoolArticle | null = null;
  try {
    const db = getAdminDb();
    const snaps = await db.getAll(...SCALES.map(s => db.collection('sharedPool').doc(s)));
    for (const snap of snaps) {
      const results = (snap.data()?.results ?? []) as PoolArticle[];
      const found = results.find(a => a.article_id === id);
      if (found) { article = found; break; }
    }
  } catch (err) {
    console.warn('[api/story] pool read failed:', (err as Error).message);
  }

  const title = article?.title ?? 'A story on the live coverage globe';
  const description = article?.description?.slice(0, 200)
    ?? 'See where this story is being covered, by how many sources, and what your feed is missing.';
  const image = article?.image_url ?? defaultImage;

  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  // Short CDN cache — stories rotate with the pool
  res.setHeader('Cache-Control', 'public, s-maxage=600, stale-while-revalidate=3600');
  return res.status(200).send(page(title, description, image, redirectTo));
}
