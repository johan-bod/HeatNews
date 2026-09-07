// Required environment variables:
// FIREBASE_PROJECT_ID      — Firebase project ID
// FIREBASE_CLIENT_EMAIL    — Firebase Admin SDK service account client email
// FIREBASE_PRIVATE_KEY     — Firebase Admin SDK service account private key (with literal \n)
// ADMIN_EMAILS             — comma-separated allowlist of admin emails (server-only, no VITE_ prefix)

import type { VercelRequest, VercelResponse } from '@vercel/node';
import { initializeApp, getApps, cert } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';

function getAdminApp() {
  if (!getApps().length) {
    initializeApp({
      credential: cert({
        projectId: process.env.FIREBASE_PROJECT_ID,
        clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
        privateKey: process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, '\n'),
      }),
    });
  }
}

function getAdminEmails(): string[] {
  return (process.env.ADMIN_EMAILS ?? '')
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const authHeader = req.headers.authorization;
  if (!authHeader?.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Missing authorization token' });
  }

  getAdminApp();

  let email: string | undefined;
  try {
    const decoded = await getAuth().verifyIdToken(authHeader.slice(7));
    email = decoded.email;
  } catch {
    return res.status(401).json({ error: 'Invalid or expired token' });
  }

  const adminEmails = getAdminEmails();
  if (!email || !adminEmails.includes(email.toLowerCase())) {
    return res.status(403).json({ error: 'Not authorized' });
  }

  try {
    const snapshot = await getFirestore().collection('users').count().get();
    return res.status(200).json({ count: snapshot.data().count });
  } catch (error) {
    console.error('[admin-user-count] Firestore error:', error);
    return res.status(500).json({ error: 'Failed to fetch user count' });
  }
}
