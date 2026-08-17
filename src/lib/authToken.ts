import { auth } from './firebase';

/** Current user's Firebase ID token, or null when signed out / unconfigured. */
export async function getIdTokenOrNull(): Promise<string | null> {
  try {
    return (await auth?.currentUser?.getIdToken()) ?? null;
  } catch {
    return null;
  }
}

/** Authorization header record for fetch(); empty when signed out. */
export async function authHeader(): Promise<Record<string, string>> {
  const token = await getIdTokenOrNull();
  return token ? { Authorization: `Bearer ${token}` } : {};
}
