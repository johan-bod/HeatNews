// Shared Firebase Admin helpers for Vercel serverless functions.
// Files under api/_lib are not exposed as routes (leading underscore).
//
// Required environment variables:
// FIREBASE_PROJECT_ID      — Firebase project ID
// FIREBASE_CLIENT_EMAIL    — Firebase Admin SDK service account client email
// FIREBASE_PRIVATE_KEY     — Firebase Admin SDK service account private key (with literal \n)

import type { VercelRequest } from '@vercel/node';
import { initializeApp, getApps, cert } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';

function ensureApp() {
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

export function getAdminAuth() {
  ensureApp();
  return getAuth();
}

export function getAdminDb() {
  ensureApp();
  return getFirestore();
}

export interface VerifiedUser {
  uid: string;
  email: string | null;
}

/**
 * Verify the Firebase ID token in the request's Authorization header.
 * Returns the verified identity, or null when the header is missing,
 * malformed, or fails verification. Callers decide whether null is a 401
 * (protected endpoint) or an anonymous-but-allowed request.
 */
export async function verifyRequestAuth(req: VercelRequest): Promise<VerifiedUser | null> {
  const authHeader = req.headers['authorization'];
  const idToken =
    typeof authHeader === 'string' && authHeader.startsWith('Bearer ')
      ? authHeader.slice(7)
      : null;
  if (!idToken) return null;

  try {
    const decoded = await getAdminAuth().verifyIdToken(idToken);
    return { uid: decoded.uid, email: decoded.email ?? null };
  } catch {
    return null;
  }
}
