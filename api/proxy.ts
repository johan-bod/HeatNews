// CORS proxy for user-configured RSS feeds (a signed-in feature).
//
// Hardening notes — this endpoint fetches arbitrary user-supplied URLs, so it
// is the app's main SSRF surface:
// - Requires a verified Firebase ID token (feeds are a signed-in feature).
// - Every hop (including redirects, followed manually) is re-validated.
// - DNS is resolved and all addresses must be public — blocks private ranges,
//   loopback, link-local/cloud-metadata (169.254.x), CGNAT, and their IPv6
//   equivalents, including public hostnames that resolve to private IPs.
// - Response is size-capped and always served as text/plain with nosniff so
//   attacker-controlled bodies can never execute on this origin.

import type { VercelRequest, VercelResponse } from '@vercel/node';
import { lookup } from 'node:dns/promises';
import { verifyRequestAuth } from './_lib/firebaseAdmin';

const MAX_REDIRECTS = 3;
const FETCH_TIMEOUT_MS = 10_000;
const MAX_RESPONSE_BYTES = 2 * 1024 * 1024; // 2 MB

function isPrivateIpv4(ip: string): boolean {
  const parts = ip.split('.').map(Number);
  if (parts.length !== 4 || parts.some(n => Number.isNaN(n))) return true;
  const [a, b] = parts;
  return (
    a === 0 ||                       // 0.0.0.0/8 — routes to loopback on Linux
    a === 10 ||                      // 10.0.0.0/8
    a === 127 ||                     // loopback
    (a === 100 && b >= 64 && b <= 127) || // 100.64.0.0/10 CGNAT
    (a === 169 && b === 254) ||      // link-local + cloud metadata
    (a === 172 && b >= 16 && b <= 31) ||  // 172.16.0.0/12
    (a === 192 && b === 168)         // 192.168.0.0/16
  );
}

function isPrivateIp(ip: string): boolean {
  const normalized = ip.toLowerCase();
  // IPv4-mapped IPv6 (::ffff:1.2.3.4)
  const mapped = normalized.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
  if (mapped) return isPrivateIpv4(mapped[1]);
  if (normalized.includes(':')) {
    return (
      normalized === '::' ||
      normalized === '::1' ||                 // loopback
      normalized.startsWith('fc') ||          // fc00::/7 unique local
      normalized.startsWith('fd') ||
      normalized.startsWith('fe8') ||         // fe80::/10 link-local
      normalized.startsWith('fe9') ||
      normalized.startsWith('fea') ||
      normalized.startsWith('feb')
    );
  }
  return isPrivateIpv4(normalized);
}

/** Validate a single hop: scheme, hostname literal, and every DNS answer. */
async function validateUrl(rawUrl: string): Promise<URL | null> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return null;
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;

  // Strip IPv6 brackets so literal checks work ([::1] → ::1)
  const hostname = parsed.hostname.replace(/^\[|\]$/g, '');
  if (!hostname || hostname.toLowerCase() === 'localhost' || hostname.endsWith('.localhost')) return null;

  // Literal IP in the URL
  if (/^[\d.]+$/.test(hostname) || hostname.includes(':')) {
    return isPrivateIp(hostname) ? null : parsed;
  }

  // Hostname: resolve and require every answer to be public. This closes the
  // "public DNS name pointing at a private IP" hole; a TOCTOU window remains
  // but requires attacker-controlled low-TTL DNS racing the request.
  try {
    const addresses = await lookup(hostname, { all: true });
    if (addresses.length === 0) return null;
    if (addresses.some(a => isPrivateIp(a.address))) return null;
  } catch {
    return null;
  }
  return parsed;
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  // Same-origin endpoint — no CORS headers on purpose.
  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'GET') return res.status(405).json({ error: 'method_not_allowed' });

  const user = await verifyRequestAuth(req);
  if (!user) return res.status(401).json({ error: 'authentication_required' });

  const { url } = req.query;
  // Note: req.query values are already URL-decoded by the platform —
  // decoding again would corrupt URLs containing literal %-sequences.
  if (typeof url !== 'string' || !url) {
    return res.status(400).json({ error: 'missing_url' });
  }

  try {
    let currentUrl = url;
    let upstream: Response | null = null;

    for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
      const validated = await validateUrl(currentUrl);
      if (!validated) return res.status(403).json({ error: 'blocked_url' });

      upstream = await fetch(validated.toString(), {
        headers: { Accept: 'application/rss+xml, application/xml, text/xml, */*' },
        redirect: 'manual', // each redirect target is re-validated above
        signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      });

      if (upstream.status >= 300 && upstream.status < 400) {
        const location = upstream.headers.get('location');
        if (!location || hop === MAX_REDIRECTS) {
          return res.status(502).json({ error: 'too_many_redirects' });
        }
        currentUrl = new URL(location, validated).toString();
        continue;
      }
      break;
    }

    if (!upstream) return res.status(502).json({ error: 'upstream_error' });

    const body = await upstream.text();
    const capped = body.length > MAX_RESPONSE_BYTES ? body.slice(0, MAX_RESPONSE_BYTES) : body;

    // Never reflect the upstream Content-Type — an attacker-chosen text/html
    // here would execute on this origin. Clients parse the text themselves.
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Disposition', 'attachment');
    return res.status(upstream.status).send(capped);
  } catch {
    return res.status(502).json({ error: 'upstream_error' });
  }
}
