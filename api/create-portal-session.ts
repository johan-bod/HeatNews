// Required environment variables:
// STRIPE_SECRET_KEY        — Stripe secret key (sk_live_... or sk_test_...)
// APP_URL                  — App base URL for redirect URL (e.g. https://heatstory.app)
// FIREBASE_PROJECT_ID      — Firebase project ID
// FIREBASE_CLIENT_EMAIL    — Firebase Admin SDK service account client email
// FIREBASE_PRIVATE_KEY     — Firebase Admin SDK service account private key (with literal \n)

import type { VercelRequest, VercelResponse } from '@vercel/node';
import Stripe from 'stripe';
import { getAdminDb, verifyRequestAuth } from './_lib/firebaseAdmin';

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!, {
  apiVersion: '2026-02-25.clover',
});

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  // Identity comes exclusively from the verified Firebase ID token — a
  // billing-portal URL exposes invoices, card details, and cancel controls,
  // so it must never be mintable for an arbitrary client-supplied uid.
  const user = await verifyRequestAuth(req);
  if (!user) {
    return res.status(401).json({ error: 'Authentication required' });
  }

  try {
    const db = getAdminDb();
    const userDoc = await db.collection('users').doc(user.uid).get();

    if (!userDoc.exists) {
      return res.status(404).json({ error: 'User not found' });
    }

    const userData = userDoc.data();
    const stripeCustomerId = userData?.stripeCustomerId as string | undefined;

    if (!stripeCustomerId) {
      return res.status(404).json({ error: 'No Stripe customer found for this user. User has not completed a checkout.' });
    }

    const appUrl = process.env.APP_URL || process.env.VITE_APP_URL || 'https://heatstory.app';

    const portalSession = await stripe.billingPortal.sessions.create({
      customer: stripeCustomerId,
      return_url: `${appUrl}/app`,
    });

    return res.status(200).json({ url: portalSession.url });
  } catch (error) {
    // Log detail server-side only — Stripe error strings leak customer ids
    // and account configuration.
    console.error('[create-portal-session] Error:', error);
    return res.status(500).json({ error: 'Failed to create portal session' });
  }
}
